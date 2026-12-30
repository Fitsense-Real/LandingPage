#!/usr/bin/env node
'use strict';

// Traslado controlado de esta rama al repositorio que publica Vercel (FitSense-2-0/landingpage).
//
// Uso, desde la raíz de este repositorio:
//   node tools/traslado-vercel.js <clon de FitSense-2-0/landingpage> --simular   solo para verificar
//   node tools/traslado-vercel.js <clon de FitSense-2-0/landingpage>             para publicar
//
// Copia los archivos publicables de esta rama en el clon, sin hacer commit ni push. Sin --simular, exige que
// `tools/versiones-legales.js --publicable` pase: documentos aprobados y sin decisiones pendientes.
// Conserva lo propio del repositorio de Vercel: su README, su .gitignore, los archivos que solo existen allí
// y la ausencia del script de redirección /en → /en/ en en/index.html.
// No se copian tests/, tools/, docs/ ni .vercelignore: no forman parte del sitio.
// Las copias fijas de versiones aprobadas (terminos-T-1.html…) solo se añaden: si el destino tiene alguna que falte o
// sea distinta aquí, el traslado se detiene, porque publicarlo dejaría sin texto una versión que los usuarios aceptaron.
// Las copias fijas de versiones retiradas (campo «retirada» del manifiesto) se borran del destino: ninguna cuenta las
// aceptó y se conservan en privado, fuera de ambos repositorios.
// Después de copiar comprueba con `versiones-legales.js --comprobar-destino` que el clon las contiene todas, intactas.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const target = process.argv[2] && path.resolve(process.argv[2]);
const simulate = process.argv.includes('--simular');
const KEEP_TARGET = new Set(['README.md', '.gitignore', '.vercelignore']);
const FIXED_COPY = /-[TPC]-\d+\.html$/;
const EN_REDIRECT = /^<script>if \(\/\\\/en\$\/\.test\(location\.pathname\)\)[^\n]*<\/script>\n/m;
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' });
function fail(msg) { console.error(msg); process.exit(1); }

if (!target || !fs.existsSync(path.join(target, '.git'))) fail('Indica la ruta de un clon de FitSense-2-0/landingpage.');
const origin = git(target, 'config', '--get', 'remote.origin.url').trim();
if (!/github\.com[/:]FitSense-2-0\/landingpage(\.git)?$/i.test(origin)) fail(`El destino no es FitSense-2-0/landingpage: ${origin}`);
if (git(target, 'status', '--porcelain').trim()) fail('El clon de destino tiene cambios sin confirmar: parte de un clon limpio.');
if (git(ROOT, 'status', '--porcelain', '--untracked-files=no').trim()) {
  if (!simulate) fail('Esta rama tiene cambios sin confirmar: confirma o descarta antes de trasladar.');
  console.warn('Aviso: esta rama tiene cambios sin confirmar; la simulación copia la versión confirmada (git ls-files) con su contenido actual.');
}

if (!simulate) {
  try { execFileSync(process.execPath, [path.join(ROOT, 'tools', 'versiones-legales.js'), '--publicable'], { stdio: 'inherit' }); }
  catch { fail('\nNo se traslada: los documentos legales no están aprobados. Usa --simular para una copia de verificación.'); }
}

// Copias fijas de versiones retiradas: se borran del destino.
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'versiones-legales.json'), 'utf8'));
const RETIRED = new Set();
for (const doc of manifest.documentos) for (const v of doc.versiones) if (v.estado === 'APROBADO' && v.retirada)
  for (const lang of ['es', 'en']) RETIRED.add(doc[lang].replace(/\.html$/, `-${v.version}.html`));

// Ninguna copia fija publicada puede desaparecer ni cambiar, salvo las retiradas.
const lost = git(target, 'ls-files').split('\n').filter(f => FIXED_COPY.test(f) && !RETIRED.has(f)).filter(f => {
  const mine = path.join(ROOT, f);
  return !fs.existsSync(mine) || !fs.readFileSync(mine).equals(fs.readFileSync(path.join(target, f)));
});
if (lost.length) fail('No se traslada: el destino publica copias fijas de versiones legales que esta rama no tiene o tiene distintas:\n'
  + lost.map(f => '  ' + f).join('\n') + '\nRecupéralas en esta rama tal como están publicadas: los usuarios pueden haberlas aceptado.');

const files = git(ROOT, 'ls-files').split('\n').filter(f => f && !f.startsWith('tests/') && !f.startsWith('tools/') && !f.startsWith('docs/') && !KEEP_TARGET.has(f));
const changed = [];
for (const f of files) {
  let data = fs.readFileSync(path.join(ROOT, f));
  if (f === 'en/index.html') {
    const existing = path.join(target, f);
    const keepsRedirect = !fs.existsSync(existing) || EN_REDIRECT.test(fs.readFileSync(existing, 'utf8'));
    if (!keepsRedirect) data = Buffer.from(data.toString('utf8').replace(EN_REDIRECT, ''));
  }
  const dest = path.join(target, f);
  if (fs.existsSync(dest) && fs.readFileSync(dest).equals(data)) continue;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, data);
  changed.push(f);
}
if (!simulate) {
  try { execFileSync(process.execPath, [path.join(ROOT, 'tools', 'versiones-legales.js'), '--comprobar-destino', target], { stdio: 'inherit' }); }
  catch { fail('\nEl clon no contiene todas las copias fijas aprobadas: no hagas commit. Descarta los cambios del clon con git restore . y git clean -fd.'); }
}
const removed = [];
for (const f of RETIRED) {
  const dest = path.join(target, f);
  if (fs.existsSync(dest)) { fs.unlinkSync(dest); removed.push(f); }
}
const head = git(ROOT, 'rev-parse', '--short', 'HEAD').trim();
const base = git(target, 'rev-parse', '--short', 'HEAD').trim();
console.log(`${simulate ? 'SIMULACIÓN (no publicar)' : 'Traslado preparado'}: ${changed.length} archivos de ${head} copiados sobre ${base}.`);
console.log(changed.map(f => '  ' + f).join('\n'));
if (removed.length) console.log(`Copias fijas retiradas borradas del destino (${removed.length}):\n` + removed.map(f => '  ' + f).join('\n'));
console.log(simulate
  ? '\nEsta copia contiene borradores. No hagas commit ni push de ella.'
  : `\nRevisa el diff en el clon. Un push a main publica en producción y uno a otra rama crea una vista previa en Vercel.`);
