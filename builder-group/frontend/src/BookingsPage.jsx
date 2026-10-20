import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "./api";
import { useAuth } from "./auth";
import { inr } from "./ResourcePage";

const localDate = () => {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
};
const floorName = (floor) => {
  const value = String(floor || "").trim();
  if (!value) return "Floor not set";
  if (/^(g|ground)$/i.test(value)) return "Ground floor";
  if (/^\d+$/.test(value)) {
    const n = Number(value);
    const suffix = n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th";
    return String(n) + suffix + " floor";
  }
  return value;
};

export default function BookingsPage() {
  const { user } = useAuth();
  const canCreate = ["owner", "manager", "sales"].includes(user.role);
  const [customers, setCustomers] = useState([]);
  const [sites, setSites] = useState([]);
  const [units, setUnits] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [customer, setCustomer] = useState("");
  const [site, setSite] = useState("");
  const [floor, setFloor] = useState(null);
  const [unit, setUnit] = useState("");
  const [agreedPrice, setAgreedPrice] = useState("");
  const [bookingAmount, setBookingAmount] = useState("");
  const [bookedOn, setBookedOn] = useState(localDate);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const result = await Promise.all([api("/customers/"), api("/sites/"), api("/properties/?status=available"), api("/bookings/")]);
      setCustomers(result[0]); setSites(result[1]); setUnits(result[2]); setBookings(result[3]);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const siteUnits = useMemo(() => units.filter((item) => String(item.site) === String(site)), [units, site]);
  const floors = useMemo(() => [...new Set(siteUnits.map((item) => item.floor ? item.floor.trim() : ""))].sort((a, b) => {
    if (!a) return 1; if (!b) return -1;
    if (/^\d+$/.test(a) && /^\d+$/.test(b)) return Number(a) - Number(b);
    if (/^(g|ground)$/i.test(a)) return -1; if (/^(g|ground)$/i.test(b)) return 1;
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  }), [siteUnits]);
  const floorUnits = floor === null ? [] : siteUnits.filter((item) => (item.floor ? item.floor.trim() : "") === floor);
  const selectedUnit = siteUnits.find((item) => String(item.id) === String(unit));
  const selectedSite = sites.find((item) => String(item.id) === String(site));

  const chooseSite = (value) => { setSite(value); setFloor(null); setUnit(""); setAgreedPrice(""); };
  const chooseFloor = (value) => { setFloor(value); setUnit(""); setAgreedPrice(""); };
  const chooseUnit = (item) => { setUnit(String(item.id)); setAgreedPrice(String(item.list_price || "")); };

  const save = async (event) => {
    event.preventDefault(); setError("");
    if (!customer || !unit) { setError("Choose a customer and an available home."); return; }
    setSaving(true);
    try {
      await api("/bookings/", { method: "POST", body: {
        customer: Number(customer), unit: Number(unit), agreed_price: agreedPrice,
        booking_amount: bookingAmount || 0, booked_on: bookedOn,
      }});
      setUnit(""); setAgreedPrice(""); setBookingAmount(""); setBookedOn(localDate());
      await load();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  return (
    <section className="booking-workspace">
      <header className="booking-page-heading">
        <div><p className="booking-eyebrow">SALES DESK / ALLOCATION</p><h2>Book a home</h2><p>Choose a project, select a floor, then pick an available home.</p></div>
        <Link to="/units" className="booking-inventory-link">Manage unit inventory <span>↗</span></Link>
      </header>
      {error && <p className="error">{error}</p>}
      {canCreate && <form className="booking-form" onSubmit={save}>
        <div className="booking-form-row">
          <label>Customer<select required value={customer} onChange={(e) => setCustomer(e.target.value)}><option value="">Select customer…</option>{customers.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.phone})</option>)}</select></label>
          <label>Project / site<select required value={site} onChange={(e) => chooseSite(e.target.value)}><option value="">Select site first…</option>{sites.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Booking date<input required type="date" value={bookedOn} onChange={(e) => setBookedOn(e.target.value)} /></label>
        </div>

        {!site && <div className="booking-step-hint"><span>1</span><div><strong>Select a project first</strong><p>Available floors and homes will appear after you choose a site.</p></div></div>}
        {site && <section className="booking-picker">
          <div className="booking-picker-heading"><div><p className="booking-eyebrow">{selectedSite ? selectedSite.name : ""}</p><h3>Choose a floor</h3></div><span>{siteUnits.length} available {siteUnits.length === 1 ? "home" : "homes"}</span></div>
          {siteUnits.length === 0 ? <div className="booking-no-units"><span>⌂</span><div><strong>No available homes at this site yet</strong><p>Ask a manager to add the floor and home numbers in Unit inventory. Once added, they’ll appear here for booking.</p></div><Link to="/units">Open unit inventory →</Link></div> : <>
            <div className="booking-floor-tabs" role="group" aria-label="Select floor">
              {floors.map((item) => <button type="button" key={item || "unset"} className={floor === item ? "selected" : ""} onClick={() => chooseFloor(item)}>{floorName(item)}<span>{siteUnits.filter((u) => (u.floor ? u.floor.trim() : "") === item).length}</span></button>)}
            </div>
            {floor === null ? <div className="booking-floor-prompt">Choose a floor above to see its available homes.</div> : <>
              <div className="booking-unit-heading"><h4>{floorName(floor)} · Available homes</h4><span>Choose one home</span></div>
              <div className="booking-unit-grid">{floorUnits.map((item) => <button type="button" key={item.id} className={"booking-unit-card " + (String(item.id) === String(unit) ? "selected" : "")} onClick={() => chooseUnit(item)}>
                <span className="booking-unit-available"><i /> Available</span><strong>{item.unit_no}</strong><span className="booking-unit-kind">{item.kind}</span><span className="booking-unit-price">{Number(item.list_price) > 0 ? inr(item.list_price) : "Price to be agreed"}</span>
              </button>)}</div>
            </>}
          </>}
        </section>}

        {selectedUnit && <div className="booking-payment-fields">
          <div className="booking-selected-home"><span>SELECTED HOME</span><strong>{selectedSite ? selectedSite.name : ""} · {floorName(selectedUnit.floor)} · {selectedUnit.unit_no}</strong></div>
          <label>Agreed price (₹)<input required type="number" min="0" step="any" value={agreedPrice} onChange={(e) => setAgreedPrice(e.target.value)} /></label>
          <label>Booking amount received (₹)<input type="number" min="0" step="any" value={bookingAmount} onChange={(e) => setBookingAmount(e.target.value)} /></label>
          <button className="primary booking-submit" disabled={saving}>{saving ? "Saving…" : "Confirm booking"}</button>
        </div>}
      </form>}

      <section className="booking-records">
        <div className="booking-records-heading"><div><p className="booking-eyebrow">RECENT ACTIVITY</p><h3>Bookings</h3></div><span>{bookings.length} total</span></div>
        {loading ? <p className="muted">Loading bookings…</p> : bookings.length === 0 ? <div className="booking-records-empty">No bookings recorded yet.</div> : (
          <div className="table-wrap"><table><thead><tr><th>Date</th><th>Customer</th><th>Site</th><th>Floor / home</th><th>Agreed price</th><th>Collected</th><th>Still due</th><th>Next installment</th></tr></thead><tbody>
            {bookings.map((item) => <tr key={item.id}><td>{item.booked_on}</td><td>{item.customer_name}</td><td>{item.site_name}</td><td>{item.floor ? floorName(item.floor) + " · " : ""}{item.unit_label}</td><td>{inr(item.agreed_price)}</td><td>{inr(item.collected)}</td><td>{inr(item.dues)}</td><td>{item.next_installment_date || "Not scheduled"}</td></tr>)}
          </tbody></table></div>
        )}
      </section>
    </section>
  );
}
