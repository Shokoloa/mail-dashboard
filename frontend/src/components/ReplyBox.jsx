import { useEffect, useRef, useState } from "react";
import { Loader2, Paperclip, Send, X } from "lucide-react";

export const MAX_BYTES = 10 * 1024 * 1024; // keep in sync with the backend limit
export const toBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

export default function ReplyBox({ to, value, onChange, onSend, sending, openNonce }) {
  const [open, setOpen] = useState(Boolean(value));
  const [quote, setQuote] = useState(true);
  const [files, setFiles] = useState([]);
  const [fileError, setFileError] = useState("");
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
    const attachments = await Promise.all(files.map(async (f) => ({ filename: f.name, content: await toBase64(f) })));
    const ok = await onSend(value, { quote, attachments });
    if (ok) {
      setFiles([]);
      setOpen(false);
    }
  }

  function addFiles(list) {
    const next = [...files, ...list];
    if (next.length > 5) return setFileError("5 pièces jointes maximum.");
    if (next.reduce((n, f) => n + f.size, 0) > MAX_BYTES) return setFileError("10 Mo maximum au total.");
    setFileError("");
    setFiles(next);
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
      {fileError && <p className="text-xs text-danger">{fileError}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={handleSend}
          disabled={sending || !value.trim()}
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