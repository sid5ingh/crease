import { matchState } from './engine.ts';
import { keyFor } from './stats.ts';
import type { Match } from './types.ts';

// One side across every match it played under its name: its record, its form, its best and worst days, and who made
// its runs and took its wickets.

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export type TeamResult = { matchId: string; date: number; opponent: string; outcome: 'W' | 'L' | 'T' | 'D'; score: string; against: string; result: string };
export type TeamLeader = { key: string; name: string; value: number; sub: string };

export type TeamProfile = {
  name: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  drawn: number;
  /** Newest first. */
  results: TeamResult[];
  /** The longest run of wins or losses going now: 3 W, 2 L. */
  streak: { outcome: TeamResult['outcome']; count: number } | null;
  highest: { runs: number; wickets: number; matchId: string; opponent: string } | null;
  lowest: { runs: number; wickets: number; matchId: string; opponent: string } | null;
  /** Their average first-innings score, batting first or second. */
  averageScore: number | null;
  runs: TeamLeader[];
  wickets: TeamLeader[];
  sixes: TeamLeader[];
  catches: TeamLeader[];
};

export function teamProfile(matches: Match[], name: string): TeamProfile {
  const games = matches.filter((m) => m.teams.some((t) => same(t.name, name))).sort((a, b) => b.createdAt - a.createdAt);
  const results: TeamResult[] = [];
  let highest: TeamProfile['highest'] = null;
  let lowest: TeamProfile['lowest'] = null;
  let total = 0;
  let innings = 0;
  const bat = new Map<string, { name: string; runs: number; inns: number; sixes: number }>();
  const bowl = new Map<string, { name: string; wickets: number; runs: number; balls: number }>();
  const field = new Map<string, { name: string; catches: number }>();

  for (const m of games) {
    const st = matchState(m);
    const us = m.teams.find((t) => same(t.name, name))!;
    const them = m.teams.find((t) => t !== us)!;
    const key = (id: string) => {
      const p = us.players.find((x) => x.id === id);
      return p ? { key: keyFor(us, p), name: p.name.trim() } : null;
    };
    // The match itself, not its super over: the first two innings.
    const main = st.innings.slice(0, 2);
    const ours = main.find((s) => s.battingTeam.id === us.id);
    const theirs = main.find((s) => s.battingTeam.id === them.id);
    if (st.result) {
      const outcome = st.drawn ? 'D' : !st.winner ? 'T' : st.winner === us.id ? 'W' : 'L';
      results.push({
        matchId: m.id,
        date: m.createdAt,
        opponent: them.name.trim(),
        outcome,
        score: ours ? `${ours.runs}/${ours.wickets}` : '–',
        against: theirs ? `${theirs.runs}/${theirs.wickets}` : '–',
        result: st.result,
      });
      if (ours) {
        total += ours.runs;
        innings += 1;
        if (!highest || ours.runs > highest.runs) highest = { runs: ours.runs, wickets: ours.wickets, matchId: m.id, opponent: them.name.trim() };
        // A side bowled out or batting its overs out: a chase won early isn't a low score.
        const complete = outcome !== 'W' || ours !== main[1];
        if (complete && (!lowest || ours.runs < lowest.runs)) lowest = { runs: ours.runs, wickets: ours.wickets, matchId: m.id, opponent: them.name.trim() };
      }
    }
    for (const s of main) {
      if (s.battingTeam.id === us.id) {
        for (const b of s.batters) {
          const p = key(b.id);
          if (!p) continue;
          const line = bat.get(p.key) ?? { name: p.name, runs: 0, inns: 0, sixes: 0 };
          line.runs += b.runs;
          line.inns += 1;
          line.sixes += b.sixes;
          bat.set(p.key, line);
        }
      } else {
        for (const b of s.bowlers) {
          const p = key(b.id);
          if (!p) continue;
          const line = bowl.get(p.key) ?? { name: p.name, wickets: 0, runs: 0, balls: 0 };
          line.wickets += b.wickets;
          line.runs += b.runs;
          line.balls += b.balls;
          bowl.set(p.key, line);
        }
        for (const b of s.batters) {
          if (b.out?.kind !== 'caught' || !b.out.fielder) continue;
          const p = key(b.out.fielder);
          if (!p) continue;
          const line = field.get(p.key) ?? { name: p.name, catches: 0 };
          line.catches += 1;
          field.set(p.key, line);
        }
      }
    }
  }

  let streak: TeamProfile['streak'] = null;
  for (const r of results) {
    if (!streak) streak = { outcome: r.outcome, count: 1 };
    else if (r.outcome === streak.outcome) streak.count += 1;
    else break;
  }
  const top = <T,>(map: Map<string, T>, value: (x: T) => number, sub: (x: T) => string) =>
    [...map.entries()]
      .filter(([, x]) => value(x) > 0)
      .sort((a, b) => value(b[1]) - value(a[1]))
      .slice(0, 3)
      .map(([key, x]) => ({ key, name: (x as { name: string }).name, value: value(x), sub: sub(x) }));
  const overs = (balls: number) => `${Math.floor(balls / 6)}${balls % 6 ? `.${balls % 6}` : ''} ov`;

  return {
    name: games[0]?.teams.find((t) => same(t.name, name))?.name.trim() ?? name.trim(),
    played: results.length,
    won: results.filter((r) => r.outcome === 'W').length,
    lost: results.filter((r) => r.outcome === 'L').length,
    tied: results.filter((r) => r.outcome === 'T').length,
    drawn: results.filter((r) => r.outcome === 'D').length,
    results,
    streak,
    highest,
    lowest,
    averageScore: innings ? total / innings : null,
    runs: top(bat, (x) => x.runs, (x) => `${x.inns} inn${x.inns === 1 ? '' : 's'}`),
    wickets: top(bowl, (x) => x.wickets, (x) => `${overs(x.balls)} · ${x.runs} runs`),
    sixes: top(bat, (x) => x.sixes, (x) => `${x.runs} runs`),
    catches: top(field, (x) => x.catches, () => ''),
  };
}

