package com.spendsense.algorithms;

import com.spendsense.analysis.TransactionData;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.*;

public class AnalyticsEngine {
  public Map<String, Long> categoryTotals(List<TransactionData> transactions) {
    Map<String, Long> totals = new HashMap<>();
    if (transactions == null) return totals;
    for (TransactionData tx : transactions) {
      if (tx == null || tx.amount() < 0 || tx.type() == null) continue;
      if ("expense".equals(tx.type()) || "refund".equals(tx.type())) {
        long signed = "refund".equals(tx.type()) ? -tx.amount() : tx.amount();
        totals.merge(tx.category() == null ? "Other" : tx.category(), signed, Long::sum);
      }
    }
    totals.entrySet().removeIf(entry -> entry.getValue() <= 0);
    return totals;
  }

  public Map<String, Long> paymentTotals(List<TransactionData> transactions) {
    Map<String, Long> totals = new HashMap<>();
    if (transactions == null) return totals;
    for (TransactionData tx : transactions) {
      if (tx != null && "expense".equals(tx.type())) totals.merge(
        tx.paymentMethod() == null ? "other" : tx.paymentMethod(), tx.amount(), Long::sum);
    }
    return totals;
  }

  public List<Map<String, Object>> rankMonths(List<TransactionData> transactions, int year) {
    Map<YearMonth, Long> totals = new TreeMap<>();
    if (transactions != null) {
      for (TransactionData tx : transactions) {
        if (tx == null || tx.transactionDate() == null) continue;
        LocalDate date = parseDate(tx.transactionDate());
        if (date == null || date.getYear() != year) continue;
        if ("expense".equals(tx.type()) || "refund".equals(tx.type())) {
          long signed = "refund".equals(tx.type()) ? -tx.amount() : tx.amount();
          totals.merge(YearMonth.from(date), signed, Long::sum);
        }
      }
    }
    List<Map<String, Object>> ranks = new ArrayList<>();
    for (int month = 1; month <= 12; month++) {
      long value = Math.max(0, totals.getOrDefault(YearMonth.of(year, month), 0L));
      Map<String, Object> item = new LinkedHashMap<>();
      item.put("month", month);
      item.put("expense", value);
      ranks.add(item);
    }
    ranks.sort((a, b) -> Long.compare((long) b.get("expense"), (long) a.get("expense")));
    return ranks;
  }

  public Map<String, Object> slidingWindow(List<TransactionData> transactions, int days, int year, int month) {
    LocalDate end = YearMonth.of(year, month).atEndOfMonth();
    LocalDate start = end.minusDays(days - 1L);
    long total = 0;
    for (TransactionData tx : safe(transactions)) {
      LocalDate date = parseDate(tx.transactionDate());
      if (date != null && !date.isBefore(start) && !date.isAfter(end)
          && ("expense".equals(tx.type()) || "refund".equals(tx.type()))) {
        total += "refund".equals(tx.type()) ? -tx.amount() : tx.amount();
      }
    }
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("days", days);
    result.put("start", start.toString());
    result.put("end", end.toString());
    result.put("expense", Math.max(0, total));
    return result;
  }

  public List<TransactionData> largestTransactions(List<TransactionData> transactions, int limit) {
    PriorityQueue<TransactionData> queue = new PriorityQueue<>(
      Math.max(1, limit), Comparator.comparingLong(TransactionData::amount));
    for (TransactionData tx : safe(transactions)) {
      if ("expense".equals(tx.type())) {
        queue.offer(tx);
        if (queue.size() > Math.max(1, limit)) queue.poll();
      }
    }
    List<TransactionData> result = new ArrayList<>(queue);
    result.sort(Comparator.comparingLong(TransactionData::amount).reversed());
    return result;
  }

  public long prefixSpending(List<TransactionData> transactions, LocalDate start, LocalDate end) {
    TreeMap<LocalDate, Long> byDate = new TreeMap<>();
    for (TransactionData tx : safe(transactions)) {
      LocalDate date = parseDate(tx.transactionDate());
      if (date == null) continue;
      long signed = "expense".equals(tx.type()) ? tx.amount() : ("refund".equals(tx.type()) ? -tx.amount() : 0);
      byDate.merge(date, signed, Long::sum);
    }
    long total = 0;
    for (Map.Entry<LocalDate, Long> entry : byDate.entrySet()) {
      if (!entry.getKey().isBefore(start) && !entry.getKey().isAfter(end)) total += entry.getValue();
    }
    return Math.max(0, total);
  }

  public Map<String, Object> forecast(List<TransactionData> transactions, int year, int month) {
    YearMonth selected = YearMonth.of(year, month);
    LocalDate end = selected.atEndOfMonth();
    LocalDate start = selected.atDay(1);
    LocalDate today;
    LocalDate now = LocalDate.now();
    if (selected.isBefore(YearMonth.from(now))) today = end;
    else if (selected.isAfter(YearMonth.from(now))) today = start.minusDays(1);
    else today = now;
    long spent = prefixSpending(transactions, start, today);
    int elapsed = (int) ChronoUnit.DAYS.between(start, today) + 1;
    int remainingDays = (int) ChronoUnit.DAYS.between(today, end);
    long estimate = elapsed == 0 ? 0 : Math.round((double) spent * end.getDayOfMonth() / elapsed);
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("elapsedDays", elapsed);
    result.put("remainingDays", remainingDays);
    result.put("monthSpent", spent);
    result.put("estimate", estimate);
    result.put("explanation", "Estimate based on current spending pace; it is not a guaranteed month-end total.");
    return result;
  }

  private LocalDate parseDate(String value) {
    try { return LocalDate.parse(value.substring(0, 10)); } catch (Exception ignored) { return null; }
  }

  private List<TransactionData> safe(List<TransactionData> transactions) {
    return transactions == null ? List.of() : transactions;
  }
}
