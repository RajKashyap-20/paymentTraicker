import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { saveTransaction, syncMonthlyExpense } from "../services/localDatabase";
import { parseTransactionMessage } from "../utils/smsParser";
import { rupees } from "../utils/money";

const categories = ["Food", "Travel", "Shopping", "Education", "Rent", "Bills", "Healthcare", "Entertainment", "Savings", "Salary", "Pocket Money", "Freelance Income", "Refund", "Other"];
const paymentMethods = [
  ["cash", "Cash"], ["upi", "UPI"], ["debit_card", "Debit card"],
  ["credit_card", "Credit card"], ["bank_transfer", "Bank transfer"], ["other", "Other"]
];

export default function Import() {
  const { user } = useAuth();
  const [message, setMessage] = useState("");
  const [parsed, setParsed] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const parse = (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const result = parseTransactionMessage(message);
    if (!result.amount && !result.transactionDate) {
      setError("Could not find transaction details. You can still add it from the Transactions page.");
      return;
    }
    setParsed(result);
  };

  const save = async () => {
    setError("");
    setNotice("");
    try {
      const saved = await saveTransaction(user.id, {
        amount: Number(parsed.amount),
        type: parsed.type,
        category: parsed.category,
        merchant: parsed.merchant,
        description: parsed.merchant ? `Imported: ${parsed.merchant}` : "Imported transaction",
        paymentMethod: parsed.paymentMethod,
        transactionDate: parsed.transactionDate,
        source: "import"
      });
      const [year, month] = parsed.transactionDate.split("-").map(Number);
      try {
        await syncMonthlyExpense(user.id, month, year);
        setNotice("Transaction saved locally; only this month's expense total was synced.");
      } catch {
        setNotice("Transaction saved locally. Monthly total is not synced yet; retry from the dashboard.");
      }
      setParsed(null);
      setMessage("");
      return saved;
    } catch (err) {
      setError(err.message || "Unable to save this transaction locally.");
    }
  };

  return (
    <div className="page-stack">
      <header className="page-header"><div><p className="eyebrow">Transaction capture</p><h1>Import transactions</h1><p className="header-caption">Message text is parsed in your browser and never sent to the server.</p></div></header>
      <div className="panel import-panel">
        <h2>Android transaction detection</h2>
        <p>Install the SpendSense Android companion to detect supported new bank/payment SMS alerts. It requires your permission and asks you to review each suggestion before saving. It does not read your inbox or open payment apps. Setup and release-download instructions are in the project README.</p>
        <h2>Paste a message on the web</h2>
        <p>Paste a bank or UPI alert. The message and parsed transaction details stay in this browser.</p>
        <form onSubmit={parse}>
          <textarea required rows="5" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Example: Rs. 450 debited at Cafe on 08-12-2026" />
          <button className="primary">Parse on this browser</button>
        </form>
        {error && <div className="error state" role="alert">{error}</div>}
        {notice && <div className="success state" role="status">{notice}</div>}
        {parsed && <div className="parse-result">
          <h2>Review before saving</h2>
          {parsed.uncertain && <div className="alert">Some fields are uncertain. Verify every detail before saving.</div>}
          <label>Amount (₹)<input type="number" min="0.01" step="0.01" value={parsed.amount ? parsed.amount / 100 : ""} onChange={(event) => setParsed({ ...parsed, amount: Math.round(Number(event.target.value) * 100) })} /></label>
          <label>Type<select value={parsed.type} onChange={(event) => setParsed({ ...parsed, type: event.target.value })}><option value="expense">Expense</option><option value="income">Income</option><option value="refund">Refund</option><option value="transfer">Transfer</option></select></label>
          <label>Category<select value={parsed.category} onChange={(event) => setParsed({ ...parsed, category: event.target.value })}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
          <label>Payment method<select value={parsed.paymentMethod} onChange={(event) => setParsed({ ...parsed, paymentMethod: event.target.value })}>{paymentMethods.map(([value, name]) => <option value={value} key={value}>{name}</option>)}</select></label>
          <label>Merchant<input value={parsed.merchant} onChange={(event) => setParsed({ ...parsed, merchant: event.target.value })} /></label>
          <label>Date<input type="date" value={parsed.transactionDate} onChange={(event) => setParsed({ ...parsed, transactionDate: event.target.value })} /></label>
          <p>Parsed amount: {rupees(parsed.amount)}</p>
          <button className="primary" type="button" disabled={!parsed.amount || !parsed.transactionDate} onClick={save}>Confirm and save locally</button>
        </div>}
      </div>
    </div>
  );
}
