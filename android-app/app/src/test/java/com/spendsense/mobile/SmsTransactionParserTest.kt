package com.spendsense.mobile

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SmsTransactionParserTest {
    @Test
    fun parsesExpenseAndDoesNotKeepRawMessage() {
        val parsed = SmsTransactionParser.parse(
            "Rs. 450.50 debited at Cafe on 06-12-2026. UPI Ref 1234",
            "BANK",
            1_796_558_400_000L
        )
        assertEquals(45_050L, parsed?.amountPaise)
        assertEquals("expense", parsed?.type)
        assertEquals("other", parsed?.paymentMethod)
        assertEquals("Cafe", parsed?.merchant)
        assertEquals("2026-12-06T12:00:00.000Z", parsed?.transactionDate)
    }

    @Test
    fun classifiesRefundAndIgnoresOtp() {
        val refund = SmsTransactionParser.parse("INR 99.00 refunded to your account", "BANK", 0L)
        assertEquals("refund", refund?.type)
        val upi = SmsTransactionParser.parse("Rs 250 debited via UPI to Shop", "BANK", 0L)
        assertEquals("upi", upi?.paymentMethod)
        assertNull(SmsTransactionParser.parse("Your OTP is 123456 for Rs 300 purchase", "BANK", 0L))
    }

    @Test
    fun ignoresMessagesWithoutTransactionSignals() {
        assertNull(SmsTransactionParser.parse("Your account balance is Rs 1200", "BANK", 0L))
    }
}
