import { useEffect, useState } from "react";
import { api } from "./api";
import { inr } from "./ResourcePage";

export default function CustomerPortal({ user, onLogout }) {
  const [bookings, setBookings] = useState([]);
  const [customerId, setCustomerId] = useState(user.customer_id || null);
  const [sites, setSites] = useState([]);
  const [error, setError] = useState("");
  const [siteError, setSiteError] = useState("");

  useEffect(() => {
    api("/customer-portal/").then((data) => { setBookings(data.bookings || []); setCustomerId(data.customer_id || user.customer_id || null); }).catch((e) => setError(e.message));
    api("/customer-sites/").then(setSites).catch((e) => setSiteError(e.message));
  }, []);

  return (
    <main className="customer-portal">
      <header className="customer-hero">
        <div className="customer-hero-top">
          <a className="customer-brand" href="/" aria-label="Builder Group home">BUILDER <span>GROUP</span></a>
          <div className="customer-greeting"><span>Welcome, {user.name || user.username}{customerId && <small className="customer-reference">Customer ID: {customerId}</small>}</span><button onClick={onLogout}>Sign out</button></div>
        </div>
        <div className="customer-hero-copy">
          <p className="portal-eyebrow">A BETTER PLACE TO CALL HOME</p>
          <h1>Find a place<br /><em>to belong.</em></h1>
          <p>Explore Builder Group projects, view the brochure, and talk with our team about your next home.</p>
        </div>
        <div className="hero-mark" aria-hidden="true">BG</div>
      </header>

      <nav className="customer-quick-nav" aria-label="Customer pages">
        <a href="#projects">Projects</a>
        <a className="customer-quick-bookings" href="#my-bookings"><span>My bookings</span><strong>{bookings.length}</strong></a>
      </nav>

      <section className="customer-about" aria-labelledby="about-heading">
        <div className="customer-about-copy">
          <p className="portal-eyebrow">BUILDER GROUP</p>
          <h2 id="about-heading">A trusted construction group for homes and businesses in Vadodara</h2>
          <p>A home is more than a place to live. It is the result of a family’s hard work and a space shaped around their hopes. Builder Group works to create comfortable, thoughtfully designed homes and commercial properties in Vadodara.</p>
          <p>From choosing the right location to planning everyday comfort, our focus is on helping customers find a space that fits their needs and their future.</p>
          <h3>Why choose us?</h3>
          <ul>
            <li>Spacious, comfortable homes designed for everyday living.</li>
            <li>Careful attention to aesthetics, quality and practical budgets.</li>
            <li>A growing portfolio of residential and commercial developments across Vadodara.</li>
          </ul>
        </div>
        <div className="customer-about-stats" aria-label="Nyalkaran Group at a glance">
          <div><strong>2,688,088</strong><span>sq. ft. land area</span></div>
          <div><strong>7,354+</strong><span>residential units</span></div>
          <div><strong>5,880,000</strong><span>sq. ft. complete construction</span></div>
          <div><strong>2,415+</strong><span>commercial units</span></div>
          <div><strong>5,455,000</strong><span>sq. ft. running construction</span></div>
          <div><strong>9,769+</strong><span>total units</span></div>
          <div className="customer-about-stat-wide"><strong>6,000+</strong><span>families successfully given possession</span></div>
        </div>
      </section>

      <section className="project-section" id="projects">
        <div className="section-heading">
          <div><p className="portal-eyebrow">OUR PROJECTS</p><h2>Find your next home</h2></div>
          <span>{sites.length} {sites.length === 1 ? "project" : "projects"}</span>
        </div>
        {siteError && <p className="error">{siteError}</p>}
        {!siteError && sites.length === 0 && <div className="portal-empty">New projects will appear here soon.</div>}
        <div className="site-grid">
          {sites.map((site) => {
            const phones = (site.contact_phone || "").split(/[\/,;]/).map((p) => p.trim()).filter(Boolean);
            const whatsapp = (phones[0] || "").replace(/\D/g, "");
            const enquiry = "Hello, I am interested in booking at " + site.name + ". Please share available units and details.";
            const siteName = site.name.toLowerCase();
            const gallery = siteName.includes("shree siddheshwar highness")
              ? ["/images/shree-siddheshwar-highness-facade.jpg", "/images/shree-siddheshwar-highness-interior.jpg"]
              : siteName.includes("shree siddheshwar hillcrest")
                ? ["/images/shree-siddheshwar-hillcrest-facade.jpg", "/images/shree-siddheshwar-hillcrest-aerial.jpg"]
                : [];
            const photos = [site.cover_image, ...gallery].filter(Boolean).slice(0, 3);
            return (
              <article className="site-card" key={site.id}>
                <div className="site-photo site-photo-slideshow">
                  {photos.map((photo, index) => <img key={photo} className="site-photo-slide" style={{ "--slide-index": index }} src={photo} alt={site.name + (index === 2 ? " interior" : " building exterior")} loading={index === 0 ? "eager" : "lazy"} />)}
                  <span className="site-photo-label">NOW WELCOMING ENQUIRIES</span>
                </div>
                <div className="site-card-body">
                  <div className="site-card-heading">
                    <div><p className="site-kicker">{site.city} · {(site.project_type_label || site.project_type || "").toUpperCase()}</p><h3>{site.name}</h3></div>
                    <span className="site-type">{site.project_type_label || "Property"}</span>
                  </div>
                  <p className="site-description">{site.description}</p>
                  <div className="site-amenities">
                    {(site.amenities || []).slice(0, 7).map((amenity) => <span key={amenity}>{amenity}</span>)}
                  </div>
                  <div className="site-location"><span aria-hidden="true">⌖</span><p>{site.address}</p></div>
                  <div className="site-actions">
                    <a className="site-action site-action-primary" href={"https://wa.me/" + whatsapp + "?text=" + encodeURIComponent(enquiry)} target="_blank" rel="noreferrer">Enquire to book <span aria-hidden="true">↗</span></a>
                    <a className="site-action" href={site.brochure_url} target="_blank" rel="noreferrer">View brochure <span aria-hidden="true">↗</span></a>
                    <a className="site-action site-action-map" href={site.map_url} target="_blank" rel="noreferrer">Visit location <span aria-hidden="true">↗</span></a>
                  </div>
                  <div className="site-contact">
                    <span>Talk to our team</span>
                    <div>{phones.map((phone) => <a key={phone} href={"tel:" + phone.replace(/[^+\d]/g, "")}>{phone}</a>)}</div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="my-bookings" id="my-bookings">
        <div className="section-heading">
          <div><p className="portal-eyebrow">YOUR ACCOUNT</p><h2>My bookings</h2></div>
          <span>Private to you</span>
        </div>
        {error && <p className="error">{error}</p>}
        {!error && bookings.length === 0 && (
          <section className="portal-empty">
            <h3>No bookings linked yet</h3>
            <p>Your account is ready. Bookings will appear here once Builder Group links them to your customer record.</p>
          </section>
        )}
        {bookings.map((booking) => (
          <section className="portal-booking" key={booking.id}>
            <div className="portal-booking-head">
              <div><p className="portal-eyebrow">BOOKED {booking.booked_on}</p><h3>{booking.site} · Unit {booking.unit}</h3></div>
              <span className="tag booked">Booked · #{booking.id}</span>
            </div>
            <div className="portal-totals">
              <div><span>Booking amount · received {booking.booked_on}</span><strong>{inr(booking.booking_amount)}</strong></div>
              <div><span>Agreed price</span><strong>{inr(booking.agreed_price)}</strong></div>
              <div><span>Paid</span><strong>{inr(booking.collected)}</strong></div>
              <div><span>Balance due</span><strong>{inr(booking.dues)}</strong></div>
            </div>
            <h4>Payment schedule</h4>
            {booking.installments.length ? (
              <div className="table-wrap"><table><thead><tr><th>Due date</th><th>Amount</th><th>Paid</th><th>Remaining</th><th>Status</th></tr></thead>
                <tbody>{booking.installments.map((item, index) => <tr key={index}><td>{item.due_date}</td><td>{inr(item.amount)}</td><td>{inr(item.paid_amount)}</td><td>{inr(item.remaining)}</td><td>{Number(item.remaining) <= 0 ? "Paid" : item.is_delayed ? "Delayed" : item.due_date < new Date().toISOString().slice(0, 10) ? "Overdue" : "Scheduled"}</td></tr>)}</tbody>
              </table></div>
            ) : <p className="muted">No installments have been scheduled yet.</p>}
          </section>
        ))}
      </section>
      <footer className="customer-footer">BUILDING SPACES. CREATING BELONGING.</footer>
    </main>
  );
}
