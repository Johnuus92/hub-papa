package it.hubpapa.salute

import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Una sola schermata, tre passi grandi e chiari:
 * 1) incolla il codice personale, 2) consenti Health Connect, 3) fatto (invio automatico ogni 3 ore).
 */
class MainActivity : ComponentActivity() {
    private lateinit var root: LinearLayout
    private lateinit var askPermissions: ActivityResultLauncher<Set<String>>
    private val green = Color.parseColor("#16A34A")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        askPermissions = registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { granted ->
            if (granted.isNotEmpty()) {
                SyncWorker.schedule(this)
                sendNow(firstTime = !Hub.firstDone(this))
            } else render("Nessun permesso concesso. Premi di nuovo il pulsante e scegli «Consenti tutto».")
        }
        root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(22), dp(28), dp(22), dp(28))
        }
        setContentView(ScrollView(this).apply { addView(root); setBackgroundColor(Color.parseColor("#F6F7F6")) })
        if (intent?.action == "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE" || intent?.action == "android.intent.action.VIEW_PERMISSION_USAGE") {
            renderPrivacy()
            return
        }
        render(null)
    }

    private var busy = false
    private var resumed = false

    /** Tornando nell'app (es. dopo aver installato Health Connect) la schermata si aggiorna. */
    override fun onResume() {
        super.onResume()
        if (resumed && !busy && ::root.isInitialized) render(null)
        resumed = true
    }

    private fun render(message: String?) {
        root.removeAllViews()
        title("Hub Salute")
        text("Manda all'hub i dati di Health Connect: passi, sonno, battito, peso, pressione e allenamenti. Li vedi poi nella sezione Salute dell'hub.", muted = true)

        val status = HealthConnectClient.getSdkStatus(this)
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            step("Serve Health Connect", "Sul telefono manca Health Connect (o va aggiornato). Toccalo qui sotto, premi «Installa» o «Aggiorna» e poi torna in questa app.")
            button("Installa Health Connect") {
                val uri = Uri.parse("market://details?id=com.google.android.apps.healthdata&url=healthconnect%3A%2F%2Fonboarding")
                startActivity(Intent(Intent.ACTION_VIEW, uri).setPackage("com.android.vending"))
            }
            return
        }

        val code = Hub.code(this)
        if (code == null) {
            step("1. Il tuo codice personale", "Apri l'hub (sezione Salute › Android), tocca «Copia codice» e incollalo qui sotto.")
            val input = EditText(this).apply {
                hint = "Incolla qui il codice"
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
                typeface = Typeface.MONOSPACE
                setPadding(dp(14), dp(14), dp(14), dp(14))
                background = rounded(Color.WHITE, Color.parseColor("#D0D5D2"))
            }
            root.addView(input, lp(top = 10))
            button("Collega") {
                val c = input.text.toString().trim().lowercase().replace(" ", "")
                if (c.length < 16) render("Il codice non sembra completo: copialo di nuovo dall'hub.")
                else {
                    Hub.setCode(this, c)
                    render(null)
                }
            }
            message?.let { text(it, error = true) }
            return
        }

        lifecycleScope.launch {
            val client = HealthConnectClient.getOrCreate(this@MainActivity)
            val granted = client.permissionController.getGrantedPermissions()
            val missing = HealthReader.PERMISSIONS - granted
            if (granted.intersect(HealthReader.PERMISSIONS - HealthReader.BACKGROUND).isEmpty()) {
                step("2. Consenti l'accesso", "Premi il pulsante, poi in Health Connect tocca «Consenti tutto» e «Consenti». L'app legge soltanto: non modifica niente.")
                button("Consenti accesso a Health Connect") { askPermissions.launch(HealthReader.PERMISSIONS) }
                message?.let { text(it, error = true) }
                smallLink("Ho sbagliato codice") { Hub.setCode(this@MainActivity, null); render(null) }
                return@launch
            }
            SyncWorker.schedule(this@MainActivity)
            step("✓ Tutto pronto", "L'app manda i dati all'hub da sola ogni 3 ore, anche se resta chiusa. Non devi fare altro.")
            Hub.lastStatus(this@MainActivity)?.let { text("Ultimo invio: $it", muted = true) }
            message?.let { text(it, error = it.startsWith("Errore")) }
            button("Invia adesso") { sendNow(firstTime = false) }
            if (missing.isNotEmpty()) {
                text("Alcuni dati non sono consentiti (${missing.size}). Se vuoi mandare anche quelli:", muted = true)
                button("Consenti gli altri dati", primary = false) { askPermissions.launch(HealthReader.PERMISSIONS) }
            }
            smallLink("Cambia codice") { Hub.setCode(this@MainActivity, null); render(null) }
        }
    }

    private fun sendNow(firstTime: Boolean) {
        val code = Hub.code(this) ?: return render(null)
        render(if (firstTime) "Leggo l'ultimo mese e lo mando all'hub…" else "Invio in corso…")
        busy = true
        lifecycleScope.launch {
            val msg = try {
                val r = HealthReader.read(this@MainActivity, if (firstTime) 30 else 7)
                val res = withContext(Dispatchers.IO) { Hub.send(code, r.rows) }
                Hub.setStatus(this@MainActivity, "${SyncWorker.now()} · $res")
                Hub.setFirstDone(this@MainActivity)
                "Fatto! $res"
            } catch (e: Exception) {
                "Errore: ${e.message ?: "invio non riuscito"}"
            }
            busy = false
            render(msg)
        }
    }

    private fun renderPrivacy() {
        root.removeAllViews()
        title("Come usiamo i dati")
        text("Hub Salute legge da Health Connect solo i dati che consenti (passi, sonno, battito, peso, pressione, allenamenti e simili) e li manda soltanto al tuo hub personale, legati al tuo codice. Non li vende, non li condivide e non mostra pubblicità. Puoi togliere i permessi quando vuoi da Health Connect e cancellare i dati dalla sezione Salute dell'hub.")
        button("Chiudi") { finish() }
    }

    // ── piccoli aiuti per l'interfaccia ──
    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun lp(top: Int = 0) = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(top) }
    private fun rounded(fill: Int, stroke: Int? = null) = GradientDrawable().apply {
        cornerRadius = dp(14).toFloat(); setColor(fill); stroke?.let { setStroke(dp(1), it) }
    }

    private fun title(t: String) = root.addView(TextView(this).apply {
        text = t; setTextSize(TypedValue.COMPLEX_UNIT_SP, 30f); setTypeface(typeface, Typeface.BOLD); setTextColor(Color.parseColor("#0F1A14"))
    })

    private fun text(t: String, muted: Boolean = false, error: Boolean = false) = root.addView(TextView(this).apply {
        text = t; setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
        setTextColor(Color.parseColor(if (error) "#DC2626" else if (muted) "#5B6660" else "#0F1A14"))
        setLineSpacing(0f, 1.15f)
    }, lp(top = 12))

    private fun step(head: String, body: String) {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(16), dp(16), dp(16)); background = rounded(Color.WHITE)
        }
        box.addView(TextView(this).apply { text = head; setTextSize(TypedValue.COMPLEX_UNIT_SP, 21f); setTypeface(typeface, Typeface.BOLD); setTextColor(Color.parseColor("#0F1A14")) })
        box.addView(TextView(this).apply { text = body; setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f); setTextColor(Color.parseColor("#33403A")); setLineSpacing(0f, 1.15f) }, lp(top = 6))
        root.addView(box, lp(top = 20))
    }

    private fun button(label: String, primary: Boolean = true, onClick: () -> Unit) = root.addView(Button(this).apply {
        text = label; isAllCaps = false; setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
        setTextColor(if (primary) Color.WHITE else green)
        background = rounded(if (primary) green else Color.WHITE, if (primary) null else green)
        minHeight = dp(60); gravity = Gravity.CENTER
        setOnClickListener { onClick() }
    }, lp(top = 14))

    private fun smallLink(label: String, onClick: () -> Unit) = root.addView(TextView(this).apply {
        text = label; setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f); setTextColor(Color.parseColor("#5B6660"))
        paintFlags = paintFlags or android.graphics.Paint.UNDERLINE_TEXT_FLAG
        setPadding(0, dp(18), 0, dp(6)); setOnClickListener { onClick() }; textAlignment = View.TEXT_ALIGNMENT_CENTER
    }, lp(top = 8))
}
