import { matchState } from './engine.ts';
import type { Rating, SquadPlayer } from './squad.ts';
import { displayName, isPlaceholder, keyFor, playerKey } from './stats.ts';
import type { Match } from './types.ts';

// Each player's rating, match by match, worked out from what they did: a score out of 10 for every match, and from
// all of them, batting, bowling and fielding stars ranked against the rest of the squad.

/** One player's game: points for each suit and the rating out of 10 they make. */
export type MatchRating = {
  matchId: string;
  date: number;
  opponent: string;
  rating: number;
  bat: number | null;
  bowl: number | null;
  field: number;
};

export type PlayerRatings = {
  key: string;
  name: string;
  /** Matches with a rating (they batted, bowled or took a catch). */
  matches: number;
  /** Their last five ratings, averaged: how they're going now. */
  form: number | null;
  /** Newest first. */
  history: MatchRating[];
  /** From all their matches, against the squad: null until there are enough to say. */
  stars: { bat: Rating; bowl: Rating; field: Rating } | null;
};

/** Matches before the stars are worked out from them rather than set by hand. */
export const MATCHES_TO_RATE = 2;
const FORM_OF = 5;

/**
 * Points to a rating out of 10: an ordinary game is 6, a fine one 8, a match-winning one 9 and more. It bends towards
 * 10 (and 1) instead of stopping there, so big days still differ: 30 points is 8.6, 60 is 9.6, a 10 is rare.
 */
const toRating = (points: number) => Math.round((points >= 0 ? 6 + 4 * Math.tanh(points / 40) : 6 + 5 * Math.tanh(points / 25)) * 10) / 10;

/**
 * What everyone did in one match, in points. Batting: a run each, and up to a few more (or fewer) for scoring
 * faster (or slower) than a run a ball; a duck costs 4. Bowling: 20 a wicket, 5 a maiden, and the runs saved (or given
 * away) against how fast the match was scored. Fielding: 8 a catch, run out or stumping.
 */
export function matchRatings(match: Match): Map<string, MatchRating> {
  const out = new Map<string, MatchRating>();
  const state = matchState(match);
  // Every match with play in it, finished or not, as the stats count it.
  if (!state.innings.some((inn) => inn.legalBalls > 0)) return out;
  const keyOf = new Map<string, string>();
  for (const team of match.teams) for (const p of team.players) if (!isPlaceholder(p.name)) keyOf.set(p.id, keyFor(team, p));
  const main = state.innings.slice(0, 2);
  const balls = main.reduce((n, inn) => n + inn.legalBalls, 0);
  const perBall = balls ? main.reduce((n, inn) => n + inn.runs, 0) / balls : 0;
  const line = (id: string | null | undefined, opponent: string) => {
    const key = id ? keyOf.get(id) : undefined;
    if (!key) return null;
    let l = out.get(key);
    if (!l) out.set(key, (l = { matchId: match.id, date: match.createdAt, opponent, rating: 0, bat: null, bowl: null, field: 0 }));
    return l;
  };
  for (const inn of main) {
    for (const b of inn.batters) {
      const l = line(b.id, inn.bowlingTeam.name);
      // Not having faced a ball (the non-striker when it ended, retired before facing) isn't an innings to rate.
      if (!l || (!b.balls && !b.out)) continue;
      const pace = b.balls >= 6 ? Math.max(-5, Math.min(8, ((b.runs * 100) / b.balls - 100) / 20)) : 0;
      l.bat = b.runs + pace - (b.out && b.runs === 0 ? 4 : 0);
      if (b.out?.fielder && (b.out.kind === 'caught' || b.out.kind === 'runout' || b.out.kind === 'stumped')) {
        const f = line(b.out.fielder, inn.battingTeam.name);
        if (f) f.field += 8;
      }
    }
    for (const bw of inn.bowlers) {
      if (!bw.balls && !bw.runs) continue;
      const l = line(bw.id, inn.battingTeam.name);
      if (!l) continue;
      l.bowl = bw.wickets * 20 + bw.maidens * 5 + (perBall * bw.balls - bw.runs);
    }
  }
  for (const l of out.values()) l.rating = toRating((l.bat ?? 0) + (l.bowl ?? 0) + l.field);
  return out;
}

