import { useCallback, useEffect, useState } from "react";
import ResourcePage, { inr } from "./ResourcePage";
import BookingsPage from "./BookingsPage";
export { BookingsPage };
import { api } from "./api";
import { useAuth } from "./auth";

const VISIT_STATUS = [["interested", "Interested"], ["followup", "Follow-up"], ["negotiation", "Negotiation"],
  ["price_high", "Price too high"], ["booked", "Booked"], ["not_interested", "Not interested"]];
const SITE_FK = { endpoint: "/sites/", label: (s) => s.name };

export const SitesPage = () => (
  <ResourcePage
    title="Sites" endpoint="/sites/" write={["owner"]} deletable
    hint="Projects and current unit availability."
    columns={[
      { key: "name", label: "Site" }, { key: "project_type", label: "Type", badge: true },
      { key: "city", label: "City" }, { key: "status", label: "Status", badge: true },
      { key: "available_count", label: "Available" }, { key: "booked_count", label: "Booked" },
    ]}
    fields={[
      { name: "name", label: "Site name", required: true }, { name: "address", label: "Address", type: "textarea" },
      { name: "city", label: "City" },
      { name: "project_type", label: "Project type", required: true, options: [["flats", "Flats"], ["shops", "Shops"],
        ["plots", "Residential plots"], ["bungalows", "Bungalows"], ["commercial", "Commercial building"]] },
      { name: "manager_name", label: "Project manager" }, { name: "manager_phone", label: "Manager phone" },
      { name: "status", label: "Status", required: true, options: [["planning", "Planning"], ["active", "Active"], ["completed", "Completed"]] },
      { name: "progress_percent", label: "Progress (%)", type: "number" },
      { name: "expected_completion", label: "Expected completion", type: "date" },
      { name: "budget", label: "Budget (₹)", type: "number" }, { name: "map_url", label: "Map link", type: "url" },
    ]}
  />
);

