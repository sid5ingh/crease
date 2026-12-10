/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleSeason } from '../demo/sampleSeason.ts';
import { onThisDay, streakAlerts, wrapped } from './moments.ts';
import { teamOfSeries } from './ratings.ts';
import { turningPoint } from './winProb.ts';

const { matches } = sampleSeason(new Date('2026-10-23T12:00:00Z'));

test('on this day: only earlier years, within three days, the same day first', () => {
  const m = matches[0];
  const d = new Date(m.createdAt);
  const nextYear = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate(), 12);
  const hits = onThisDay(matches, nextYear);
  assert.ok(hits.some((x) => x.match.id === m.id && x.exact && x.yearsAgo === 1));
  assert.equal(onThisDay(matches, d).length, 0, 'nothing from the same year');
  const away = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate() + 20, 12);
  assert.ok(!onThisDay(matches, away).some((x) => x.match.id === m.id));
});

test('streak alerts are runs still going, rarest first', () => {
  const s = streakAlerts(matches, 10);
  assert.ok(s.every((x, i) => i === 0 || s[i - 1].strength >= x.strength));
  for (const x of s) assert.ok(x.count >= 2 && x.text.length > 0);
});

test('wrapped: the season in numbers matches the record book', () => {
  const w = wrapped(matches);
  assert.ok(w.matches > 0 && w.runs > 0);
  assert.ok(w.topRuns && w.topRuns.count > 0);
  assert.ok(!w.highScore || w.highScore.runs >= (w.fastestFifty ? 50 : 0));
});

test('team of the series: eleven at most, four bowlers when there are four', () => {
  const xi = teamOfSeries(matches);
  assert.ok(xi.length <= 11 && xi.length > 0);
  assert.equal(new Set(xi.map((p) => p.key)).size, xi.length, 'no one twice');
  assert.ok(xi.filter((p) => p.role !== 'bat').length >= 4);
  // A team sheet: batters before bowlers.
  const order = { bat: 0, ar: 1, bowl: 2 };
  assert.ok(xi.every((p, i) => i === 0 || order[xi[i - 1].role] <= order[p.role]));
});

test('the turning point swung it the winners’ way', () => {
  for (const m of matches) {
    const t = turningPoint(m);
    if (t) assert.ok(t.to > t.from && t.over >= 1);
  }
});