/** One player's ratings, newest first, and their form from the last five: anyone who has played, in the squad or not. */
export function playerRatings(matches: Match[], key: string): { history: MatchRating[]; form: number | null } {
  const history = [...matches]
    .sort((a, b) => b.createdAt - a.createdAt)
    .flatMap((m) => matchRatings(m).get(key) ?? []);
  const recent = history.slice(0, FORM_OF);
  return { history, form: recent.length ? Math.round((recent.reduce((n, r) => n + r.rating, 0) / recent.length) * 10) / 10 : null };
}

/** 1 to 5 stars by where a figure ranks among everyone who has one (the best get 5). */
function ranked(values: Map<string, number>): Map<string, Rating> {
  const sorted = [...values.entries()].sort((a, b) => a[1] - b[1]);
  const stars = new Map<string, Rating>();
  sorted.forEach(([key], i) => stars.set(key, (sorted.length === 1 ? 3 : 1 + Math.round((4 * i) / (sorted.length - 1))) as Rating));
  return stars;
}

/**
 * Every squad player's ratings from these matches. Stars come once a player has `MATCHES_TO_RATE` rated matches:
 * batting from points an innings, bowling from points a match bowled, fielding from points a match, each ranked
 * against the squad. A player who never bowls gets one bowling star.
 */
export function squadRatings(matches: Match[], squad: SquadPlayer[]): Map<string, PlayerRatings> {
  const keyOf = (p: SquadPlayer) => playerKey({ id: '', name: '', players: [] }, p.name);
  const lines = new Map<string, MatchRating[]>();
  for (const m of [...matches].sort((a, b) => b.createdAt - a.createdAt))
    for (const [key, r] of matchRatings(m)) lines.set(key, [...(lines.get(key) ?? []), r]);

  const bat = new Map<string, number>();
  const bowl = new Map<string, number>();
  const field = new Map<string, number>();
  for (const p of squad) {
    const key = keyOf(p);
    const h = lines.get(key) ?? [];
    if (h.length < MATCHES_TO_RATE) continue;
    const batted = h.filter((r) => r.bat !== null);
    const bowled = h.filter((r) => r.bowl !== null);
    if (batted.length) bat.set(key, batted.reduce((n, r) => n + r.bat!, 0) / batted.length);
    if (bowled.length) bowl.set(key, bowled.reduce((n, r) => n + r.bowl!, 0) / bowled.length);
    field.set(key, h.reduce((n, r) => n + r.field, 0) / h.length);
  }
  const batStars = ranked(bat);
  const bowlStars = ranked(bowl);
  const fieldStars = ranked(field);

  const out = new Map<string, PlayerRatings>();
  for (const p of squad) {
    const key = keyOf(p);
    const history = lines.get(key) ?? [];
    const recent = history.slice(0, FORM_OF);
    const rated = history.length >= MATCHES_TO_RATE;
    out.set(p.id, {
      key,
      name: displayName(p.name),
      matches: history.length,
      form: recent.length ? Math.round((recent.reduce((n, r) => n + r.rating, 0) / recent.length) * 10) / 10 : null,
      history,
      stars: rated ? { bat: batStars.get(key) ?? 1, bowl: bowlStars.get(key) ?? 1, field: fieldStars.get(key) ?? 1 } : null,
    });
  }
  return out;
}

/**
 * The squad with the stars it plays to: worked out from matches once a player has enough of them, unless they're set
 * by hand. This is what the auction and the squad list use.
 */
export function ratedSquad(matches: Match[], squad: SquadPlayer[]): SquadPlayer[] {
  const ratings = squadRatings(matches, squad);
  return squad.map((p) => {
    const stars = ratings.get(p.id)?.stars;
    return stars && !p.manual ? { ...p, ...stars } : p;
  });
}


