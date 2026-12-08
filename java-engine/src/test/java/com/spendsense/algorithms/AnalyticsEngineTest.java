package com.spendsense.algorithms;

import com.spendsense.analysis.TransactionData;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AnalyticsEngineTest {
  private final AnalyticsEngine engine = new AnalyticsEngine();

  @Test
  void categoryTotalsHandleRefundAndEmpty() {
    assertTrue(engine.categoryTotals(List.of()).isEmpty());
    List<TransactionData> tx = List.of(
      new TransactionData(5000, "expense", "Food", "upi", "2026-11-10"),
      new TransactionData(1000, "refund", "Food", "upi", "2026-11-11")
    );
    assertEquals(4000, engine.categoryTotals(tx).get("Food"));
  }

  @Test
  void duplicateDatesAndMonthRanking() {
    List<TransactionData> tx = List.of(
      new TransactionData(100, "expense", "Food", "cash", "2026-01-01"),
      new TransactionData(200, "expense", "Food", "cash", "2026-01-01"),
      new TransactionData(50, "refund", "Food", "cash", "2026-01-01"),
      new TransactionData(700, "expense", "Travel", "upi", "2026-06-01")
    );
    assertEquals(700, (long) engine.rankMonths(tx, 2026).get(0).get("expense"));
  }

  @Test
  void prefixAndSlidingWindowAreSafeAtEdges() {
    assertEquals(0, engine.prefixSpending(List.of(), LocalDate.now(), LocalDate.now()));
    assertEquals(0, engine.slidingWindow(List.of(), 7, 2026, 11).get("expense"));
  }
}
