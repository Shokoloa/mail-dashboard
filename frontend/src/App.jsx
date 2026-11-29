import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "./api.js";
import Login from "./components/Login.jsx";
import Mailbox from "./Mailbox.jsx";

export default function App() {
  const [session, setSession] = useState({ status: "loading" });

  useEffect(() => {
    async function fetchSession() {
      try {
        const data = await api.me();
        setSession({ status: "in", ...data });
      } catch {
        setSession({ status: "out" });
      }
    }

    fetchSession();
  }, []);

  // Any API call answering 401 (expired session) sends us back to the login screen.
  useEffect(() => {
    const onExpired = () => setSession({ status: "out", expired: true });
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, []);

  async function logout() {
    try {
      await api.logout();
    } catch {
      // The cookie is cleared server-side on a best-effort basis; leave the UI anyway.
    }
    setSession({ status: "out" });
  }

  if (session.status === "loading") {
    return (
      <div className="min-h-dvh flex items-center justify-center text-muted">
        <Loader2 size={20} className="animate-spin" />
      </div>
    );
  }

  if (session.status === "out") {
    return (
      <Login
        notice={session.expired ? "Ta session a expiré, reconnecte-toi." : null}
        onSuccess={(data) => setSession({ status: "in", ...data })}
      />
    );
  }

  return <Mailbox contactAddress={session.contactAddress} onLogout={logout} />;
}