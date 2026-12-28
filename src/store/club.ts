import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

// Which club this phone is in. Copan, the club Crease was made for, is the default, so everyone already using it opens
// into it as before; any other club is one a person started, or joined through an invite link (…/crease/?club=<id>).
// Each club's data is kept apart on the phone: Copan's under the keys it always had, any other club's under the same
// keys with its id on the end, so switching clubs never mixes one club's matches into another's.

export const COPAN = 'copan';
const CURRENT_KEY = 'crease.currentClub.v1';
const KNOWN_KEY = 'crease.knownClubs.v1';

const valid = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{2,47}$/.test(id);
const file = (key: string) => new File(Paths.document, `${key}.json`);

function get(key: string): string | null {
  try {
    if (Platform.OS === 'web') return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    return file(key).exists ? file(key).textSync() : null;
  } catch {
    return null;
  }
}
function set(key: string, value: string) {
  try {
    if (Platform.OS === 'web') localStorage.setItem(key, value);
    else {
      const f = file(key);
      if (!f.exists) f.create();
      f.writeSync(value);
    }
  } catch {
    // The phone keeps its current club; nothing else depends on this write.
  }
}

/** The club an invite link asks for, taken off the address so a reload doesn't ask again. */
function fromLink(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const id = params.get('club')?.trim().toLowerCase();
  if (!valid(id)) return null;
  params.delete('club');
  const rest = params.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
  return id;
}

function start(): string {
  const linked = fromLink();
  if (linked) {
    set(CURRENT_KEY, linked);
    return linked;
  }
  const saved = get(CURRENT_KEY);
  return valid(saved) ? saved : COPAN;
}

/** This phone's club, fixed for the session: changing it reloads the app. */
export const currentClub = start();
export const isCopan = currentClub === COPAN;

/** A saved value's key for this club: Copan's as it always was, any other club's with its id on the end. */
export const clubKey = (base: string) => (isCopan ? base : `${base}@${currentClub}`);

export type KnownClub = { id: string; name: string };

/** The clubs this phone has been in, for switching between them; Copan always among them. */
export function knownClubs(): KnownClub[] {
  let list: KnownClub[] = [];
  try {
    const parsed = JSON.parse(get(KNOWN_KEY) ?? '[]');
    if (Array.isArray(parsed)) list = parsed.filter((c): c is KnownClub => valid(c?.id) && typeof c?.name === 'string');
  } catch {
    // An unreadable list starts again.
  }
  return [{ id: COPAN, name: 'Copan' }, ...list.filter((c) => c.id !== COPAN)];
}

/** Remembers a club (or its new name) for the switcher. */
export function rememberClub(id: string, name: string) {
  if (!valid(id) || id === COPAN) return;
  const list = knownClubs().filter((c) => c.id !== COPAN && c.id !== id);
  set(KNOWN_KEY, JSON.stringify([{ id, name }, ...list].slice(0, 20)));
}

/** Opens the app in another club: its own matches, squad and sides, nothing carried over. */
export function switchClub(id: string) {
  if (!valid(id)) return;
  set(CURRENT_KEY, id);
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.reload();
}

/** A new club's id, from its name: readable, with a few random letters so two clubs of the same name don't meet. */
export function newClubId(name: string) {
  const slug = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
  const tail = Math.random().toString(36).slice(2, 6);
  return `${slug.length >= 2 ? slug : 'club'}-${tail}`;
}

export const isValidClubId = valid;
