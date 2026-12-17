package it.hubpapa.salute

import android.content.Context
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.ZoneId

/** Codice personale e invio all'hub. */
object Hub {
    private const val PREFS = "hub"

    fun code(ctx: Context): String? = ctx.getSharedPreferences(PREFS, 0).getString("code", null)
    fun setCode(ctx: Context, code: String?) = ctx.getSharedPreferences(PREFS, 0).edit().putString("code", code).apply()
    fun lastStatus(ctx: Context): String? = ctx.getSharedPreferences(PREFS, 0).getString("status", null)
    fun setStatus(ctx: Context, s: String) = ctx.getSharedPreferences(PREFS, 0).edit().putString("status", s).apply()
    fun firstDone(ctx: Context) = ctx.getSharedPreferences(PREFS, 0).getBoolean("first", false)
    fun setFirstDone(ctx: Context) = ctx.getSharedPreferences(PREFS, 0).edit().putBoolean("first", true).apply()

    /** Manda le righe; restituisce la frase dell'hub o lancia un errore leggibile. */
    fun send(code: String, rows: JSONArray): String {
        val tz = ZoneId.systemDefault().id
        val conn = URL("${BuildConfig.HUB_URL.trimEnd('/')}/api/salute/ricevi?tz=$tz").openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.connectTimeout = 20000
        conn.readTimeout = 40000
        conn.doOutput = true
        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
        conn.setRequestProperty("X-Hub-Codice", code)
        val body = JSONObject().put("device", "${Build.MANUFACTURER} ${Build.MODEL}").put("rows", rows).toString()
        conn.outputStream.use { it.write(body.toByteArray()) }
        val ok = conn.responseCode in 200..299
        val text = (if (ok) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
        conn.disconnect()
        if (!ok) {
            val msg = try { JSONObject(text).optString("error") } catch (_: Exception) { "" }
            throw IllegalStateException(msg.ifBlank { "L'hub ha risposto con errore ${conn.responseCode}" })
        }
        return text
    }
}
