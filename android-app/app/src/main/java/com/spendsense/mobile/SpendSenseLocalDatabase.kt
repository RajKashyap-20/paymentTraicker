package com.spendsense.mobile

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.time.YearMonth

data class LocalTransaction(
    val id: Long,
    val userId: String,
    val amountPaise: Long,
    val type: String,
    val category: String,
    val merchant: String,
    val paymentMethod: String,
    val transactionDate: String,
    val source: String,
    val sourceApplication: String?,
    val externalTransactionId: String?
)

data class LocalMonthlySummary(
    val incomePaise: Long,
    val expensePaise: Long,
    val balancePaise: Long,
    val transactions: List<LocalTransaction>
)

class SpendSenseLocalDatabase(context: Context) :
    SQLiteOpenHelper(context.applicationContext, DATABASE_NAME, null, DATABASE_VERSION) {

    override fun onCreate(database: SQLiteDatabase) {
        database.execSQL(
            """CREATE TABLE transactions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL,
                amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
                type TEXT NOT NULL CHECK(type IN ('income','expense','refund','transfer')),
                category TEXT NOT NULL,
                merchant TEXT NOT NULL DEFAULT '',
                payment_method TEXT NOT NULL,
                transaction_date TEXT NOT NULL,
                source TEXT NOT NULL,
                source_application TEXT,
                external_transaction_id TEXT
            )""".trimIndent()
        )
        database.execSQL("CREATE INDEX transactions_user_date ON transactions(user_id, transaction_date)")
        database.execSQL(
            "CREATE UNIQUE INDEX transactions_user_external_id ON transactions(user_id, external_transaction_id) WHERE external_transaction_id IS NOT NULL"
        )
        database.execSQL(
            """CREATE TABLE budgets (
                user_id TEXT NOT NULL,
                year INTEGER NOT NULL,
                month INTEGER NOT NULL CHECK(month BETWEEN 1 AND 12),
                total_limit_paise INTEGER NOT NULL CHECK(total_limit_paise >= 0),
                PRIMARY KEY(user_id, year, month)
            )""".trimIndent()
        )
    }

    override fun onUpgrade(database: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        if (oldVersion < 1) onCreate(database)
    }

    @Synchronized
    fun insertTransaction(
        userId: String,
        amountPaise: Long,
        type: String,
        category: String,
        merchant: String,
        paymentMethod: String,
        transactionDate: String,
        source: String,
        sourceApplication: String? = null,
        externalTransactionId: String? = null
    ): Long {
        val database = writableDatabase
        if (externalTransactionId != null && findByExternalId(database, userId, externalTransactionId)) return -1L
        val values = ContentValues().apply {
            put("user_id", userId)
            put("amount_paise", amountPaise)
            put("type", type)
            put("category", category)
            put("merchant", merchant)
            put("payment_method", paymentMethod)
            put("transaction_date", transactionDate.take(10))
            put("source", source)
            if (sourceApplication != null) put("source_application", sourceApplication)
            if (externalTransactionId != null) put("external_transaction_id", externalTransactionId)
        }
        return database.insertOrThrow("transactions", null, values)
    }

    @Synchronized
    fun listTransactions(userId: String, limit: Int = 100): List<LocalTransaction> {
        val result = mutableListOf<LocalTransaction>()
        readableDatabase.query(
            "transactions",
            null,
            "user_id = ?",
            arrayOf(userId),
            null,
            null,
            "transaction_date DESC, id DESC",
            limit.coerceIn(1, 500).toString()
        ).use { cursor ->
            while (cursor.moveToNext()) {
                result.add(
                    LocalTransaction(
                        id = cursor.getLong(cursor.getColumnIndexOrThrow("id")),
                        userId = cursor.getString(cursor.getColumnIndexOrThrow("user_id")),
                        amountPaise = cursor.getLong(cursor.getColumnIndexOrThrow("amount_paise")),
                        type = cursor.getString(cursor.getColumnIndexOrThrow("type")),
                        category = cursor.getString(cursor.getColumnIndexOrThrow("category")),
                        merchant = cursor.getString(cursor.getColumnIndexOrThrow("merchant")),
                        paymentMethod = cursor.getString(cursor.getColumnIndexOrThrow("payment_method")),
                        transactionDate = cursor.getString(cursor.getColumnIndexOrThrow("transaction_date")),
                        source = cursor.getString(cursor.getColumnIndexOrThrow("source")),
                        sourceApplication = cursor.getString(cursor.getColumnIndexOrThrow("source_application")),
                        externalTransactionId = cursor.getString(cursor.getColumnIndexOrThrow("external_transaction_id"))
                    )
                )
            }
        }
        return result
    }

    @Synchronized
    fun deleteTransaction(userId: String, id: Long): Boolean =
        writableDatabase.delete("transactions", "user_id = ? AND id = ?", arrayOf(userId, id.toString())) > 0

    @Synchronized
    fun monthlySummary(userId: String, year: Int, month: Int): LocalMonthlySummary {
        val start = YearMonth.of(year, month).atDay(1).toString()
        val end = YearMonth.of(year, month).plusMonths(1).atDay(1).toString()
        val items = mutableListOf<LocalTransaction>()
        readableDatabase.query(
            "transactions",
            null,
            "user_id = ? AND transaction_date >= ? AND transaction_date < ?",
            arrayOf(userId, start, end),
            null,
            null,
            "transaction_date DESC, id DESC"
        ).use { cursor ->
            while (cursor.moveToNext()) {
                items.add(
                    LocalTransaction(
                        cursor.getLong(cursor.getColumnIndexOrThrow("id")),
                        cursor.getString(cursor.getColumnIndexOrThrow("user_id")),
                        cursor.getLong(cursor.getColumnIndexOrThrow("amount_paise")),
                        cursor.getString(cursor.getColumnIndexOrThrow("type")),
                        cursor.getString(cursor.getColumnIndexOrThrow("category")),
                        cursor.getString(cursor.getColumnIndexOrThrow("merchant")),
                        cursor.getString(cursor.getColumnIndexOrThrow("payment_method")),
                        cursor.getString(cursor.getColumnIndexOrThrow("transaction_date")),
                        cursor.getString(cursor.getColumnIndexOrThrow("source")),
                        cursor.getString(cursor.getColumnIndexOrThrow("source_application")),
                        cursor.getString(cursor.getColumnIndexOrThrow("external_transaction_id"))
                    )
                )
            }
        }
        val income = items.filter { it.type == "income" }.sumOf { it.amountPaise }
        val netExpense = items.sumOf { transaction ->
            when (transaction.type) {
                "expense" -> transaction.amountPaise
                "refund" -> -transaction.amountPaise
                else -> 0L
            }
        }.coerceAtLeast(0L)
        return LocalMonthlySummary(income, netExpense, income - netExpense, items)
    }

    @Synchronized
    fun saveBudget(userId: String, year: Int, month: Int, limitPaise: Long) {
        val values = ContentValues().apply {
            put("user_id", userId)
            put("year", year)
            put("month", month)
            put("total_limit_paise", limitPaise)
        }
        writableDatabase.insertWithOnConflict("budgets", null, values, SQLiteDatabase.CONFLICT_REPLACE)
    }

    @Synchronized
    fun getBudget(userId: String, year: Int, month: Int): Long? =
        readableDatabase.query(
            "budgets",
            arrayOf("total_limit_paise"),
            "user_id = ? AND year = ? AND month = ?",
            arrayOf(userId, year.toString(), month.toString()),
            null,
            null,
            null
        ).use { cursor -> if (cursor.moveToFirst()) cursor.getLong(0) else null }

    @Synchronized
    fun deleteBudget(userId: String, year: Int, month: Int): Boolean =
        writableDatabase.delete(
            "budgets",
            "user_id = ? AND year = ? AND month = ?",
            arrayOf(userId, year.toString(), month.toString())
        ) > 0

    private fun findByExternalId(database: SQLiteDatabase, userId: String, externalId: String): Boolean =
        database.query(
            "transactions",
            arrayOf("id"),
            "user_id = ? AND external_transaction_id = ?",
            arrayOf(userId, externalId),
            null,
            null,
            null,
            "1"
        ).use { it.moveToFirst() }

    companion object {
        private const val DATABASE_NAME = "spendsense_private.db"
        private const val DATABASE_VERSION = 1
    }
}