/** One of the side's players against one opponent, with the figure that put them there. */
export type VersusPick = { key: string; name: string; value: string; sub: string };

/**
 * Who goes well and who struggles for a side against one opponent, from the matches between the two: the best and the
 * worst batting average (3 or more innings, out at least once), the best and the dearest economy (3 or more overs),
 * and the most ducks. The worst only when there's someone else to be the best, so one player is never both.
 */
export function versus(matches: Match[], name: string, opponent: string) {
  const games = matches.filter((m) => m.teams.some((t) => same(t.name, name)) && m.teams.some((t) => same(t.name, opponent)));
  const bat = new Map<string, { name: string; runs: number; inns: number; outs: number; ducks: number }>();
  const bowl = new Map<string, { name: string; runs: number; balls: number; wickets: number }>();
  for (const m of games) {
    const st = matchState(m);
    const us = m.teams.find((t) => same(t.name, name))!;
    const who = (id: string) => {
      const p = us.players.find((x) => x.id === id);
      return p ? { key: keyFor(us, p), name: p.name.trim() } : null;
    };
    for (const s of st.innings.slice(0, 2)) {
      if (s.battingTeam.id === us.id)
        for (const b of s.batters) {
          const w = who(b.id);
          if (!w) continue;
          const x = bat.get(w.key) ?? { name: w.name, runs: 0, inns: 0, outs: 0, ducks: 0 };
          x.runs += b.runs;
          x.inns += 1;
          if (b.out) x.outs += 1;
          if (b.out && b.runs === 0) x.ducks += 1;
          bat.set(w.key, x);
        }
      else
        for (const b of s.bowlers) {
          const w = who(b.id);
          if (!w || !b.balls) continue;
          const x = bowl.get(w.key) ?? { name: w.name, runs: 0, balls: 0, wickets: 0 };
          x.runs += b.runs;
          x.balls += b.balls;
          x.wickets += b.wickets;
          bowl.set(w.key, x);
        }
    }
  }
  const batters = [...bat.entries()].filter(([, x]) => x.inns >= 3 && x.outs > 0).map(([key, x]) => ({ key, ...x, avg: x.runs / x.outs }));
  const bowlers = [...bowl.entries()].filter(([, x]) => x.balls >= 18).map(([key, x]) => ({ key, ...x, econ: (x.runs * 6) / x.balls }));
  batters.sort((a, b) => b.avg - a.avg);
  bowlers.sort((a, b) => a.econ - b.econ);
  const batPick = (x: (typeof batters)[number]): VersusPick => ({ key: x.key, name: x.name, value: x.avg.toFixed(1), sub: `${x.runs} runs in ${x.inns} innings` });
  const bowlPick = (x: (typeof bowlers)[number]): VersusPick => ({ key: x.key, name: x.name, value: x.econ.toFixed(2), sub: `${x.wickets} wkts in ${Math.floor(x.balls / 6)}.${x.balls % 6} overs` });
  const ducks = [...bat.entries()].filter(([, x]) => x.ducks > 0).sort((a, b) => b[1].ducks - a[1].ducks)[0];
  return {
    games: games.length,
    bestBat: batters[0] ? batPick(batters[0]) : null,
    worstBat: batters.length > 1 ? batPick(batters[batters.length - 1]) : null,
    bestBowl: bowlers[0] ? bowlPick(bowlers[0]) : null,
    worstBowl: bowlers.length > 1 ? bowlPick(bowlers[bowlers.length - 1]) : null,
    mostDucks: ducks && ducks[1].ducks >= 2 ? { key: ducks[0], name: ducks[1].name, value: String(ducks[1].ducks), sub: `in ${ducks[1].inns} innings` } : null,
  };
}
