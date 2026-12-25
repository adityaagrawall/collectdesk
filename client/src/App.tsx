import { FormEvent, useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import { api, TOKEN_KEY } from "./api.ts";
import { EmptyState, ErrorState, Loading, ToastProvider } from "./components/ui.tsx";
import { useLoad } from "./lib/util.ts";
import CallListPage from "./pages/CallListPage.tsx";
import CustomerDetailPage from "./pages/CustomerDetailPage.tsx";
import CustomersPage from "./pages/CustomersPage.tsx";
import DashboardPage from "./pages/DashboardPage.tsx";

export default function App() {
  const { data, error, reload } = useLoad(api.authStatus);
  if (error) return <ErrorState message={`Cannot reach the server. ${error}`} />;
  if (!data) return <Loading />;
  if (!data.signedIn) return <Login onSignedIn={reload} />;

  return (
    <ToastProvider>
      <div className="shell">
        <aside className="sidebar">
          <span className="brand">
            <i>₹</i>CollectDesk
          </span>
          <nav>
            <NavLink to="/" end>
              Overview
            </NavLink>
            <NavLink to="/calls">Call today</NavLink>
            <NavLink to="/customers">Customers</NavLink>
          </nav>
          {data.required && (
            <button
              onClick={() => {
                sessionStorage.removeItem(TOKEN_KEY);
                reload();
              }}
            >
              Sign out
            </button>
          )}
        </aside>
        <main>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/calls" element={<CallListPage />} />
            <Route path="/customers" element={<CustomersPage />} />
            <Route path="/customers/:id" element={<CustomerDetailPage />} />
            <Route path="*" element={<EmptyState title="Page not found" />} />
          </Routes>
        </main>
      </div>
    </ToastProvider>
  );
}

function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    try {
      const { token } = await api.login(password);
      sessionStorage.setItem(TOKEN_KEY, token);
      onSignedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    }
  }

  return (
    <form className="card login" onSubmit={submit}>
      <h1>CollectDesk</h1>
      <label>
        Passcode
        <input name="password" type="password" required autoFocus />
      </label>
      {error && <ErrorState message={error} />}
      <button className="primary">Sign in</button>
    </form>
  );
}
