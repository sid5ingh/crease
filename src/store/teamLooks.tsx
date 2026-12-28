import { File, Paths } from 'expo-file-system';
import { createContext, createElement, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { lookKey, setTeamLooks, type TeamLook, type TeamLooks } from '../engine/teamLooks.ts';
import { clubKey } from './club.ts';

// Each side's look (logo and colours). Two sets: the club's, which everyone signed in to the club sees (the sync keeps
// it current and it's kept here for when there's no signal), and this phone's own, for the app off the club. A side
// the club has a logo for wears the club's. Both are read at start-up so the first frame already wears them. Every crest
// and team colour reads them through the engine; anything that draws them subscribes here, so a change shows at once.

const LOCAL_KEY = clubKey('crease.teamLooks.v1');
const CLUB_KEY = clubKey('crease.clubLooks.v1');

const file = (key: string) => new File(Paths.document, `${key}.json`);

function read(key: string): TeamLooks {
  try {
    const raw = Platform.OS === 'web' ? (typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null) : file(key).exists ? file(key).textSync() : null;
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? (parsed as TeamLooks) : {};
  } catch {
    return {};
  }
}

function write(key: string, looks: TeamLooks): boolean {
  try {
    const raw = JSON.stringify(looks);
    if (Platform.OS === 'web') localStorage.setItem(key, raw);
    else {
      const f = file(key);
      if (!f.exists) f.create();
      f.writeSync(raw);
    }
    return true;
  } catch {
    return false;
  }
}

const startLocal = read(LOCAL_KEY);
const startClub = read(CLUB_KEY);
setTeamLooks({ ...startLocal, ...startClub });

type Ctx = {
  /** What every crest wears: the club's looks over this phone's. */
  looks: TeamLooks;
  /** This phone's own. */
  local: TeamLooks;
  /** The club's, as last heard. */
  club: TeamLooks;
  /** Set or take away (null) a look on this phone. */
  setLook: (team: string, look: TeamLook | null) => boolean;
  /** The sync: the club's looks as they are now. */
  setClubLooks: (looks: TeamLooks) => void;
};
const TeamLooksContext = createContext<Ctx>({ looks: {}, local: {}, club: {}, setLook: () => false, setClubLooks: () => {} });

export function TeamLooksProvider({ children }: { children: ReactNode }) {
  const [local, setLocal] = useState<TeamLooks>(startLocal);
  const [club, setClub] = useState<TeamLooks>(startClub);
  const looks = useMemo(() => ({ ...local, ...club }), [local, club]);
  // Before anything under it draws: the themes read the engine's copy.
  setTeamLooks(looks);
  const setLook = useCallback((team: string, look: TeamLook | null) => {
    let saved = true;
    setLocal((all) => {
      const next = { ...all };
      if (look) next[lookKey(team)] = look;
      else delete next[lookKey(team)];
      saved = write(LOCAL_KEY, next);
      return saved ? next : all;
    });
    return saved;
  }, []);
  const setClubLooks = useCallback((next: TeamLooks) => {
    setClub(next);
    write(CLUB_KEY, next);
  }, []);
  const value = useMemo(() => ({ looks, local, club, setLook, setClubLooks }), [looks, local, club, setLook, setClubLooks]);
  return createElement(TeamLooksContext.Provider, { value }, children);
}

/** Every side's look, the club's and this phone's; subscribing redraws on any change. */
export const useTeamLooks = () => useContext(TeamLooksContext);