export const UnitsPage = () => {
  const [sites, setSites] = useState([]);
  const [site, setSite] = useState("");
  const [status, setStatus] = useState("");
  const [visibleProperties, setVisibleProperties] = useState([]);

  useEffect(() => {
    api("/sites/").then(setSites).catch(() => setSites([]));
  }, []);

  const available = visibleProperties.filter((unit) => unit.status === "available").length;
  const booked = visibleProperties.filter((unit) => unit.status === "booked").length;
  const selectedSite = sites.find((item) => String(item.id) === site);
  const headerControls = (
    <>
      <label className="unit-project-filter">
        Project
        <select value={site} onChange={(event) => setSite(event.target.value)} aria-label="Filter units by project">
          <option value="">All projects</option>
          {sites.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <label className="unit-project-filter">
        Status
        <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter units by status">
          <option value="">All statuses</option>
          <option value="available">Available</option>
          <option value="booked">Booked</option>
        </select>
      </label>
    </>
  );
  const summaryContent = (
    <div className="unit-summary-grid" aria-label={`${selectedSite?.name || "All projects"} inventory summary`}>
      <div className="unit-summary-card unit-summary-available"><span>Available</span><strong>{available}</strong></div>
      <div className="unit-summary-card unit-summary-booked"><span>Booked</span><strong>{booked}</strong></div>
    </div>
  );

  return (
    <ResourcePage
      title="Units" endpoint="/properties/" query={site ? `?site=${encodeURIComponent(site)}` : ""}
      onRows={setVisibleProperties} headerControls={headerControls} summaryContent={summaryContent}
      refreshInterval={15000} rowFilter={(unit) => !status || unit.status === status} write={["owner", "manager"]} deletable
      hint="Flats, shops and plots, and whether each one is still available."
      columns={[
        { key: "site_name", label: "Site" }, { key: "floor", label: "Floor" }, { key: "unit_no", label: "Unit / home number" }, { key: "kind", label: "Kind", badge: true },
        { label: "Area (sq ft)", render: (u) => Number(u.area_sqft) }, { label: "List price", render: (u) => inr(u.list_price) },
        { key: "status", label: "Status", badge: true },
      ]}
      fields={[
        { name: "site", label: "Site", fk: SITE_FK, required: true }, { name: "floor", label: "Floor (e.g. Ground, 1, 2)", required: true }, { name: "unit_no", label: "Unit / home number", required: true },
        { name: "kind", label: "Kind", required: true, options: [["flat", "Flat"], ["shop", "Shop"], ["plot", "Plot"], ["bungalow", "Bungalow"], ["office", "Office"]] },
        { name: "area_sqft", label: "Area (sq ft)", type: "number" }, { name: "list_price", label: "List price (₹)", type: "number" },
        { name: "status", label: "Status", required: true, options: [["available", "Available"], ["reserved", "Reserved"], ["booked", "Booked"], ["sold", "Sold"]] },
      ]}
    />
  );
};

export const CustomersPage = () => {
  const { user } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [sites, setSites] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [customerLookupId, setCustomerLookupId] = useState("");
  const [lookupMessage, setLookupMessage] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const load = () => Promise.all([api("/customers/"), api("/sites/")]).then(([c, s]) => { setCustomers(c); setSites(s); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const findWebsiteCustomer = async (event) => {
    event.preventDefault(); setLookupMessage(""); setLookupBusy(true);
    try {
      const matches = await api(`/customers/?lookup_id=${encodeURIComponent(customerLookupId.trim())}`);
      if (!matches.length) setLookupMessage("No website customer found with that ID. Check the number with the customer.");
      else {
        const match = matches[0];
        setCustomers((current) => [match, ...current.filter((customer) => customer.id !== match.id)]);
        setLookupMessage(`Found ${match.name} · ${match.phone}. Their existing record is shown below.`);
      }
    } catch (lookupError) { setLookupMessage(lookupError.message); }
    finally { setLookupBusy(false); }
  };

  const createCustomer = () => setForm({ mode: "customer", name: "", phone: "", email: "", notes: "" });
  const editLatestVisit = (customer, visit = customer.visits?.[0]) => setForm({
    mode: "visit", id: visit?.id, customer: String(customer.id), site: visit?.site || "",
    visited_on: visit?.visited_on || new Date().toISOString().slice(0, 10), visit_period: visit?.visit_period || "morning",
    property_kind: visit?.property_kind || "", budget: visit?.budget || "", requirements: visit?.requirements || "",
    status: visit?.status || "interested", next_followup: visit?.next_followup || "", next_followup_period: visit?.next_followup_period || "",
    followup_on: visit?.followup_on || "", followup_result: visit?.followup_result || "",
    followup_details: visit?.followup_details || "", second_followup_on: visit?.second_followup_on || "",
    second_followup_result: visit?.second_followup_result || "", second_followup_details: visit?.second_followup_details || "",
    not_interested_reason: visit?.not_interested_reason || "", second_visit_on: visit?.second_visit_on || "",
    second_visit_period: visit?.second_visit_period || "", second_visit_notes: visit?.second_visit_notes || "", notes: visit?.notes || "",
  });
  const setValue = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  const save = async (event) => {
    event.preventDefault(); setError("");
    try {
      if (form.mode === "customer") {
        const { mode, ...body } = form;
        await api("/customers/", { method: "POST", body });
      } else {
        const { mode, id, ...values } = form;
        const body = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ""));
        body.customer = Number(body.customer); body.site = Number(body.site);
        await api(id ? `/visits/${id}/` : "/visits/", { method: id ? "PATCH" : "POST", body });
      }
      setForm(null); await load();
    } catch (e) { setError(e.message); }
  };
  const deleteCustomer = async (customer) => {
    if (!window.confirm(`Delete ${customer.name}? This will also remove their visit and follow-up records.`)) return;
    setError("");
    try { await api(`/customers/${customer.id}/`, { method: "DELETE" }); await load(); }
    catch (e) { setError(e.message); }
  };
  const textField = (name, label, type = "text", required = false) => <label key={name}>{label}<input type={type} value={form[name] ?? ""} onChange={(e) => setValue(name, e.target.value)} required={required} /></label>;
  const selectField = (name, label, options, required = false) => <label key={name}>{label}<select value={form[name] ?? ""} onChange={(e) => setValue(name, e.target.value)} required={required}><option value="">Choose…</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>;
  const areaField = (name, label) => <label key={name}>{label}<textarea rows={2} value={form[name] ?? ""} onChange={(e) => setValue(name, e.target.value)} /></label>;
  const periodOptions = [["morning", "Morning"], ["afternoon", "Afternoon"], ["evening", "Evening"]];
  const resultOptions = [["interested", "Interested"], ["negotiation", "Negotiation"], ["contacted", "Reached – response pending"], ["no_answer", "No answer"], ["follow_up_required", "Needs follow-up"], ["price_high", "Price too high"], ["better_deal_elsewhere", "Better deal elsewhere"], ["not_interested", "Not interested"], ["booked", "Booked"], ["other", "Other"]];
  const reasonOptions = [["better_deal_elsewhere", "Got a better deal elsewhere"], ["price", "Price issue"], ["location", "Location"], ["unit_or_layout", "Unit type or layout"], ["financing", "Financing issue"], ["timing", "Timing"], ["purchased_elsewhere", "Purchased elsewhere"], ["other", "Other"]];
  const reasonLabels = Object.fromEntries(reasonOptions);
  const statusLabels = Object.fromEntries(VISIT_STATUS);

  return <section className="customer-management">
    <header className="page-head"><div><h2>Customers</h2><p className="muted">Customer details, property interests, visits, and follow-up history.</p></div><div className="customer-header-actions">
      {["owner", "manager", "sales"].includes(user.role) && <form className="customer-id-lookup customer-page-lookup" onSubmit={findWebsiteCustomer}>
        <label>Find website customer by ID<input inputMode="numeric" value={customerLookupId} onChange={(event) => setCustomerLookupId(event.target.value)} placeholder="Customer ID" required /></label>
        <button disabled={lookupBusy}>{lookupBusy ? "Searching…" : "Find"}</button>
      </form>}
      <button className="primary" onClick={createCustomer}>＋ New customer</button>
    </div></header>
    {lookupMessage && <p className={lookupMessage.startsWith("Found ") ? "customer-lookup-result lookup-success" : "customer-lookup-result lookup-error"} role="status">{lookupMessage}</p>}
    {error && <p className="error">{error}</p>}
    {form && <form className="form customer-editor" onSubmit={save}>
      <h3>{form.mode === "customer" ? "New customer" : form.id ? "Edit visit and follow-ups" : "Add visit and follow-ups"}</h3>
      {form.mode === "customer" ? <>{textField("name", "Customer name", "text", true)}{textField("phone", "Mobile number", "tel", true)}{textField("email", "Email", "email")}{areaField("notes", "Notes")}</> : <>
        {selectField("customer", "Customer", customers.map((c) => [String(c.id), `${c.name} (${c.phone})`]), true)}
        {selectField("site", "Project / site", sites.map((s) => [String(s.id), s.name]), true)}
        {textField("visited_on", "Visit date", "date", true)}{selectField("visit_period", "Time of day", periodOptions, true)}
        {selectField("property_kind", "Looking for", [["flat_1bhk", "Flat · 1 BHK"], ["flat_2bhk", "Flat · 2 BHK"], ["flat_3bhk", "Flat · 3 BHK"], ["shop", "Shop"], ["plot", "Plot"], ["bungalow", "Bungalow"], ["office", "Office"], ["other", "Other"]])}
        {textField("budget", "Budget (₹)", "number")}{areaField("requirements", "Requirements")}
        {selectField("status", "Lead status", VISIT_STATUS, true)}{textField("next_followup", "Next follow-up date", "date")}{selectField("next_followup_period", "Next follow-up time", periodOptions)}
        <details className="customer-editor-more"><summary>Follow-up responses and second visit</summary><div>
          {textField("followup_on", "Follow-up 1 date", "date")}{selectField("followup_result", "Customer response 1", resultOptions)}{areaField("followup_details", "Response details 1")}
          {textField("second_followup_on", "Follow-up 2 date", "date")}{selectField("second_followup_result", "Customer response 2", resultOptions)}{areaField("second_followup_details", "Response details 2")}
          {selectField("not_interested_reason", "Reason not interested", reasonOptions)}{textField("second_visit_on", "Second site visit date", "date")}
          {selectField("second_visit_period", "Second site visit time", periodOptions)}{areaField("second_visit_notes", "Second visit notes")}{areaField("notes", "Other notes")}
        </div></details>
      </>}
      <div className="form-actions"><button className="primary">Save</button><button type="button" onClick={() => setForm(null)}>Cancel</button></div>
    </form>}
    <div className="customer-record-list">{customers.map((customer) => <article className="customer-record" key={customer.id}>
      <header><div><h3>{customer.name} <span>· {customer.phone}</span></h3><p>{customer.email || "No email"} · {customer.visit_count} visits · {customer.sites_visited || "No sites visited"}</p></div><div className="customer-record-actions"><button onClick={() => editLatestVisit(customer)}>Edit</button><button className="danger" onClick={() => deleteCustomer(customer)}>Delete customer</button></div></header>
      <div className="customer-record-bookings"><strong>Booked homes:</strong> {customer.booked_homes?.length ? customer.booked_homes.join(", ") : "No bookings"}</div>
      {!customer.visits?.length ? <p className="muted">No visit details yet. Use Edit to add a visit.</p> : <div className="customer-activity-list">
        {customer.visits.map((visit) => <details key={visit.id}>
          <summary><strong>{visit.site_name} · {visit.visited_on}</strong><span>{visit.property_kind || "Property enquiry"} · {statusLabels[visit.status] || visit.status}</span><button type="button" onClick={(event) => { event.preventDefault(); editLatestVisit(customer, visit); }}>Edit</button></summary>
          <div className="customer-activity-body">
            <span>Time: {visit.visit_period || "—"} · Budget: {visit.budget ? inr(visit.budget) : "—"}</span><span>Requirements: {visit.requirements || "—"}</span>
            <span>Follow-up 1: {visit.followup_on || "—"} · {visit.followup_result || "Not recorded"}{visit.followup_details ? ` · ${visit.followup_details}` : ""}</span>
            <span>Follow-up 2: {visit.second_followup_on || "—"} · {visit.second_followup_result || "Not recorded"}{visit.second_followup_details ? ` · ${visit.second_followup_details}` : ""}</span>
            <span>Next follow-up: {visit.next_followup || "—"}{visit.next_followup_period ? ` (${visit.next_followup_period})` : ""} · Reason not interested: {reasonLabels[visit.not_interested_reason] || "—"}</span>
            <span>Second site visit: {visit.second_visit_on || "—"}{visit.second_visit_period ? ` (${visit.second_visit_period})` : ""}{visit.second_visit_notes ? ` · ${visit.second_visit_notes}` : ""}</span>
            {visit.notes && <span>Other notes: {visit.notes}</span>}
          </div>
        </details>)}
      </div>}
    </article>)}</div>
  </section>;
};

export const VisitsPage = () => {
  const [responseFilter, setResponseFilter] = useState("");
  const [followupFilter, setFollowupFilter] = useState("");
  const [timeFilter, setTimeFilter] = useState("");
  const [customerLookupId, setCustomerLookupId] = useState("");
  const [customerLookup, setCustomerLookup] = useState(null);
  const [lookupMessage, setLookupMessage] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const findCustomer = async (event) => {
    event.preventDefault(); setLookupMessage(""); setCustomerLookup(null); setLookupBusy(true);
    try {
      const matches = await api(`/customers/?lookup_id=${encodeURIComponent(customerLookupId.trim())}`);
      if (!matches.length) setLookupMessage("No website customer found with that ID. Check the number with the customer.");
      else { setCustomerLookup(matches[0]); setLookupMessage(`Found ${matches[0].name} · ${matches[0].phone}. Select this customer in the visit form below.`); }
    } catch (error) { setLookupMessage(error.message); }
    finally { setLookupBusy(false); }
  };
  const responseOptions = [["interested", "Interested"], ["negotiation", "Negotiation"], ["price_high", "Price too high"],
    ["better_deal_elsewhere", "Better deal elsewhere"], ["follow_up_required", "Needs follow-up"], ["not_interested", "Not interested"], ["booked", "Booked"], ["no_answer", "No answer"], ["other", "Other"]];
  const responseLabels = Object.fromEntries(responseOptions);
  const headerControls = <>
    <form className="customer-id-lookup" onSubmit={findCustomer}>
      <label>Find website customer by ID<input inputMode="numeric" value={customerLookupId} onChange={(event) => setCustomerLookupId(event.target.value)} placeholder="Customer ID" required /></label>
      <button disabled={lookupBusy}>{lookupBusy ? "Searching…" : "Find"}</button>
      {lookupMessage && <p role="status" className={customerLookup ? "lookup-success" : "lookup-error"}>{lookupMessage}</p>}
    </form>
    <label className="visit-filter">Customer response<select value={responseFilter} onChange={(e) => setResponseFilter(e.target.value)}><option value="">All responses</option>{responseOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label className="visit-filter">Follow-up<select value={followupFilter} onChange={(e) => setFollowupFilter(e.target.value)}><option value="">All follow-ups</option><option value="needed">Needs follow-up</option><option value="none">No follow-up scheduled</option></select></label>
    <label className="visit-filter">Follow-up time<select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value)}><option value="">Any time</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option></select></label>
  </>;
  const rowFilter = (visit) => {
    const responseMatches = !responseFilter || visit.followup_result === responseFilter || visit.second_followup_result === responseFilter || visit.status === responseFilter || (responseFilter === "price_high" && visit.not_interested_reason === "price") || (responseFilter === "better_deal_elsewhere" && visit.not_interested_reason === "better_deal_elsewhere");
    const hasFollowup = Boolean(visit.next_followup);
    const followupMatches = !followupFilter || (followupFilter === "needed" ? hasFollowup : !hasFollowup);
    return responseMatches && followupMatches && (!timeFilter || visit.next_followup_period === timeFilter);
  };
  return <ResourcePage
    title="Visits & follow-ups" endpoint="/visits/" write={["owner", "manager", "sales"]}
    hint="Customer, visit date, response, and scheduled follow-up. Select Edit to update a record."
    headerControls={headerControls} rowFilter={rowFilter} lookupExtras={{ customer: customerLookup ? [customerLookup] : [] }}
    columns={[
      { key: "customer_name", label: "Customer" }, { key: "customer_phone", label: "Mobile", render: (visit) => visit.customer_phone ? <a href={`tel:${visit.customer_phone}`}>{visit.customer_phone}</a> : "—" }, { key: "site_name", label: "Site" },
      { key: "visited_on", label: "Visit date" }, { key: "visit_period", label: "Visit time", badge: true },
      { key: "followup_result", label: "Customer response", render: (visit) => responseLabels[visit.followup_result] || responseLabels[visit.status] || "Not recorded" },
      { key: "followup_on", label: "Follow-up date" },
      { key: "next_followup", label: "Next follow-up", render: (visit) => visit.next_followup ? `${visit.next_followup}${visit.next_followup_period ? ` · ${visit.next_followup_period}` : ""}` : "—" },
      { key: "second_visit_on", label: "Second visit" },
    ]}
    fields={[
      { name: "customer", label: "Customer", required: true, fk: { endpoint: "/customers/", label: (c) => `${c.name} (${c.phone})` } },
      { name: "site", label: "Site visited", required: true, fk: SITE_FK },
      { name: "visited_on", label: "Visit date", type: "date", required: true },
      { name: "visit_period", label: "Time of day", required: true, options: [["morning", "Morning"], ["afternoon", "Afternoon"], ["evening", "Evening"]] },
      { name: "property_kind", label: "Looking for", options: [["flat_1bhk", "Flat · 1 BHK"], ["flat_2bhk", "Flat · 2 BHK"], ["flat_3bhk", "Flat · 3 BHK"], ["shop", "Shop"], ["plot", "Plot"], ["bungalow", "Bungalow"], ["office", "Office"], ["other", "Other"]] }, { name: "budget", label: "Budget (₹)", type: "number" },
      { name: "requirements", label: "Requirements", type: "textarea" },
      { name: "status", label: "Status", required: true, options: VISIT_STATUS },
      { name: "followup_on", label: "Follow-up date", type: "date" },
      { name: "followup_result", label: "Customer response", options: responseOptions },
      { name: "next_followup", label: "Next follow-up date (if needed)", type: "date" },
      { name: "next_followup_period", label: "Next follow-up time", options: [["morning", "Morning"], ["afternoon", "Afternoon"], ["evening", "Evening"]] },
      { name: "not_interested_reason", label: "Reason not interested (if applicable)", options: [["better_deal_elsewhere", "Got a better deal elsewhere"], ["price", "Price issue"], ["location", "Location"], ["unit_or_layout", "Unit type or layout"], ["financing", "Financing issue"], ["timing", "Timing"], ["purchased_elsewhere", "Purchased elsewhere"], ["other", "Other"]] },
      { name: "second_visit_on", label: "Second site visit date", type: "date" },
      { name: "second_visit_period", label: "Second site visit time", options: [["morning", "Morning"], ["afternoon", "Afternoon"], ["evening", "Evening"]] },
    ]}
  />
};

