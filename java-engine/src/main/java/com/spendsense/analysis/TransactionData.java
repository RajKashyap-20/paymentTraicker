package com.spendsense.analysis;

public record TransactionData(
  long amount,
  String type,
  String category,
  String paymentMethod,
  String transactionDate
) {}
