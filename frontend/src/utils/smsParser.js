const amountPattern = /(?:₹|Rs\.?|INR)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;
const transactionPattern = /\b(debited|credited|paid|received|spent|purchase|refund|reversed|withdrawn|cashback|transferred)\b/i;

function parseDate(text) {
  const found = text.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b/);
  if (!found) return new Date().toISOString().slice(0, 10);
  if (/^\d{4}-/.test(found[1])) return found[1];
  const [day, month, rawYear] = found[1].split(/[-/]/).map(Number);
  const year = rawYear < 100 ? 2000 + rawYear : rawYear;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return "";
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseTransactionMessage(message) {
  const text = String(message || "");
  const lower = text.toLowerCase();
  const amountMatch = text.match(amountPattern);
  const amount = amountMatch ? Math.round(Number(amountMatch[1].replace(/,/g, "")) * 100) : null;
  const transactionMatch = text.match(transactionPattern);
  const type = /\b(?:refund|reversed|cashback)\b/i.test(lower) ? "refund"
    : /\btransferred\b/i.test(lower) ? "transfer"
      : /\b(?:credited|received|salary)\b/i.test(lower) ? "income" : "expense";
  const merchantMatch = text.match(/\b(?:to|at|merchant)\s+([^,.;\n]+)/i);
  const merchant = merchantMatch?.[1]?.split(/\b(?:on|via|upi|ref|txn|transaction|available|balance|bal|a\/c|ac)\b/i)[0]?.trim() || "";
  const method = /\bcredit card\b/i.test(lower) ? "credit_card"
    : /\bdebit card\b/i.test(lower) ? "debit_card"
      : /\b(?:upi|vpa)\b/i.test(lower) ? "upi"
        : /\b(?:neft|imps|rtgs|bank transfer)\b/i.test(lower) ? "bank_transfer" : "other";
  const categoryText = `${merchant} ${text}`.toLowerCase();
  const category = ["swiggy", "zomato", "restaurant", "cafe", "food"].some((value) => categoryText.includes(value)) ? "Food"
    : ["uber", "ola", "metro", "railway", "fuel", "petrol"].some((value) => categoryText.includes(value)) ? "Travel"
      : ["amazon", "flipkart", "shop", "store"].some((value) => categoryText.includes(value)) ? "Shopping"
        : ["electricity", "water bill", "recharge", "broadband"].some((value) => categoryText.includes(value)) ? "Bills" : "Other";
  const transactionDate = parseDate(text);
  return {
    amount,
    type,
    merchant,
    category,
    paymentMethod: method,
    transactionDate,
    uncertain: !amount || !transactionMatch || !merchant || !transactionDate
  };
}
