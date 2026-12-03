import { useEffect, useRef, useState } from "react";
import { Loader2, Paperclip, Send, X } from "lucide-react";
import { MAX_BYTES, toBase64 } from "./ReplyBox.jsx";

const field = "w-full rounded-lg bg-app border border-line px-3.5 py-2.5 text-sm placeholder:text-muted focus:outline-none focus:border-fg transition-colors";

export default function Compose({ from, sending, onSend, onClose }) {
    const [to, setTo] = useState("");
    const [subject, setSubject] = useState("");
    const [text, setText] = useState("");
    const [files, setFiles] = useState([]);
    const [error, setError] = useState("");
    const toRef = useRef(null);

    useEffect(() => toRef.current?.focus(), []);

    const canSend = to.trim() && subject.trim() && text.trim() && !sending;

    function addFiles(list) {
        const next = [...files, ...list];
        if (next.length > 5) return setError("5 pièces jointes maximum.");
        if (next.reduce((n, f) => n + f.size, 0) > MAX_BYTES) return setError("10 Mo maximum au total.");
        setError("");
        setFiles(next);
    }

    async function handleSend() {
        if (!canSend) return;
        const attachments = await Promise.all(files.map(async (f) => ({ filename: f.name, content: await toBase64(f) })));
        if (await onSend({ to: to.trim(), subject: subject.trim(), text, attachments })) onClose();
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
            onMouseDown={(e) => e.target === e.currentTarget && !sending && onClose()}
            onKeyDown={(e) => {
                if (e.key === "Escape" && !sending) {
                    e.stopPropagation();
                    onClose();
                }
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") handleSend();
            }}
        >
            <div role="dialog" aria-label="Nouveau message" className="w-full sm:max-w-xl rounded-t-xl sm:rounded-xl bg-panel border border-line shadow-xl flex flex-col max-h-dvh">
                <div className="flex items-center justify-between px-4 py-3 border-b border-line">
                    <h2 className="text-sm font-semibold">Nouveau message</h2>
                    <button onClick={onClose} disabled={sending} aria-label="Fermer" className="h-8 w-8 rounded-md flex items-center justify-center text-muted hover:text-fg hover:bg-raised">
                        <X size={16} />
                    </button>
                </div>

                <div className="p-4 space-y-3 overflow-y-auto">
                    <p className="text-xs text-muted truncate">
                        De : <span className="text-fg">{from}</span>
                    </p>
                    <input ref={toRef} type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="À (adresse email)" aria-label="Destinataire" className={field} />
                    <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} placeholder="Objet" aria-label="Objet" className={field} />
                    <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} rows={9} placeholder="Écrire un message…" aria-label="Message" className={`${field} resize-y`} />

                    {files.length > 0 && (
                        <ul className="flex flex-wrap gap-2">
                            {files.map((f, i) => (
                                <li key={`${f.name}-${i}`} className="flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-xs">
                                    <Paperclip size={12} className="text-muted" />
                                    <span className="max-w-40 truncate">{f.name}</span>
                                    <button onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Retirer ${f.name}`} className="text-muted hover:text-fg">
                                        <X size={12} />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {error && <p className="text-xs text-danger">{error}</p>}
                </div>

                <div className="flex items-center gap-3 px-4 py-3 border-t border-line">
                    <button
                        onClick={handleSend}
                        disabled={!canSend}
                        className="flex items-center gap-2 rounded-lg bg-fg text-app text-sm font-medium px-4 py-2 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                    >
                        {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                        {sending ? "Envoi…" : "Envoyer"}
                    </button>
                    <label className="flex items-center gap-1.5 text-sm text-muted hover:text-fg px-2 py-2 cursor-pointer transition-colors">
                        <Paperclip size={14} />
                        Joindre
                        <input
                            type="file"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                                addFiles([...e.target.files]);
                                e.target.value = "";
                            }}
                        />
                    </label>
                    <span className="hidden sm:block ml-auto text-xs text-muted">Ctrl + Entrée pour envoyer</span>
                </div>
            </div>
        </div>
    );
}