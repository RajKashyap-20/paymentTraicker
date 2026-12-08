import { useEffect, useState } from "react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { getYearlySummary } from "../services/localDatabase";
import { rupees } from "../utils/money";

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function Reports() {
  const { user } = useAuth();
  const [year, setYear] = useState(new Date().getFullYear());
  const [local, setLocal] = useState(null);
  const [cloud, setCloud] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    Promise.all([
      getYearlySummary(user.id, year),
      api.get("/summaries/yearly", { params: { year } }).then((response) => response.data).catch(() => null)
    ]).then(([localReport, cloudReport]) => {
      if (!active) return;
      setLocal(localReport);
      setCloud(cloudReport);
    }).catch((err) => {
      if (active) setError(err.message || "Unable to load reports.");
    });
    return () => { active = false; };
  }, [user.id, year]);

  const cloudAnnual = cloud?.months.reduce((sum, item) => sum + item.expensePaise, 0) || 0;
  const cloudHighest = cloud?.months.reduce((best, item) => item.expensePaise > best.expensePaise ? item : best, cloud.months[0]);
  return (
    <div className="page-stack">
      <header className="page-header">
        <div><p className="eyebrow">Annual analysis</p><h1>Yearly reports</h1><p className="header-caption">Local transaction details stay in this browser.</p></div>
        <label>Year<input type="number" min="2000" max="2100" value={year} onChange={(event) => setYear(Number(event.target.value))} /></label>
      </header>
      {error && <div className="error state" role="alert">{error}</div>}
      {local && <>
        <section className="metric-grid">
          <article><span>Expenses on this browser</span><strong>{rupees(local.annualExpense)}</strong></article>
          <article><span>Synced expense total</span><strong>{cloud ? rupees(cloudAnnual) : "Unavailable"}</strong></article>
          <article><span>Highest synced month</span><strong>{cloudHighest?.expensePaise ? `${monthNames[cloudHighest.month - 1]} · ${rupees(cloudHighest.expensePaise)}` : "—"}</strong></article>
          <article><span>Income on this browser</span><strong>{rupees(local.months.reduce((sum, item) => sum + item.income, 0))}</strong></article>
        </section>
        {!cloud && <div className="error state" role="status">Cloud summaries are unavailable. This browser's report remains available locally.</div>}
        <div className="panel table-panel">
          <table>
            <thead><tr><th>Month</th><th>This browser · income</th><th>This browser · expense</th><th>All synced devices · expense</th></tr></thead>
            <tbody>{local.months.map((item) => {
              const cloudMonth = cloud?.months.find((entry) => entry.month === item.month)?.expensePaise || 0;
              return <tr key={item.month}>
                <td>{monthNames[item.month - 1]}</td>
                <td>{rupees(item.income)}</td>
                <td>{rupees(item.expense)}</td>
                <td>{cloud ? rupees(cloudMonth) : "—"}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      </>}
    </div>
  );
}
