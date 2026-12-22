package it.hubpapa.salute

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.aggregate.AggregateMetric
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.BloodGlucoseRecord
import androidx.health.connect.client.records.BloodPressureRecord
import androidx.health.connect.client.records.BodyFatRecord
import androidx.health.connect.client.records.BodyTemperatureRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.FloorsClimbedRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.HydrationRecord
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.OxygenSaturationRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RespiratoryRateRecord
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.records.Vo2MaxRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.Period
import java.time.ZoneId
import kotlin.reflect.KClass

/**
 * Legge Health Connect e prepara le righe per l'hub: una per misura e giorno,
 * con gli stessi nomi usati dal sito (steps, sleep, resting_hr, …).
 */
object HealthReader {

    /** Tipi letti: ogni tipo ha il suo permesso, l'utente può darne solo alcuni. */
    val TYPES: List<KClass<out Record>> = listOf(
        StepsRecord::class, DistanceRecord::class, ActiveCaloriesBurnedRecord::class, TotalCaloriesBurnedRecord::class,
        FloorsClimbedRecord::class, ExerciseSessionRecord::class, HeartRateRecord::class, RestingHeartRateRecord::class,
        HeartRateVariabilityRmssdRecord::class, BloodPressureRecord::class, BloodGlucoseRecord::class,
        OxygenSaturationRecord::class, RespiratoryRateRecord::class, SleepSessionRecord::class, WeightRecord::class,
        BodyFatRecord::class, BodyTemperatureRecord::class, HydrationRecord::class, Vo2MaxRecord::class,
        NutritionRecord::class,
    )

    const val BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND"

    val PERMISSIONS: Set<String> = TYPES.map { HealthPermission.getReadPermission(it) }.toSet() + BACKGROUND

    private fun perm(t: KClass<out Record>) = HealthPermission.getReadPermission(t)

    class Result(val rows: JSONArray, val days: Int, val types: Int)

