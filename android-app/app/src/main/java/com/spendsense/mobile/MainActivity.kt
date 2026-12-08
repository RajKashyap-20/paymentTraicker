package com.spendsense.mobile

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.ComponentName
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Bundle
import android.text.InputType
import android.view.View
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.YearMonth

class MainActivity : Activity() {
    private lateinit var content: LinearLayout
    private lateinit var localDatabase: SpendSenseLocalDatabase
    private var apiBaseUrl = BuildConfig.API_BASE_URL
    private var message = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        localDatabase = SpendSenseLocalDatabase(this)
        apiBaseUrl = getSharedPreferences("settings", MODE_PRIVATE)
            .getString("api_base_url", BuildConfig.API_BASE_URL)
            ?: BuildConfig.API_BASE_URL
        render()
    }

    override fun onResume() {
        super.onResume()
        if (::content.isInitialized) render()
    }

    private fun render() {
        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.rgb(246, 248, 252))
            isFillViewport = true
        }
        content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(28), dp(20), dp(36))
        }
        scroll.addView(content)
        setContentView(scroll)

        text("SpendSense", 27f, Color.rgb(38, 51, 74), true)
        text("Your payments, organized with your permission.", 14f, Color.rgb(111, 124, 146))
        addSpace(15)

        val token = SessionStore.getToken(this)
        val userId = SessionStore.getUserId(this)
        val apiField = input("API server URL", apiBaseUrl, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)
        content.addView(apiField)
        text(
            "Emulator default: http://10.0.2.2:5000/api. On a physical phone, use your computer's LAN IP instead of 10.0.2.2.",
            11f,
            Color.rgb(111, 124, 146)
        )
        addButton("Save server URL") {
            apiBaseUrl = apiField.text.toString().trim().trimEnd('/')
            getSharedPreferences("settings", MODE_PRIVATE).edit().putString("api_base_url", apiBaseUrl).apply()
            message = "Server URL saved."
            render()
        }
        addButton("Test API connection") {
            apiBaseUrl = apiField.text.toString().trim().trimEnd('/')
            if (apiBaseUrl.isBlank()) {
                message = "Error: enter the API server URL, including /api."
                render()
                return@addButton
            }
            getSharedPreferences("settings", MODE_PRIVATE).edit().putString("api_base_url", apiBaseUrl).apply()
            message = "Checking API connection…"
            render()
            runOnWorker {
                try {
                    ApiClient.checkHealth(apiBaseUrl)
                    runOnUiThread {
                        message = "Connected to the SpendSense API."
                        render()
                    }
                } catch (error: Exception) {
                    showError(error)
                }
            }
        }

        if (token.isNullOrBlank() || userId.isNullOrBlank()) {
            loginPanel()
        } else {
            text("Signed in", 18f, Color.rgb(47, 64, 91), true)
            text("Transaction records and budgets are stored only in this app's private phone database.", 13f, Color.rgb(111, 124, 146))
            addButton("Log out") {
                SessionStore.clearToken(this)
                message = "You are signed out. Local records remain on this phone under your account."
                render()
            }
            addSpace(13)
            localDashboard(userId, token)
            addSpace(13)
            manualTransactionForm(userId, token)
            addSpace(13)
            localHistory(userId, token)
        }

        addSpace(18)
        privacyPanel()
        addSpace(12)
        smsControls()
        addSpace(16)
        pendingTransactions(userId)
        if (message.isNotBlank()) {
            addSpace(10)
            text(message, 13f, if (message.startsWith("Error")) Color.rgb(174, 56, 64) else Color.rgb(43, 122, 94))
        }
    }

    private fun loginPanel() {
        addSpace(14)
        text("Connect your account", 18f, Color.rgb(47, 64, 91), true)
        text("Create an account or sign in. The account is used to protect your monthly expense summary.", 12f, Color.rgb(111, 124, 146))
        val name = input("Name (for new accounts)", "", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS)
        val email = input("Email", "", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
        val password = input("Password (at least 8 characters)", "", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        content.addView(name)
        content.addView(email)
        content.addView(password)
        addButton("Log in") { authenticate(email.text.toString().trim(), password.text.toString(), null) }
        addButton("Create account") {
            authenticate(email.text.toString().trim(), password.text.toString(), name.text.toString().trim())
        }
    }

    private fun authenticate(email: String, password: String, name: String?) {
        if (email.isBlank() || password.isBlank() || (name != null && name.isBlank())) {
            message = "Error: enter the required account details."
            render()
            return
        }
        message = "Connecting…"
        render()
        runOnWorker {
            try {
                val session = if (name == null) ApiClient.login(apiBaseUrl, email, password)
                else ApiClient.register(apiBaseUrl, name, email, password)
                runOnUiThread {
                    SessionStore.saveSession(this, session.token, session.userId)
                    message = "Welcome, ${session.name}. Your local database is ready."
                    render()
                }
            } catch (error: Exception) {
                showError(error)
            }
        }
    }

    private fun localDashboard(userId: String, token: String) {
        val today = LocalDate.now()
        val month = today.monthValue
        val year = today.year
        val summary = localDatabase.monthlySummary(userId, year, month)
        val budget = localDatabase.getBudget(userId, year, month)
        panel {
            textLine("This month's phone-only totals", 16f, Color.rgb(47, 64, 91), true)
            textLine("Expenses: ${money(summary.expensePaise)}", 14f, Color.rgb(47, 64, 91), true)
            textLine("Income: ${money(summary.incomePaise)}", 12f, Color.rgb(105, 118, 139))
            if (budget == null) {
                textLine("No budget set for this month.", 12f, Color.rgb(105, 118, 139))
            } else {
                val remaining = budget - summary.expensePaise
                val usedPercent = if (budget == 0L) 0 else (summary.expensePaise * 100 / budget).toInt()
                textLine("Budget: ${money(budget)} · ${money(remaining.coerceAtLeast(0))} remaining", 12f, Color.rgb(105, 118, 139))
                textLine("$usedPercent% used${if (remaining < 0) " · ${money(-remaining)} over budget" else ""}", 12f, if (usedPercent >= 90) Color.rgb(174, 100, 40) else Color.rgb(105, 118, 139))
            }
            addView(actionButton("Sync monthly expense total only") {
                message = "Syncing aggregate…"
                render()
                syncMonth(userId, token, year, month) { total, error ->
                    message = if (error == null) "Synced monthly total across devices: ${money(total ?: 0L)}. No transaction details were uploaded."
                    else "Error: local records are safe, but monthly total did not sync: $error"
                    render()
                }
            })
        }

        val budgetInput = input("Monthly budget limit (₹)", budget?.let { BigDecimal.valueOf(it, 2).toPlainString() } ?: "", InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL)
        content.addView(budgetInput)
        addButton(if (budget == null) "Set this month's budget" else "Update this month's budget") {
            val paise = amountToPaise(budgetInput.text.toString())
            if (paise == null || paise <= 0) {
                message = "Error: enter a valid positive monthly budget."
                render()
                return@addButton
            }
            localDatabase.saveBudget(userId, year, month, paise)
            message = "Budget saved on this phone only."
            render()
        }
        if (budget != null) {
            addButton("Remove this month's budget") {
                localDatabase.deleteBudget(userId, year, month)
                message = "Budget removed from this phone."
                render()
            }
        }
    }

    private fun manualTransactionForm(userId: String, token: String) {
        panel {
            textLine("Add a transaction", 16f, Color.rgb(47, 64, 91), true)
            val amount = input("Amount (₹)", "", InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL)
            val typeOptions = listOf("expense", "income", "refund", "transfer")
            val type = spinner(typeOptions)
            textLine("Type", 11f, Color.rgb(105, 118, 139))
            val category = input("Category", "Food", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES)
            val merchant = input("Merchant / description", "", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES)
            val methodOptions = listOf(
                "other" to "Other",
                "upi" to "UPI",
                "cash" to "Cash",
                "debit_card" to "Debit card",
                "credit_card" to "Credit card",
                "bank_transfer" to "Bank transfer"
            )
            textLine("Payment method", 11f, Color.rgb(105, 118, 139))
            val method = spinner(methodOptions.map { it.second })
            val date = input("Transaction date (YYYY-MM-DD)", LocalDate.now().toString(), InputType.TYPE_CLASS_TEXT)
            addView(amount)
            addView(type)
            addView(category)
            addView(merchant)
            addView(method)
            addView(date)
            addView(actionButton("Save on this phone") {
                val paise = amountToPaise(amount.text.toString())
                val selectedDate = date.text.toString().trim()
                val transactionType = type.selectedItem.toString()
                val selectedCategory = category.text.toString().trim()
                val selectedMerchant = merchant.text.toString().trim()
                val selectedMethod = methodOptions[method.selectedItemPosition].first
                if (paise == null || paise <= 0 || selectedCategory.isBlank() || !validDate(selectedDate)) {
                    message = "Error: check amount, category, and date."
                    render()
                    return@actionButton
                }
                message = "Saving on this phone…"
                render()
                runOnWorker {
                    try {
                        localDatabase.insertTransaction(
                            userId, paise, transactionType, selectedCategory, selectedMerchant,
                            selectedMethod, selectedDate, "manual"
                        )
                        val month = LocalDate.parse(selectedDate).monthValue
                        val year = LocalDate.parse(selectedDate).year
                        runOnUiThread {
                            message = "Transaction saved on this phone. Syncing monthly total…"
                            render()
                        }
                        syncMonth(userId, token, year, month) { total, error ->
                            message = if (error == null) "Transaction saved locally; monthly total synced: ${money(total ?: 0L)}."
                            else "Transaction saved locally; monthly total sync failed: $error"
                            render()
                        }
                    } catch (error: Exception) {
                        showError(error)
                    }
                }
            })
        }
    }

    private fun localHistory(userId: String, token: String) {
        val transactions = localDatabase.listTransactions(userId, 30)
        text("Recent transactions on this phone", 17f, Color.rgb(47, 64, 91), true)
        if (transactions.isEmpty()) {
            text("No local transactions yet.", 12f, Color.rgb(111, 124, 146))
            return
        }
        transactions.forEach { transaction ->
            panel {
                val label = transaction.merchant.ifBlank { transaction.category }
                textLine("$label · ${transaction.type}", 13f, Color.rgb(47, 64, 91), true)
                textLine("${transaction.transactionDate} · ${transaction.paymentMethod} · ${money(transaction.amountPaise)}", 11f, Color.rgb(105, 118, 139))
                if (!transaction.sourceApplication.isNullOrBlank()) {
                    textLine("SMS from ${transaction.sourceApplication}", 10f, Color.rgb(132, 143, 162))
                }
                addView(actionButton("Delete from this phone") {
                    AlertDialog.Builder(this@MainActivity)
                        .setTitle("Delete transaction?")
                        .setMessage("This removes the transaction from this phone and updates its monthly expense total.")
                        .setNegativeButton("Cancel", null)
                        .setPositiveButton("Delete") { _, _ ->
                            runOnWorker {
                                localDatabase.deleteTransaction(userId, transaction.id)
                                syncMonth(userId, token, LocalDate.parse(transaction.transactionDate).year, LocalDate.parse(transaction.transactionDate).monthValue) { total, error ->
                                    message = if (error == null) "Transaction deleted locally; updated cloud monthly total: ${money(total ?: 0L)}."
                                    else "Transaction deleted locally; monthly total sync failed: $error"
                                    render()
                                }
                            }
                        }.show()
                })
            }
        }
    }

    private fun syncMonth(userId: String, token: String, year: Int, month: Int, done: (Long?, String?) -> Unit) {
        runOnWorker {
            try {
                val total = localDatabase.monthlySummary(userId, year, month).expensePaise
                val result = ApiClient.syncMonthlyExpense(apiBaseUrl, token, getClientId(), year, month, total)
                runOnUiThread { done(result, null) }
            } catch (error: Exception) {
                runOnUiThread { done(null, error.message ?: "Network request failed") }
            }
        }
    }

    private fun getClientId(): String {
        val preferences = getSharedPreferences("settings", MODE_PRIVATE)
        val existing = preferences.getString("client_id", null)
        if (existing != null) return existing
        val generated = java.util.UUID.randomUUID().toString()
        preferences.edit().putString("client_id", generated).apply()
        return generated
    }

    private fun privacyPanel() {
        panel {
            textLine("Privacy first", 16f, Color.rgb(47, 64, 91), true)
            space(5)
            textLine(
                "Transaction details and budget limits stay in this app's private phone database. With your opt-in, Android delivers new SMS alerts to this phone. Parsing happens on-device; the original message is discarded. MongoDB receives only your account details and monthly expense totals after authentication.",
                12f,
                Color.rgb(105, 118, 139)
            )
        }
    }

    private fun smsControls() {
        val enabled = isSmsReceiverEnabled()
        text("Transaction alert detection", 17f, Color.rgb(47, 64, 91), true)
        text(
            if (enabled) "Listening for new transaction SMS alerts on this device."
            else "Detection is off. Turn it on to review matching payment alerts.",
            12f,
            Color.rgb(111, 124, 146)
        )
        addButton(if (enabled) "Turn off SMS detection" else "Enable SMS detection") {
            if (enabled) {
                AlertDialog.Builder(this)
                    .setTitle("Turn off detection?")
                    .setMessage("SpendSense will stop receiving new SMS alerts. Pending items will stay encrypted on this phone.")
                    .setNegativeButton("Keep on", null)
                    .setPositiveButton("Turn off") { _, _ ->
                        setSmsReceiverEnabled(false)
                        message = "SMS detection is off."
                        render()
                    }.show()
            } else {
                AlertDialog.Builder(this)
                    .setTitle("Allow transaction alerts?")
                    .setMessage("Android will ask for SMS permission. SpendSense uses new incoming alerts only, does not read your inbox, and keeps each suggestion on-device until you review it.")
                    .setNegativeButton("Not now", null)
                    .setPositiveButton("Continue") { _, _ -> requestSmsPermission() }
                    .show()
            }
        }
    }

    private fun requestSmsPermission() {
        if (checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED) {
            setSmsReceiverEnabled(true)
            message = "SMS detection is on. Matching alerts will appear here for review."
            render()
        } else {
            requestPermissions(arrayOf(Manifest.permission.RECEIVE_SMS), REQUEST_RECEIVE_SMS)
        }
    }

    @Deprecated("Permission result is handled for the minimum supported Android API.")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != REQUEST_RECEIVE_SMS) return
        if (grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
            setSmsReceiverEnabled(true)
            message = "SMS detection is on. Matching alerts will appear here for review."
        } else {
            setSmsReceiverEnabled(false)
            message = "SMS permission was not granted; detection remains off."
        }
        render()
    }

    private fun pendingTransactions(userId: String?) {
        if (userId.isNullOrBlank()) {
            text("SMS suggestions", 17f, Color.rgb(47, 64, 91), true)
            text("Sign in to capture and review payment SMS alerts.", 12f, Color.rgb(111, 124, 146))
            return
        }
        val items = try {
            PendingTransactionStore.getAll(this, userId)
        } catch (_: Exception) {
            message = "Error: locally encrypted suggestions could not be opened on this device."
            emptyList()
        }
        text("Needs your review", 18f, Color.rgb(47, 64, 91), true)
        text(
            if (items.isEmpty()) "No detected transactions waiting for review."
            else "${items.size} suggestion${if (items.size == 1) "" else "s"} stored on this device.",
            12f,
            Color.rgb(111, 124, 146)
        )
        if (items.isEmpty()) return

        items.forEach { item ->
            addSpace(9)
            panel {
                textLine("Detected payment", 15f, Color.rgb(47, 64, 91), true)
                textLine("SMS sender: ${item.sourceApplication.ifBlank { "Unknown" }}", 11f, Color.rgb(132, 143, 162))
                val amount = input("Amount in rupees", BigDecimal.valueOf(item.amountPaise, 2).toPlainString(), InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL)
                val typeOptions = listOf("expense", "income", "refund", "transfer")
                textLine("Transaction type", 11f, Color.rgb(105, 118, 139))
                val type = spinner(typeOptions, typeOptions.indexOf(item.type).coerceAtLeast(0))
                val methods = listOf(
                    "other" to "Other / not recognized",
                    "upi" to "UPI",
                    "debit_card" to "Debit card",
                    "credit_card" to "Credit card",
                    "bank_transfer" to "Bank transfer",
                    "cash" to "Cash"
                )
                val paymentMethod = spinner(methods.map { it.second }, methods.indexOfFirst { it.first == item.paymentMethod }.coerceAtLeast(0))
                val category = input("Category", item.category, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES)
                val merchant = input("Merchant (check before saving)", item.merchant, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES)
                val date = input("Transaction date (YYYY-MM-DD)", item.transactionDate.take(10), InputType.TYPE_CLASS_TEXT)
                addView(amount)
                addView(type)
                textLine("Payment method", 11f, Color.rgb(105, 118, 139))
                addView(paymentMethod)
                addView(category)
                addView(merchant)
                addView(date)
                addView(actionButton("Confirm and save on this phone") {
                    val token = SessionStore.getToken(this@MainActivity)
                    val userId = SessionStore.getUserId(this@MainActivity)
                    if (token.isNullOrBlank() || userId.isNullOrBlank()) {
                        message = "Error: log in before saving transactions."
                        render()
                        return@actionButton
                    }
                    val amountPaise = amountToPaise(amount.text.toString())
                    val selectedDate = date.text.toString().trim()
                    val selectedType = type.selectedItem.toString()
                    val selectedMethod = methods[paymentMethod.selectedItemPosition].first
                    val selectedCategory = category.text.toString().trim()
                    val selectedMerchant = merchant.text.toString().trim()
                    if (amountPaise == null || amountPaise <= 0 || selectedCategory.isBlank() || !validDate(selectedDate)) {
                        message = "Error: check the amount, category, and date."
                        render()
                        return@actionButton
                    }
                    val parsedDate = LocalDate.parse(selectedDate)
                    message = "Saving transaction on this phone…"
                    render()
                    runOnWorker {
                        try {
                            val localId = localDatabase.insertTransaction(
                                userId, amountPaise, selectedType, selectedCategory,
                                selectedMerchant, selectedMethod, selectedDate, "sms",
                                item.sourceApplication, item.fingerprint
                            )
                            if (localId < 0) {
                                runOnUiThread {
                                    message = "Error: this SMS alert is already saved on this phone."
                                    render()
                                }
                                return@runOnWorker
                            }
                            PendingTransactionStore.remove(this@MainActivity, userId, item.fingerprint)
                            runOnUiThread {
                                message = "Transaction saved locally. Syncing monthly total only…"
                                render()
                            }
                            syncMonth(userId, token, parsedDate.year, parsedDate.monthValue) { total, error ->
                                message = if (error == null) "Saved on this phone; synced monthly expense total: ${money(total ?: 0L)}."
                                else "Saved on this phone; cloud monthly total sync failed: $error"
                                render()
                            }
                        } catch (error: Exception) {
                            showError(error)
                        }
                    }
                })
                addView(actionButton("Discard suggestion") {
                    PendingTransactionStore.remove(this@MainActivity, userId, item.fingerprint)
                    message = "Suggestion discarded from this phone."
                    render()
                })
            }
        }
    }

    private fun spinner(values: List<String>, selected: Int = 0): Spinner =
        Spinner(this).apply {
            adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, values)
            setSelection(selected.coerceIn(0, values.lastIndex))
        }

    private fun isSmsReceiverEnabled(): Boolean {
        val state = packageManager.getComponentEnabledSetting(ComponentName(this, SmsReceiver::class.java))
        return state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
            && checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
    }

    private fun setSmsReceiverEnabled(enabled: Boolean) {
        packageManager.setComponentEnabledSetting(
            ComponentName(this, SmsReceiver::class.java),
            if (enabled) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
            else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP
        )
    }

    private fun amountToPaise(value: String): Long? = try {
        BigDecimal(value.trim()).movePointRight(2).setScale(0, RoundingMode.HALF_UP).longValueExact()
    } catch (_: Exception) {
        null
    }

    private fun validDate(value: String): Boolean = try {
        LocalDate.parse(value)
        true
    } catch (_: Exception) {
        false
    }

    private fun money(paise: Long): String =
        "₹" + BigDecimal.valueOf(paise, 2).setScale(2, RoundingMode.HALF_UP).toPlainString()

    private fun showError(error: Exception) {
        runOnUiThread {
            message = when (error) {
                is ApiException -> if (error.status == 409) "Error: duplicate monthly sync request."
                else "Error: ${error.message}"
                else -> "Error: ${error.message ?: "Unable to complete operation."}"
            }
            render()
        }
    }

    private fun runOnWorker(block: () -> Unit) {
        Thread(block, "spendsense-worker").start()
    }

    private fun panel(contentBuilder: LinearLayout.() -> Unit) {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(15), dp(14), dp(15), dp(14))
            setBackgroundColor(Color.WHITE)
            contentBuilder()
        }
        val params = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        )
        params.bottomMargin = dp(8)
        content.addView(box, params)
    }

    private fun LinearLayout.textLine(value: String, size: Float, color: Int, bold: Boolean = false) {
        addView(TextView(this@MainActivity).apply {
            text = value
            textSize = size
            setTextColor(color)
            if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
            setPadding(0, dp(4), 0, dp(4))
        })
    }

    private fun LinearLayout.space(height: Int) {
        addView(View(this@MainActivity), LinearLayout.LayoutParams(1, dp(height)))
    }

    private fun text(value: String, size: Float, color: Int, bold: Boolean = false) {
        content.addView(TextView(this).apply {
            text = value
            textSize = size
            setTextColor(color)
            if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
            setPadding(0, dp(4), 0, dp(4))
        })
    }

    private fun input(label: String, value: String, inputType: Int): EditText =
        EditText(this).apply {
            hint = label
            setText(value)
            this.inputType = inputType
            textSize = 14f
            setSingleLine(true)
            setPadding(dp(11), dp(8), dp(11), dp(8))
            val params = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            params.topMargin = dp(6)
            params.bottomMargin = dp(4)
            layoutParams = params
        }

    private fun addButton(label: String, action: () -> Unit) {
        content.addView(actionButton(label, action))
    }

    private fun actionButton(label: String, action: () -> Unit): Button =
        Button(this).apply {
            text = label
            textSize = 12f
            setOnClickListener { action() }
            val params = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            params.topMargin = dp(4)
            params.bottomMargin = dp(2)
            layoutParams = params
        }

    private fun addSpace(height: Int) {
        content.addView(View(this), LinearLayout.LayoutParams(1, dp(height)))
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    companion object {
        private const val REQUEST_RECEIVE_SMS = 61
    }
}
