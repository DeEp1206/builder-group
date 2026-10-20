import { useEffect, useState } from "react";
import { api } from "./api";

export default function AccountRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [sites, setSites] = useState([]);
  const [selected, setSelected] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(null);

  const load = async () => {
    const [pending, availableSites] = await Promise.all([api("/accounts/pending/"), api("/sites/")]);
    setRequests(pending);
    setSites(availableSites);
  };

  useEffect(() => { load().catch((e) => setError(e.message)); }, []);

  const toggleSite = (userId, siteId) => {
    setSelected((current) => {
      const ids = current[userId] || [];
      return { ...current, [userId]: ids.includes(siteId) ? ids.filter((id) => id !== siteId) : [...ids, siteId] };
    });
  };

  const approve = async (request) => {
    setError(""); setNotice(""); setBusy(request.id);
    try {
      await api("/accounts/pending/" + request.id + "/", { method: "POST", body: { site_ids: selected[request.id] || [] } });
      setNotice(request.username + " was approved and can now sign in.");
      await load();
    } catch (e) { setError(e.message); }
    finally { setBusy(null); }
  };

  const reject = async (request) => {
    setError(""); setNotice(""); setBusy(request.id);
    try {
      const result = await api("/accounts/pending/" + request.id + "/", { method: "DELETE" });
      setNotice(result.message);
      await load();
    } catch (e) { setError(e.message); }
    finally { setBusy(null); }
  };

  return (
    <section>
      <header className="page-head"><div><h2>Access requests</h2><p className="muted">Review manager and sales signups, assign their site access, then approve.</p></div></header>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}
      {requests.length === 0 ? <div className="panel muted">There are no pending staff requests.</div> : (
        <div className="request-list">
          {requests.map((request) => {
            const assignedSiteIds = selected[request.id] || [];
            return (
              <article className="panel request-card" key={request.id}>
                <div className="request-heading"><div><h3>{request.name || request.username}</h3><p className="muted">{request.username} · {request.role} · {request.phone}</p></div><span className="tag pending">Pending</span></div>
                {request.email && <p className="small muted">{request.email}</p>}
                <fieldset className="site-choices"><legend>Assign site access</legend>
                  {sites.length === 0 ? <p className="muted">Create a site before approving this request.</p> : sites.map((site) => (
                    <label key={site.id}><input type="checkbox" checked={assignedSiteIds.includes(site.id)} onChange={() => toggleSite(request.id, site.id)} />{site.name}</label>
                  ))}
                  {sites.length > 0 && <p className="small muted">{assignedSiteIds.length ? `${assignedSiteIds.length} site${assignedSiteIds.length === 1 ? "" : "s"} selected. This account will only access these sites.` : "Select at least one site before approval."}</p>}
                </fieldset>
                <div className="form-actions">
                  <button className="primary" disabled={busy === request.id || assignedSiteIds.length === 0} onClick={() => approve(request)}>Approve & assign sites</button>
                  <button className="danger" disabled={busy === request.id} onClick={() => reject(request)}>Reject</button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
