export function initialsFor(nameOrEmail) {
  const cleaned = nameOrEmail.replace(/["<>]/g, "").trim();
  const namePart = cleaned.split("<")[0].trim() || cleaned;
  const parts = namePart.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return namePart.slice(0, 2).toUpperCase();
}