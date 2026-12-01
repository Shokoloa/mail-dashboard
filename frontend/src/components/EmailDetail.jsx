import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Download, ImageOff, Inbox, MailOpen, Mail, Paperclip, ShieldAlert, ShieldCheck, Star, Trash2, Undo2 } from "lucide-react";
import ReplyBox from "./ReplyBox.jsx";
import Thread from "./Thread.jsx";
import { api } from "../api.js";
import { initialsFor } from "../utils/avatarColor.js";
import { formatFullDate, formatSize, senderAddress, senderName } from "../utils/format.js";

// Remote images are blocked by default (tracking pixels); the toggle relaxes the CSP.
function buildSrcDoc(html, allowImages) {
  const csp = `default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data: ${allowImages ? "https: http:" : ""}`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>body{margin:0;padding:20px;font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#18181b;background:#fff;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style></head><body>${html}</body></html>`;
}

function HtmlBody({ html }) {
  const [allowImages, setAllowImages] = useState(false);
  const [height, setHeight] = useState(240);
  const observer = useRef(null);
  const hasRemoteImages = /<img[^>]+src=["']?https?:/i.test(html);

  useEffect(() => () => observer.current?.disconnect(), []);

  function handleLoad(e) {
    const doc = e.currentTarget.contentDocument;
    if (!doc) return;
    const update = () => setHeight(Math.max(doc.documentElement.scrollHeight, 120));
    update();
    const RO = doc.defaultView?.ResizeObserver;
    if (RO) {
      observer.current?.disconnect();
      observer.current = new RO(update);
      observer.current.observe(doc.body);
    }
  }

  return (
    <div>
      {hasRemoteImages && !allowImages && (
        <div className="flex items-center gap-2 rounded-lg border border-line bg-raised px-3 py-2 text-sm text-muted mb-3">
          <ImageOff size={15} className="shrink-0" />
          <span className="flex-1">Images distantes bloquées pour protéger ta vie privée.</span>
          <button onClick={() => setAllowImages(true)} className="font-medium text-accent hover:underline">
            Afficher
          </button>
        </div>
      )}
      <iframe
        title="Contenu du message"
        // No scripts allowed. allow-same-origin only lets us measure the height.
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={buildSrcDoc(html, allowImages)}
        onLoad={handleLoad}
        style={{ height }}
        className="w-full rounded-lg border border-line bg-white"
      />
    </div>
  );
}

function ToolbarButton({ label, onClick, children, danger }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`h-8 w-8 rounded-md flex items-center justify-center transition-colors hover:bg-raised ${danger ? "text-muted hover:text-danger" : "text-muted hover:text-fg"
        }`}
    >
      {children}
    </button>
  );
}

export default function EmailDetail({
  email,
  loading,
  onBack,
  onDelete,
  onRestore,
  onToggleStar,
  onNotSpam,
  onToggleUnread,
  onReply,
  sending,
  draft,
  onDraft,
  replyNonce,
  threadVersion,
}) {
  if (loading && !email) {
    return <div className="p-6 text-sm text-muted animate-pulse">Chargement…</div>;
  }

  if (!email) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-muted">
        <Inbox size={28} strokeWidth={1.5} />
        <p className="text-sm">Sélectionne un message pour le lire.</p>
      </div>
    );
  }

  const name = senderName(email.from);

  return (
    <div className={`h-full flex flex-col transition-opacity ${loading ? "opacity-60" : ""}`}>
      <div className="flex items-center gap-1 px-3 py-2 border-b border-line">
        <button
          onClick={onBack}
          aria-label="Retour à la liste"
          className="md:hidden h-8 w-8 rounded-md flex items-center justify-center text-muted hover:text-fg hover:bg-raised"
        >
          <ArrowLeft size={16} />
        </button>
        <div className="flex-1" />
        {email.trashed ? (
          <ToolbarButton label="Restaurer" onClick={() => onRestore(email.id)}>
            <Undo2 size={16} />
          </ToolbarButton>
        ) : (
          <>
            {email.spam && (
              <ToolbarButton label="Ce n'est pas un spam" onClick={() => onNotSpam(email.id)}>
                <ShieldCheck size={16} />
              </ToolbarButton>
            )}
            <ToolbarButton label={email.starred ? "Retirer des favoris (s)" : "Ajouter aux favoris (s)"} onClick={() => onToggleStar(email.id)}>
              <Star size={16} className={email.starred ? "fill-current text-amber-500" : ""} />
            </ToolbarButton>
            <ToolbarButton label="Marquer comme non lu (u)" onClick={() => onToggleUnread(email.id)}>
              {email.unread ? <MailOpen size={16} /> : <Mail size={16} />}
            </ToolbarButton>
            <ToolbarButton label="Supprimer (#)" onClick={() => onDelete(email.id)} danger>
              <Trash2 size={16} />
            </ToolbarButton>
          </>
        )}
      </div>

      <div className="flex-1 overflow-y-auto min-h-0">
        <div className="px-6 pt-6 pb-4 max-w-4xl">
          {email.spam && (
            <div className="flex items-center gap-2 rounded-lg border border-line bg-raised px-3 py-2 text-sm text-muted mb-3">
              <ShieldAlert size={15} className="shrink-0 text-danger" />
              <span className="flex-1">Gmail a classé ce message dans les spams. Fais attention aux liens et aux pièces jointes.</span>
              <button onClick={() => onNotSpam(email.id)} className="font-medium text-accent hover:underline">
                Ce n'est pas un spam
              </button>
            </div>
          )}
          <h1 className="text-xl font-semibold tracking-tight wrap-break-word">{email.subject || "(sans objet)"}</h1>

          <div className="flex items-center gap-3 mt-4">
            <div className="shrink-0 h-10 w-10 rounded-full bg-raised border border-line flex items-center justify-center text-sm font-medium text-muted">
              {initialsFor(name || "?")}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate">
                {name} <span className="font-normal text-muted">&lt;{senderAddress(email.from)}&gt;</span>
              </p>
              <p className="text-xs text-muted truncate">à {email.to}</p>
            </div>
            <time className="text-xs text-muted shrink-0 hidden sm:block">{formatFullDate(email)}</time>
          </div>

          {email.attachments?.length > 0 && (
            <ul className="flex flex-wrap gap-2 mt-4">
              {email.attachments.map((a) => (
                <li key={a.partId}>
                  <a
                    href={api.attachmentUrl(email.id, a.partId)}
                    download={a.filename}
                    className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-raised transition-colors"
                  >
                    <Paperclip size={14} className="text-muted" />
                    <span className="max-w-48 truncate">{a.filename}</span>
                    <span className="text-xs text-muted">{formatSize(a.size)}</span>
                    <Download size={13} className="text-muted" />
                  </a>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-6">
            {email.html ? (
              <HtmlBody key={email.id} html={email.html} />
            ) : (
              <pre className="whitespace-pre-wrap wrap-break-word font-body text-sm leading-relaxed">
                {email.text || email.snippet}
              </pre>
            )}
          </div>
          <Thread emailId={email.id} version={threadVersion} />
        </div>
      </div>

      {!email.trashed && (
        <ReplyBox
          key={email.id}
          to={email.replyTo || email.from}
          value={draft}
          onChange={onDraft}
          onSend={onReply}
          sending={sending}
          openNonce={replyNonce}
        />
      )}
    </div>
  );
}