import { useState } from "react";
import { Eye, EyeOff, Loader2, Mail } from "lucide-react";
import { api } from "../api.js";
import ThemeToggle from "./ThemeToggle.jsx";

const inputClass = "w-full rounded-lg bg-app border border-line px-3.5 py-2.5 text-sm placeholder:text-muted focus:outline-none focus:border-fg transition-colors";

export default function Login({ onSuccess, notice }) {
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [show, setShow] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    async function submit(e) {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            onSuccess(await api.login(username.trim(), password));
        } catch (err) {
            setError(err.message);
            setPassword("");
            setBusy(false);
        }
    }

    return (
        <div className="min-h-dvh flex items-center justify-center bg-panel px-4 relative">
            <div className="absolute top-4 right-4">
                <ThemeToggle />
            </div>

            <form onSubmit={submit} className="w-full max-w-sm rounded-xl border border-line bg-app p-7 shadow-sm">
                <div className="h-9 w-9 rounded-lg bg-fg text-app flex items-center justify-center mb-5">
                    <Mail size={18} />
                </div>
                <h1 className="text-xl font-semibold tracking-tight">Connexion</h1>
                <p className="text-sm text-muted mt-1 mb-6">Accède à ta boîte de contact.</p>

                {(error || notice) && (
                    <p
                        role="alert"
                        className={`text-sm rounded-lg border px-3 py-2 mb-4 ${error ? "border-danger/30 bg-danger/5 text-danger" : "border-line bg-raised text-muted"
                            }`}
                    >
                        {error || notice}
                    </p>
                )}

                <label className="block text-sm font-medium mb-1.5" htmlFor="username">
                    Identifiant
                </label>
                <input
                    id="username"
                    name="username"
                    autoComplete="username"
                    autoFocus
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className={inputClass}
                />

                <label className="block text-sm font-medium mt-4 mb-1.5" htmlFor="password">
                    Mot de passe
                </label>
                <div className="relative">
                    <input
                        id="password"
                        name="password"
                        type={show ? "text" : "password"}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={`${inputClass} pr-10`}
                    />
                    <button
                        type="button"
                        onClick={() => setShow((s) => !s)}
                        aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                        className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 flex items-center justify-center text-muted hover:text-fg"
                    >
                        {show ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                </div>

                <button
                    type="submit"
                    disabled={busy || !username || !password}
                    className="mt-6 w-full flex items-center justify-center gap-2 rounded-lg bg-fg text-app text-sm font-medium py-2.5 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                >
                    {busy && <Loader2 size={15} className="animate-spin" />}
                    Se connecter
                </button>
            </form>
        </div>
    );
}