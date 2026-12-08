package com.spendsense.mobile

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

object PendingTransactionStore {
    private const val PREFS = "pending_sms_transactions"
    private const val ITEMS = "items"

    @Synchronized
    fun add(context: Context, transaction: ParsedSmsTransaction): Boolean {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val current = read(prefs.getString(ITEMS, null)?.let { SessionStore.decryptLocalData(it) } ?: "[]")
        if (current.any { it.fingerprint == transaction.fingerprint && it.ownerUserId == transaction.ownerUserId }) return false
        current.add(transaction)
        prefs.edit().putString(ITEMS, SessionStore.encryptLocalData(encode(current).toString())).apply()
        return true
    }

    @Synchronized
    fun getAll(context: Context, userId: String): List<ParsedSmsTransaction> {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        return read(prefs.getString(ITEMS, null)?.let { SessionStore.decryptLocalData(it) } ?: "[]")
            .filter { it.ownerUserId == userId }
    }

    @Synchronized
    fun remove(context: Context, userId: String, fingerprint: String) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val remaining = read(prefs.getString(ITEMS, null)?.let { SessionStore.decryptLocalData(it) } ?: "[]")
            .filterNot { it.fingerprint == fingerprint && it.ownerUserId == userId }
        prefs.edit().putString(ITEMS, SessionStore.encryptLocalData(encode(remaining).toString())).apply()
    }

    private fun read(raw: String): MutableList<ParsedSmsTransaction> {
        val result = mutableListOf<ParsedSmsTransaction>()
        try {
            val array = JSONArray(raw)
            for (index in 0 until array.length()) {
                val item = array.getJSONObject(index)
                result.add(
                    ParsedSmsTransaction(
                        fingerprint = item.getString("fingerprint"),
                        amountPaise = item.getLong("amountPaise"),
                        type = item.getString("type"),
                        category = item.optString("category", "Other"),
                        paymentMethod = item.optString("paymentMethod", "other"),
                        merchant = item.optString("merchant"),
                        transactionDate = item.getString("transactionDate"),
                        sourceApplication = item.optString("sourceApplication"),
                        ownerUserId = item.optString("ownerUserId").takeIf { it.isNotBlank() }
                    )
                )
            }
        } catch (error: Exception) {
            throw IllegalStateException("Local transaction suggestions are unreadable", error)
        }
        return result
    }

    private fun encode(items: List<ParsedSmsTransaction>): JSONArray {
        val array = JSONArray()
        items.forEach { item ->
            array.put(
                JSONObject()
                    .put("fingerprint", item.fingerprint)
                    .put("amountPaise", item.amountPaise)
                    .put("type", item.type)
                    .put("category", item.category)
                    .put("paymentMethod", item.paymentMethod)
                    .put("merchant", item.merchant)
                    .put("transactionDate", item.transactionDate)
                    .put("sourceApplication", item.sourceApplication)
                    .put("ownerUserId", item.ownerUserId)
            )
        }
        return array
    }
}
