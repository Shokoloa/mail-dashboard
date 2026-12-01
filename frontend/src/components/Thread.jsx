import { useEffect, useState } from "react";
import { Paperclip } from "lucide-react";
import { api } from "../api.js";
import { formatFullDate, formatSize, senderName } from "../utils/format.js";

// Earlier messages of the conversation (received ones and replies sent from the dashboard).
export default function Thread({ emailId, version }) {
    const [messages, setMessages] = useState([]);

    useEffect(() => {
        let cancelled = false;
        setMessages([]);
        api.getThread(emailId)
            .then((data) => !cancelled && setMessages(data.messages.filter((m) => m.id !== emailId)))
            .catch(() => { });
        return () => { cancelled = true; };
    }, [emailId, version]);

    if (!messages.length) return null;

    return (
        <section className="mt-8 border-t border-line pt-4">
            <h2 className="text-xs font-medium uppercase tracking-wide text-muted mb-2">Conversation ({messages.length + 1} messages)</h2>
            <ul className="space-y-2">
                {messages.map((m) => (
                    <li key={m.id} className="rounded-lg border border-line">
                        <details>
                            <summary className="cursor-pointer select-none px-3 py-2 text-sm flex items-center gap-2">
                                <span className={`font-medium ${m.sent ? "text-accent" : ""}`}>{m.sent ? "Toi (réponse)" : senderName(m.from)}</span>
                                <span className="text-xs text-muted ml-auto shrink-0">{formatFullDate(m)}</span>
                            </summary>
                            <div className="px-3 pb-3">
                                <pre className="whitespace-pre-wrap wrap-break-word font-body text-sm leading-relaxed">{m.text}</pre>
                                {m.attachments?.length > 0 && (
                                    <ul className="flex flex-wrap gap-2 mt-2">
                                        {m.attachments.map((a, i) => (
                                            <li key={i} className="flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-xs text-muted">
                                                <Paperclip size={12} /> {a.filename} {a.size ? `· ${formatSize(a.size)}` : ""}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </details>
                    </li>
                ))}
            </ul>
        </section>
    );
}