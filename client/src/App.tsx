import { NavLink, Route, Routes } from "react-router-dom";
import CallTodayPage from "./pages/CallTodayPage.tsx";
import CustomersPage from "./pages/CustomersPage.tsx";
import CustomerDetailPage from "./pages/CustomerDetailPage.tsx";

export default function App() {
  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">CollectDesk</span>
        <nav>
          <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
            Call today
          </NavLink>
          <NavLink to="/customers" className={({ isActive }) => (isActive ? "active" : "")}>
            Customers
          </NavLink>
        </nav>
      </header>
      <main className="content">
        <Routes>
          <Route path="/" element={<CallTodayPage />} />
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/customers/:id" element={<CustomerDetailPage />} />
        </Routes>
      </main>
    </div>
  );
}
