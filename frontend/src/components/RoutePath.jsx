import ThemeToggle from "./ThemeToggle.jsx";

const HOPS = ["contact@exemple.com", "Cloudflare Routing", "Gmail", "Dashboard"];

export default function RoutePath({ unreadCount }) {
  return (
    <header className="border-b border-line px-6 py-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto min-w-0">
          {HOPS.map((hop, i) => (
            <div key={hop} className="flex items-center gap-2 shrink-0">
              <span className={`font-mono text-xs px-2.5 py-1 rounded-md border transition-colors duration-200 ${i === HOPS.length - 1 ? "border-violet/50 text-violet bg-violet/10" : "border-line text-muted"}`}>
                {hop}
              </span>
              {i < HOPS.length - 1 && (
                <span className="text-line text-xs" aria-hidden>
                  &rarr;
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {unreadCount > 0 && (
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-teal" />
              </span>
              <span className="font-mono text-xs text-teal">{unreadCount} new</span>
            </div>
          )}
          <ThemeToggle />
        </div>
      </div>

      {/* Signature "packet in transit" signal, echoing the routing path above */}
      <div className="relative h-px bg-line mt-3 overflow-hidden rounded-full">
        <div className="packet-travel absolute top-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full bg-teal shadow-[0_0_8px_var(--color-teal)]" />
      </div>
    </header>
  );
}