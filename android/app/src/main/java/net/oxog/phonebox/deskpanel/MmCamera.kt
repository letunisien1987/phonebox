package net.oxog.phonebox.deskpanel

import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.ImageFormat
import android.graphics.Rect
import android.graphics.YuvImage
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.media.Image
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Log
import android.util.Size
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * Ma Maison (v80) : brique générique « caméra → serveur ».
 *
 * Quand l'écran s'allume (donc quand quelqu'un est là), la caméra frontale filme pendant [config.sec] secondes au plus
 * et envoie chaque image (JPEG 640×480, en mémoire seulement, jamais écrite sur l'appareil) à [config.url] (POST
 * image/jpeg, paramètres ajoutés : rot, src, sess). Le serveur répond en JSON ; « prenoms » (liste de chaînes ou
 * d'objets {prenom, score}) est remonté à la page par [onNames]. La caméra s'arrête à l'extinction de l'écran,
 * à la pause de l'appli ou à la fin du délai.
 */
class MmCamera(private val ctx: Context, private val onNames: (List<String>) -> Unit) {
    data class Config(val on: Boolean, val url: String, val sec: Int, val minScore: Double)

    @Volatile var config = Config(false, "", 20, 0.6)
    private var thread: HandlerThread? = null
    private var handler: Handler? = null
    private var device: CameraDevice? = null
    private var session: CameraCaptureSession? = null
    private var reader: ImageReader? = null
    private val net = Executors.newFixedThreadPool(VOL)
    private val inFlight = AtomicInteger(0)
    @Volatile private var lastSent = 0L
    @Volatile private var until = 0L
    @Volatile private var sess = ""
    @Volatile private var rot = 0
    private val names = LinkedHashSet<String>()
    private var sent = 0; private var dropped = 0; private var answers = 0

    val running get() = device != null

    /** Écran allumé : une nouvelle séance (nouveau « passage » côté serveur). */
    @Synchronized fun start(why: String) {
        val c = config
        if (!c.on || c.url.isBlank()) return
        if (ctx.checkPermission(android.Manifest.permission.CAMERA, android.os.Process.myPid(), android.os.Process.myUid()) != PackageManager.PERMISSION_GRANTED) {
            Log.w(TAG, "camera : permission CAMERA absente (adb shell pm grant ${ctx.packageName} android.permission.CAMERA)")
            return
        }
        until = SystemClock.uptimeMillis() + c.sec * 1000L
        if (device != null) return   // déjà en route : la séance est seulement prolongée
        sess = "pb" + System.currentTimeMillis().toString(36)
        synchronized(names) { names.clear() }
        sent = 0; dropped = 0; answers = 0
        val t = HandlerThread("mm-camera").also { it.start() }
        thread = t; handler = Handler(t.looper)
        handler?.post { open(why) }
    }

    /** Écran éteint / appli en pause : tout s'arrête et les prénoms sont oubliés. */
    @Synchronized fun stop(why: String) {
        val wasOn = device != null || thread != null
        runCatching { session?.close() }; session = null
        runCatching { device?.close() }; device = null
        runCatching { reader?.close() }; reader = null
        thread?.quitSafely(); thread = null; handler = null
        until = 0
        if (wasOn) Log.i(TAG, "camera : arrêt ($why), séance $sess : $sent images envoyées, $dropped sautées, $answers réponses, prénoms ${synchronized(names) { names.toList() }}")
        synchronized(names) { names.clear() }
    }

    @SuppressLint("MissingPermission")
    private fun open(why: String) {
        val cm = ctx.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val id = cm.cameraIdList.firstOrNull { cm.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT }
            ?: cm.cameraIdList.firstOrNull() ?: run { Log.w(TAG, "camera : aucune caméra"); return }
        val ch = cm.getCameraCharacteristics(id)
        val map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
        val sizes = map?.getOutputSizes(ImageFormat.YUV_420_888) ?: emptyArray()
        // 640×480 si possible (comme Ma Maison : image native du capteur, visages lointains), sinon la plus proche en 4:3
        val size = sizes.firstOrNull { it.width == 640 && it.height == 480 }
            ?: sizes.filter { it.width * 3 == it.height * 4 && it.width >= 480 }.minByOrNull { it.width }
            ?: sizes.minByOrNull { Math.abs(it.width - 640) } ?: Size(640, 480)
        // le serveur redresse l'image (rot) : caméra frontale = (orientation du capteur + rotation de l'écran) % 360
        // (Ma Maison trouvait 0 sur la tablette murale, en paysage)
        val disp = runCatching {
            @Suppress("DEPRECATION")
            (ctx.getSystemService(Context.WINDOW_SERVICE) as android.view.WindowManager).defaultDisplay.rotation * 90
        }.getOrDefault(0)
        val front = ch.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT
        val so = ch.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 0
        rot = if (front) (so + disp) % 360 else (so - disp + 360) % 360
        val r = ImageReader.newInstance(size.width, size.height, ImageFormat.YUV_420_888, 3)
        reader = r
        r.setOnImageAvailableListener({ rd -> val im = rd.acquireLatestImage(); if (im != null) try { onImage(im) } finally { im.close() } }, handler)
        Log.i(TAG, "camera : départ ($why), caméra $id ${size.width}x${size.height}, rot $rot, séance $sess, ${config.sec} s au plus")
        try {
            cm.openCamera(id, object : CameraDevice.StateCallback() {
                override fun onOpened(d: CameraDevice) {
                    if (thread == null) { d.close(); return }
                    device = d
                    @Suppress("DEPRECATION")
                    d.createCaptureSession(listOf(r.surface), object : CameraCaptureSession.StateCallback() {
                        override fun onConfigured(s: CameraCaptureSession) {
                            if (device == null) { s.close(); return }
                            session = s
                            val req = d.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply { addTarget(r.surface) }
                            runCatching { s.setRepeatingRequest(req.build(), null, handler) }
                                .onFailure { Log.w(TAG, "camera : $it") }
                        }
                        override fun onConfigureFailed(s: CameraCaptureSession) { Log.w(TAG, "camera : session refusée") }
                    }, handler)
                }
                override fun onDisconnected(d: CameraDevice) { d.close(); device = null }
                override fun onError(d: CameraDevice, error: Int) { Log.w(TAG, "camera : erreur $error"); d.close(); device = null }
            }, handler)
        } catch (e: Exception) {
            Log.w(TAG, "camera : ouverture impossible $e")
        }
    }

    private fun onImage(im: Image) {
        val now = SystemClock.uptimeMillis()
        if (now > until) { handler?.post { stop("fin du délai") }; return }
        if (inFlight.get() >= VOL || now - lastSent < ECART_MIN) { dropped++; return }   // la plus récente gagne
        lastSent = now
        val jpg = try { jpeg(im) } catch (e: Exception) { Log.w(TAG, "camera : jpeg $e"); return }
        inFlight.incrementAndGet()
        sent++
        val s = sess; val c = config; val r = rot
        try {
            net.execute { try { post(c, s, r, jpg) } finally { inFlight.decrementAndGet() } }
        } catch (e: Exception) { inFlight.decrementAndGet() }
    }

    private fun post(c: Config, s: String, r: Int, jpg: ByteArray) {
        var cx: HttpURLConnection? = null
        try {
            val sep = if (c.url.contains('?')) "&" else "?"
            val extra = buildString {
                if (!c.url.contains("rot=")) append("rot=").append(r).append('&')
                if (!c.url.contains("src=")) append("src=phonebox&")
                append("sess=").append(s)
            }
            cx = URL(c.url + sep + extra).openConnection() as HttpURLConnection
            cx.connectTimeout = 1500; cx.readTimeout = 4000
            cx.doOutput = true; cx.requestMethod = "POST"
            cx.setRequestProperty("Content-Type", "image/jpeg")
            cx.setFixedLengthStreamingMode(jpg.size)
            cx.outputStream.use { it.write(jpg) }
            val body = cx.inputStream.bufferedReader().use { it.readText() }
            answers++
            if (s != sess) return   // séance finie entre-temps
            val got = parseNames(body, c.minScore)
            if (got.isEmpty()) return
            val changed: List<String>?
            synchronized(names) { changed = if (names.addAll(got)) names.toList() else null }
            if (changed != null) {
                Log.i(TAG, "camera : séance $s, prénoms $changed")
                onNames(changed)
            }
        } catch (e: Exception) {
            if (sent % 20 == 1) Log.w(TAG, "camera : envoi $e")
        } finally {
            cx?.disconnect()
        }
    }

    companion object {
        const val TAG = "PhoneBoxMm"
        const val VOL = 2
        const val ECART_MIN = 90L

        /** « prenoms » : ["Ahmed"] ou [{"prenom":"Ahmed","score":0.75}] ; les objets sous le score minimal sont ignorés. */
        fun parseNames(body: String, minScore: Double): List<String> {
            val o = runCatching { JSONObject(body) }.getOrNull() ?: return emptyList()
            val a: JSONArray = o.optJSONArray("prenoms") ?: return emptyList()
            val out = ArrayList<String>()
            for (i in 0 until a.length()) {
                val x = a.opt(i)
                when (x) {
                    is String -> if (x.isNotBlank()) out.add(x.trim())
                    is JSONObject -> {
                        val p = x.optString("prenom").trim()
                        if (p.isNotEmpty() && x.optDouble("score", 1.0) >= minScore) out.add(p)
                    }
                }
            }
            return out
        }

        /** YUV_420_888 → NV21 → JPEG q80, en mémoire. */
        fun jpeg(im: Image): ByteArray {
            val w = im.width and 1.inv(); val h = im.height and 1.inv()
            val nv = ByteArray(w * h * 3 / 2)
            val y = im.planes[0]; val u = im.planes[1]; val v = im.planes[2]
            val yb = y.buffer; val yrs = y.rowStride; val yps = y.pixelStride
            var o = 0
            for (j in 0 until h) {
                val base = j * yrs
                if (yps == 1) { yb.position(base); yb.get(nv, o, w); o += w }
                else for (i in 0 until w) nv[o++] = yb.get(base + i * yps)
            }
            val ub = u.buffer; val vb = v.buffer; val urs = u.rowStride; val ups = u.pixelStride
            val vrs = v.rowStride; val vps = v.pixelStride
            for (j in 0 until h / 2) for (i in 0 until w / 2) {
                nv[o++] = vb.get(j * vrs + i * vps)
                nv[o++] = ub.get(j * urs + i * ups)
            }
            val out = ByteArrayOutputStream(48_000)
            YuvImage(nv, ImageFormat.NV21, w, h, null).compressToJpeg(Rect(0, 0, w, h), 80, out)
            return out.toByteArray()
        }

    }
}
