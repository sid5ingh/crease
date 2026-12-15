import { useCallback } from 'react';
import { playerForEmail } from '../engine/squad.ts';
import { playerKey } from '../engine/stats.ts';
import { usePrefs } from './prefs.ts';
import { useSquad } from './squad.ts';
import { useClubSync } from './sync.tsx';

/**
 * Who is holding the phone: the squad player picked on Me (per signed-in account), else the one whose email this
 * account is. Their career key is the one the player pages use, so any list can mark "you".
 */
export function useMe() {
  const { squad } = useSquad();
  const { prefs, setPrefs } = usePrefs();
  const sync = useClubSync();
  const account = sync.user?.email ?? '';
  const byEmail = playerForEmail(squad, sync.user?.email);
  const picked = prefs.me?.[account];
  const name = picked ?? byEmail?.name;
  const key = name ? playerKey({ id: '', name: '', players: [] }, name) : undefined;
  const choose = useCallback(
    (next: string | null) => {
      const me = { ...(prefs.me ?? {}) };
      if (next) me[account] = next;
      else delete me[account];
      setPrefs({ me });
    },
    [prefs.me, account, setPrefs],
  );
  return { name, key, choose, account, byEmail, picked };
}
