import { useEffect, useState } from "react";
import { api } from "./api";
import { useAuth } from "./auth";

export const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const pretty = (s) => String(s).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

/**
 * One reusable list + form page. Each screen only supplies columns, fields and who may write.
 * columns: {key, label, render?, badge?}   fields: {name, label, type?, options?, fk?, required?}
 * rowActions: {label, show?(row,user), run(row)}   write: roles allowed to add/edit
 */
export default function ResourcePage({
  title, hint, endpoint, query = "", columns, fields = [], write = [], noAdd, noEdit, deletable, rowActions = [],
  onRows, headerControls, summaryContent, refreshInterval = 0, rowFilter, initialForm, openOnMount = false, lookupExtras = {},
}) {
  const { user } = useAuth();
  const canWrite = write.includes(user.role);
  const [rows, setRows] = useState([]);
  const [lookups, setLookups] = useState({});
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");

  const load = () => api(endpoint + query).then((data) => {
    setRows(data);
    onRows?.(data);
  }).catch((e) => setError(e.message));

  useEffect(() => {
    setRows([]); onRows?.([]); setForm(null); setError(""); load();
    if (openOnMount) setForm(initialForm || {});
    fields.filter((f) => f.fk).forEach((f) =>
      api(f.fk.endpoint).then((d) => setLookups((l) => ({ ...l, [f.name]: d }))).catch(() => {}));
  }, [endpoint, query, onRows, openOnMount]);

  useEffect(() => {
    if (!refreshInterval) return undefined;
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    const interval = window.setInterval(refreshIfVisible, refreshInterval);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [endpoint, query, onRows, refreshInterval]);

  const save = async (e) => {
    e.preventDefault(); setError("");
    const names = fields.map((f) => f.name);
    const body = Object.fromEntries(Object.entries(form).filter(([k, v]) => names.includes(k) && v !== "" && v != null));
    try {
      await api(form.id ? `${endpoint}${form.id}/` : endpoint, { method: form.id ? "PATCH" : "POST", body });
      setForm(null); load();
    } catch (err) { setError(err.message); }
  };

  const remove = async (row) => {
    if (!window.confirm("Delete this record?")) return;
    try { await api(`${endpoint}${row.id}/`, { method: "DELETE" }); load(); } catch (err) { setError(err.message); }
  };

  const runAction = async (a, row) => {
    setError("");
    try { await a.run(row); load(); } catch (err) { setError(err.message); }
  };

  const input = (f) => {
    const v = form[f.name] ?? "";
    const set = (val) => setForm({ ...form, [f.name]: val });
    if (f.fk)
      return (
        <select value={v} onChange={(e) => set(e.target.value)} required={f.required}>
          <option value="">Choose…</option>
          {[...new Map([...(lookups[f.name] || []), ...(lookupExtras[f.name] || [])].map((o) => [String(o.id), o])).values()].map((o) => <option key={o.id} value={o.id}>{f.fk.label(o)}</option>)}
        </select>
      );
    if (f.options)
      return (
        <select value={v} onChange={(e) => set(e.target.value)} required={f.required}>
          {!f.required && <option value="">Choose…</option>}
          {f.options.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}
        </select>
      );
    if (f.type === "textarea") return <textarea rows={2} value={v} onChange={(e) => set(e.target.value)} />;
    return <input type={f.type || "text"} step={f.type === "number" ? "any" : undefined} value={v}
                  onChange={(e) => set(e.target.value)} required={f.required} />;
  };

  const actions = rowActions.filter(Boolean);
  const displayedRows = rowFilter ? rows.filter(rowFilter) : rows;
  return (
    <section>
      <header className="page-head">
        <div><h2>{title}</h2>{hint && <p className="muted">{hint}</p>}</div>
        <div className="page-head-actions">
          {headerControls}
          {canWrite && !noAdd && !form && <button className="primary" onClick={() => setForm({})}>Add {title.toLowerCase().replace(/s$/, "")}</button>}
        </div>
      </header>

      {summaryContent}
      {error && <p className="error">{error}</p>}

      {form && (
        <form className="form" onSubmit={save}>
          {fields.map((f) => <label key={f.name}>{f.label}{input(f)}</label>)}
          <div className="form-actions">
            <button className="primary">Save</button>
            <button type="button" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>{columns.map((c) => <th key={c.label}>{c.label}</th>)}<th /></tr>
          </thead>
          <tbody>
            {displayedRows.length === 0 && <tr><td colSpan={columns.length + 1} className="muted">Nothing here yet.</td></tr>}
            {displayedRows.map((r) => (
              <tr key={r.id}>
                {columns.map((c) => {
                  const val = c.render ? c.render(r) : r[c.key];
                  return <td key={c.label}>{c.badge ? <span className={"tag " + val}>{pretty(val)}</span> : val}</td>;
                })}
                <td className="row-actions">
                  {actions.filter((a) => !a.show || a.show(r, user)).map((a) => (
                    <button key={a.label} onClick={() => runAction(a, r)}>{a.label}</button>
                  ))}
                  {canWrite && !noEdit && <button onClick={() => setForm({ ...r })}>Edit</button>}
                  {deletable && user.role === "owner" && <button className="danger" onClick={() => remove(r)}>Delete</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