    suspend fun read(context: Context, days: Int): Result {
        val client = HealthConnectClient.getOrCreate(context)
        val granted = client.permissionController.getGrantedPermissions()
        val zone = ZoneId.systemDefault()
        val today = LocalDate.now(zone)
        val start = today.minusDays((days - 1).toLong()).atStartOfDay()
        val end = LocalDateTime.now(zone).plusMinutes(1)
        val rows = JSONArray()
        var types = 0

        fun row(metric: String, day: LocalDate, value: Double?, k: String = "", meta: JSONObject? = null, at: Instant? = null) {
            if (value == null || value.isNaN() || value.isInfinite()) return
            rows.put(JSONObject().apply {
                put("metric", metric); put("day", day.toString()); put("value", value)
                if (k.isNotEmpty()) put("k", k)
                if (at != null) put("at", at.toString())
                if (meta != null) put("meta", meta)
            })
        }

        // Somme e medie per giorno, calcolate da Health Connect (niente doppioni tra app)
        data class Agg(val type: KClass<out Record>, val metric: AggregateMetric<*>, val id: String, val conv: (Any) -> Double)
        val aggs = listOf(
            Agg(StepsRecord::class, StepsRecord.COUNT_TOTAL, "steps") { (it as Long).toDouble() },
            Agg(DistanceRecord::class, DistanceRecord.DISTANCE_TOTAL, "distance") { (it as androidx.health.connect.client.units.Length).inMeters },
            Agg(ActiveCaloriesBurnedRecord::class, ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL, "active_kcal") { (it as androidx.health.connect.client.units.Energy).inKilocalories },
            Agg(TotalCaloriesBurnedRecord::class, TotalCaloriesBurnedRecord.ENERGY_TOTAL, "total_kcal") { (it as androidx.health.connect.client.units.Energy).inKilocalories },
            Agg(FloorsClimbedRecord::class, FloorsClimbedRecord.FLOORS_CLIMBED_TOTAL, "floors") { (it as Double) },
            Agg(ExerciseSessionRecord::class, ExerciseSessionRecord.EXERCISE_DURATION_TOTAL, "exercise_min") { (it as java.time.Duration).seconds / 60.0 },
            Agg(HeartRateRecord::class, HeartRateRecord.BPM_AVG, "hr_avg") { (it as Long).toDouble() },
            Agg(HeartRateRecord::class, HeartRateRecord.BPM_MIN, "hr_min") { (it as Long).toDouble() },
            Agg(HeartRateRecord::class, HeartRateRecord.BPM_MAX, "hr_max") { (it as Long).toDouble() },
            Agg(RestingHeartRateRecord::class, RestingHeartRateRecord.BPM_MIN, "resting_hr") { (it as Long).toDouble() },
            Agg(WeightRecord::class, WeightRecord.WEIGHT_AVG, "weight") { (it as androidx.health.connect.client.units.Mass).inKilograms },
            Agg(HydrationRecord::class, HydrationRecord.VOLUME_TOTAL, "water") { (it as androidx.health.connect.client.units.Volume).inLiters },
            // pasti registrati da app come Yazio o Cronometer
            Agg(NutritionRecord::class, NutritionRecord.ENERGY_TOTAL, "food_kcal") { (it as androidx.health.connect.client.units.Energy).inKilocalories },
            Agg(NutritionRecord::class, NutritionRecord.PROTEIN_TOTAL, "protein") { (it as androidx.health.connect.client.units.Mass).inGrams },
            Agg(NutritionRecord::class, NutritionRecord.TOTAL_CARBOHYDRATE_TOTAL, "carbs") { (it as androidx.health.connect.client.units.Mass).inGrams },
            Agg(NutritionRecord::class, NutritionRecord.TOTAL_FAT_TOTAL, "fat") { (it as androidx.health.connect.client.units.Mass).inGrams },
        ).filter { perm(it.type) in granted }
        types += aggs.map { it.type }.distinct().size
        if (aggs.isNotEmpty()) {
            val groups = client.aggregateGroupByPeriod(
                AggregateGroupByPeriodRequest(aggs.map { it.metric }.toSet(), TimeRangeFilter.between(start, end), Period.ofDays(1)),
            )
            for (g in groups) {
                val day = g.startTime.toLocalDate()
                for (a in aggs) {
                    @Suppress("UNCHECKED_CAST")
                    val v = g.result[a.metric as AggregateMetric<Any>] ?: continue
                    row(a.id, day, a.conv(v))
                }
            }
        }

        val from = start.atZone(zone).toInstant()
        val to = end.atZone(zone).toInstant()
        suspend fun <T : Record> all(type: KClass<T>): List<T> {
            if (perm(type) !in granted) return emptyList()
            types++
            val out = mutableListOf<T>()
            var token: String? = null
            do {
                val res = client.readRecords(ReadRecordsRequest(type, TimeRangeFilter.between(from, to), pageSize = 1000, pageToken = token))
                out += res.records
                token = res.pageToken
            } while (token != null && out.size < 20000)
            return out
        }
        fun day(i: Instant): LocalDate = i.atZone(zone).toLocalDate()
        fun avgBy(list: List<Pair<LocalDate, Double>>, metric: String) =
            list.groupBy({ it.first }, { it.second }).forEach { (d, v) -> row(metric, d, v.average()) }
        fun lastBy(list: List<Pair<LocalDate, Double>>, metric: String) =
            list.groupBy({ it.first }, { it.second }).forEach { (d, v) -> row(metric, d, v.last()) }

        avgBy(all(HeartRateVariabilityRmssdRecord::class).map { day(it.time) to it.heartRateVariabilityMillis }, "hrv")
        avgBy(all(OxygenSaturationRecord::class).map { day(it.time) to it.percentage.value }, "spo2")
        avgBy(all(RespiratoryRateRecord::class).map { day(it.time) to it.rate }, "resp_rate")
        avgBy(all(BloodGlucoseRecord::class).map { day(it.time) to it.level.inMilligramsPerDeciliter }, "glucose")
        lastBy(all(BodyFatRecord::class).map { day(it.time) to it.percentage.value }, "body_fat")
        lastBy(all(BodyTemperatureRecord::class).map { day(it.time) to it.temperature.inCelsius }, "body_temp")
        lastBy(all(Vo2MaxRecord::class).map { day(it.time) to it.vo2MillilitersPerMinuteKilogram }, "vo2max")
        val bp = all(BloodPressureRecord::class)
        avgBy(bp.map { day(it.time) to it.systolic.inMillimetersOfMercury }, "bp_sys")
        avgBy(bp.map { day(it.time) to it.diastolic.inMillimetersOfMercury }, "bp_dia")

        // Sonno: per stato, assegnato al giorno del risveglio
        val sleepByDay = mutableMapOf<LocalDate, MutableMap<String, Double>>()
        for (s in all(SleepSessionRecord::class)) {
            val m = sleepByDay.getOrPut(day(s.endTime)) { mutableMapOf() }
            val total = java.time.Duration.between(s.startTime, s.endTime).seconds.toDouble()
            m["in_bed"] = (m["in_bed"] ?: 0.0) + total
            if (s.stages.isEmpty()) {
                m["sleep"] = (m["sleep"] ?: 0.0) + total
                continue
            }
            for (st in s.stages) {
                val sec = java.time.Duration.between(st.startTime, st.endTime).seconds.toDouble()
                val key = when (st.stage) {
                    SleepSessionRecord.STAGE_TYPE_DEEP -> "sleep_deep"
                    SleepSessionRecord.STAGE_TYPE_REM -> "sleep_rem"
                    SleepSessionRecord.STAGE_TYPE_LIGHT -> "sleep_light"
                    SleepSessionRecord.STAGE_TYPE_SLEEPING -> "sleep_other"
                    SleepSessionRecord.STAGE_TYPE_AWAKE, SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED, SleepSessionRecord.STAGE_TYPE_OUT_OF_BED -> "sleep_awake"
                    else -> null
                } ?: continue
                m[key] = (m[key] ?: 0.0) + sec
            }
            val asleep = listOf("sleep_deep", "sleep_rem", "sleep_light", "sleep_other").sumOf { m[it] ?: 0.0 }
            if (asleep > 0) m["sleep"] = asleep
        }
        for ((d, m) in sleepByDay) for ((k, v) in m) if (k != "sleep_other" && v > 0) row(k, d, v)

        // Allenamenti
        for (e in all(ExerciseSessionRecord::class)) {
            val min = java.time.Duration.between(e.startTime, e.endTime).seconds / 60.0
            val meta = JSONObject().apply {
                put("sport", e.title ?: exerciseName(e.exerciseType))
                put("app", e.metadata.dataOrigin.packageName)
            }
            row("workout", day(e.startTime), Math.round(min).toDouble(), k = e.metadata.id.take(80), meta = meta, at = e.startTime)
        }
        return Result(rows, days, types)
    }

    private fun exerciseName(t: Int): String = when (t) {
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "Camminata"
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING -> "Corsa"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING -> "Bicicletta"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "Cyclette"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL, ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "Nuoto"
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "Escursione"
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> "Yoga"
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING, ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "Pesi"
        ExerciseSessionRecord.EXERCISE_TYPE_TENNIS -> "Tennis"
        ExerciseSessionRecord.EXERCISE_TYPE_GOLF -> "Golf"
        ExerciseSessionRecord.EXERCISE_TYPE_SOCCER -> "Calcio"
        else -> "Allenamento"
    }
}
