import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import MonthPicker from "../components/MonthPicker";
import { getBudget, getMonthlySummary, saveBudget, deleteBudget } from "../services/localDatabase";
import { rupees, toPaise } from "../utils/money";

export default function Budgets() {
  const { user } = useAuth();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [budget, setBudget] = useState(null);
  const [summary, setSummary] = useState(null);
  const [limit, setLimit] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    setError("");
    try {
      const [storedBudget, monthly] = await Promise.all([
        getBudget(user.id, month, year),
        getMonthlySummary(user.id, month, year)
      ]);
      setBudget(storedBudget);
      setSummary(monthly);
      setLimit(storedBudget ? String(storedBudget.totalLimit / 100) : "");
    } catch (err) {
      setError(err.message || "Unable to load local budget.");
    }
  };
  useEffect(() => { load(); }, [user.id, month, year]);

  const save = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const totalLimit = toPaise(limit);
    if (!Number.isSafeInteger(totalLimit) || totalLimit <= 0) {
      setError("Enter a positive monthly limit.");
      return;
    }
    try {
      await saveBudget(user.id, month, year, totalLimit);
      await load();
      setNotice("Budget saved on this browser. Budget limits are never uploaded.");
    } catch (err) {
      setError(err.message || "Unable to save budget.");
    }
  };

  const remove = async () => {
    try {
      await deleteBudget(user.id, month, year);
      await load();
      setNotice("Budget removed from this browser.");
    } catch (err) {
      setError(err.message || "Unable to remove budget.");
    }
  };

  const spent = summary?.expense || 0;
  const limitPaise = budget?.totalLimit || 0;
  const percentage = limitPaise ? Math.round((spent / limitPaise) * 100) : 0;
  const remaining = limitPaise - spent;
  const alerts = percentage >= 100 ? ["Budget limit reached"]
    : percentage >= 90 ? ["Over 90% of this month's budget used"]
      : percentage >= 75 ? ["Over 75% of this month's budget used"] : [];

  return (
    <div className="page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Spending guardrails</p><h1>Monthly budget</h1><p className="header-caption">Budget limits stay in this browser.</p></div>
        <MonthPicker month={month} year={year} onChange={(nextMonth, nextYear) => { setMonth(nextMonth); setYear(nextYear); }} />
      </header>
      {error && <div className="error state" role="alert">{error}</div>}
      {notice && <div className="success state" role="status">{notice}</div>}
      <div className="budget-layout">
        <form className="panel" onSubmit={save}>
          <h2>Set a spending limit</h2>
          <p>Stored locally and scoped to your signed-in account on this browser.</p>
          <label>Total monthly limit (₹)<input type="number" min="0.01" step="0.01" required value={limit} onChange={(event) => setLimit(event.target.value)} /></label>
          <div className="form-actions"><button className="primary">Save budget</button>{budget && <button className="secondary-button" type="button" onClick={remove}>Remove</button>}</div>
        </form>
        <article className="panel">
          <h2>Progress for this month</h2>
          {budget ? <>
            <div className="progress" role="progressbar" aria-valuenow={Math.min(100, percentage)} aria-valuemin="0" aria-valuemax="100">
              <div className={percentage >= 90 ? "progress-warning" : ""} style={{ width: `${Math.min(100, percentage)}%` }} />
            </div>
            <strong>{percentage}% used</strong>
            <p>{rupees(spent)} spent · {rupees(Math.max(0, remaining))} remaining</p>
            {remaining < 0 && <div className="alert">You are {rupees(Math.abs(remaining))} over this budget.</div>}
            {alerts.map((alert) => <div className="alert" key={alert}>{alert}</div>)}
          </> : <div className="empty compact-empty">Set a monthly limit to see your progress.</div>}
        </article>
      </div>
    </div>
  );
}
