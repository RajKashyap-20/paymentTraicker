package com.spendsense.mobile

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import android.util.Log

class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isNullOrEmpty()) return

        val body = messages.joinToString(separator = "") { it.messageBody.orEmpty() }
        val sender = messages.firstOrNull()?.originatingAddress.orEmpty()
        val timestamp = messages.firstOrNull()?.timestampMillis ?: System.currentTimeMillis()
        val candidate = SmsTransactionParser.parse(body, sender, timestamp) ?: return
        val ownerUserId = SessionStore.getUserId(context) ?: return

        // The raw SMS body is deliberately discarded; only parsed fields stay on-device.
        try {
            PendingTransactionStore.add(context, candidate.copy(ownerUserId = ownerUserId))
        } catch (error: Exception) {
            Log.e("SpendSenseSms", "Unable to store a parsed transaction suggestion", error)
        }
    }
}
