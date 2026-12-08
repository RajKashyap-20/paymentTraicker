import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { deleteTransaction, getTransactions, saveTransaction, syncMonthlyExpense } from "../services/localDatabase";
import { rupees, toPaise } from "../utils/money";

const categories = ["Food", "Travel", "Shopping", "Education", "Rent", "Bills", "Healthcare", "Entertainment", "Savings", "Salary", "Pocket Money", "Freelance Income", "Refund", "Other"];
const paymentMethods = [
  ["cash", "Cash"], ["upi", "UPI"], ["debit_card", "Debit card"],
  ["credit_card", "Credit card"], ["bank_transfer", "Bank transfer"], ["other", "Other"]
];
const freshForm = () => ({
  amount: "", type: "expense", category: "Food", description: "", merchant: "",
  paymentMethod: "upi", transactionDate: new Date().toISOString().slice(0, 10)
});

function monthFor(date) {
  const [year, month] = String(date).slice(0, 10).split("-").map(Number);
  return { month, year };
}

export default function Transactions() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(freshForm);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await getTransactions(user.id));
    } catch (err) {
      setError(err.message || "Unable to load transactions from this browser.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, [user.id]);

  const visibleItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter((tx) => {
      const matchesSearch = !term || [tx.description, tx.merchant, tx.category, tx.sourceApplication]
        .some((value) => value?.toLowerCase().includes(term));
      return matchesSearch
        && (!typeFilter || tx.type === typeFilter)
        && (!categoryFilter || tx.category === categoryFilter)
        && (!methodFilter || tx.paymentMethod === methodFilter);
    });
  }, [items, search, typeFilter, categoryFilter, methodFilter]);

  const syncMonths = async (dates) => {
    const months = new Map(dates.filter(Boolean).map((date) => {
      const value = monthFor(date);
      return [`${value.year}-${value.month}`, value];
    }));
    try {
      await Promise.all([...months.values()].map(({ month, year }) => syncMonthlyExpense(user.id, month, year)));
      return true;
    } catch (err) {
      setNotice(`Saved on this browser, but the monthly total could not sync: ${err.response?.data?.message || err.message}`);
      return false;
    }
  };

  const resetForm = () => { setEditing(null); setForm(freshForm()); };
  const save = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const oldDate = items.find((tx) => tx.id === editing)?.transactionDate;
      const payload = {
        ...(editing ? { id: editing } : {}),
        amount: toPaise(form.amount),
        type: form.type,
        category: form.category,
        description: form.description,
        merchant: form.merchant,
        paymentMethod: form.paymentMethod,
        transactionDate: form.transactionDate,
        source: "manual"
      };
      await saveTransaction(user.id, payload);
      resetForm();
      await load();
      const synced = await syncMonths([oldDate, form.transactionDate]);
      if (synced) setNotice(editing ? "Updated locally and synced the monthly expense total." : "Added locally and synced the monthly expense total.");
    } catch (err) {
      setError(err.message || "Unable to save this transaction.");
    } finally {
      setSaving(false);
    }
  };

  const edit = (tx) => {
    setEditing(tx.id);
    setNotice("");
    setForm({
      amount: (tx.amount / 100).toString(),
      type: tx.type,
      category: tx.category,
      description: tx.description || "",
      merchant: tx.merchant || "",
      paymentMethod: tx.paymentMethod,
      transactionDate: String(tx.transactionDate).slice(0, 10)
    });
    document.getElementById("transaction-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const remove = async (tx) => {
    if (!window.confirm(`Delete "${tx.description || tx.merchant || tx.category}" from this browser? This cannot be undone.`)) return;
    setError("");
    setNotice("");
    try {
      await deleteTransaction(user.id, tx.id);
      await load();
      const synced = await syncMonths([tx.transactionDate]);
      if (synced) setNotice("Deleted locally and synced the monthly expense total.");
      if (editing === tx.id) resetForm();
    } catch (err) {
      setError(err.message || "Unable to delete this transaction.");
    }
  };

  return (
    <div className="page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Keep your records up to date</p><h1>Transactions</h1><p className="header-caption">Records stay in this browser; only monthly expense totals sync to your account.</p></div>
        <div className="transaction-count">{items.length} {items.length === 1 ? "record" : "records"}</div>
      </header>

      {error && <div className="error state" role="alert">{error}</div>}
      {notice && <div className="success state" role="status">{notice}</div>}

      <form id="transaction-form" className="panel transaction-form" onSubmit={save}>
        <div className="panel-heading form-heading"><div><h2>{editing ? "Edit transaction" : "Add a transaction"}</h2><p>Amounts are entered in rupees and saved locally.</p></div></div>
        <div className="form-grid">
          <label>Amount (₹)<input required type="number" min="0.01" step="0.01" placeholder="0.00" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label>
          <label>Type<select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option value="expense">Expense</option><option value="income">Income</option><option value="refund">Refund</option><option value="transfer">Transfer</option></select></label>
          <label>Category<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Payment method<select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>{paymentMethods.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
          <label>Date<input required type="date" value={form.transactionDate} onChange={(e) => setForm({ ...form, transactionDate: e.target.value })} /></label>
          <label>Merchant<input maxLength="100" placeholder="Where was it?" value={form.merchant} onChange={(e) => setForm({ ...form, merchant: e.target.value })} /></label>
          <label className="wide">Description <span className="optional-label">Optional</span><input maxLength="200" placeholder="Add a note" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        </div>
        <div className="form-actions"><button className="primary" type="submit" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Add transaction"}</button>{editing && <button className="secondary-button" type="button" onClick={resetForm}>Cancel edit</button>}</div>
      </form>

      <section className="panel records-panel">
        <div className="panel-heading records-heading"><div><h2>All transactions</h2><p>Search and filter locally stored records.</p></div></div>
        <div className="filter-toolbar">
          <label className="search-field"><span className="sr-only">Search transactions</span><input type="search" placeholder="Search merchant, note or category" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          <label><span className="sr-only">Filter by type</span><select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}><option value="">All types</option><option value="expense">Expenses</option><option value="income">Income</option><option value="refund">Refunds</option><option value="transfer">Transfers</option></select></label>
          <label><span className="sr-only">Filter by category</span><select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}><option value="">All categories</option>{categories.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label><span className="sr-only">Filter by payment method</span><select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)}><option value="">All methods</option>{paymentMethods.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        </div>
        {loading ? <div className="empty compact-empty" role="status">Loading local transactions…</div> : visibleItems.length ? (
          <div className="table-panel"><table><thead><tr><th>Date</th><th>Transaction</th><th>Category</th><th>Method</th><th>Amount</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{visibleItems.map((tx) => {
              const isIncome = tx.type === "income";
              const amountPrefix = isIncome ? "+" : tx.type === "transfer" ? "" : "−";
              return <tr key={tx.id}>
                <td>{new Date(tx.transactionDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
                <td><span className="table-title">{tx.description || tx.merchant || tx.category}</span>{(tx.merchant || tx.sourceApplication) && <span className="table-subtitle">{tx.merchant || `SMS from ${tx.sourceApplication}`}</span>}</td>
                <td><span className="category-pill">{tx.category}</span></td>
                <td>{paymentMethods.find(([value]) => value === tx.paymentMethod)?.[1] || tx.paymentMethod}</td>
                <td className={isIncome ? "positive amount-cell" : "amount-cell"}>{amountPrefix}{rupees(tx.amount)}</td>
                <td className="table-actions"><button className="table-action" type="button" onClick={() => edit(tx)}>Edit</button><button className="table-action danger" type="button" onClick={() => remove(tx)}>Delete</button></td>
              </tr>;
            })}</tbody>
          </table></div>
        ) : <div className="empty compact-empty">{items.length ? "No transactions match these filters." : "No transactions yet. Add one above to get started."}</div>}
        {!loading && visibleItems.length > 0 && <p className="results-caption">Showing {visibleItems.length} local records</p>}
      </section>
    </div>
  );
}
