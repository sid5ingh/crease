import { matchState } from './engine.ts';
import { records } from './records.ts';
import { careerStats } from './stats.ts';
import type { Match } from './types.ts';

// The season's talking points: a match from this time in an earlier year, who is on a run right now, and the whole
// season in a handful of numbers to post in the group.

const DAY = 24 * 60 * 60 * 1000;

/** A finished match from an earlier year, played this week of the year. */
export type ThisDay = { match: Match; yearsAgo: number; result: string; exact: boolean };

/**
 * Matches from earlier years played within three days of this date (so a club that plays on Sundays still meets one),
 * the same day first, then the nearest; newest year first.
 */
export function onThisDay(matches: Match[], now: Date): ThisDay[] {
  const out: (ThisDay & { off: number })[] = [];
  for (const m of matches) {
    const d = new Date(m.createdAt);
    const years = now.getFullYear() - d.getFullYear();
    if (years < 1) continue;
    const same = new Date(now.getFullYear(), d.getMonth(), d.getDate(), d.getHours());
    const off = Math.round(Math.abs(same.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate(), d.getHours()).getTime()) / DAY);
    if (off > 3) continue;
    const st = matchState(m);
    if (!st.result) continue;
    out.push({ match: m, yearsAgo: years, result: st.result, exact: off === 0, off });
  }
  return out.sort((a, b) => a.off - b.off || a.yearsAgo - b.yearsAgo).map(({ off: _, ...x }) => x);
}

/** Someone on a run worth a line on Home. `strength` orders them: the rarer the run, the higher. */
export type Streak = { key: string | null; name: string; team: string; text: string; icon: 'ribbon' | 'flame' | 'baseball' | 'trophy'; count: number; strength: number };

/**
 * Runs going on now, from each player's latest matches back: fifties in a row (2+), 25 or more in a row (3+), a wicket
 * in every match (3+), and a side's wins in a row (3+). Only what's still going counts; the best few, rarest first.
 */
export function streakAlerts(matches: Match[], limit = 3): Streak[] {
  const out: Streak[] = [];
  const careers = careerStats(matches);
  const run = <T,>(list: T[], ok: (x: T) => boolean) => {
    let n = 0;
    for (const x of list) {
      if (!ok(x)) break;
      n += 1;
    }
    return n;
  };
  for (const c of careers) {
    const first = c.name.split(' ')[0];
    // Newest first, as the history is kept.
    const inns = c.history.filter((h) => h.bat);
    const fifties = run(inns, (h) => h.bat!.runs >= 50);
    const scores = run(inns, (h) => h.bat!.runs >= 25);
    const spells = c.history.filter((h) => h.bowl && h.bowl.balls);
    const wickets = run(spells, (h) => h.bowl!.wickets > 0);
    if (fifties >= 2) out.push({ key: c.key, name: c.name, team: c.team, text: `${first} has ${fifties} fifties in a row`, icon: 'ribbon', count: fifties, strength: 100 + fifties * 10 });
    else if (scores >= 3) out.push({ key: c.key, name: c.name, team: c.team, text: `${first} has passed 25 in ${scores} innings running`, icon: 'flame', count: scores, strength: 40 + scores * 8 });
    if (wickets >= 3) out.push({ key: c.key, name: c.name, team: c.team, text: `${first} has taken a wicket in ${wickets} matches running`, icon: 'baseball', count: wickets, strength: 30 + wickets * 8 });
  }
  // The sides: a run of wins still going.
  const sides = new Map<string, boolean[]>();
  for (const m of [...matches].sort((a, b) => b.createdAt - a.createdAt)) {
    const st = matchState(m);
    if (!st.result) continue;
    for (const t of m.teams) {
      const list = sides.get(t.name.trim()) ?? [];
      list.push(st.winner === t.id);
      sides.set(t.name.trim(), list);
    }
  }
  for (const [team, results] of sides) {
    const wins = run(results, (w) => w);
    if (wins >= 3) out.push({ key: null, name: team, team, text: `${team} have won ${wins} in a row`, icon: 'trophy', count: wins, strength: 60 + wins * 10 });
  }
  // One line for each kind of run, so the list never repeats itself: the longest, with anyone level on it named too.
  const kinds = new Map<string, Streak[]>();
  for (const x of out.sort((a, b) => b.strength - a.strength)) kinds.set(x.icon, [...(kinds.get(x.icon) ?? []), x]);
  const lines: Streak[] = [];
  for (const list of kinds.values()) {
    const lead = list[0];
    const level = list.filter((x) => x.count === lead.count);
    if (level.length === 1) lines.push(lead);
    else {
      const names = level.map((x) => x.name.split(' ')[0]);
      const who = names.length === 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
      lines.push({ ...lead, key: null, text: lead.text.replace(lead.name.split(' ')[0] + ' has', `${who} have each`) });
    }
  }
  return lines.sort((a, b) => b.strength - a.strength).slice(0, limit);
}

/** The season in the numbers people talk about, for one poster. */
export type Wrapped = {
  matches: number;
  runs: number;
  sixes: number;
  wickets: number;
  topRuns: { name: string; count: number } | null;
  topWickets: { name: string; count: number } | null;
  highScore: { name: string; runs: number; notOut: boolean; balls: number } | null;
  bestBowling: { name: string; wickets: number; runs: number } | null;
  fastestFifty: { name: string; balls: number } | null;
  mostSixes: { name: string; count: number } | null;
  mostMoM: { name: string; count: number } | null;
  bestOver: { name: string; runs: number } | null;
};

export function wrapped(matches: Match[]): Wrapped {
  const r = records(matches);
  const s = r.summary;
  const hs = r.highScores[0];
  const bb = r.bestBowling[0];
  return {
    matches: s.matches,
    runs: s.runs,
    sixes: s.sixes,
    wickets: s.wickets,
    topRuns: r.mostRuns[0] ? { name: r.mostRuns[0].name, count: r.mostRuns[0].count } : null,
    topWickets: r.mostWickets[0] ? { name: r.mostWickets[0].name, count: r.mostWickets[0].count } : null,
    highScore: hs ? { name: hs.name, runs: hs.runs, notOut: hs.notOut, balls: hs.balls } : null,
    bestBowling: bb && bb.wickets ? { name: bb.name, wickets: bb.wickets, runs: bb.runs } : null,
    fastestFifty: r.fastestFifties[0] ? { name: r.fastestFifties[0].name, balls: r.fastestFifties[0].at } : null,
    mostSixes: r.mostSixes[0] ? { name: r.mostSixes[0].name, count: r.mostSixes[0].count } : null,
    mostMoM: r.mostMoM[0] ? { name: r.mostMoM[0].name, count: r.mostMoM[0].count } : null,
    bestOver: r.mostInOver[0] ? { name: r.mostInOver[0].name, runs: r.mostInOver[0].runs } : null,
  };
}