export const DuesPage = () => (
  <ResourcePage
    title="Installments" endpoint="/installments/" write={["owner", "manager", "sales", "accounts"]} noEdit
    hint="Schedule the next customer payment here. Customers can see due dates, amounts, and payments in their account."
    columns={[
      { key: "due_date", label: "Due date" }, { key: "customer_name", label: "Customer" }, { key: "unit_label", label: "Unit" },
      { label: "Amount", render: (i) => inr(i.amount) }, { label: "Paid", render: (i) => inr(i.paid_amount) },
      { label: "Remaining", render: (i) => inr(i.remaining) },
      { label: "Status", render: (i) => Number(i.remaining) <= 0 ? "Paid" : i.is_delayed ? "Delayed" : i.due_date < new Date().toISOString().slice(0, 10) ? "Overdue" : "Scheduled" },
    ]}
    fields={[
      { name: "booking", label: "Customer booking", required: true, fk: { endpoint: "/bookings/", label: (b) => `${b.customer_name} · ${b.site_name} · ${b.unit_label}` } },
      { name: "due_date", label: "Next installment date", type: "date", required: true },
      { name: "amount", label: "Installment amount (₹)", type: "number", required: true },
    ]}
    rowActions={[{
      label: "Record payment",
      show: (i, u) => Number(i.remaining) > 0 && ["owner", "manager", "sales", "accounts"].includes(u.role),
      run: async (i) => {
        const amount = window.prompt("Amount received (₹)?", i.remaining);
        if (amount) await api(`/installments/${i.id}/pay/`, { method: "POST", body: { amount } });
      },
    }]}
  />
);

