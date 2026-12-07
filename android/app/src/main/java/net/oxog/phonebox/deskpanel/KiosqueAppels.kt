package net.oxog.phonebox.deskpanel

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log

/**
 * Ma Maison — kiosque complet : une appli autorisée qui SONNE (notification d'appel entrant, catégorie « call » avec
 * écran plein) passe devant le panneau. Sans cela, Android 10+ bloque l'écran d'appel lancé en arrière-plan
 * (« Abort background activity starts ») et l'appli d'appel décroche sans caméra ni micro.
 * PhoneBox, propriétaire et au premier plan, ouvre l'écran d'appel à la place de l'appli (autorisé).
 * Actif seulement si le kiosque complet est actif ; composant activé/désactivé par Kiosque.applique.
 * Accès aux notifications à donner une fois : Réglages › Applis › Accès spéciaux › Accès aux notifications › PhoneBox,
 * ou `cmd notification allow_listener net.oxog.phonebox.deskpanel/net.oxog.phonebox.deskpanel.KiosqueAppels`.
 */
class KiosqueAppels : NotificationListenerService() {
    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val n = sbn?.notification ?: return
        try {
            if (sbn.packageName == packageName) return
            if (n.category != Notification.CATEGORY_CALL) return
            val ecran = n.fullScreenIntent ?: return // seulement un appel qui sonne (un appel en cours n'en a pas)
            if (!Kiosque.voulu(this) || !Kiosque.proprietaire(this)) return
            if (sbn.packageName !in Kiosque.apps(this)) return
            ecran.send()
            Log.i("PhoneBox", "kiosque complet : appel entrant de ${sbn.packageName}, écran d'appel devant")
        } catch (e: Exception) { Log.w("PhoneBox", "kiosque complet, appel : $e") }
    }

    companion object {
        fun active(c: Context, on: Boolean) {
            try {
                val comp = ComponentName(c, KiosqueAppels::class.java)
                val etat = if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
                if (c.packageManager.getComponentEnabledSetting(comp) != etat)
                    c.packageManager.setComponentEnabledSetting(comp, etat, PackageManager.DONT_KILL_APP)
            } catch (e: Exception) { Log.w("PhoneBox", "kiosque complet, écoute appels : $e") }
        }
    }
}
