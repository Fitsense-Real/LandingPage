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
// No se copian tests/, tools/ ni .vercelignore: no forman parte del sitio.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const target = process.argv[2] && path.resolve(process.argv[2]);
const simulate = process.argv.includes('--simular');
const KEEP_TARGET = new Set(['README.md', '.gitignore', '.vercelignore']);
const EN_REDIRECT = /^<script>if \(\/\\\/en\$\/\.test\(location\.pathname\)\)[^\n]*<\/script>\n/m;
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' });
function fail(msg) { console.error(msg); process.exit(1); }

if (!target || !fs.existsSync(path.join(target, '.git'))) fail('Indica la ruta de un clon de FitSense-2-0/landingpage.');
const origin = git(target, 'config', '--get', 'remote.origin.url').trim();
if (!/github\.com[/:]FitSense-2-0\/landingpage(\.git)?$/i.test(origin)) fail(`El destino no es FitSense-2-0/landingpage: ${origin}`);
if (git(target, 'status', '--porcelain').trim()) fail('El clon de destino tiene cambios sin confirmar: parte de un clon limpio.');
if (git(ROOT, 'status', '--porcelain', '--untracked-files=no').trim()) fail('Esta rama tiene cambios sin confirmar: confirma o descarta antes de trasladar.');

if (!simulate) {
  try { execFileSync(process.execPath, [path.join(ROOT, 'tools', 'versiones-legales.js'), '--publicable'], { stdio: 'inherit' }); }
  catch { fail('\nNo se traslada: los documentos legales no están aprobados. Usa --simular para una copia de verificación.'); }
}

const files = git(ROOT, 'ls-files').split('\n').filter(f => f && !f.startsWith('tests/') && !f.startsWith('tools/') && !KEEP_TARGET.has(f));
const changed = [];
for (const f of files) {
  let data = fs.readFileSync(path.join(ROOT, f));
  if (f === 'en/index.html') {
    const keepsRedirect = EN_REDIRECT.test(fs.readFileSync(path.join(target, f), 'utf8'));
    if (!keepsRedirect) data = Buffer.from(data.toString('utf8').replace(EN_REDIRECT, ''));
  }
  const dest = path.join(target, f);
  if (fs.existsSync(dest) && fs.readFileSync(dest).equals(data)) continue;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, data);
  changed.push(f);
}
const head = git(ROOT, 'rev-parse', '--short', 'HEAD').trim();
const base = git(target, 'rev-parse', '--short', 'HEAD').trim();
console.log(`${simulate ? 'SIMULACIÓN (no publicar)' : 'Traslado preparado'}: ${changed.length} archivos de ${head} copiados sobre ${base}.`);
console.log(changed.map(f => '  ' + f).join('\n'));
console.log(simulate
  ? '\nEsta copia contiene borradores. No hagas commit ni push de ella.'
  : `\nRevisa el diff en el clon. Un push a main publica en producción y uno a otra rama crea una vista previa en Vercel.`);
