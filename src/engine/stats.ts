import { matchState, oversText } from './engine.ts';
import { displayName, norm, setAliases } from './aliases.ts';
import type { Match, Team, WicketKind } from './types.ts';

// Career numbers across every saved match. A player is the same person when the team name and player name
// match (ignoring case and spaces), which also works for matches scored before squads were saved. A regular
// (someone in the squad) is the same person by name alone, whichever team they played for.

export type MatchLine = {
  matchId: string;
  date: number;
  opponent: string;
  bat?: { runs: number; balls: number; notOut: boolean };
  bowl?: { balls: number; runs: number; wickets: number };
  won: boolean | null;
};

export type Career = {
  key: string;
  name: string;
  team: string;
  matches: number;
  batting: {
    innings: number;
    notOuts: number;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    highest: number;
    highestNotOut: boolean;
    fifties: number;
    ducks: number;
  };
  bowling: { innings: number; balls: number; runs: number; wickets: number; maidens: number; fours: number; sixes: number; best: { wickets: number; runs: number } | null };
  fielding: { catches: number; runOuts: number; stumpings: number };
  history: MatchLine[];
};

export { displayName, RENAMED } from './aliases.ts';

/** Names the setup screen fills in for blanks: these could be anyone, so they get no career. */
export const isPlaceholder = (name: string) => /^player \d+$/.test(norm(name));

let regulars = new Set<string>();

/** The squad's names: their stats follow them across teams (auction sides change every week). */
export function setRegulars(names: string[], renamed: Record<string, string> = {}) {
  setAliases(renamed);
  regulars = new Set(names.map(norm).filter(Boolean));
}

export const playerKey = (team: Team, name: string) =>
  regulars.has(norm(name)) ? `regular|${norm(name)}` : `${norm(team.name)}|${norm(name)}`;

/** A common player (plays for both sides) is one person, whichever side they turned out for. */
export const COMMON_TEAM = 'Both teams';
export const keyFor = (team: Team, p: { name: string; common?: boolean }) =>
  // A regular is the same person whether they played for one side or as the common player.
  p.common && !regulars.has(norm(p.name)) ? `common|${norm(p.name)}` : playerKey(team, p.name);

export const battingAverage = (c: Career) => {
  const outs = c.batting.innings - c.batting.notOuts;
  return outs > 0 ? c.batting.runs / outs : null;
};
export const strikeRate = (c: Career) => (c.batting.balls ? (c.batting.runs * 100) / c.batting.balls : null);
export const economy = (c: Career) => (c.bowling.balls ? (c.bowling.runs * 6) / c.bowling.balls : null);
export const bowlingAverage = (c: Career) => (c.bowling.wickets ? c.bowling.runs / c.bowling.wickets : null);
export const bestFigures = (c: Career) => (c.bowling.best ? `${c.bowling.best.wickets}/${c.bowling.best.runs}` : '–');
export const bowlingOvers = (c: Career) => oversText(c.bowling.balls);

/**
 * The club's usual sides, as the app holds them now. A regular's side is the one they're listed in here, whichever
 * side they turned out for last (a borrowed player, a mixed-up Sunday), so every screen names the same side for them.
 * Set by the matches store; empty (last match wins) everywhere else, as in tests.
 */
let usualSides: Team[] = [];
export function setUsualSides(sides: Team[]) {
  usualSides = sides;
}
const usualSideOf = (name: string) => {
  const n = name.trim().toLowerCase();
  return usualSides.find((t) => t.players.some((p) => !p.common && p.name.trim().toLowerCase() === n))?.name.trim();
};

