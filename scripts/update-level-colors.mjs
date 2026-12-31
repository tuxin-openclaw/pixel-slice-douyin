import { readFileSync, writeFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import levels from '../src/levels.js';

// Generate the small, immediately playable color grids from the level JPEGs.
function colorGrid(file) {
  const { width, height, data } = jpeg.decode(readFileSync(file), { useTArray: true });
  const grid = new Uint8Array(16 * 16 * 3);
  for (let gy = 0; gy < 16; gy++) {
    for (let gx = 0; gx < 16; gx++) {
      const x0 = gx * width / 16, x1 = (gx + 1) * width / 16;
      const y0 = gy * height / 16, y1 = (gy + 1) * height / 16;
      const sums = [0, 0, 0];
      for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
          const weight = wy * (Math.min(x + 1, x1) - Math.max(x, x0));
          const offset = (y * width + x) * 4;
          for (let c = 0; c < 3; c++) sums[c] += data[offset + c] * weight;
        }
      }
      const area = (x1 - x0) * (y1 - y0);
      for (let c = 0; c < 3; c++) grid[(gy * 16 + gx) * 3 + c] = Math.round(sums[c] / area);
    }
  }
  return Buffer.from(grid).toString('base64');
}

const file = 'src/levels.js';
const source = readFileSync(file, 'utf8');
let index = 0;
const updated = source.replace(/micro16: '[^']*'/g, () => {
  if (!levels.LEVELS[index]) throw new Error('Unexpected color grid');
  return "micro16: '" + colorGrid(levels.LEVELS[index++].src) + "'";
});
if (index !== levels.LEVELS.length) throw new Error('Missing color grid');
if (updated !== source) {
  if (process.argv.includes('--check')) throw new Error('Run node scripts/build-web.mjs to update level colors');
  writeFileSync(file, updated);
}
