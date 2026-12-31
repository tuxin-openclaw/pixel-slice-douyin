// Keep the native modules as the only source. Inline their browser build so
// the first playable frame needs just one HTTP response on static hosts.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
execFileSync(process.execPath, ['scripts/update-level-colors.mjs', ...(process.argv.includes('--check') ? ['--check'] : [])], { stdio: 'inherit' });
const modules = ['platform', 'audio', 'levels', 'integralImage', 'slicerEngine', 'jelly', 'renderer', 'ui', 'main'];
const source = modules.map(name => readFileSync('src/' + name + '.js', 'utf8')).join('\n');
const code = execFileSync('npx', [
  '--yes', '--prefer-offline', 'esbuild@0.25.12', '--minify', '--target=es2017', '--charset=utf8',
], { input: source, encoding: 'utf8' }).trim();

const page = readFileSync('index.html', 'utf8');
const block = /<script id="game">[\s\S]*?<\/script>/;
if (!block.test(page)) throw new Error('Missing game script in index.html');
const updated = page.replace(block, () => '<script id="game">\n' + code + '\n  </script>');
if (process.argv.includes('--check')) {
  if (page !== updated) throw new Error('Run node scripts/build-web.mjs to update index.html');
} else {
  writeFileSync('index.html', updated);
}
