import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis
} from "recharts";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import MonthPicker from "../components/MonthPicker";
import { getBudget, getMonthlySummary, getYearlySummary, syncMonthlyExpense } from "../services/localDatabase";
import { rupees } from "../utils/money";

const colors = ["#5775e8", "#36a88a", "#e7a84b", "#d8788a", "#8d7bd1", "#59a7be", "#a9b66b"];
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function previousMonth(month, year) {
  return month === 1 ? { month: 12, year: year - 1 } : { month: month - 1, year };
}

function Metric({ label, value, note, tone }) {
  return (
    <article className={`metric-card ${tone || ""}`}>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      {note && <span className="metric-note">{note}</span>}
    </article>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [data, setData] = useState(null);
  const [yearly, setYearly] = useState(null);
  const [cloudYearly, setCloudYearly] = useState(null);
  const [cloudPrevious, setCloudPrevious] = useState(null);
  const [previous, setPrevious] = useState(null);
  const [cloudExpense, setCloudExpense] = useState(null);
  const [budget, setBudget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [refresh, setRefresh] = useState(0);

  const load = useCallback(async (active = () => true) => {
    const prev = previousMonth(month, year);
    setLoading(true);
    setError("");
    setSyncError("");
    try {
      const [monthly, annual, prior, storedBudget] = await Promise.all([
        getMonthlySummary(user.id, month, year),
        getYearlySummary(user.id, year),
        getMonthlySummary(user.id, prev.month, prev.year),
        getBudget(user.id, month, year)
      ]);
      if (!active()) return;
      setData(monthly);
      setYearly(annual);
      setPrevious(prior);
      setBudget(storedBudget);
    } catch (err) {
      if (active()) setError(err.message || "Unable to open local data in this browser.");
      return;
    }

    const [remoteMonth, remoteYear, remotePrior] = await Promise.all([
      api.get("/summaries/monthly", { params: { month, year } }).catch((err) => {
        if (active()) setSyncError(err.response?.data?.message || "Cloud summary could not be loaded.");
        return null;
      }),
      api.get("/summaries/yearly", { params: { year } }).catch(() => null),
      api.get("/summaries/monthly", { params: prev }).catch(() => null)
    ]);
    if (!active()) return;
    setCloudExpense(remoteMonth?.data.expensePaise ?? null);
    setCloudYearly(remoteYear?.data || null);
    setCloudPrevious(remotePrior?.data.expensePaise ?? null);
    setLoading(false);
  }, [user.id, month, year]);

  useEffect(() => {
    let active = true;
    load(() => active);
    return () => { active = false; };
  }, [load, refresh]);

  const change = (newMonth, newYear) => { setMonth(newMonth); setYear(newYear); };
  const syncCurrentMonth = async () => {
    setSyncing(true);
    setSyncError("");
    try {
      const response = await syncMonthlyExpense(user.id, month, year);
      setCloudExpense(response.data.expensePaise);
      setRefresh((value) => value + 1);
    } catch (err) {
      setSyncError(err.response?.data?.message || "Monthly total could not sync. Your local records are unchanged.");
    } finally {
      setSyncing(false);
    }
  };

  if (loading) return <div className="loading-card" role="status">Loading your local spending summary…</div>;
  if (error) return <section className="message-card error state"><h2>Dashboard unavailable</h2><p>{error}</p><button className="secondary-button" onClick={() => setRefresh((value) => value + 1)}>Try again</button></section>;
  if (!data) return <div className="empty">No summary available yet.</div>;

  const categoryData = Object.entries(data.categories || {})
    .map(([name, value]) => ({ name, value }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);
  const cloudMonths = cloudYearly?.months || [];
  const monthBars = (cloudMonths.length ? cloudMonths : yearly.months).map((item) => ({
    month: monthNames[item.month - 1],
    expense: item.expensePaise ?? item.expense,
    selected: item.month === month
  }));
  const localSpent = data.expense;
  const budgetLimit = budget?.totalLimit || 0;
  const budgetUsed = budgetLimit ? Math.round(localSpent / budgetLimit * 100) : null;
  const thisMonthAllDevices = cloudExpense ?? localSpent;
  const previousAllDevices = cloudPrevious ?? previous?.expense;
  const expenseChange = previousAllDevices > 0
    ? Math.round(((thisMonthAllDevices - previousAllDevices) / previousAllDevices) * 100)
    : null;
  const highest = cloudYearly?.months?.reduce((best, item) =>
    item.expensePaise > best.expensePaise ? item : best, cloudYearly.months[0]);

  return (
    <div className="page-stack">
      <header className="page-header dashboard-header">
        <div>
          <p className="eyebrow">Your money, made clearer</p>
          <h1>Spending overview</h1>
          <p className="header-caption">Transaction details stay on this browser or phone. Only monthly expense totals sync.</p>
        </div>
        <div className="dashboard-controls"><MonthPicker month={month} year={year} onChange={change} /><button className="secondary-button" onClick={syncCurrentMonth} disabled={syncing}>{syncing ? "Syncing…" : "Sync total"}</button></div>
      </header>
      {syncError && <div className="error state" role="status">{syncError}</div>}

      <section className="metric-grid" aria-label="Monthly totals">
        <Metric label="Income on this browser" value={rupees(data.income)} note="Stored locally" tone="income-metric" />
        <Metric
          label="Expenses across synced devices"
          value={rupees(thisMonthAllDevices)}
          note={expenseChange === null ? "Cloud monthly total" : `${Math.abs(expenseChange)}% ${expenseChange > 0 ? "more" : expenseChange < 0 ? "less" : "same"} than last month`}
          tone="expense-metric"
        />
        <Metric label="Available balance on this browser" value={rupees(data.balance)} note="Local income less local expenses" tone="balance-metric" />
        <Metric label="Budget used on this browser" value={budgetUsed === null ? "Not set" : `${budgetUsed}%`} note={budgetLimit ? `${rupees(Math.max(0, budgetLimit - localSpent))} remaining` : <Link to="/budgets">Set a monthly limit →</Link>} tone="budget-metric" />
      </section>

      {budgetUsed !== null && (
        <section className="budget-strip panel" aria-label="Monthly budget progress">
          <div className="budget-strip-copy"><strong>Local budget progress</strong><span>{rupees(localSpent)} of {rupees(budgetLimit)} spent</span></div>
          <div className="progress" role="progressbar" aria-valuenow={Math.min(100, budgetUsed)} aria-valuemin="0" aria-valuemax="100">
            <div className={budgetUsed >= 90 ? "progress-warning" : ""} style={{ width: `${Math.min(100, budgetUsed)}%` }} />
          </div>
          {localSpent >= budgetLimit && <span className="budget-warning">You've reached this browser's budget limit.</span>}
        </section>
      )}

      <section className="dashboard-grid">
        <article className="panel chart-panel yearly-panel">
          <div className="panel-heading">
            <div><h2>Synced spending through the year</h2><p>Monthly expense totals across your synced devices for {year}</p></div>
            <span className="chart-legend"><i /> Expenses</span>
          </div>
          <div className="chart chart-tall">
            <ResponsiveContainer>
              <BarChart data={monthBars} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#edf0f5" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#8290a4", fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#8290a4", fontSize: 11 }} tickFormatter={(value) => value === 0 ? "₹0" : `₹${Math.round(value / 100000)}k`} width={42} />
                <Tooltip formatter={(value) => [rupees(value), "Expenses"]} cursor={{ fill: "#f5f7fb" }} />
                <Bar dataKey="expense" radius={[5, 5, 0, 0]} maxBarSize={34}>
                  {monthBars.map((item) => <Cell key={item.month} fill={item.selected ? "#536fe0" : "#cbd4f5"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="panel category-panel">
          <div className="panel-heading"><div><h2>Where it went on this browser</h2><p>Local net expenses by category</p></div></div>
          {categoryData.length ? (
            <>
              <div className="chart chart-donut">
                <ResponsiveContainer><PieChart>
                  <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={3} stroke="none">
                    {categoryData.map((item, index) => <Cell key={item.name} fill={colors[index % colors.length]} />)}
                  </Pie>
                  <Tooltip formatter={(value) => rupees(value)} />
                </PieChart></ResponsiveContainer>
                <div className="donut-center"><span>Local spend</span><strong>{rupees(localSpent)}</strong></div>
              </div>
              <div className="category-list">
                {categoryData.slice(0, 4).map((item, index) => <div className="category-item" key={item.name}><span className="category-name"><i style={{ background: colors[index % colors.length] }} />{item.name}</span><strong>{rupees(item.value)}</strong></div>)}
              </div>
            </>
          ) : <div className="empty compact-empty">No local expenses recorded this month.</div>}
        </article>

        <article className="panel year-highlight">
          <div className="panel-heading"><div><h2>Year at a glance</h2><p>Highest synced expense month in {year}</p></div></div>
          {highest?.expensePaise > 0 ? (
            <div className="highlight-stat"><span className="highlight-icon">↗</span><div><strong>{monthNames[highest.month - 1]}</strong><span>{rupees(highest.expensePaise)} spent</span></div></div>
          ) : <div className="empty compact-empty">Your synced spending highlights will appear here.</div>}
        </article>

        <article className="panel recent-panel">
          <div className="panel-heading"><div><h2>Recent local activity</h2><p>Transactions stored in this browser</p></div><Link className="text-link" to="/transactions">View all <span aria-hidden="true">→</span></Link></div>
          {data.transactions?.length ? (
            <div className="transaction-list">{data.transactions.slice(0, 5).map((tx) => {
              const isIncome = tx.type === "income";
              const isRefund = tx.type === "refund";
              return <div className="transaction-row" key={tx.id}>
                <span className={`transaction-icon ${isIncome ? "transaction-in" : isRefund ? "transaction-refund" : ""}`}>{isIncome ? "↓" : isRefund ? "↩" : "↑"}</span>
                <div className="transaction-description"><strong>{tx.description || tx.merchant || tx.category}</strong><span>{tx.category} · {new Date(tx.transactionDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span></div>
                <b className={isIncome ? "positive" : ""}>{isIncome ? "+" : "−"}{rupees(tx.amount)}</b>
              </div>;
            })}</div>
          ) : <div className="empty compact-empty">No local transactions this month. <Link to="/transactions">Add your first one</Link></div>}
        </article>
      </section>
    </div>
  );
}
