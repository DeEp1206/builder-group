import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "./api";
import { inr } from "./ResourcePage";

function InstallmentAlerts({ items = [], onChanged }) {
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");
  const markPaid = async (item) => {
    if (!window.confirm(`Confirm ₹${Number(item.remaining).toLocaleString("en-IN")} was received from ${item.customer}? This records it as income.`)) return;
    const method = window.prompt("Payment method: cash, bank, upi, or cheque", "upi");
    if (!method) return;
    const paymentMethod = method.trim().toLowerCase();
    if (!["cash", "bank", "upi", "cheque"].includes(paymentMethod)) {
      setActionError("Choose cash, bank, upi, or cheque as the payment method.");
      return;
    }
    setBusyId(item.id); setActionError("");
    try {
      await api(`/installments/${item.id}/pay/`, { method: "POST", body: { amount: item.remaining, method: paymentMethod } });
      onChanged?.();
    } catch (e) { setActionError(e.message); }
    finally { setBusyId(null); }
  };
  const markDelayed = async (item) => {
    if (!window.confirm(`Mark ${item.customer}'s installment as delayed?`)) return;
    setBusyId(item.id); setActionError("");
    try {
      await api(`/installments/${item.id}/delay/`, { method: "POST", body: {} });
      onChanged?.();
    } catch (e) { setActionError(e.message); }
    finally { setBusyId(null); }
  };
  return (
    <section className="panel installment-alert-panel">
      <div className="manager-panel-heading">
        <div><p className="sales-eyebrow">PAYMENT REMINDERS</p><h3>Upcoming & overdue installments</h3></div>
        <Link to="/installments">Open installments →</Link>
      </div>
      {actionError && <p className="error">{actionError}</p>}
      {!items.length ? <p className="muted">No unpaid installments are overdue or due in the next 4 days.</p> : (
        <div className="table-wrap"><table>
          <thead><tr><th>Due</th><th>Status</th><th>Customer</th><th>Mobile</th><th>Project / home</th><th>Amount due</th><th>Actions</th></tr></thead>
          <tbody>{items.map((item, index) => (
            <tr key={`${item.customer}-${item.due}-${index}`}>
              <td>{item.days_until < 0 ? `Overdue ${Math.abs(item.days_until)}d` : item.days_until === 0 ? "Today" : `In ${item.days_until} days`} · {new Date(`${item.due}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</td>
              <td><span className={`tag ${item.is_delayed ? "delayed" : item.days_until < 0 ? "overdue" : "scheduled"}`}>{item.is_delayed ? "Delayed" : item.days_until < 0 ? "Overdue" : "Scheduled"}</span></td>
              <td>{item.customer}</td><td><a href={`tel:${item.phone}`}>{item.phone}</a></td>
              <td>{item.site} · {item.unit}</td><td>{inr(item.remaining)}</td>
              <td className="row-actions"><button disabled={busyId === item.id} onClick={() => markPaid(item)}>{busyId === item.id ? "Saving…" : "Mark paid"}</button>{!item.is_delayed && <button disabled={busyId === item.id} onClick={() => markDelayed(item)}>Mark delayed</button>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </section>
  );
}

function SiteFinanceChart({ sites = [] }) {
  if (!sites.length) return null;
  const totals = sites.reduce((sum, site) => ({
    received: sum.received + Number(site.received || 0),
    spent: sum.spent + Number(site.spent || 0),
    remaining: sum.remaining + Number(site.net_remaining || 0),
  }), { received: 0, spent: 0, remaining: 0 });
  const chartSites = sites.length > 1
    ? [{ name: "All sites", received: totals.received, spent: totals.spent, net_remaining: totals.remaining }]
    : sites;
  const tick = (value) => Math.abs(value) >= 100000 ? `${value < 0 ? "-" : ""}${(Math.abs(value) / 100000).toFixed(1)}L` : value;
  return (
    <section className="panel site-finance-panel">
      <div className="manager-panel-heading"><div><p className="sales-eyebrow">PROJECT FINANCES</p><h3>Income, expenses & net remaining by site</h3></div></div>
      <div className="site-finance-totals">
        <div><span>Total income</span><strong>{inr(totals.received)}</strong></div>
        <div><span>Total expenses</span><strong>{inr(totals.spent)}</strong></div>
        <div><span>Net remaining</span><strong className={totals.remaining < 0 ? "neg" : "pos"}>{inr(totals.remaining)}</strong></div>
      </div>
      <div className="site-finance-chart">
        <ResponsiveContainer>
          <BarChart data={chartSites} margin={{ top: 8, right: 12, left: 8, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" /><YAxis tickFormatter={tick} />
            <Tooltip formatter={(value) => inr(value)} /><Legend />
            <Bar dataKey="received" name="Income" fill="#35556f" radius={[4, 4, 0, 0]} />
            <Bar dataKey="spent" name="Expenses" fill="#e5a900" radius={[4, 4, 0, 0]} />
            <Bar dataKey="net_remaining" name="Net remaining" fill="#35745c" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="table-wrap"><table>
        <thead><tr><th>Site</th><th>Income</th><th>Expenses</th><th>Net remaining</th></tr></thead>
        <tbody>{sites.map((site) => <tr key={site.id}><td>{site.name}</td><td>{inr(site.received)}</td><td>{inr(site.spent)}</td><td className={site.net_remaining < 0 ? "neg" : "pos"}>{inr(site.net_remaining)}</td></tr>)}</tbody>
      </table></div>
      <p className="muted small">Net remaining is income received minus expenses recorded.</p>
    </section>
  );
}

export default function Dashboard() {
  const [site, setSite] = useState("");
  const [sites, setSites] = useState([]);
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => { api("/sites/").then(setSites).catch(() => {}); }, []);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      setError("");
      api("/dashboard/" + (site ? `?site=${site}` : ""))
        .then((data) => { if (active) setD(data); })
        .catch((e) => { if (active) setError(e.message); });
    };
    refresh();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 15000);
    const refreshOnFocus = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshOnFocus);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshOnFocus);
    };
  }, [site, refreshKey]);

  if (error) return <p className="error">{error}</p>;
  if (!d) return <p className="muted">Loading…</p>;
  const f = d.finance;

  if (d.role === "sales") {
    const stockTotal = Object.values(d.inventory).reduce((sum, value) => sum + value, 0);
    const stockRows = ["available", "booked"].map((label) => [label, d.inventory[label] || 0]);
    const dueLabel = (date) => new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    return (
      <section className="sales-dashboard">
        <header className="sales-welcome">
          <div className="sales-welcome-copy">
            <p className="sales-eyebrow">BUILDER GROUP <span>/</span> SALES DESK</p>
            <h2>Your sales workspace</h2>
            <p>Keep customer conversations moving and stay on top of every site visit.</p>
          </div>
          <label className="sales-site-filter"><span>VIEW PROJECT</span>
            <select value={site} onChange={(e) => setSite(e.target.value)}>
              <option value="">All sites</option>
              {sites.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <div className="sales-welcome-orbit" aria-hidden="true" />
        </header>

        <div className="sales-quick-actions">
          <span>QUICK ACTIONS</span>
          <Link to="/customers"><i>＋</i><span>Add customer</span><b>↗</b></Link>
          <Link to="/visits"><i>⌖</i><span>Log a site visit</span><b>↗</b></Link>
          <Link to="/bookings"><i>▣</i><span>Create booking</span><b>↗</b></Link>
        </div>

        <div className="sales-stat-grid">
          <article className="sales-stat-card"><span className="sales-stat-mark">⌂</span><p>Active projects</p><strong>{d.totals.active_sites}</strong><small>of {d.totals.sites} assigned sites</small></article>
          <article className="sales-stat-card"><span className="sales-stat-mark">◎</span><p>Visits this month</p><strong>{d.totals.visits_this_month}</strong><small>Customer conversations on site</small></article>
          <article className="sales-stat-card"><span className="sales-stat-mark">▣</span><p>Bookings</p><strong>{d.totals.bookings}</strong><small>Homes reserved by customers</small></article>
          <article className="sales-stat-card sales-stat-highlight"><span className="sales-stat-mark">◷</span><p>Follow-ups due</p><strong>{d.followups_due}</strong><small>Customers to contact</small></article>
        </div>

        <div className="sales-content-grid">
          <section className="sales-panel sales-followups">
            <div className="sales-panel-heading"><div><p className="sales-eyebrow">STAY IN TOUCH</p><h3>Follow-up queue</h3></div><span className="sales-count-pill">{d.followups_due} due</span></div>
            {d.followups.length === 0 ? <div className="sales-empty"><span>✓</span><p>No customer follow-ups are scheduled yet.</p></div> : (
              <div className="sales-followup-table-wrap"><table className="sales-followup-table">
                <thead><tr><th>Customer</th><th>Mobile</th><th>Site</th><th>Customer response</th><th>Follow-up</th></tr></thead>
                <tbody>{d.followups.map((item, index) => (
                  <tr key={`${item.customer}-${item.site}-${index}`}>
                    <td>{item.customer}</td><td><a href={`tel:${item.phone}`}>{item.phone}</a></td><td>{item.site}</td>
                    <td><span className={`sales-status sales-status-${item.status}`}>{item.status.replaceAll("_", " ")}</span></td>
                    <td><time className={item.is_due ? "is-due" : "is-upcoming"}>{item.is_due ? "Due" : "Upcoming"} · {dueLabel(item.due)}{item.period ? ` · ${item.period}` : ""}</time></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
            <Link className="sales-panel-link" to="/visits">Open visits & follow-ups <span>→</span></Link>
          </section>

          <section className="sales-panel sales-stock">
            <div className="sales-panel-heading"><div><p className="sales-eyebrow">LIVE AVAILABILITY</p><h3>Unit stock</h3></div><span className="sales-stock-total">{stockTotal}<small> total units</small></span></div>
            <div className="sales-stock-list">{stockRows.map(([label, value]) => (
              <div className="sales-stock-row" key={label}>
                <div><span>{label[0].toUpperCase() + label.slice(1)}</span><strong>{value}</strong></div>
                <div className="sales-stock-track"><i className={`stock-${label}`} style={{ width: `${stockTotal ? (value / stockTotal) * 100 : 0}%` }} /></div>
              </div>
            ))}</div>
            <Link className="sales-panel-link" to="/units">View unit availability <span>→</span></Link>
          </section>
        </div>
        <InstallmentAlerts items={d.installments_due_soon} onChanged={() => setRefreshKey((key) => key + 1)} />
      </section>
    );
  }

  if (d.role === "manager") {
    return (
      <section className="manager-dashboard">
        <header className="page-head manager-dashboard-head">
          <div><p className="sales-eyebrow">BUILDER GROUP / SITE OPERATIONS</p><h2>Manager dashboard</h2><p className="muted">Track site progress, inventory, follow-ups, and approvals for your assigned projects.</p></div>
          <select value={site} onChange={(e) => setSite(e.target.value)} aria-label="Filter manager dashboard by site">
            <option value="">All assigned sites</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </header>

        <div className="manager-kpis">
          <article><span>Active sites</span><strong>{d.totals.active_sites}</strong><small>{d.totals.sites} assigned in total</small></article>
          <article><span>Visits this month</span><strong>{d.totals.visits_this_month}</strong><small>Customer and site activity</small></article>
          <article><span>Bookings</span><strong>{d.totals.bookings}</strong><small>Units reserved</small></article>
          <article className={f.pending_approvals ? "manager-kpi-alert" : ""}><span>Approvals waiting</span><strong>{f.pending_approvals}</strong><small>Expenses needing review</small></article>
        </div>

        <div className="manager-dashboard-grid">
          <section className="panel manager-site-progress">
            <div className="manager-panel-heading"><div><p className="sales-eyebrow">PROJECT DELIVERY</p><h3>Site progress</h3></div><Link to="/sites">View sites →</Link></div>
            {!d.per_site.length ? <p className="muted">No assigned sites.</p> : d.per_site.map((s) => (
              <article className="manager-site-row" key={s.id}>
                <div className="manager-site-row-head"><strong>{s.name}</strong><span className={`tag ${s.status}`}>{s.status}</span></div>
                <div className="manager-progress-track"><i style={{ width: `${s.progress}%` }} /></div>
                <div className="manager-site-metrics"><span>{s.progress}% complete</span><span>{s.budget ? `${Math.round((s.spent / s.budget) * 100)}% budget used` : "Budget not set"}</span><span>{s.visits_this_month} visits this month</span><span>{s.bookings} bookings</span></div>
              </article>
            ))}
          </section>

          <section className="panel manager-inventory">
            <div className="manager-panel-heading"><div><p className="sales-eyebrow">UNIT CONTROL</p><h3>Inventory status</h3></div><Link to="/units">Open units →</Link></div>
            <div className="manager-stock-list">{Object.entries(d.inventory).map(([label, count]) => (
              <div key={label}><span>{label[0].toUpperCase() + label.slice(1)}</span><strong>{count}</strong></div>
            ))}</div>
            <div className="manager-approval-card">
              <div><strong>{f.pending_approvals} expenses</strong><span>waiting for your approval</span></div>
              <Link to="/finance">Review expenses →</Link>
            </div>
          </section>

          <section className="panel manager-followups">
            <div className="manager-panel-heading"><div><p className="sales-eyebrow">CUSTOMER CARE</p><h3>Follow-up schedule</h3></div><span className="sales-count-pill">{d.followups_due} due</span></div>
            {!d.followups.length ? <p className="muted">No customer follow-ups are scheduled.</p> : <div className="sales-followup-table-wrap"><table className="sales-followup-table">
              <thead><tr><th>Customer</th><th>Mobile</th><th>Site</th><th>Response</th><th>Scheduled</th></tr></thead>
              <tbody>{d.followups.map((item, index) => <tr key={`${item.customer}-${item.site}-${index}`}>
                <td>{item.customer}</td><td><a href={`tel:${item.phone}`}>{item.phone}</a></td><td>{item.site}</td><td>{item.status.replaceAll("_", " ")}</td>
                <td>{item.due}{item.period ? ` · ${item.period}` : ""}</td>
              </tr>)}</tbody>
            </table></div>}
            <Link className="sales-panel-link" to="/visits">Open visits & follow-ups →</Link>
          </section>
        </div>

        <InstallmentAlerts items={d.installments_due_soon} onChanged={() => setRefreshKey((key) => key + 1)} />
        <SiteFinanceChart sites={d.per_site} />

        {f && <div className="grid2 manager-financial-overview">
          <section className="panel"><h3>Daybook</h3><table>
            <thead><tr><th>Period</th><th>Received</th><th>Spent</th><th>Net</th></tr></thead>
            <tbody>{[["Today", f.received_today, f.spent_today], ["This month", f.received_month, f.spent_month], ["All time", f.received_total, f.spent_total]].map(([label, received, spent]) =>
              <tr key={label}><td>{label}</td><td>{inr(received)}</td><td>{inr(spent)}</td><td className={received - spent < 0 ? "neg" : "pos"}>{inr(received - spent)}</td></tr>)}</tbody>
          </table></section>
          <section className="panel"><h3>Sales and dues</h3><table><tbody>
            <tr><td>Agreed sale value</td><td>{inr(f.sale_value)}</td></tr><tr><td>Collected from customers</td><td>{inr(f.collected_on_sales)}</td></tr>
            <tr><td>Customers still owe</td><td>{inr(f.customer_dues)}</td></tr><tr><td>Overdue installments</td><td>{inr(f.overdue_installments)}</td></tr>
          </tbody></table><p className="muted small">Agreed sale value and money received are shown separately.</p></section>
        </div>}
      </section>
    );
  }

  return (
    <section>
      <header className="page-head">
        <div><h2>Dashboard</h2><p className="muted">{d.totals.sites} sites · {d.totals.active_sites} active · {d.totals.units} units · {d.totals.bookings} bookings</p></div>
        <select value={site} onChange={(e) => setSite(e.target.value)}>
          <option value="">All sites</option>
          {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </header>

      {f && (
        <div className="grid2">
          <div className="panel">
            <h3>Daybook</h3>
            <table>
              <thead><tr><th>Period</th><th>Received</th><th>Spent</th><th>Net</th></tr></thead>
              <tbody>
                {[["Today", f.received_today, f.spent_today], ["This month", f.received_month, f.spent_month],
                  ["All time", f.received_total, f.spent_total]].map(([label, r, s]) => (
                  <tr key={label}><td>{label}</td><td>{inr(r)}</td><td>{inr(s)}</td>
                    <td className={r - s < 0 ? "neg" : "pos"}>{inr(r - s)}</td></tr>
                ))}
              </tbody>
            </table>
            {f.pending_approvals > 0 && <p className="note">{f.pending_approvals} expense(s) waiting for approval.</p>}
          </div>

          <div className="panel">
            <h3>Sales and dues</h3>
            <table>
              <tbody>
                <tr><td>Agreed sale value</td><td>{inr(f.sale_value)}</td></tr>
                <tr><td>Collected from customers</td><td>{inr(f.collected_on_sales)}</td></tr>
                <tr><td>Customers still owe</td><td>{inr(f.customer_dues)}</td></tr>
                <tr><td>Overdue installments</td><td className={f.overdue_installments > 0 ? "neg" : ""}>{inr(f.overdue_installments)}</td></tr>
              </tbody>
            </table>
            <p className="muted small">Sale value is what customers agreed to pay. Only the collected amount is money received.</p>
          </div>
        </div>
      )}

      <InstallmentAlerts items={d.installments_due_soon} onChanged={() => setRefreshKey((key) => key + 1)} />
      <SiteFinanceChart sites={d.per_site} />

      <div className="grid2">
        <div className="panel">
          <h3>Follow-ups due ({d.followups_due})</h3>
          {d.followups.length === 0 ? <p className="muted">No customers waiting for a call.</p> : (
            <table><tbody>
              {d.followups.map((v, i) => <tr key={i}><td>{v.customer}</td><td>{v.site}</td><td>{v.due}</td></tr>)}
            </tbody></table>
          )}
          <p className="muted small">{d.totals.visits_this_month} visits this month</p>
        </div>
        <div className="panel">
          <h3>Unit stock</h3>
          <table><tbody>
            {Object.entries(d.inventory).map(([k, v]) => <tr key={k}><td>{k[0].toUpperCase() + k.slice(1)}</td><td>{v}</td></tr>)}
          </tbody></table>
        </div>
      </div>

      {f && d.per_site.length > 0 && (
        <div className="panel">
          <h3>Site operations</h3>
          <table>
            <thead><tr><th>Site</th><th>Progress</th><th>Budget used</th><th>Visits this month</th><th>Bookings</th></tr></thead>
            <tbody>
              {d.per_site.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td><div className="bar"><i style={{ width: s.progress + "%" }} /></div> {s.progress}%</td>
                  <td>{s.budget ? Math.round((s.spent / s.budget) * 100) + "%" : "–"}</td>
                  <td>{s.visits_this_month}</td><td>{s.bookings}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
