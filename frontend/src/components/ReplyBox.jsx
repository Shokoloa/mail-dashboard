import { useEffect, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";

export default function ReplyBox({ to, value, onChange, onSend, sending, openNonce }) {
  const [open, setOpen] = useState(Boolean(value));
  const [quote, setQuote] = useState(true);
  const textareaRef = useRef(null);
  const initialNonce = useRef(openNonce);

  // The "r" shortcut bumps openNonce to open the box from the keyboard.
  useEffect(() => {
    if (openNonce !== initialNonce.current) setOpen(true);
  }, [openNonce]);

  useEffect(() => {
    if (open) textareaRef.current?.focus();
  }, [open]);

  async function handleSend() {
    if (!value.trim() || sending) return;
    const ok = await onSend(value, { quote });
    if (ok) setOpen(false);
  }

  if (!open) {
    return (
      <div className="border-t border-line p-4">
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 rounded-lg bg-fg text-app text-sm font-medium px-4 py-2 hover:opacity-90 transition-opacity"
        >
          <Send size={14} />
          Répondre
        </button>
      </div>
    );
  }

  return (
    <div className="border-t border-line p-4 space-y-3">
      <p className="text-xs text-muted truncate">
        À : <span className="text-fg">{to}</span>
      </p>
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") handleSend();
          if (e.key === "Escape" && !value) setOpen(false);
        }}
        placeholder="Écrire une réponse…"
        aria-label="Réponse"
        rows={6}
        maxLength={10000}
        className="w-full resize-y rounded-lg bg-app border border-line px-3.5 py-3 text-sm placeholder:text-muted focus:outline-none focus:border-fg transition-colors"
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={handleSend}
          disabled={sending || !value.trim()}
          className="flex items-center gap-2 rounded-lg bg-fg text-app text-sm font-medium px-4 py-2 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
        >
          {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          {sending ? "Envoi…" : "Envoyer"}
        </button>
        <button
          onClick={() => setOpen(false)}
          disabled={sending}
          className="text-sm text-muted hover:text-fg px-2 py-2 transition-colors"
        >
          Réduire
        </button>
        <label className="ml-auto flex items-center gap-2 text-xs text-muted cursor-pointer select-none">
          <input type="checkbox" checked={quote} onChange={(e) => setQuote(e.target.checked)} className="accent-current" />
          Citer le message
        </label>
        <span className="hidden sm:block text-xs text-muted">Ctrl + Entrée pour envoyer</span>
      </div>
    </div>
  );
}