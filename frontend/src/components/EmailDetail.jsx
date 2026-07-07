import { AnimatePresence, motion } from "framer-motion";
import { Trash2 } from "lucide-react";
import ReplyBox from "./ReplyBox.jsx";
import { colorForSender, initialsFor } from "../utils/avatarColor.js";

export default function EmailDetail({ email, loading, onDelete, onReply, sending }) {
  if (loading) {
    return (
      <div className="p-6 text-sm text-muted font-mono animate-pulse">Chargement…</div>
    );
  }

  if (!email) {
    return (
      <div className="h-full flex items-center justify-center text-muted text-sm">
        Sélectionne un message à gauche.
      </div>
    );
  }

  const accent = colorForSender(email.from || "");

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={email.id}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="h-full flex flex-col"
      >
        <div className="p-6 border-b border-line">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className="shrink-0 h-10 w-10 rounded-full flex items-center justify-center font-mono text-sm font-medium mt-0.5"
                style={{ backgroundColor: `${accent}26`, color: accent }}
              >
                {initialsFor(email.from || "")}
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-lg font-semibold text-text truncate">
                  {email.subject || "(sans objet)"}
                </h1>
                <p className="font-mono text-xs text-muted mt-1 truncate">
                  {email.from} &rarr; {email.to}
                </p>
              </div>
            </div>

            <button
              onClick={() => onDelete(email.id)}
              aria-label="Supprimer"
              className="shrink-0 flex items-center gap-1.5 text-xs font-medium text-muted hover:text-red-400 border border-line hover:border-red-400/40 rounded-lg px-3 py-1.5 transition-colors duration-200"
            >
              <Trash2 size={14} />
              Supprimer
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {email.html ? (
            <iframe
              title="email-body"
              className="w-full h-full min-h-75 bg-white rounded-lg"
              sandbox=""
              srcDoc={email.html}
            />
          ) : (
            <pre className="whitespace-pre-wrap font-body text-sm text-text leading-relaxed">
              {email.text || email.snippet}
            </pre>
          )}
        </div>

        <ReplyBox onSend={(text) => onReply(email.id, text)} sending={sending} />
      </motion.div>
    </AnimatePresence>
  );
}