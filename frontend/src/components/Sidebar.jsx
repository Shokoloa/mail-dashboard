import { Inbox, LogOut, Mail, MailOpen, PenSquare, Star, Trash2 } from "lucide-react";
import ThemeToggle from "./ThemeToggle.jsx";

export const FOLDERS = [
    { id: "inbox", label: "Réception", icon: Inbox },
    { id: "unread", label: "Non lus", icon: MailOpen },
    { id: "starred", label: "Favoris", icon: Star },
    { id: "trash", label: "Corbeille", icon: Trash2 },
];

const SHORTCUTS = [
    ["c", "nouveau message"],
    ["j / k", "naviguer"],
    ["r", "répondre"],
    ["s", "favori"],
    ["u", "lu / non lu"],
    ["#", "supprimer"],
    ["/", "rechercher"],
];

const badge = (n) => (n > 99 ? "99+" : n);

export default function Sidebar({ folder, onFolder, unread, contactAddress, onLogout, onCompose }) {
    return (
        <aside className="hidden md:flex w-56 shrink-0 flex-col border-r border-line bg-panel">
            <div className="px-4 pt-5 pb-4">
                <div className="flex items-center gap-2.5">
                    <div className="h-7 w-7 rounded-md bg-fg text-app flex items-center justify-center">
                        <Mail size={14} />
                    </div>
                    <span className="font-semibold tracking-tight">Mail</span>
                </div>
                <p className="text-xs text-muted mt-3 truncate" title={contactAddress}>
                    {contactAddress}
                </p>
            </div>
            <div className="px-2 pb-3">
                <button
                    onClick={onCompose}
                    className="w-full flex items-center justify-center gap-2 rounded-lg bg-fg text-app text-sm font-medium px-3 py-2 hover:opacity-90 transition-opacity"
                >
                    <PenSquare size={15} />
                    Nouveau message
                </button>
            </div>

            <nav className="px-2 space-y-0.5">
                {FOLDERS.map(({ id, label, icon: Icon }) => (
                    <button
                        key={id}
                        onClick={() => onFolder(id)}
                        aria-current={folder === id ? "page" : undefined}
                        className={`w-full flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors ${folder === id ? "bg-raised text-fg font-medium" : "text-muted hover:text-fg hover:bg-raised"
                            }`}
                    >
                        <Icon size={16} />
                        <span className="flex-1 text-left">{label}</span>
                        {id === "inbox" && unread > 0 && (
                            <span className="text-xs font-medium text-accent tabular-nums">{badge(unread)}</span>
                        )}
                    </button>
                ))}
            </nav>

            <div className="mt-auto">
                <dl className="px-4 pb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-muted">
                    {SHORTCUTS.map(([key, label]) => (
                        <div key={key} className="contents">
                            <dt>
                                <kbd className="font-sans rounded border border-line bg-app px-1.5 py-px">{key}</kbd>
                            </dt>
                            <dd>{label}</dd>
                        </div>
                    ))}
                </dl>
                <div className="border-t border-line px-2 py-2 flex items-center justify-between">
                    <button
                        onClick={onLogout}
                        className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-muted hover:text-fg hover:bg-raised transition-colors"
                    >
                        <LogOut size={15} />
                        Déconnexion
                    </button>
                    <ThemeToggle />
                </div>
            </div>
        </aside>
    );
}

// Compact top bar replacing the sidebar on small screens.
export function MobileNav({ folder, onFolder, unread, onLogout, onCompose }) {
    return (
        <header className="md:hidden flex items-center gap-1 border-b border-line bg-panel px-2 py-2">
            <div className="flex-1 flex gap-1 overflow-x-auto">
                {FOLDERS.map(({ id, label, icon: Icon }) => (
                    <button
                        key={id}
                        onClick={() => onFolder(id)}
                        className={`shrink-0 flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm ${folder === id ? "bg-raised text-fg font-medium" : "text-muted"
                            }`}
                    >
                        <Icon size={15} />
                        {label}
                        {id === "inbox" && unread > 0 && <span className="text-xs text-accent">{badge(unread)}</span>}
                    </button>
                ))}
            </div>
            <button
                onClick={onCompose}
                aria-label="Nouveau message"
                className="h-8 w-8 rounded-md flex items-center justify-center text-muted hover:text-fg hover:bg-raised"
            >
                <PenSquare size={16} />
            </button>
            <ThemeToggle />
            <button
                onClick={onLogout}
                aria-label="Déconnexion"
                className="h-8 w-8 rounded-md flex items-center justify-center text-muted hover:text-fg hover:bg-raised"
            >
                <LogOut size={16} />
            </button>
        </header>
    );
}