export function careerStats(matches: Match[]): Career[] {
  const careers = new Map<string, Career>();

  for (const match of [...matches].sort((a, b) => a.createdAt - b.createdAt)) {
    const state = matchState(match);
    const idToKey = new Map<string, string>();

    for (const team of match.teams) {
      const opponent = match.teams.find((t) => t !== team)!;
      for (const p of team.players) {
        if (isPlaceholder(p.name)) continue;
        const key = keyFor(team, p);
        idToKey.set(p.id, key);
        let c = careers.get(key);
        if (!c) {
          c = {
            key,
            name: p.name.trim(),
            team: team.name.trim(),
            matches: 0,
            batting: { innings: 0, notOuts: 0, runs: 0, balls: 0, fours: 0, sixes: 0, highest: 0, highestNotOut: false, fifties: 0, ducks: 0 },
            bowling: { innings: 0, balls: 0, runs: 0, wickets: 0, maidens: 0, fours: 0, sixes: 0, best: null },
            fielding: { catches: 0, runOuts: 0, stumpings: 0 },
            history: [],
          };
          careers.set(key, c);
        }
        // Latest spelling wins for display.
        c.name = displayName(p.name);
        c.team = p.common ? COMMON_TEAM : team.name.trim();
        // A common player is in both squads: one match, not two.
        if (c.history[0]?.matchId === match.id) continue;
        c.matches += 1;
        c.history.unshift({
          matchId: match.id,
          date: match.createdAt,
          opponent: opponent.name,
          // A tie is neither, and the common player played for both sides.
          won: state.result && state.winner && !p.common ? state.winner === team.id : null,
        });
      }
    }

    const lineFor = (id: string) => {
      const key = idToKey.get(id);
      const c = key ? careers.get(key) : undefined;
      return c ? { c, line: c.history[0] } : null;
    };

    for (const inn of state.innings.slice(0, 2)) {
      for (const b of inn.batters) {
        const hit = lineFor(b.id);
        if (!hit) continue;
        const { c, line } = hit;
        const notOut = !b.out;
        c.batting.innings += 1;
        if (notOut) c.batting.notOuts += 1;
        c.batting.runs += b.runs;
        c.batting.balls += b.balls;
        c.batting.fours += b.fours;
        c.batting.sixes += b.sixes;
        if (b.runs > c.batting.highest || (b.runs === c.batting.highest && notOut)) {
          c.batting.highest = b.runs;
          c.batting.highestNotOut = notOut;
        }
        if (b.runs >= 50) c.batting.fifties += 1;
        if (b.runs === 0 && b.out) c.batting.ducks += 1;
        line.bat = { runs: b.runs, balls: b.balls, notOut };

        if (b.out?.fielder) {
          const f = lineFor(b.out.fielder);
          if (f) {
            if (b.out.kind === 'caught') f.c.fielding.catches += 1;
            if (b.out.kind === 'runout') f.c.fielding.runOuts += 1;
            if (b.out.kind === 'stumped') f.c.fielding.stumpings += 1;
          }
        }
      }

      for (const bw of inn.bowlers) {
        const hit = lineFor(bw.id);
        if (!hit || (bw.balls === 0 && bw.runs === 0)) continue;
        const { c, line } = hit;
        c.bowling.innings += 1;
        c.bowling.balls += bw.balls;
        c.bowling.runs += bw.runs;
        c.bowling.wickets += bw.wickets;
        c.bowling.maidens += bw.maidens;
        c.bowling.fours += bw.fours;
        c.bowling.sixes += bw.sixes;
        const best = c.bowling.best;
        if (!best || bw.wickets > best.wickets || (bw.wickets === best.wickets && bw.runs < best.runs))
          c.bowling.best = { wickets: bw.wickets, runs: bw.runs };
        line.bowl = { balls: bw.balls, runs: bw.runs, wickets: bw.wickets };
      }
    }
  }

  for (const c of careers.values()) if (c.team !== COMMON_TEAM) c.team = usualSideOf(c.name) ?? c.team;
  return [...careers.values()];
}

/** What one player did in a match, by suit. */
export type MatchFigures = {
  batting: { runs: number; balls: number; notOut: boolean; fours: number; sixes: number } | null;
  bowling: { wickets: number; runs: number; balls: number; maidens: number } | null;
  catches: number;
  runOuts: number;
  stumpings: number;
};

export type PlayerOfMatch = {
  id: string;
  key: string;
  name: string;
  team: string;
  /** Their match in a line: "30 (8)  ·  1/11  ·  1 catch". */
  summary: string;
  line: MatchFigures;
};