export const CashHandoversPage = () => {
  const { user } = useAuth();
  const [sites, setSites] = useState([]); const [bookings, setBookings] = useState([]);
  const [handoverRows, setHandoverRows] = useState([]); const [managers, setManagers] = useState([]);
  const [summary, setSummary] = useState({ collections: [], collection_total: 0, expenses: [], expense_total: 0, cash_expense_total: 0, pending_expense_total: 0, manager_receipts: [], manager_cash_received_total: 0, manager_cash_expense_total: 0, sales_cash_expense_total: 0 });
  const [site, setSite] = useState(""); const [day, setDay] = useState(new Date().toISOString().slice(0, 10));
  const [payment, setPayment] = useState({ booking: "", amount: "", method: "cash", notes: "" });
  const [manager, setManager] = useState(""); const [handoverAmount, setHandoverAmount] = useState("0"); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const loadBase = useCallback(async () => {
    try { const [siteRows, bookingRows] = await Promise.all([api("/sites/"), api("/bookings/")]); setSites(siteRows); setBookings(bookingRows); if (!site && siteRows.length) setSite(String(siteRows[0].id)); }
    catch (e) { setError(e.message); }
  }, [site]);
  useEffect(() => { loadBase(); }, [loadBase]);
  const refresh = useCallback(async () => {
    if (!site || !day) return;
    try {
      const [daily, rows, managerRows] = await Promise.all([
        api(`/cash-collections/daily-summary/?site=${site}&date=${day}`),
        api(`/cash-handovers/?site=${site}&date=${day}`),
        api(`/cash-handovers/managers/?site=${site}`),
      ]);
      setSummary(daily); setHandoverRows(rows); setManagers(managerRows);
    } catch (e) { setError(e.message); }
  }, [site, day]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    const unhandedTotal = summary.collections.filter((c) => !c.handed_over).reduce((sum, c) => sum + Number(c.amount), 0);
    const received = user.role === "manager" ? Number(summary.manager_cash_received_total || 0) : unhandedTotal;
    const expenses = user.role === "manager" ? Number(summary.manager_cash_expense_total || 0) : Number(summary.sales_cash_expense_total || 0);
    setHandoverAmount(String(Math.max(0, received - expenses)));
  }, [summary.collections, summary.manager_cash_received_total, summary.manager_cash_expense_total, summary.sales_cash_expense_total, user.role]);
  const siteBookings = bookings.filter((b) => String(b.site) === site && Number(b.dues) > 0);
  const labels = { pending_manager: "Waiting for manager", with_manager: "Received by manager", pending_owner: "Waiting for owner", complete: "Received by owner" };
  const run = async (path, body) => { setError(""); setBusy(true); try { await api(path, { method: "POST", body }); await refresh(); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const addPayment = async (event) => {
    event.preventDefault(); setError(""); setBusy(true);
    try { await api("/cash-collections/", { method: "POST", body: { ...payment, booking: Number(payment.booking), amount: Number(payment.amount), date: day } }); setPayment({ booking: "", amount: "", method: "cash", notes: "" }); await refresh(); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const submitHandover = (event) => {
    event.preventDefault();
    const body = { site: Number(site), date: day, amount: Number(handoverAmount) };
    if (user.role === "sales") body.manager = Number(manager);
    run("/cash-handovers/", body);
  };
  const unhanded = summary.collections.filter((c) => !c.handed_over).length;
  const flowSteps = user.role === "sales"
    ? ["Record customer payments", "Log your cash expenses", "Hand the net amount to your Manager"]
    : user.role === "manager"
      ? ["Confirm Sales cash received", "Log site cash expenses", "Hand the net amount to the Owner"]
      : ["Review the Manager's daily handover", "Confirm the amount received"];
  return <section className="daily-cash-page">
    <header className="page-head daily-cash-heading"><div><span className="daily-cash-eyebrow">CASH DESK · {user.role.toUpperCase()}</span><h2>Daily cash</h2><p className="muted">Follow collections, expenses, and the end-of-day handover for one project and date.</p></div>
      <div className="daily-cash-filters"><label>Site<select value={site} onChange={(e) => setSite(e.target.value)}>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Date<input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label></div>
    </header>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="cash-flow-steps">{flowSteps.map((step, index) => <div className="cash-flow-step" key={step}><span>{index + 1}</span><strong>{step}</strong></div>)}</div>
    <div className="daily-cash-totals">
      {user.role === "manager" ? <>
        <article className="cash-total-in"><span>Received from Sales</span><strong>{inr(summary.manager_cash_received_total)}</strong><small>{summary.manager_receipts.length} confirmed batch{summary.manager_receipts.length === 1 ? "" : "es"}</small></article>
        <article className="cash-total-out"><span>Manager cash expenses</span><strong>{inr(summary.manager_cash_expense_total)}</strong><small>Approved entries for this site and date</small></article>
        <article className="cash-total-net"><span>Suggested amount to Owner</span><strong>{inr(Math.max(0, Number(summary.manager_cash_received_total || 0) - Number(summary.manager_cash_expense_total || 0)))}</strong><small>Received minus manager cash expenses</small></article>
      </> : <>
        <article className="cash-total-in"><span>Customer payments</span><strong>{inr(summary.collection_total)}</strong><small>{summary.collections.length} payment{summary.collections.length === 1 ? "" : "s"} recorded</small></article>
        <article className="cash-total-out"><span>Approved expenses</span><strong>{inr(summary.expense_total)}</strong><small>{inr(summary.pending_expense_total)} pending approval</small></article>
        <article className="cash-total-net"><span>{user.role === "owner" ? "Net site activity" : "Unhanded payments"}</span><strong>{user.role === "owner" ? inr(Number(summary.collection_total) - Number(summary.expense_total)) : inr(summary.collections.filter((c) => !c.handed_over).reduce((sum, c) => sum + Number(c.amount), 0))}</strong><small>{user.role === "owner" ? "Payments minus approved expenses" : `${unhanded} payment${unhanded === 1 ? "" : "s"} not yet handed over`}</small></article>
      </>}
    </div>
    <div className="cash-entry-grid">
    {user.role === "sales" && <>
      <form className="form daily-cash-form cash-action-card" onSubmit={addPayment}><div className="cash-action-heading"><span className="cash-action-icon">＋</span><div><h3>Record customer payment</h3><p>Link the amount received to the customer's booked home.</p></div></div>
        <label>Customer · home<select required value={payment.booking} onChange={(e) => setPayment({ ...payment, booking: e.target.value })}><option value="">Choose a booked home</option>{siteBookings.map((b) => <option key={b.id} value={b.id}>{b.customer_name} · {b.unit_label} · due {inr(b.dues)}</option>)}</select></label>
        <label>Amount received (₹)<input type="number" min="0.01" step="0.01" required value={payment.amount} onChange={(e) => setPayment({ ...payment, amount: e.target.value })} /></label>
        <label>Payment method<select value={payment.method} onChange={(e) => setPayment({ ...payment, method: e.target.value })}><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank transfer</option><option value="cheque">Cheque</option></select></label>
        <label>Note (optional)<input value={payment.notes} onChange={(e) => setPayment({ ...payment, notes: e.target.value })} /></label>
        <button className="primary" disabled={busy || !site}>Add payment</button>
      </form>
    </>}
    {["sales", "manager"].includes(user.role) && <form className="form daily-expense-form cash-action-card" onSubmit={async (event) => {
      event.preventDefault(); setError(""); setBusy(true);
      const formNode = event.currentTarget;
      const form = new FormData(formNode);
      try {
        await api("/transactions/", { method: "POST", body: { site: Number(site), date: day, kind: "out", category: form.get("category"), amount: Number(form.get("amount")), method: form.get("method"), remarks: form.get("remarks") } });
        formNode.reset(); await refresh();
      } catch (e) { setError(e.message); } finally { setBusy(false); }
    }}><div className="cash-action-heading"><span className="cash-action-icon">−</span><div><h3>Record a cash expense</h3><p>Log what you spent. Your name and date are recorded automatically.</p></div></div>
      <label>Expense type<select name="category" required><option value="">Choose expense</option>{["Cement", "Steel", "Sand", "Labour", "Contractor", "Machinery", "Transport", "Electricity", "Office", "Other"].map((x) => <option key={x}>{x}</option>)}</select></label>
      <label>Amount used (₹)<input name="amount" type="number" min="0.01" step="0.01" required /></label>
      <label>Paid by<select name="method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank transfer</option><option value="cheque">Cheque</option></select></label>
      <label>What was it used for?<input name="remarks" maxLength="255" placeholder="Short reason or detail" /></label>
      <button className="primary" disabled={busy || !site}>Save expense (no approval required)</button>
    </form>}
    </div>
    <section className="resource-table-wrap"><h3>Customer payments for this site and date</h3><div className="table-scroll"><table><thead><tr><th>Customer</th><th>Mobile</th><th>Home</th><th>Method</th><th>Amount</th><th>Note / entered by</th><th>Handover</th></tr></thead><tbody>
      {summary.collections.length ? summary.collections.map((c) => <tr key={c.id}><td>{c.customer}</td><td>{c.phone}</td><td>{c.home}</td><td>{c.method}</td><td>{inr(c.amount)}</td><td>{c.notes || c.entered_by}</td><td>{c.handed_over ? "Included in batch" : "Not handed over"}</td></tr>) : <tr><td colSpan="7">No payments recorded for this date.</td></tr>}
    </tbody></table></div></section>
    <section className="resource-table-wrap daily-expenses"><h3>Site expenses for this date <small>(cash expenses by you reduce your suggested handover)</small></h3><div className="table-scroll"><table><thead><tr><th>Expense</th><th>Details</th><th>Used by</th><th>Status</th><th>Amount</th></tr></thead><tbody>
      {summary.expenses.length ? summary.expenses.map((x, i) => <tr key={`${x.category}-${i}`}><td>{x.category}</td><td>{x.remarks || "—"}</td><td>{x.used_by || "Unknown"}</td><td>{x.status === "approved" ? "Approved" : "Pending approval"}</td><td>{inr(x.amount)}</td></tr>) : <tr><td colSpan="5">No expenses recorded for this date.</td></tr>}
    </tbody></table></div></section>
    {user.role === "sales" && <form className="form daily-handover-form cash-handover-card" onSubmit={submitHandover}><div className="cash-action-heading"><span className="cash-action-icon">↗</span><div><h3>End-of-day handover to Manager</h3><p>Enter the cash physically handed over. The Manager will confirm receipt.</p></div></div><p className="muted">{unhanded} payment{unhanded === 1 ? "" : "s"} · collected {inr(summary.collections.filter((c) => !c.handed_over).reduce((sum, c) => sum + Number(c.amount), 0))} · my cash expenses {inr(summary.sales_cash_expense_total)}</p>
      <label>Cash amount handed to manager (₹)<input type="number" min="0" max={summary.collections.filter((c) => !c.handed_over).reduce((sum, c) => sum + Number(c.amount), 0)} step="0.01" required value={handoverAmount} onChange={(e) => setHandoverAmount(e.target.value)} /></label>
      <label>Site manager<select required value={manager} onChange={(e) => setManager(e.target.value)}><option value="">Choose manager</option>{managers.map((m) => <option key={m.id} value={m.id}>{m.username}</option>)}</select></label>
      <button className="primary" disabled={busy || !unhanded || !manager || Number(handoverAmount) < 0}>Submit handover for manager receipt</button>
    </form>}
    {user.role === "manager" && <form className="form daily-handover-form cash-handover-card" onSubmit={submitHandover}><div className="cash-action-heading"><span className="cash-action-icon">↗</span><div><h3>End-of-day handover to Owner</h3><p>Enter the cash physically handed over. The Owner will confirm receipt.</p></div></div><p className="muted">{summary.manager_receipts.length} Sales handover{summary.manager_receipts.length === 1 ? "" : "s"} received · total {inr(summary.manager_cash_received_total)} · site manager cash expenses {inr(summary.manager_cash_expense_total)}</p>
      <label>Cash amount handed to owner (₹)<input type="number" min="0" max={summary.manager_cash_received_total} step="0.01" required value={handoverAmount} onChange={(e) => setHandoverAmount(e.target.value)} /></label>
      <button className="primary" disabled={busy || !summary.manager_receipts.length || Number(handoverAmount) < 0}>Submit daily handover to owner</button>
    </form>}
    <section className="resource-table-wrap"><h3>Handover approvals</h3><div className="table-scroll"><table><thead><tr><th>Date</th><th>Site</th><th>Responsible manager</th><th>Payments / batches</th><th>Collected / received</th><th>Handed over</th><th>Status</th><th>Action</th></tr></thead><tbody>
      {handoverRows.length ? handoverRows.map((h) => <tr key={h.id}><td>{h.date}</td><td>{h.site_name}</td><td>{h.manager_name || "—"}</td><td>{h.collection_count}</td><td>{inr(h.total_collected)}</td><td>{inr(h.amount)}</td><td><span className={`handover-status handover-${h.status}`}>{labels[h.status] || h.status}</span></td><td>
        {user.role === "manager" && String(h.manager) === String(user.id) && h.status === "pending_manager" && <button disabled={busy} onClick={() => run(`/cash-handovers/${h.id}/confirm-manager-receipt/`)}>Confirm cash received</button>}
        {user.role === "owner" && h.status === "pending_owner" && <button disabled={busy} onClick={() => run(`/cash-handovers/${h.id}/confirm-owner-receipt/`)}>Confirm owner receipt</button>}
      </td></tr>) : <tr><td colSpan="8">No handovers for this site and date.</td></tr>}
    </tbody></table></div></section>
  </section>;
};

export const FinancePage = () => {
  const [transactions, setTransactions] = useState([]);
  const captureRows = useCallback((items) => setTransactions(items), []);
  const approved = transactions.filter((item) => item.status === "approved");
  const income = approved.filter((item) => item.kind === "in").reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const expenses = approved.filter((item) => item.kind === "out").reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const pendingExpenses = transactions.filter((item) => item.kind === "out" && item.status === "pending");
  const summaryContent = (
    <div className="finance-summary-grid">
      <article><span>Total income</span><strong>{inr(income)}</strong></article>
      <article><span>Total expenses</span><strong>{inr(expenses)}</strong></article>
      <article><span>Net remaining</span><strong className={income - expenses < 0 ? "neg" : "pos"}>{inr(income - expenses)}</strong></article>
      {pendingExpenses.length > 0 && <p className="muted small">{pendingExpenses.length} expense{pendingExpenses.length === 1 ? "" : "s"} ({inr(pendingExpenses.reduce((sum, item) => sum + Number(item.amount || 0), 0))}) pending approval; excluded from totals.</p>}
    </div>
  );
  return <ResourcePage
    title="Income & expenses" endpoint="/transactions/" write={["owner", "manager", "accounts"]}
    hint="Large expenses from accounts staff wait for a manager's approval before they count."
    onRows={captureRows} summaryContent={summaryContent}
    columns={[
      { key: "date", label: "Date" }, { key: "site_name", label: "Site" }, { key: "kind", label: "Type", badge: true },
      { key: "category", label: "Category" }, { label: "Amount", render: (t) => inr(t.amount) },
      { key: "method", label: "Paid by" }, { key: "status", label: "Status", badge: true }, { key: "created_by_name", label: "Entered by" },
    ]}
    fields={[
      { name: "site", label: "Site", fk: SITE_FK, required: true },
      { name: "date", label: "Date", type: "date", required: true },
      { name: "kind", label: "Money in or out", required: true, options: [["in", "Money in"], ["out", "Money out"]] },
      { name: "category", label: "Category", required: true, options: ["Booking amount", "Installment", "Customer collection", "Other income", "Cement", "Steel",
        "Sand", "Labour", "Contractor", "Machinery", "Transport", "Electricity", "Office", "Other"].map((c) => [c, c]) },
      { name: "amount", label: "Amount (₹)", type: "number", required: true },
      { name: "method", label: "Payment method", required: true, options: [["bank", "Bank"], ["cash", "Cash"], ["upi", "UPI"], ["cheque", "Cheque"]] },
      { name: "remarks", label: "Remarks" },
    ]}
    rowActions={[{
      label: "Approve",
      show: (t, u) => t.status === "pending" && ["owner", "manager"].includes(u.role),
      run: (t) => api(`/transactions/${t.id}/approve/`, { method: "POST" }),
    }]}
  />;
};
