import { Loader2, RefreshCw, Search, Star, X } from "lucide-react";
import { initialsFor } from "../utils/avatarColor.js";
import { formatListDate, senderName } from "../utils/format.js";

const EMPTY = {
  inbox: "Aucun message pour l'instant.",
  unread: "Tout est lu. Bien joué.",
  starred: "Aucun message en favori.",
  trash: "La corbeille est vide.",
};

function Skeleton() {
  return (
    <ul className="animate-pulse" aria-label="Chargement">
      {Array.from({ length: 7 }).map((_, i) => (
        <li key={i} className="flex gap-3 px-4 py-3.5 border-b border-line">
          <div className="h-9 w-9 rounded-full bg-raised shrink-0" />
          <div className="flex-1 space-y-2 pt-0.5">
            <div className="h-3 w-1/3 rounded bg-raised" />
            <div className="h-3 w-2/3 rounded bg-raised" />
            <div className="h-3 w-full rounded bg-raised" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function EmailList({
  emails,
  selectedId,
  onSelect,
  loading,
  loadingMore,
  hasMore,
  onLoadMore,
  folder,
  query,
  onQuery,
  onRefresh,
  refreshing,
  searchRef,
}) {
  return (
    <>
      <div className="flex items-center gap-2 p-3 border-b border-line">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && (onQuery(""), e.currentTarget.blur())}
            placeholder="Rechercher"
            aria-label="Rechercher dans les messages"
            className="w-full rounded-lg bg-raised border border-transparent pl-9 pr-8 py-2 text-sm placeholder:text-muted focus:outline-none focus:border-line focus:bg-app transition-colors"
          />
          {query && (
            <button
              onClick={() => onQuery("")}
              aria-label="Effacer la recherche"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-fg"
            >
              <X size={14} />
            </button>
          )}
        </div>
        <button
          onClick={onRefresh}
          aria-label="Actualiser"
          title="Actualiser"
          className="h-9 w-9 shrink-0 rounded-md flex items-center justify-center text-muted hover:text-fg hover:bg-raised transition-colors"
        >
          <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto min-h-0">
        {loading ? (
          <Skeleton />
        ) : emails.length === 0 ? (
          <p className="p-6 text-sm text-muted text-center">
            {query ? `Aucun résultat pour « ${query} ».` : EMPTY[folder]}
          </p>
        ) : (
          <>
            <ul>
              {emails.map((email) => {
                const name = senderName(email.from);
                const selected = selectedId === email.id;
                return (
                  <li key={email.id} className="border-b border-line">
                    <button
                      onClick={() => onSelect(email.id)}
                      aria-current={selected ? "true" : undefined}
                      className={`relative w-full text-left px-4 py-3.5 flex gap-3 transition-colors ${selected ? "bg-raised" : "hover:bg-panel"
                        }`}
                    >
                      {selected && <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-fg" />}
                      <div className="shrink-0 h-9 w-9 rounded-full bg-raised border border-line flex items-center justify-center text-xs font-medium text-muted">
                        {initialsFor(name || "?")}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-sm truncate ${email.unread ? "font-semibold" : "text-muted"}`}>
                            {name}
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0 text-xs text-muted tabular-nums">
                            {email.starred && <Star size={12} className="fill-current text-amber-500" />}
                            {formatListDate(email)}
                          </span>
                        </div>
                        <p className={`text-sm truncate mt-0.5 ${email.unread ? "font-medium" : "text-muted"}`}>
                          {email.spam && (
                            <span className="mr-1.5 rounded border border-line px-1 py-px text-[10px] font-medium uppercase text-danger align-middle">Spam</span>
                          )}
                          {email.subject || "(sans objet)"}
                        </p>
                        <p className="text-xs text-muted truncate mt-0.5">{email.snippet}</p>
                      </div>

                      {email.unread && <span className="h-2 w-2 rounded-full bg-accent shrink-0 mt-1.5" />}
                    </button>
                  </li>
                );
              })}
            </ul>

            {hasMore && (
              <div className="p-3">
                <button
                  onClick={onLoadMore}
                  disabled={loadingMore}
                  className="w-full flex items-center justify-center gap-2 rounded-lg border border-line py-2 text-sm text-muted hover:text-fg hover:bg-raised disabled:opacity-60 transition-colors"
                >
                  {loadingMore && <Loader2 size={14} className="animate-spin" />}
                  Charger plus
                </button>
              </div>

            )}
          </>
        )}
      </div>
    </>
  );
}