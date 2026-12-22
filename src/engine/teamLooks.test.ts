import assert from 'node:assert/strict';
import test from 'node:test';
import { LOGO_PRESETS, lookKey, paletteFromPixels, presetLogoSvg, setTeamLooks, teamLookOf } from './teamLooks.ts';

/** A picture of `n` pixels of each colour given, as RGBA. */
const pixels = (...parts: [r: number, g: number, b: number, a: number, n: number][]) => parts.flatMap(([r, g, b, a, n]) => Array.from({ length: n }, () => [r, g, b, a]).flat());

const hue = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r! > 150 && g! > 150 && b! < 120 ? 'yellow' : r! > g! && r! > b! ? 'red' : b! > r! && b! > g! ? 'blue' : g! > r! && g! > b! ? 'green' : 'other';
};

test('a logo’s main colour is the one it shows most, its emblem one of another hue', () => {
  const [main, mark] = paletteFromPixels(pixels([20, 80, 220, 255, 600], [250, 210, 40, 255, 150], [255, 255, 255, 255, 100]));
  assert.equal(hue(main), 'blue');
  assert.equal(hue(mark), 'yellow');
});

test('white, black, grey and see-through pixels don’t count; one colour gets cream with it', () => {
  const [main, mark] = paletteFromPixels(pixels([200, 20, 30, 255, 200], [255, 255, 255, 255, 400], [0, 0, 0, 255, 300], [30, 200, 60, 0, 900]));
  assert.equal(hue(main), 'red');
  assert.equal(mark, '#F5EEDC');
});

test('a pale colour is never the main one, however much of the logo it fills', () => {
  const [main, mark] = paletteFromPixels(pixels([248, 225, 177, 255, 700], [29, 123, 59, 255, 400]));
  assert.equal(hue(main), 'green');
  assert.equal(mark.toUpperCase().startsWith('#F'), true);
});

test('a black-and-white logo gets a charcoal and a silver', () => {
  assert.deepEqual(paletteFromPixels(pixels([0, 0, 0, 255, 300], [255, 255, 255, 255, 300], [128, 128, 128, 255, 100])), ['#3A3A3A', '#D9D9D9']);
});

test('every badge draws, in its own colours or the ones given', () => {
  for (const p of LOGO_PRESETS) {
    const svg = presetLogoSvg(p.id, 64, 'x')!;
    assert.match(svg, /^<svg/);
    assert.ok(svg.includes(p.colors[1]), `${p.id} uses its emblem colour`);
  }
  assert.ok(presetLogoSvg('bolt', 64, 'x', ['#112233', '#ABCDEF'])!.includes('#ABCDEF'));
  assert.equal(presetLogoSvg('nope', 64), null);
});

test('a badge wears its own colours as they are now, whatever was saved with it', () => {
  setTeamLooks({ 'copan royals': { logo: { preset: 'flame' }, colors: ['#123456', '#654321'] } });
  assert.deepEqual(teamLookOf('Copan Royals')?.colors, LOGO_PRESETS.find((p) => p.id === 'flame')!.colors);
  setTeamLooks({});
});

test('a side’s look is found by its name, whatever the spacing and case', () => {
  setTeamLooks({ [lookKey('Copan  Strikers')]: { logo: { image: 'data:image/png;base64,AA==' }, colors: ['#D9381E', '#FFB627'] } });
  assert.equal(teamLookOf(' copan strikers ')?.colors[0], '#D9381E');
  assert.equal(teamLookOf('Copan Royals'), undefined);
  setTeamLooks({});
});
