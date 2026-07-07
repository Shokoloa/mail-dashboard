import { motion } from "framer-motion";
import { colorForSender, initialsFor } from "../utils/avatarColor.js";

function formatDate(dateStr) {
  try {
    return new Date(dateStr).toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "short",
    });
  } catch {
    return "";
  }
}

function fromName(fromHeader) {
  const match = fromHeader?.match(/^"?([^"<]+)"?\s*</);
  return match ? match[1].trim() : fromHeader;
}

export default function EmailList({ emails, selectedId, onSelect, loading }) {
  if (loading) {
    return (
      <div className="p-6 text-sm text-muted font-mono animate-pulse">
        Chargement des messages…
      </div>
    );
  }

  if (emails.length === 0) {
    return (
      <div className="p-6 text-sm text-muted">
        Aucun message reçu sur <span className="font-mono text-text">contact@exemple.com</span> pour l'instant.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-line overflow-y-auto">
      {emails.map((email, i) => {
        const name = fromName(email.from);
        const accent = colorForSender(email.from || "");
        const isSelected = selectedId === email.id;

        return (
          <motion.li
            key={email.id}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: Math.min(i * 0.03, 0.3) }}
            className="relative"
          >
            {isSelected && (
              <motion.div
                layoutId="selected-indicator"
                className="absolute left-0 top-0 bottom-0 w-0.5 bg-violet"
                transition={{ duration: 0.2 }}
              />
            )}
            <button
              onClick={() => onSelect(email.id)}
              className={`w-full text-left pl-5 pr-4 py-4 flex gap-3 transition-colors duration-200 ${isSelected ? "bg-surfaceRaised" : "hover:bg-surface"
                }`}
            >
              <div
                className="shrink-0 h-9 w-9 rounded-full flex items-center justify-center font-mono text-xs font-medium"
                style={{ backgroundColor: `${accent}26`, color: accent }}
              >
                {initialsFor(name || "")}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-sm truncate ${email.unread ? "font-semibold text-text" : "text-muted"
                      }`}
                  >
                    {name}
                  </span>
                  <span className="font-mono text-[11px] text-muted shrink-0">
                    {formatDate(email.date)}
                  </span>
                </div>
                <p
                  className={`text-sm truncate mt-0.5 ${email.unread ? "text-text" : "text-muted"
                    }`}
                >
                  {email.subject || "(sans objet)"}
                </p>
                <p className="text-xs text-muted truncate mt-0.5">{email.snippet}</p>
              </div>

              {email.unread && (
                <span className="h-1.5 w-1.5 rounded-full bg-teal shrink-0 mt-1.5" />
              )}
            </button>
          </motion.li>
        );
      })}
    </ul>
  );
}