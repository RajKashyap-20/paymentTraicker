export function summarizeTransactions(transactions) {
  let income = 0;
  let expense = 0;
  const categories = {};
  const payments = {};

  for (const transaction of transactions) {
    const amount = Number(transaction.amount) || 0;
    if (transaction.type === "income") income += amount;
    if (transaction.type === "expense") expense += amount;
    if (transaction.type === "refund") expense -= amount;

    if (transaction.type === "expense" || transaction.type === "refund") {
      const signedAmount = transaction.type === "refund" ? -amount : amount;
      categories[transaction.category] = (categories[transaction.category] || 0) + signedAmount;
      payments[transaction.paymentMethod] = (payments[transaction.paymentMethod] || 0) + signedAmount;
    }
  }

  for (const totals of [categories, payments]) {
    Object.keys(totals).forEach((key) => { totals[key] = Math.max(0, totals[key]); });
  }
  expense = Math.max(0, expense);
  return { income, expense, balance: income - expense, categories, payments };
}

export function summarizeYear(transactions, year) {
  const months = Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    income: 0,
    expense: 0
  }));
  const grouped = Array.from({ length: 12 }, () => []);
  for (const transaction of transactions) {
    const date = String(transaction.transactionDate).slice(0, 10);
    const [transactionYear, transactionMonth] = date.split("-").map(Number);
    if (transactionYear === year && transactionMonth >= 1 && transactionMonth <= 12) {
      grouped[transactionMonth - 1].push(transaction);
    }
  }
  grouped.forEach((items, index) => {
    const summary = summarizeTransactions(items);
    months[index].income = summary.income;
    months[index].expense = summary.expense;
  });
  const highest = months.reduce((best, item) => item.expense > best.expense ? item : best, months[0]);
  const lowest = months.reduce((best, item) => item.expense < best.expense ? item : best, months[0]);
  return {
    year,
    months,
    highestSpendingMonth: highest,
    lowestSpendingMonth: lowest,
    annualExpense: months.reduce((sum, item) => sum + item.expense, 0)
  };
}
