// "Alice Martin <alice@x.com>" -> "Alice Martin" (falls back to the raw header)
export function senderName(fromHeader = "") {
    const match = fromHeader.match(/^"?([^"<]+)"?\s*</);
    return match ? match[1].trim() : fromHeader;
}

export function senderAddress(fromHeader = "") {
    const match = fromHeader.match(/<([^>]+)>/);
    return match ? match[1] : fromHeader.trim();
}

function toDate(email) {
    const d = new Date(email.internalDate || email.date);
    return Number.isNaN(d.getTime()) ? null : d;
}

// Today -> "14:03", this year -> "12 nov.", older -> "12/11/2025"
export function formatListDate(email) {
    const d = toDate(email);
    if (!d) return "";
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    return d.toLocaleDateString("fr-FR");
}

export function formatFullDate(email) {
    const d = toDate(email);
    return d ? d.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" }) : "";
}

export function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} o`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
    return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}