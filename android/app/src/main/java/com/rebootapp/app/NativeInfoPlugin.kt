package com.rebootapp.app

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "NativeInfo")
class NativeInfoPlugin : Plugin() {

    @PluginMethod
    fun ping(call: PluginCall) {
        val result = JSObject()
        result.put("success", true)
        result.put("message", "Bridge funcionando!")
        call.resolve(result)
    }

    @PluginMethod
    fun getDeviceInfo(call: PluginCall) {
        try {
            val ctx = context

            val androidVersion = Build.VERSION.RELEASE
            val deviceModel = "${Build.MANUFACTURER} ${Build.MODEL}".trim()

            val batteryManager = ctx.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
            val batteryLevel = batteryManager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
            val isCharging = batteryManager.isCharging

            val connectivityManager = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val networkType = getNetworkType(connectivityManager)

            val result = JSObject()
            result.put("androidVersion", androidVersion)
            result.put("deviceModel", deviceModel)
            result.put("batteryLevel", batteryLevel)
            result.put("isCharging", isCharging)
            result.put("networkType", networkType)
            call.resolve(result)
        } catch (e: Exception) {
            call.reject("Erro ao obter informações do dispositivo: ${e.message}")
        }
    }

    private fun getNetworkType(cm: ConnectivityManager): String {
        val network = cm.activeNetwork ?: return "none"
        val caps = cm.getNetworkCapabilities(network) ?: return "unknown"
        return when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
            else -> "other"
        }
    }
}