type Impact = MatchFigures & {
  id: string;
  key: string;
  name: string;
  team: string;
  /** The side they played for in this match. */
  teamId: string;
  score: number;
};

const FIELDING: Partial<Record<WicketKind, 'catches' | 'runOuts' | 'stumpings'>> = { caught: 'catches', runout: 'runOuts', stumped: 'stumpings' };

/**
 * How much each player did in one finished match: runs (with a nudge for scoring fast), 20 a wicket, 5 a maiden,
 * 8 a catch, run out or stumping, and for a bowler of an over or more, the runs they gave away fewer (or more) than
 * the match's own scoring rate would have.
 */
function impacts(match: Match): Impact[] {
  const state = matchState(match);
  if (!state.result) return [];
  const lines = new Map<string, Impact>();
  const line = (id: string) => {
    let l = lines.get(id);
    if (!l) {
      const team = match.teams.find((t) => t.players.some((p) => p.id === id))!;
      const p = team.players.find((x) => x.id === id)!;
      l = { id, key: keyFor(team, p), name: p.name, team: p.common ? COMMON_TEAM : team.name, teamId: team.id, score: 0, batting: null, bowling: null, catches: 0, runOuts: 0, stumpings: 0 };
      lines.set(id, l);
    }
    return l;
  };
  const main = state.innings.slice(0, 2);
  const balls = main.reduce((n, inn) => n + inn.legalBalls, 0);
  const perBall = balls ? main.reduce((n, inn) => n + inn.runs, 0) / balls : 0;
  for (const inn of main) {
    for (const b of inn.batters) {
      const l = line(b.id);
      const sr = b.balls ? (b.runs * 100) / b.balls : 0;
      l.score += b.runs + (b.balls >= 6 ? Math.max(0, (sr - 100) / 20) : 0);
      l.batting = { runs: b.runs, balls: b.balls, notOut: !b.out, fours: b.fours, sixes: b.sixes };
      if (b.out?.fielder) {
        const f = line(b.out.fielder);
        f.score += 8;
        f[FIELDING[b.out.kind] ?? 'catches'] += 1;
      }
    }
    for (const bw of inn.bowlers) {
      if (!bw.balls && !bw.runs) continue;
      const l = line(bw.id);
      l.score += bw.wickets * 20 + bw.maidens * 5;
      // A tight spell saves runs and an expensive one gives them away, against how fast this match was scored.
      if (bw.balls >= 6) l.score += perBall * bw.balls - bw.runs;
      l.bowling = { wickets: bw.wickets, runs: bw.runs, balls: bw.balls, maidens: bw.maidens };
    }
  }
  // Blank names ("Player 3") could be anyone: they can't win an award.
  return [...lines.values()].filter((l) => !isPlaceholder(l.name));
}

/** Two lines of figures added up, as a series counts them (an innings is not out only if every one was). */
function addFigures(a: MatchFigures, b: MatchFigures): MatchFigures {
  const bat = a.batting && b.batting ? { runs: a.batting.runs + b.batting.runs, balls: a.batting.balls + b.batting.balls, notOut: a.batting.notOut && b.batting.notOut, fours: a.batting.fours + b.batting.fours, sixes: a.batting.sixes + b.batting.sixes } : (a.batting ?? b.batting);
  const bowl = a.bowling && b.bowling ? { wickets: a.bowling.wickets + b.bowling.wickets, runs: a.bowling.runs + b.bowling.runs, balls: a.bowling.balls + b.bowling.balls, maidens: a.bowling.maidens + b.bowling.maidens } : (a.bowling ?? b.bowling);
  return { batting: bat, bowling: bowl, catches: a.catches + b.catches, runOuts: a.runOuts + b.runOuts, stumpings: a.stumpings + b.stumpings };
}

/** How far ahead a player on the losing side must be to take the award from the winners. */
export const LOSER_MARGIN = 1.5;

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One player's match in a line: "34* (20)  ·  2/18  ·  1 catch  ·  1 run out". */
export function summaryOf(l: MatchFigures): string {
  const parts = [
    l.batting ? `${l.batting.runs}${l.batting.notOut ? '*' : ''} (${l.batting.balls})` : '',
    l.bowling ? `${l.bowling.wickets}/${l.bowling.runs}` : '',
    l.catches ? count(l.catches, 'catch', 'catches') : '',
    l.runOuts ? count(l.runOuts, 'run out') : '',
    l.stumpings ? count(l.stumpings, 'stumping') : '',
  ].filter(Boolean);
  return parts.join('  ·  ') || 'did not bat or bowl';
}

