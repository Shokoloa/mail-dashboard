import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Send } from "lucide-react";

export default function ReplyBox({ onSend, sending }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);

  async function handleSend() {
    if (!text.trim()) return;
    await onSend(text);
    setText("");
    setOpen(false);
  }

  return (
    <div className="border-t border-line">
      <AnimatePresence initial={false} mode="wait">
        {!open ? (
          <motion.div
            key="closed"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="p-4"
          >
            <button
              onClick={() => setOpen(true)}
              className="text-sm font-medium text-ink bg-violet hover:bg-violet/90 transition-colors duration-200 px-4 py-2 rounded-lg"
            >
              Répondre
            </button>
          </motion.div>
        ) : (
          <motion.div
            key="open"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="p-4 space-y-3">
              <textarea
                autoFocus
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Écrire une réponse — envoyée depuis contact@exemple.com via Resend…"
                rows={5}
                className="w-full resize-none rounded-lg bg-surfaceRaised border border-line px-4 py-3 text-sm text-text placeholder:text-muted focus:outline-none focus:border-violet transition-colors duration-200"
              />
              <div className="flex items-center gap-2">
                <button
                  onClick={handleSend}
                  disabled={sending || !text.trim()}
                  className="flex items-center gap-1.5 text-sm font-medium text-ink bg-violet hover:bg-violet/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200 px-4 py-2 rounded-lg"
                >
                  <Send size={14} />
                  {sending ? "Envoi…" : "Envoyer"}
                </button>
                <button
                  onClick={() => setOpen(false)}
                  disabled={sending}
                  className="text-sm font-medium text-muted hover:text-text transition-colors duration-200 px-4 py-2 rounded-lg"
                >
                  Annuler
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}