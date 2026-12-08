export function summarizeTransactions(transactions) {
  let income = 0;
  let expense = 0;
  const categories = {};
  const payments = {};
  for (const tx of transactions) {
    const amount = tx.amount;
    if (tx.type === "income") income += amount;
    if (tx.type === "expense") expense += amount;
    if (tx.type === "refund") expense -= amount;
    if (tx.type === "expense" || tx.type === "refund") {
      const category = tx.category || "Other";
      const signed = tx.type === "refund" ? -amount : amount;
      categories[category] = (categories[category] || 0) + signed;
      const method = tx.paymentMethod || "other";
      payments[method] = (payments[method] || 0) + signed;
    }
  }
  Object.keys(categories).forEach((key) => { if (categories[key] < 0) categories[key] = 0; });
  Object.keys(payments).forEach((key) => { if (payments[key] < 0) payments[key] = 0; });
  return { income, expense: Math.max(0, expense), balance: income - Math.max(0, expense), categories, payments };
}
