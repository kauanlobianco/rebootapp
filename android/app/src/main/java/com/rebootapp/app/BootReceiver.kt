package com.rebootapp.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

class BootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return

        val prefs = context.getSharedPreferences("reboot_vpn_prefs", Context.MODE_PRIVATE)
        val wasActive = prefs.getBoolean("vpn_was_active", false)
        if (!wasActive) {
            Log.d("RebootVPN", "BootReceiver: VPN was not active before reboot, skipping")
            return
        }

        val domains = prefs.getStringSet("blocked_domains", emptySet()) ?: emptySet()
        Log.i("RebootVPN", "BootReceiver: restarting VPN with ${domains.size} domains")

        val serviceIntent = Intent(context, RebootVpnService::class.java).apply {
            action = RebootVpnService.ACTION_START
            putStringArrayListExtra(RebootVpnService.EXTRA_BLOCKED_DOMAINS, ArrayList(domains))
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(serviceIntent)
        } else {
            context.startService(serviceIntent)
        }
    }
}
