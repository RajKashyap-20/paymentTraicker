package com.spendsense.mobile

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

object ApiClient {
    fun checkHealth(baseUrl: String) {
        val response = request(baseUrl, "/health", "GET")
        if (response.optString("status") != "ok") {
            throw IllegalStateException("The server responded, but it is not a healthy SpendSense API.")
        }
    }

    fun login(baseUrl: String, email: String, password: String): AuthSession {
        val response = request(
            baseUrl = baseUrl,
            path = "/auth/login",
            method = "POST",
            body = JSONObject().put("email", email).put("password", password)
        )
        val user = response.getJSONObject("user")
        return AuthSession(response.getString("token"), user.getString("id"), user.optString("name", email))
    }

    fun syncMonthlyExpense(baseUrl: String, token: String, clientId: String, year: Int, month: Int, expensePaise: Long): Long {
        val body = JSONObject()
            .put("clientId", clientId)
            .put("year", year)
            .put("month", month)
            .put("expensePaise", expensePaise)
        return request(baseUrl, "/summaries/monthly-expense", "POST", body, token).getLong("expensePaise")
    }

    fun register(baseUrl: String, name: String, email: String, password: String): AuthSession {
        val response = request(
            baseUrl = baseUrl,
            path = "/auth/register",
            method = "POST",
            body = JSONObject().put("name", name).put("email", email).put("password", password)
        )
        val user = response.getJSONObject("user")
        return AuthSession(response.getString("token"), user.getString("id"), user.optString("name", name))
    }

    private fun request(
        baseUrl: String,
        path: String,
        method: String,
        body: JSONObject? = null,
        token: String? = null
    ): JSONObject {
        val normalizedBase = baseUrl.trim().trimEnd('/')
        if (!normalizedBase.startsWith("https://")
            && !(BuildConfig.DEBUG && normalizedBase.startsWith("http://"))) {
            throw IllegalArgumentException("Use HTTPS for the server URL. HTTP is allowed only in debug builds.")
        }
        val connection = URL("$normalizedBase$path").openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = 12_000
            connection.readTimeout = 12_000
            connection.setRequestProperty("Accept", "application/json")
            if (body != null) connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            if (token != null) connection.setRequestProperty("Authorization", "Bearer $token")
            if (body != null) {
                connection.doOutput = true
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (status !in 200..299) {
                val message = try { JSONObject(text).optString("message", "Request failed ($status)") }
                catch (_: Exception) { "Request failed ($status)" }
                throw ApiException(status, message)
            }
            return if (text.isBlank()) JSONObject() else JSONObject(text)
        } finally {
            connection.disconnect()
        }
    }
}

data class AuthSession(val token: String, val userId: String, val name: String)

class ApiException(val status: Int, message: String) : Exception(message)
