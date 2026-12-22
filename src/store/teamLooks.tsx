import { File, Paths } from 'expo-file-system';
import { createContext, createElement, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { lookKey, setTeamLooks, type TeamLook, type TeamLooks } from '../engine/teamLooks.ts';

// Each side's look (logo and colours), as chosen on its page: kept on this phone, read at start-up so the first frame
// already wears it. Every crest and team colour reads it through the engine; anything that draws them subscribes here,
// so a change shows at once.

const KEY = 'crease.teamLooks.v1';
const file = () => new File(Paths.document, 'crease-team-looks.json');

function read(): TeamLooks {
  try {
    const raw = Platform.OS === 'web' ? (typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null) : file().exists ? file().textSync() : null;
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as TeamLooks) : {};
  } catch {
    return {};
  }
}

function write(looks: TeamLooks): boolean {
  try {
    const raw = JSON.stringify(looks);
    if (Platform.OS === 'web') localStorage.setItem(KEY, raw);
    else {
      const f = file();
      if (!f.exists) f.create();
      f.writeSync(raw);
    }
    return true;
  } catch {
    return false;
  }
}

const initial = read();
setTeamLooks(initial);

type Ctx = { looks: TeamLooks; setLook: (team: string, look: TeamLook | null) => boolean };
const TeamLooksContext = createContext<Ctx>({ looks: initial, setLook: () => false });

export function TeamLooksProvider({ children }: { children: ReactNode }) {
  const [looks, setLooks] = useState<TeamLooks>(initial);
  // Before anything under it draws: the themes read the engine's copy.
  setTeamLooks(looks);
  const setLook = useCallback((team: string, look: TeamLook | null) => {
    let saved = true;
    setLooks((all) => {
      const next = { ...all };
      if (look) next[lookKey(team)] = look;
      else delete next[lookKey(team)];
      saved = write(next);
      return saved ? next : all;
    });
    return saved;
  }, []);
  const value = useMemo(() => ({ looks, setLook }), [looks, setLook]);
  return createElement(TeamLooksContext.Provider, { value }, children);
}

/** Every side's look, and a way to change one (null puts its own back); subscribing redraws on any change. */
export const useTeamLooks = () => useContext(TeamLooksContext);
