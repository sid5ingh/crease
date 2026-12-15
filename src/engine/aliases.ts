/** Trimmed, single-spaced and lower-case: how two spellings of one name are compared. */
export const squash = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Players who now go by a longer name: matches scored under the old one are theirs too. */
export const RENAMED: Record<string, string> = { chirag: 'Chirag Taneja', rohit: 'Rohit Kumar', ajayvir: 'Ajayvir Singh Ghai' };

/** Renames made in the squad: an old name to the name the player goes by now. */
let aliases: Record<string, string> = {};

export function setAliases(renamed: Record<string, string>) {
  aliases = Object.fromEntries(Object.entries(renamed).map(([old, now]) => [squash(old), now.trim()]));
}

/** A name as the stats know it: trimmed, any case, and an old short name read as the full one. */
export const norm = (s: string) => {
  const n = squash(s);
  const now = aliases[n] ?? RENAMED[n];
  return now ? squash(now) : n;
};

/** How a name is shown: the full name for a player who was renamed. */
export const displayName = (s: string) => aliases[squash(s)] ?? RENAMED[squash(s)] ?? s.trim();
