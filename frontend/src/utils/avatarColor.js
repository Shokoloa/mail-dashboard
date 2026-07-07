// A small, hand-picked palette that reads well in both light and dark mode,
// rather than arbitrary hue-rotated colors.
const PALETTE = ["#9C87F5", "#52DBCB", "#F5876B", "#F0B860", "#6BA8F5", "#F582AE"];

export function colorForSender(identifier) {
  let hash = 0;
  for (let i = 0; i < identifier.length; i++) {
    hash = identifier.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

export function initialsFor(nameOrEmail) {
  const cleaned = nameOrEmail.replace(/["<>]/g, "").trim();
  const namePart = cleaned.split("<")[0].trim() || cleaned;
  const parts = namePart.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return namePart.slice(0, 2).toUpperCase();
}