const asAward = (i: Impact): PlayerOfMatch => {
  const line: MatchFigures = { batting: i.batting, bowling: i.bowling, catches: i.catches, runOuts: i.runOuts, stumpings: i.stumpings };
  return { id: i.id, key: i.key, name: i.name, team: i.team, summary: summaryOf(line), line };
};

const NOTHING: MatchFigures = { batting: null, bowling: null, catches: 0, runOuts: 0, stumpings: 0 };

/** Everyone who played a finished match, biggest impact first, with their line: the choices for Player of the Match. */
export function momChoices(match: Match): (PlayerOfMatch & { score: number })[] {
  const played = impacts(match);
  const ids = new Set(played.map((i) => i.id));
  const rest = match.teams.flatMap((t) =>
    t.players
      .filter((p) => !ids.has(p.id) && !isPlaceholder(p.name))
      .map((p) => ({ id: p.id, key: keyFor(t, p), name: p.name, team: p.common ? COMMON_TEAM : t.name, summary: summaryOf(NOTHING), line: NOTHING, score: -Infinity })),
  );
  return [...played.sort((a, b) => b.score - a.score).map((i) => ({ ...asAward(i), score: i.score })), ...rest];
}

/**
 * Player of the Match. One picked by hand stands; otherwise the biggest impact on the winning side, unless someone on
 * the losing side did clearly more (half as much again). A tie goes to the biggest impact of all.
 */
export function playerOfTheMatch(match: Match): PlayerOfMatch | null {
  const all = impacts(match).sort((a, b) => b.score - a.score);
  if (!all.length) return null;
  if (match.mom) {
    const chosen = momChoices(match).find((c) => c.id === match.mom);
    if (chosen) {
      const { id, key, name, team, summary, line } = chosen;
      return { id, key, name, team, summary, line };
    }
  }
  const winner = matchState(match).winner;
  const winners = all.find((i) => i.teamId === winner);
  const losers = all.find((i) => i.teamId !== winner);
  let best = all[0];
  if (winner && winners && winners.score > 0) best = losers && losers.score >= winners.score * LOSER_MARGIN ? losers : winners;
  if (best.score <= 0) return null;
  return asAward(best);
}

// ─── Series ──────────────────────────────────────────────────────────────────

export type SeriesState = {
  id: string;
  name: string;
  of: number;
  /** Team names, in the order of the first match. */
  teams: [string, string];
  matches: Match[];
  played: number;
  wins: [number, number];
  ties: number;
  /** The team that won it, once the series is ended: whoever had more wins. */
  winner: string | null;
  /** Ended: only ever by hand (End series, or a new series between the same sides), never by the score. */
  over: boolean;
  /** Ended by the sides (the same as `over`). */
  ended: boolean;
  /** Matches the series was planned for, or more when the sides kept going: the slots to show. */
  slots: number;
  /** One side has the wins it set out for (3 of a best of 5), so the series can be ended now. */
  clinched: string | null;
  status: string;
  /** Number of the next match to play, or null if the series is over or a match is still being played. */
  next: number | null;
  /** Player of the Series so far (final once the series is over). */
  best: { key: string; name: string; team: string; summary: string; /** Their series in figures, every match added up. */ line: MatchFigures; matches: number } | null;
};

/** Every series among these matches, newest first. */
export function allSeries(matches: Match[]): SeriesState[] {
  const ids = [...new Set(matches.filter((m) => m.series).map((m) => m.series!.id))];
  return ids
    .map((id) => seriesState(matches.filter((m) => m.series?.id === id)))
    .sort((a, b) => b.matches[b.matches.length - 1].createdAt - a.matches[a.matches.length - 1].createdAt);
}

