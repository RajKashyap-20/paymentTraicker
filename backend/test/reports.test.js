import test from "node:test";
import assert from "node:assert/strict";
import { summarizeTransactions } from "../src/utils/reports.js";
import { parseMonthlyExpenseInput } from "../src/utils/monthlyExpenseInput.js";

test("separates income and expense and subtracts refunds", () => {
  const result = summarizeTransactions([
    { amount: 10000, type: "income", category: "Salary", paymentMethod: "bank_transfer" },
    { amount: 3500, type: "expense", category: "Food", paymentMethod: "upi" },
    { amount: 500, type: "refund", category: "Food", paymentMethod: "upi" },
    { amount: 2000, type: "transfer", category: "Other", paymentMethod: "bank_transfer" }
  ]);
  assert.equal(result.income, 10000);
  assert.equal(result.expense, 3000);
  assert.equal(result.balance, 7000);
  assert.equal(result.categories.Food, 3000);
});

test("handles empty and all-refund months", () => {
  assert.deepEqual(summarizeTransactions([]), { income: 0, expense: 0, balance: 0, categories: {}, payments: {} });
  const result = summarizeTransactions([{ amount: 500, type: "refund", category: "Shopping", paymentMethod: "card" }]);
  assert.equal(result.expense, 0);
});

test("accepts only aggregate fields needed for monthly sync", () => {
  assert.deepEqual(
    parseMonthlyExpenseInput({
      clientId: "android:device-1",
      month: 12,
      year: 2026,
      expensePaise: 12345,
      transactions: [{ merchant: "not stored" }]
    }),
    { clientId: "android:device-1", month: 12, year: 2026, expensePaise: 12345 }
  );
});

test("rejects invalid monthly totals and device identifiers", () => {
  for (const payload of [
    { clientId: "device", month: 13, year: 2026, expensePaise: 1 },
    { clientId: "device", month: 1, year: 2026, expensePaise: -1 },
    { clientId: "device", month: 1, year: 2026, expensePaise: 1.5 },
    { clientId: "device with spaces", month: 1, year: 2026, expensePaise: 1 }
  ]) {
    assert.throws(() => parseMonthlyExpenseInput(payload), { status: 400 });
  }
});
