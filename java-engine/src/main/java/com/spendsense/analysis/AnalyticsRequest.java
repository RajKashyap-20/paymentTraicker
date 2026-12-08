package com.spendsense.analysis;

import java.util.List;

public record AnalyticsRequest(
  int year,
  int month,
  String selectedStart,
  String selectedEnd,
  List<TransactionData> transactions
) {}
