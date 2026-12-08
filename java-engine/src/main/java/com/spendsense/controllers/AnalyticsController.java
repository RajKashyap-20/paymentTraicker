package com.spendsense.controllers;

import com.spendsense.analysis.AnalyticsRequest;
import com.spendsense.algorithms.AnalyticsEngine;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/analytics")
public class AnalyticsController {
  private final AnalyticsEngine engine = new AnalyticsEngine();

  @PostMapping("/analyze")
  public ResponseEntity<Map<String, Object>> analyze(@RequestBody AnalyticsRequest request) {
    if (request == null || request.transactions() == null) {
      return ResponseEntity.badRequest().body(Map.of("message", "transactions are required"));
    }
    Map<String, Object> response = new LinkedHashMap<>();
    response.put("categoryTotals", engine.categoryTotals(request.transactions()));
    response.put("paymentTotals", engine.paymentTotals(request.transactions()));
    response.put("monthRanking", engine.rankMonths(request.transactions(), request.year()));
    response.put("recent7Days", engine.slidingWindow(request.transactions(), 7, request.year(), request.month()));
    response.put("recent30Days", engine.slidingWindow(request.transactions(), 30, request.year(), request.month()));
    response.put("largestTransactions", engine.largestTransactions(request.transactions(), 5));
    response.put("forecast", engine.forecast(request.transactions(), request.year(), request.month()));

    Map<String, Long> categories = engine.categoryTotals(request.transactions());
    String largestCategory = categories.entrySet().stream().max(Map.Entry.comparingByValue()).map(Map.Entry::getKey).orElse(null);
    response.put("largestCategory", largestCategory);
    response.put("highestSpendingMonth", engine.rankMonths(request.transactions(), request.year()).stream().findFirst().orElse(Map.of()));

    try {
      LocalDate selectedStart = LocalDate.parse(request.selectedStart().substring(0, 10));
      LocalDate selectedEnd = LocalDate.parse(request.selectedEnd().substring(0, 10));
      // selectedEnd is exclusive in Node payload; prefix sums use an inclusive selected end.
      response.put("selectedRangeSpending", engine.prefixSpending(request.transactions(), selectedStart, selectedEnd.minusDays(1)));
    } catch (Exception exception) {
      response.put("selectedRangeSpending", 0);
    }
    return ResponseEntity.ok(response);
  }
}