/** Series a side has won: ended ones where they had more wins. */
export function seriesWon(matches: Match[], team: string): number {
  return allSeries(matches).filter((s) => s.winner && norm(s.winner) === norm(team)).length;
}

/** Series between these two sides (either way round) that haven't been ended: a new series between them ends these. */
export function openSeriesBetween(matches: Match[], a: string, b: string): SeriesState[] {
  const pair = [norm(a), norm(b)].sort().join('|');
  return allSeries(matches).filter((s) => !s.over && [norm(s.teams[0]), norm(s.teams[1])].sort().join('|') === pair);
}

export function seriesState(seriesMatches: Match[]): SeriesState {
  const matches = [...seriesMatches].sort((a, b) => a.series!.number - b.series!.number);
  const info = matches[0].series!;
  const teams: [string, string] = [matches[0].teams[0].name, matches[0].teams[1].name];
  const wins: [number, number] = [0, 0];
  let ties = 0;
  let played = 0;
  let live = false;
  const totals = new Map<string, { key: string; name: string; team: string; score: number; runs: number; wickets: number; matches: number; line: MatchFigures }>();

  for (const m of matches) {
    const st = matchState(m);
    if (!st.result) {
      live = true;
      continue;
    }
    played += 1;
    const winner = m.teams.find((t) => t.id === st.winner)?.name;
    if (!winner) ties += 1;
    else wins[norm(winner) === norm(teams[0]) ? 0 : 1] += 1;
    for (const i of impacts(m)) {
      const t = totals.get(i.key) ?? { key: i.key, name: i.name, team: i.team, score: 0, runs: 0, wickets: 0, matches: 0, line: { batting: null, bowling: null, catches: 0, runOuts: 0, stumpings: 0 } };
      t.score += i.score;
      t.line = addFigures(t.line, i);
      t.runs += i.batting?.runs ?? 0;
      t.wickets += i.bowling?.wickets ?? 0;
      t.matches += 1;
      t.name = i.name;
      totals.set(i.key, t);
    }
  }

  const needed = Math.floor(info.of / 2) + 1;
  const leaderIdx = wins[0] > wins[1] ? 0 : wins[1] > wins[0] ? 1 : null;
  // The sides decide when a series is over: it carries on, past its planned length too, until they end it. Then it
  // goes to whoever has more wins, or is drawn when level.
  const ended = matches.some((m) => m.series!.endedAt);
  const winner = ended && leaderIdx !== null ? teams[leaderIdx] : null;
  const over = ended;
  // Can't be caught in the matches planned (ties use up matches without a winner): ready to be ended.
  const remaining = Math.max(0, info.of - played);
  const clinched = !ended && leaderIdx !== null && wins[leaderIdx] - wins[1 - leaderIdx] > remaining ? teams[leaderIdx] : null;
  const [hi, lo] = [Math.max(...wins), Math.min(...wins)];
  const status = winner
    ? `${winner} win the series ${hi}–${lo}`
    : over
      ? `Series drawn ${hi}–${lo}`
      : played === 0
        ? `First to ${needed} wins`
        : leaderIdx === null
          ? `Series level ${hi}–${lo}`
          : `${teams[leaderIdx]} lead ${hi}–${lo}`;

  const top = [...totals.values()].sort((a, b) => b.score - a.score)[0];
  const best =
    top && top.score > 0
      ? {
          key: top.key,
          name: top.name,
          team: top.team,
          summary: [
            top.runs ? `${top.runs} runs` : '',
            top.wickets ? `${top.wickets} wicket${top.wickets === 1 ? '' : 's'}` : '',
            `${top.matches} match${top.matches === 1 ? '' : 'es'}`,
          ]
            .filter(Boolean)
            .join(' · '),
          line: top.line,
          matches: top.matches,
        }
      : null;

  const lastNumber = Math.max(...matches.map((m) => m.series!.number));
  return {
    id: info.id,
    name: info.name,
    of: info.of,
    teams,
    matches,
    played,
    wins,
    ties,
    winner,
    over,
    ended,
    slots: Math.max(info.of, ...matches.map((m) => m.series!.number)),
    clinched,
    status,
    next: over || live ? null : lastNumber + 1,
    best,
  };
}
