// node build.js : puts everything in src/, fonts/ and photos/ into one index.html. Needs esbuild.
import fs from 'fs'; import { createRequire } from 'module';
const esbuild = createRequire(process.env.ESBUILD_FROM || import.meta.url)('esbuild');
const pack = (f, format) => esbuild.buildSync({ entryPoints: [f], bundle: true, minify: true, write: false, format }).outputFiles[0].text, b64 = f => fs.readFileSync(f).toString('base64');
const fonts = [['Yeseva', 'yeseva', 400, 'normal'], ['Albert', 'albert-400', 400, 'normal'], ['Albert', 'albert-600', 600, 'normal'], ['Albert', 'albert-700', 700, 'normal'], ['Stix', 'stix', 400, 'normal'], ['Stix', 'stix-italic', 400, 'italic']].map(([n, f, w, s]) => `@font-face{font-family:${n};font-weight:${w};font-style:${s};font-display:swap;src:url(data:font/woff2;base64,${b64(`fonts/${f}.woff2`)}) format("woff2")}`).join('');
const shells = JSON.parse(fs.readFileSync('photos/shells.json')).map(g => ({ ...g, src: `data:image/jpeg;base64,${b64(`photos/${g.name}.jpg`)}`, thumb: `data:image/webp;base64,${b64(`photos/${g.name}-cut.webp`)}` }));
const safe = s => s.replace(/<\/(script)/gi, '<\\/$1'), js = `window.SHELLS=${JSON.stringify(shells)};window.WORKER=${JSON.stringify(pack('src/worker.js', 'iife'))};${pack('src/main.js', 'iife')}`;
fs.writeFileSync('index.html', fs.readFileSync('src/index.src.html', 'utf8').replace('/*CSS*/', () => fs.readFileSync('src/style.css', 'utf8').replace('/*FONTS*/', () => fonts)).replace('/*JS*/', () => safe(js)));
console.log(Math.round(fs.statSync('index.html').size / 1024), 'KB');
