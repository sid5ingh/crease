// Draws the two sides' badges from src/engine/teamLogos.ts, to share or print. Needs an SVG renderer that isn't part of
// the app:  npm install --no-save @resvg/resvg-js && node scripts/make-icons.mjs
// The app icon is a picture, not a drawing: every size of it (assets/icon.png, the favicon, the web and Android icons,
// the splash) is cut from assets/brand/crease-icon.png.
import { mkdirSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { teamLogoSvg } from '../src/engine/teamLogos.ts';

const png = (svg, width) => new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
const files = {
  'assets/teams/copan-strikers.png': [teamLogoSvg('Copan Strikers', 1024), 1024],
  'assets/teams/copan-royals.png': [teamLogoSvg('Copan Royals', 1024), 1024],
};
mkdirSync('assets/teams', { recursive: true });
for (const [file, [svg, width]] of Object.entries(files)) writeFileSync(file, png(svg, width));
console.log(`Drew ${Object.keys(files).length} badges`);
