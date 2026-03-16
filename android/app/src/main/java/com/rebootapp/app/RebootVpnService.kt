package com.rebootapp.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.VpnService
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.util.concurrent.Executors
import java.util.concurrent.ExecutorService

private const val VPN_ADDRESS = "10.111.222.1"   // endereço da interface tun (nosso lado)
private const val DNS_VIRTUAL = "10.111.222.2"   // endereço virtual do DNS server (diferente do VPN_ADDRESS!)
private const val REAL_DNS = "8.8.8.8"
private const val DNS_PORT = 53
private const val NOTIFICATION_ID = 1001
private const val CHANNEL_ID = "reboot_vpn"
private const val BLOCK_CHANNEL_ID = "reboot_block"
private const val TAG = "RebootVPN"
private const val BLOCK_NOTIF_COOLDOWN_MS = 60_000L  // 1 notificação por domínio por minuto

class RebootVpnService : VpnService() {

    companion object {
        var isRunning = false
        const val ACTION_START = "com.rebootapp.vpn.START"
        const val ACTION_STOP = "com.rebootapp.vpn.STOP"
        const val EXTRA_BLOCKED_DOMAINS = "blocked_domains"
    }

    private var vpnInterface: android.os.ParcelFileDescriptor? = null
    private var workerThread: Thread? = null
    private var forwardExecutor: ExecutorService? = null
    private var blockedDomains: Set<String> = emptySet()
    private val lastBlockNotifTime = mutableMapOf<String, Long>()

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when {
            // intent == null: Android reiniciou o serviço via START_STICKY após matá-lo por memória
            intent == null -> {
                Log.i(TAG, "onStartCommand: intent null (START_STICKY restart) — recovering from prefs")
                val prefs = getSharedPreferences("reboot_vpn_prefs", MODE_PRIVATE)
                if (prefs.getBoolean("vpn_was_active", false)) {
                    val saved = prefs.getStringSet("blocked_domains", emptySet()) ?: emptySet()
                    blockedDomains = saved
                    startVpn()
                } else {
                    stopSelf()
                }
            }
            intent.action == ACTION_START -> {
                val domains = intent.getStringArrayListExtra(EXTRA_BLOCKED_DOMAINS) ?: emptyList()
                blockedDomains = domains.map { it.lowercase().trim() }.toSet()
                startVpn()
            }
            intent.action == ACTION_STOP -> stopVpn()
        }
        return START_STICKY
    }

    private fun startVpn() {
        createNotificationChannel()
        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Reboot — Proteção ativa")
            .setContentText("Sites adultos estão bloqueados")
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setOngoing(true)
            .build()

        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        val builder = Builder()
            .setMtu(1500)
            .addAddress(VPN_ADDRESS, 32)    // tun interface = 10.111.222.1
            .addRoute(DNS_VIRTUAL, 32)      // roteia tráfego para 10.111.222.2 pelo tun
            .addDnsServer(DNS_VIRTUAL)      // sistema envia DNS para 10.111.222.2 → aparece no tun fd
            .setSession("Reboot Blocker")
            .setBlocking(true)

        vpnInterface = builder.establish() ?: run {
            Log.e(TAG, "establish() returned null — VPN permission not granted?")
            stopSelf()
            return
        }
        isRunning = true
        forwardExecutor = Executors.newCachedThreadPool()
        saveVpnState(active = true)

        workerThread = Thread { processPackets() }.apply {
            name = "RebootVpnWorker"
            isDaemon = true
            start()
        }
        Log.i(TAG, "VPN started. Blocking ${blockedDomains.size} domains.")
    }

    private fun stopVpn() {
        isRunning = false
        workerThread?.interrupt()
        workerThread = null
        forwardExecutor?.shutdownNow()
        forwardExecutor = null
        try { vpnInterface?.close() } catch (_: Exception) {}
        vpnInterface = null
        saveVpnState(active = false)
        stopForeground(true)
        stopSelf()
        Log.i(TAG, "VPN stopped.")
    }

    // Persiste estado no SharedPreferences para recuperação após START_STICKY ou BOOT_COMPLETED
    private fun saveVpnState(active: Boolean) {
        getSharedPreferences("reboot_vpn_prefs", MODE_PRIVATE).edit()
            .putBoolean("vpn_was_active", active)
            .putStringSet("blocked_domains", if (active) blockedDomains else emptySet())
            .apply()
    }

    private fun processPackets() {
        val tun = vpnInterface ?: run {
            Log.e(TAG, "processPackets: vpnInterface is null, aborting")
            return
        }
        val input = FileInputStream(tun.fileDescriptor)
        val output = FileOutputStream(tun.fileDescriptor)
        val buffer = ByteArray(32767)

        Log.d(TAG, "processPackets started — reading tun fd (VPN_ADDRESS=$VPN_ADDRESS, DNS_VIRTUAL=$DNS_VIRTUAL)")

        while (isRunning && !Thread.currentThread().isInterrupted) {
            try {
                val len = input.read(buffer)
                if (len <= 0) {
                    Log.d(TAG, "read returned $len, continuing")
                    continue
                }
                Log.d(TAG, "Packet received: $len bytes — proto=${buffer[9].toInt() and 0xFF} dstPort=${((buffer[22].toInt() and 0xFF) shl 8) or (buffer[23].toInt() and 0xFF)}")
                val packet = buffer.copyOf(len)
                if (isDnsPacket(packet, len)) {
                    handleDnsPacket(packet, len, output)
                } else {
                    Log.v(TAG, "Non-DNS packet ($len bytes), ignored")
                }
            } catch (_: InterruptedException) {
                break
            } catch (e: Exception) {
                Log.e(TAG, "processPackets error: ${e.javaClass.simpleName}: ${e.message}")
            }
        }
        Log.i(TAG, "processPackets loop exited")
    }

    // IPv4 + UDP + dst port 53
    private fun isDnsPacket(packet: ByteArray, length: Int): Boolean {
        if (length < 28) return false
        if (packet[0].toInt() and 0xF0 != 0x40) return false   // IPv4
        if (packet[9].toInt() and 0xFF != 17) return false       // UDP
        val dstPort = ((packet[22].toInt() and 0xFF) shl 8) or (packet[23].toInt() and 0xFF)
        return dstPort == DNS_PORT
    }

    private fun handleDnsPacket(packet: ByteArray, length: Int, output: FileOutputStream) {
        val dnsOffset = 28
        if (length <= dnsOffset) return
        val dnsPayload = packet.copyOfRange(dnsOffset, length)

        val domain = parseDnsDomain(dnsPayload)
        val blocked = domain != null && isBlocked(domain)

        Log.d(TAG, "DNS: domain=$domain blocked=$blocked")

        if (blocked) {
            // NXDOMAIN: respond immediately on the reader thread (fast, no I/O)
            val dnsResponse = buildNxdomainResponse(dnsPayload)
            val response = buildResponsePacket(packet, dnsOffset, dnsResponse)
            writeTun(output, response)
            if (domain != null) sendBlockNotification(domain)
        } else {
            // Forward to real DNS asynchronously — NEVER block the reader thread
            // Blocking here would prevent reading subsequent DNS packets while waiting for the
            // 8.8.8.8 response, causing all parallel DNS queries to time out
            val packetSnapshot = packet.copyOf()
            val dnsPayloadSnapshot = dnsPayload.copyOf()
            forwardExecutor?.execute {
                val dnsResponse = forwardDns(dnsPayloadSnapshot)
                if (dnsResponse != null) {
                    val response = buildResponsePacket(packetSnapshot, dnsOffset, dnsResponse)
                    writeTun(output, response)
                } else {
                    Log.w(TAG, "forwardDns returned null for domain=$domain (query will time out)")
                }
            }
        }
    }

    // Thread-safe write to tun fd — called from both reader thread (NXDOMAIN) and executor threads (forwarded)
    @Synchronized
    private fun writeTun(output: FileOutputStream, data: ByteArray) {
        try {
            output.write(data)
        } catch (e: Exception) {
            Log.e(TAG, "writeTun error: ${e.javaClass.simpleName}: ${e.message}")
        }
    }

    // Parse DNS query name (labels format) starting at byte 12 of the DNS payload
    private fun parseDnsDomain(dns: ByteArray): String? {
        return try {
            val sb = StringBuilder()
            var pos = 12
            while (pos < dns.size) {
                val labelLen = dns[pos].toInt() and 0xFF
                if (labelLen == 0) break
                if (sb.isNotEmpty()) sb.append('.')
                pos++
                if (pos + labelLen > dns.size) break
                sb.append(String(dns, pos, labelLen, Charsets.UTF_8))
                pos += labelLen
            }
            sb.toString().lowercase()
        } catch (_: Exception) { null }
    }

    private fun isBlocked(domain: String): Boolean =
        blockedDomains.any { blocked -> domain == blocked || domain.endsWith(".$blocked") }

    // NXDOMAIN: copy query, QR=1, RCODE=3, zero answer/authority/additional counts
    private fun buildNxdomainResponse(dnsQuery: ByteArray): ByteArray {
        val response = dnsQuery.copyOf()
        response[2] = 0x81.toByte()  // QR=1, RD=1
        response[3] = 0x83.toByte()  // RA=1, RCODE=3 (NXDOMAIN)
        response[6] = 0; response[7] = 0    // Answer RRs = 0
        response[8] = 0; response[9] = 0    // Authority RRs = 0
        response[10] = 0; response[11] = 0  // Additional RRs = 0
        return response
    }

    // Send DNS query to 8.8.8.8 via a protected socket (bypasses VPN routing) and return the response
    private fun forwardDns(dnsQuery: ByteArray): ByteArray? {
        val socket = DatagramSocket()
        return try {
            val protected = protect(socket)
            if (!protected) {
                // protect() returning false means the socket may go through the VPN and loop
                Log.w(TAG, "protect() returned false — forwarded DNS may loop. Aborting forward.")
                return null
            }
            socket.soTimeout = 5000
            val dnsAddr = InetAddress.getByName(REAL_DNS)
            socket.send(DatagramPacket(dnsQuery, dnsQuery.size, dnsAddr, DNS_PORT))
            val buf = ByteArray(4096)
            val recv = DatagramPacket(buf, buf.size)
            socket.receive(recv)
            buf.copyOf(recv.length)
        } catch (e: Exception) {
            Log.e(TAG, "forwardDns failed: ${e.javaClass.simpleName}: ${e.message}")
            null
        } finally {
            // Always close, even if send/receive threw
            try { socket.close() } catch (_: Exception) {}
        }
    }

    // Build IPv4+UDP response packet with swapped src/dst from the original query packet
    private fun buildResponsePacket(originalPacket: ByteArray, dnsOffset: Int, dnsResponse: ByteArray): ByteArray {
        val totalLen = dnsOffset + dnsResponse.size
        val resp = ByteArray(totalLen)

        // IP header
        resp[0] = 0x45.toByte()                             // Version=4, IHL=5
        resp[1] = 0x00                                       // DSCP/ECN
        resp[2] = (totalLen shr 8).toByte()
        resp[3] = (totalLen and 0xFF).toByte()
        resp[4] = 0; resp[5] = 0                             // Identification
        resp[6] = 0x40.toByte(); resp[7] = 0x00              // Don't fragment
        resp[8] = 0x40.toByte()                              // TTL=64
        resp[9] = 0x11.toByte()                              // Protocol=UDP
        resp[10] = 0; resp[11] = 0                           // Checksum placeholder
        originalPacket.copyInto(resp, 12, 16, 20)            // src IP = original dst (10.111.222.1)
        originalPacket.copyInto(resp, 16, 12, 16)            // dst IP = original src (client)

        val ipCsum = ipChecksum(resp, 0, 20)
        resp[10] = (ipCsum shr 8).toByte()
        resp[11] = (ipCsum and 0xFF).toByte()

        // UDP header
        resp[20] = originalPacket[22]; resp[21] = originalPacket[23]  // src port = 53
        resp[22] = originalPacket[20]; resp[23] = originalPacket[21]  // dst port = client port
        val udpLen = 8 + dnsResponse.size
        resp[24] = (udpLen shr 8).toByte()
        resp[25] = (udpLen and 0xFF).toByte()
        resp[26] = 0; resp[27] = 0                           // UDP checksum = 0 (optional in IPv4)

        // DNS payload
        dnsResponse.copyInto(resp, dnsOffset)
        return resp
    }

    private fun ipChecksum(data: ByteArray, offset: Int, length: Int): Int {
        var sum = 0L
        var i = offset
        while (i < offset + length - 1) {
            sum += ((data[i].toInt() and 0xFF) shl 8) or (data[i + 1].toInt() and 0xFF)
            i += 2
        }
        while (sum shr 16 != 0L) sum = (sum and 0xFFFF) + (sum shr 16)
        return (sum.inv() and 0xFFFF).toInt()
    }

    // Dispara notificação ao bloquear um domínio — rate limited a 1 por domínio por minuto
    private fun sendBlockNotification(domain: String) {
        val now = System.currentTimeMillis()
        val last = lastBlockNotifTime[domain] ?: 0L
        if (now - last < BLOCK_NOTIF_COOLDOWN_MS) return
        lastBlockNotifTime[domain] = now

        // PendingIntent que abre o app e navega para /blocked?site=<domain>
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("blocked_site", domain)
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            domain.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(this, BLOCK_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("$domain bloqueado")
            .setContentText("Você está indo bem. Toque para ver seus motivos.")
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(pendingIntent)
            .build()

        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(domain.hashCode() and 0x7FFFFFFF, notification)
        Log.d(TAG, "Block notification sent for $domain")
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java)

            // Canal da notificação "VPN ativa" (persistente, sem som)
            val vpnChannel = NotificationChannel(CHANNEL_ID, "Reboot VPN", NotificationManager.IMPORTANCE_LOW)
            vpnChannel.description = "Notificação do bloqueador Reboot"
            nm.createNotificationChannel(vpnChannel)

            // Canal das notificações de bloqueio (com som, alta prioridade)
            val blockChannel = NotificationChannel(BLOCK_CHANNEL_ID, "Reboot — Sites Bloqueados", NotificationManager.IMPORTANCE_HIGH)
            blockChannel.description = "Aviso quando um site adulto é bloqueado"
            nm.createNotificationChannel(blockChannel)
        }
    }

    override fun onDestroy() {
        stopVpn()
        super.onDestroy()
    }
}
