import { build } from 'esbuild';
import fs from 'node:fs'; import path from 'node:path';
const out = process.env.OUT || '../android/app/src/main/assets/www';
const dev = process.argv.includes('--dev');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
await build({ entryPoints: [dev ? 'src/dev.js' : 'src/main.js'], bundle: true, minify: !dev, format: 'iife', target: 'es2020', outfile: path.join(out, 'app.js'), loader: { '.woff2': 'file', '.json': 'json' }, assetNames: 'assets/[name]', logLevel: 'info' });
function cp(src, dst) { fs.mkdirSync(path.dirname(dst), { recursive: true }); if (fs.statSync(src).isDirectory()) { for (const f of fs.readdirSync(src)) cp(path.join(src, f), path.join(dst, f)); } else fs.copyFileSync(src, dst); }
cp('public', out);
if (dev) fs.copyFileSync('dev.html', path.join(out, 'index.html'));
console.log('built ->', out);
