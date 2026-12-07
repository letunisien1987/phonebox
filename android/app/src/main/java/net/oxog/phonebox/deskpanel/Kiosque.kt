package net.oxog.phonebox.deskpanel

import android.app.Activity
import android.app.ActivityManager
import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.os.PersistableBundle
import android.util.Log

/**
 * PhoneBox (fork Ma Maison) — brique générique « kiosque complet (propriétaire de l'appareil) ».
 *
 * Sans propriétaire : l'option « Épingler le panneau » (display.pin) garde l'épinglage d'écran officiel.
 * Quand PhoneBox est propriétaire de l'appareil (device owner, posé par `dpm set-device-owner` sur une tablette
 * neuve, ou reçu d'une autre appli par transferOwnership), la même option fait un vrai kiosque :
 *  - liste des applis autorisées = PhoneBox + display.kioskApps (réglable dans l'éditeur, une par ligne/virgule) ;
 *  - Accueil → PhoneBox (préférence persistante, survit au redémarrage) ;
 *  - lock task démarré sans demande de confirmation ; barre d'état et écran de verrouillage désactivés ;
 *  - appel entrant d'une appli autorisée : son écran passe devant (KiosqueAppels, accès aux notifications requis) ;
 *  - fonctions gardées pendant le kiosque : Accueil (revient au panneau depuis une appli autorisée),
 *    notifications (écran d'appel entrant), menu marche/arrêt.
 * Option désactivée : tout est rendu (préférence d'accueil effacée, lock task arrêté), PhoneBox reste propriétaire.
 * Rien n'est propre à une tablette : réutilisable tel quel sur n'importe quel appareil.
 */
object Kiosque {
    private const val TAG = "PhoneBox"
    private const val PREFS = "mm_kiosque"
    const val DEFAUT_APPS = "org.linphone\ncom.android.settings"

    fun admin(c: Context) = ComponentName(c, KiosqueAdmin::class.java)

    fun proprietaire(c: Context): Boolean = try {
        (c.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager).isDeviceOwnerApp(c.packageName)
    } catch (_: Exception) { false }

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** Dernier état voulu (gardé pour le redémarrage, avant que la config de l'agent n'arrive). */
    fun voulu(c: Context): Boolean = prefs(c).getBoolean("on", false)

    fun memoriseApps(c: Context, texte: String?) {
        val t = (texte ?: "").trim()
        prefs(c).edit().putString("apps", t.ifEmpty { DEFAUT_APPS }).apply()
    }

    fun apps(c: Context): List<String> {
        val brut = prefs(c).getString("apps", DEFAUT_APPS) ?: DEFAUT_APPS
        val ok = Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z0-9_]+)+$")
        return (listOf(c.packageName) + brut.split(',', ';', '\n', ' ').map { it.trim() }.filter { ok.matches(it) })
            .distinct()
    }

    /**
     * Applique l'option. Renvoie false si PhoneBox n'est pas propriétaire (l'appelant garde alors l'épinglage officiel).
     * À appeler sur le fil principal (startLockTask / stopLockTask).
     */
    fun applique(a: Activity, on: Boolean): Boolean {
        prefs(a).edit().putBoolean("on", on).apply()
        if (!proprietaire(a)) { KiosqueAppels.active(a, false); return false }
        KiosqueAppels.active(a, on)
        val dpm = a.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        val adm = admin(a)
        val am = a.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val verrouille = if (Build.VERSION.SDK_INT >= 23) am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
            else @Suppress("DEPRECATION") am.isInLockTaskMode
        try {
            if (on) {
                val liste = apps(a)
                dpm.setLockTaskPackages(adm, liste.toTypedArray())
                if (Build.VERSION.SDK_INT >= 28) dpm.setLockTaskFeatures(adm,
                    DevicePolicyManager.LOCK_TASK_FEATURE_HOME or
                    DevicePolicyManager.LOCK_TASK_FEATURE_NOTIFICATIONS or
                    DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS)
                if (Build.VERSION.SDK_INT >= 23) {
                    dpm.setStatusBarDisabled(adm, true)
                    dpm.setKeyguardDisabled(adm, true)
                }
                accueil(a, dpm, adm, true)
                if (!verrouille) a.startLockTask()
                Log.i(TAG, "kiosque complet : on, applis=$liste")
            } else {
                accueil(a, dpm, adm, false)
                if (Build.VERSION.SDK_INT >= 23) {
                    dpm.setStatusBarDisabled(adm, false)
                    dpm.setKeyguardDisabled(adm, false)
                }
                if (verrouille) a.stopLockTask()
                dpm.setLockTaskPackages(adm, arrayOf())
                Log.i(TAG, "kiosque complet : off")
            }
        } catch (e: Exception) { Log.w(TAG, "kiosque complet : $e") }
        return true
    }

    /** Accueil forcé vers le panneau (HomeAlias activé), ou rendu au choix d'Android. */
    private fun accueil(c: Context, dpm: DevicePolicyManager, adm: ComponentName, on: Boolean) {
        dpm.clearPackagePersistentPreferredActivities(adm, c.packageName)
        if (!on) return
        val alias = ComponentName(c, "${c.packageName}.HomeAlias")
        if (c.packageManager.getComponentEnabledSetting(alias) != PackageManager.COMPONENT_ENABLED_STATE_ENABLED)
            c.packageManager.setComponentEnabledSetting(alias, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP)
        val f = IntentFilter(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME); addCategory(Intent.CATEGORY_DEFAULT)
        }
        dpm.addPersistentPreferredActivity(adm, f, alias)
    }

    /** Après un transfert de propriétaire : efface la préférence d'accueil laissée par l'ancien propriétaire. */
    fun apresTransfert(c: Context, ancien: String?) {
        try {
            val dpm = c.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
            if (!ancien.isNullOrBlank()) dpm.clearPackagePersistentPreferredActivities(admin(c), ancien)
            Log.i(TAG, "kiosque complet : propriétaire reçu (ancien=$ancien)")
        } catch (e: Exception) { Log.w(TAG, "kiosque complet, transfert : $e") }
    }
}

/** Récepteur d'administration de PhoneBox (propriétaire de l'appareil, transfert de propriétaire accepté). */
class KiosqueAdmin : DeviceAdminReceiver() {
    override fun onTransferOwnershipComplete(context: Context, bundle: PersistableBundle?) {
        Kiosque.apresTransfert(context, bundle?.getString("ancien"))
        // relance le panneau : il applique le kiosque si l'option est active
        try {
            context.startActivity(Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: Exception) {}
    }
}
