package it.hubpapa.salute

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.text.DateFormat
import java.util.Date
import java.util.concurrent.TimeUnit

/** Ogni 3 ore, anche ad app chiusa: legge gli ultimi 3 giorni e li manda all'hub. */
class SyncWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        val code = Hub.code(applicationContext) ?: return Result.success()
        return try {
            val r = HealthReader.read(applicationContext, 3)
            val msg = Hub.send(code, r.rows)
            Hub.setStatus(applicationContext, "${now()} · automatico · $msg")
            Result.success()
        } catch (e: SecurityException) {
            Hub.setStatus(applicationContext, "${now()} · Health Connect non permette la lettura in background: apri l'app e premi «Invia adesso».")
            Result.success()
        } catch (e: Exception) {
            Hub.setStatus(applicationContext, "${now()} · non inviato: ${e.message}")
            if (runAttemptCount < 2) Result.retry() else Result.success()
        }
    }

    companion object {
        fun now(): String = DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT).format(Date())

        fun schedule(ctx: Context) {
            val req = PeriodicWorkRequestBuilder<SyncWorker>(3, TimeUnit.HOURS)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("hub-salute", ExistingPeriodicWorkPolicy.UPDATE, req)
        }
    }
}