/** A place in the team of a series: who, their average rating, and what they were picked for. */
export type XIPick = { key: string; name: string; rating: number; matches: number; role: 'bat' | 'bowl' | 'ar'; /** Keeps wicket for this XI: the one in it who kept most. */ keeper?: boolean };

/**
 * The best XI from a run of matches, picked as a selector would: the highest average ratings, but a side needs bowlers,
 * so at least four who bowled make it even past a better-rated batter. A rating over fewer than half the matches counts
 * for less (one big day isn't a series). Batters first, all-rounders, then bowlers, as a team sheet reads.
 */
export function teamOfSeries(matches: Match[], size = 11): XIPick[] {
  const by = new Map<string, { ratings: number[]; bat: number[]; bowl: number[]; name: string }>();
  const kept = new Map<string, number>();
  for (const m of matches) {
    const names = new Map<string, string>();
    for (const t of m.teams)
      for (const p of t.players) {
        if (isPlaceholder(p.name)) continue;
        names.set(keyFor(t, p), displayName(p.name));
        // Who kept is stored on the match (its keepers, by side); a saved side's own keeper is only the fallback.
        const gloves = m.keepers?.[t.id] ?? t.keeper;
        if (gloves === p.id || p.role === 'wk') kept.set(keyFor(t, p), (kept.get(keyFor(t, p)) ?? 0) + (gloves === p.id ? 1 : 0.5));
      }
    for (const [key, r] of matchRatings(m)) {
      const x = by.get(key) ?? { ratings: [], bat: [], bowl: [], name: names.get(key) ?? key };
      x.ratings.push(r.rating);
      if (r.bat !== null) x.bat.push(r.bat);
      if (r.bowl !== null) x.bowl.push(r.bowl);
      by.set(key, x);
    }
  }
  const half = Math.max(1, matches.length / 2);
  const avg = (xs: number[]) => xs.reduce((n, v) => n + v, 0) / xs.length;
  const pool = [...by.entries()].map(([key, x]) => {
    const rating = Math.round(avg(x.ratings) * 10) / 10;
    const batPts = x.bat.length ? avg(x.bat) : 0;
    const bowlPts = x.bowl.length ? avg(x.bowl) : 0;
    const bowled = x.bowl.length >= Math.min(2, x.ratings.length);
    const role: XIPick['role'] = bowled && batPts >= 15 ? 'ar' : bowled && bowlPts > batPts ? 'bowl' : bowled ? 'ar' : 'bat';
    return { key, name: x.name, rating, matches: x.ratings.length, role, score: rating * Math.min(1, x.ratings.length / half), batPts };
  });
  pool.sort((a, b) => b.score - a.score || b.matches - a.matches);
  const xi = pool.slice(0, size);
  const bowls = (p: (typeof pool)[number]) => p.role !== 'bat';
  // Fewer than four bowlers: swap the lowest-rated batters for the best bowlers left out.
  const spare = pool.slice(size).filter(bowls);
  while (xi.filter(bowls).length < Math.min(4, pool.filter(bowls).length) && spare.length) {
    const out = [...xi].reverse().findIndex((p) => !bowls(p));
    if (out < 0) break;
    xi.splice(xi.length - 1 - out, 1, spare.shift()!);
  }
  const order = { bat: 0, ar: 1, bowl: 2 };
  const gloves = [...xi].sort((a, b) => (kept.get(b.key) ?? 0) - (kept.get(a.key) ?? 0))[0];
  const keeperKey = gloves && (kept.get(gloves.key) ?? 0) > 0 ? gloves.key : null;
  return xi
    .sort((a, b) => order[a.role] - order[b.role] || b.batPts - a.batPts)
    .map(({ key, name, rating, matches, role }) => ({ key, name, rating, matches, role, ...(key === keeperKey ? { keeper: true } : {}) }));
}
