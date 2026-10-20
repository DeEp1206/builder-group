import { useEffect, useState } from "react";
import { NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { api } from "./api";
import { AuthCtx } from "./auth";
import Dashboard from "./Dashboard";
import Login from "./Login";
import CustomerPortal from "./CustomerPortal";
import AccountRequestsPage from "./AccountRequestsPage";
import { BookingsPage, CashHandoversPage, CustomersPage, DuesPage, FinancePage, SitesPage, UnitsPage, VisitsPage } from "./pages";

const ALL = ["owner", "manager", "sales", "accounts"];
const NAV = [
  ["/", "Dashboard", ALL, <Dashboard />],
  ["/sites", "Sites", ALL, <SitesPage />],
  ["/units", "Units", ALL, <UnitsPage />],
  ["/customers", "Customers", ALL, <CustomersPage />],
  ["/visits", "Visits & follow-ups", ["owner", "manager", "sales"], <VisitsPage />],
  ["/bookings", "Bookings", ALL, <BookingsPage />],
  ["/cash-handovers", "Collections & handovers", ["owner", "manager", "sales"], <CashHandoversPage />],
  ["/installments", "Installments", ["owner", "manager", "sales", "accounts"], <DuesPage />],
  ["/finance", "Income & expenses", ["owner", "manager", "accounts"], <FinancePage />],
  ["/account-requests", "Access requests", ["owner"], <AccountRequestsPage />],
];

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!localStorage.getItem("access")) return setReady(true);
    api("/me/").then(setUser).catch(() => localStorage.clear()).finally(() => setReady(true));
  }, []);

  const logout = () => { localStorage.clear(); setUser(null); navigate("/login"); };
  if (!ready) return null;
  if (!user) return <Login onDone={(u) => { setUser(u); navigate("/"); }} />;
  if (user.role === "customer") return <CustomerPortal user={user} onLogout={logout} />;

  const links = NAV.filter(([, , roles]) => roles.includes(user.role));
  return (
    <AuthCtx.Provider value={{ user }}>
      <div className={`shell ${user.role === "sales" ? "shell-sales" : ""}`}>
        <aside>
          <div className="tape" />
          <h1>Builder Group</h1>
          <nav>
            {links.map(([to, label]) => <NavLink key={to} to={to} end={to === "/"}>{label}</NavLink>)}
          </nav>
          <div className="who">
            <strong>{user.username}</strong><span>{user.role}</span>
            <button onClick={logout}>Sign out</button>
          </div>
        </aside>
        <main>
          <Routes>
            {links.map(([to, , , el]) => <Route key={to} path={to} element={el} />)}
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </main>
      </div>
    </AuthCtx.Provider>
  );
}
