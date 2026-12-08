package com.spendsense.mobile

import java.math.BigDecimal
import java.math.RoundingMode
import java.security.MessageDigest
import java.time.LocalDate
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException
import java.util.Locale

data class ParsedSmsTransaction(
    val fingerprint: String,
    val amountPaise: Long,
    val type: String,
    val category: String,
    val paymentMethod: String,
    val merchant: String,
    val transactionDate: String,
    val sourceApplication: String,
    val ownerUserId: String? = null
)

object SmsTransactionParser {
    private val amountPattern = Regex(
        """(?:₹|Rs\.?|INR)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)""",
        RegexOption.IGNORE_CASE
    )
    private val datePattern = Regex(
        """\b(\d{4}-\d{2}-\d{2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b"""
    )
    private val merchantPattern = Regex(
        """\b(?:to|at|merchant)\s+([^,.;\n]+)""",
        RegexOption.IGNORE_CASE
    )
    private val merchantStopPattern = Regex(
        """\b(?:on|via|upi|ref|txn|transaction|available|balance|bal|a/c|ac)\b""",
        RegexOption.IGNORE_CASE
    )

    fun parse(body: String, sender: String, receivedAtMillis: Long): ParsedSmsTransaction? {
        if (body.isBlank()) return null
        val normalized = body.lowercase(Locale.ROOT)
        if (Regex("""\b(?:otp|one.time.password|verification code)\b""").containsMatchIn(normalized)) return null
        if (!Regex("""\b(?:debited|credited|paid|received|spent|purchase|refund(?:ed)?|reversed|withdrawn|cashback|transferred)\b""")
                .containsMatchIn(normalized)) return null

        val rawAmount = amountPattern.find(body)?.groupValues?.getOrNull(1) ?: return null
        val amountPaise = try {
            BigDecimal(rawAmount.replace(",", ""))
                .movePointRight(2)
                .setScale(0, RoundingMode.HALF_UP)
                .longValueExact()
        } catch (_: ArithmeticException) {
            return null
        } catch (_: NumberFormatException) {
            return null
        }
        if (amountPaise <= 0) return null

        val type = when {
            Regex("""\b(?:refund(?:ed)?|reversed|cashback)\b""").containsMatchIn(normalized) -> "refund"
            Regex("""\btransferred\b""").containsMatchIn(normalized) -> "transfer"
            Regex("""\b(?:credited|received)\b""").containsMatchIn(normalized) -> "income"
            else -> "expense"
        }

        val merchantMatch = merchantPattern.find(body)
        val merchant = merchantMatch?.groupValues?.getOrNull(1)
            ?.let { merchantStopPattern.split(it, limit = 2).firstOrNull() }
            ?.trim()
            ?.take(100)
            .orEmpty()
        val date = datePattern.find(body)?.groupValues?.getOrNull(1)?.let(::parseDate)
            ?: Instant.ofEpochMilli(receivedAtMillis).atZone(ZoneId.systemDefault()).toLocalDate()
        val fingerprint = fingerprint(sender, receivedAtMillis, amountPaise, type, merchant)

        return ParsedSmsTransaction(
            fingerprint = "sms:$fingerprint",
            amountPaise = amountPaise,
            type = type,
            category = guessCategory(merchant, body),
            paymentMethod = guessPaymentMethod(normalized),
            merchant = merchant,
            transactionDate = "${date}T12:00:00.000Z",
            sourceApplication = sender.take(120)
        )
    }

    private fun parseDate(value: String): LocalDate? {
        val formats = listOf(
            DateTimeFormatter.ISO_LOCAL_DATE,
            DateTimeFormatter.ofPattern("d-M-uuuu", Locale.ROOT),
            DateTimeFormatter.ofPattern("d/M/uuuu", Locale.ROOT),
            DateTimeFormatter.ofPattern("d-M-uu", Locale.ROOT),
            DateTimeFormatter.ofPattern("d/M/uu", Locale.ROOT)
        )
        for (format in formats) {
            try {
                return LocalDate.parse(value, format)
            } catch (_: DateTimeParseException) {
                // Try the next supported transaction-date format.
            }
        }
        return null
    }

    private fun fingerprint(sender: String, receivedAtMillis: Long, amountPaise: Long, type: String, merchant: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest("$sender|$receivedAtMillis|$amountPaise|$type|$merchant".toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { byte -> "%02x".format(byte) }
    }

    private fun guessCategory(merchant: String, body: String): String {
        val text = "$merchant $body".lowercase(Locale.ROOT)
        return when {
            listOf("swiggy", "zomato", "restaurant", "cafe", "food").any { text.contains(it) } -> "Food"
            listOf("uber", "ola", "metro", "railway", "fuel", "petrol").any { text.contains(it) } -> "Travel"
            listOf("amazon", "flipkart", "shop", "store").any { text.contains(it) } -> "Shopping"
            listOf("electricity", "water bill", "recharge", "broadband").any { text.contains(it) } -> "Bills"
            else -> "Other"
        }
    }

    private fun guessPaymentMethod(text: String): String = when {
        Regex("""\bcredit card\b""").containsMatchIn(text) -> "credit_card"
        Regex("""\b(?:debit card|debit-card)\b""").containsMatchIn(text) -> "debit_card"
        Regex("""\b(?:upi|vpa)\b""").containsMatchIn(text) -> "upi"
        Regex("""\b(?:neft|imps|rtgs|bank transfer)\b""").containsMatchIn(text) -> "bank_transfer"
        else -> "other"
    }
}
