'use strict';

// Traslado al repositorio de Vercel (tools/traslado-vercel.js), en repositorios git temporales y sin red.
// Uso, desde la raíz del repositorio:  node tests/traslado-vercel.test.js
// El «destino» es un repositorio local cuyo origin dice FitSense-2-0/landingpage, pero nunca se contacta ni se hace
// push. Comprueba que el traslado real exige documentos aprobados, que nunca quita ni cambia una copia fija ya
// publicada (lo que dejaría sin texto una versión aceptada) y que no falla si el destino no tiene en/index.html.
// Las aprobaciones de la copia temporal son ficticias y no tocan este repositorio.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const env = { ...process.env }; delete env.KORA_RAIZ;
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=Prueba', '-c', 'user.email=prueba@example.invalid', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8', env });
const node = (cwd, ...a) => { const r = spawnSync(process.execPath, a, { cwd, encoding: 'utf8', env }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const tmp = name => fs.mkdtempSync(path.join(os.tmpdir(), `kora-${name}-`));
const dirs = [];

// Copia de esta rama (archivos versionados, con su contenido actual) como repositorio nuevo.
function source(draft = true) {
  const dir = tmp('origen'); dirs.push(dir);
  for (const f of git(ROOT, 'ls-files').split('\n').filter(Boolean)) {
    if (!fs.existsSync(path.join(ROOT, f))) continue;
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
  if (draft) {
    // Estado BORRADOR (tests/fixtures/borrador): los documentos y el manifiesto anteriores a la aprobación real, sin copias fijas.
    const fix = path.join(__dirname, 'fixtures', 'borrador');
    for (const f of ['terminos.html', 'en/terms.html', 'privacidad.html', 'en/privacy.html', 'consentimiento.html', 'en/consent.html', 'tools/versiones-legales.json']) fs.copyFileSync(path.join(fix, f), path.join(dir, f));
    for (const f of ['terminos', 'en/terms', 'privacidad', 'en/privacy', 'consentimiento', 'en/consent']) for (const v of ['T-1', 'P-1', 'C-1']) fs.rmSync(path.join(dir, `${f}-${v}.html`), { force: true });
  }
  git(dir, 'init', '-q'); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'origen');
  return dir;
}
// Repositorio que simula el clon de Vercel: algunos archivos del sitio y origin = FitSense-2-0/landingpage.
function target(files = {}) {
  const dir = tmp('destino'); dirs.push(dir);
  const base = { 'index.html': '<!doctype html><title>Kora</title>\n', 'README.md': 'Vercel\n', 'kora.css': 'body{}\n', 'en/index.html': fs.readFileSync(path.join(ROOT, 'en/index.html'), 'utf8'), ...files };
  for (const [f, data] of Object.entries(base)) {
    if (data === null) continue;
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), data);
  }
  git(dir, 'init', '-q'); git(dir, 'remote', 'add', 'origin', 'https://github.com/FitSense-2-0/landingpage');
  git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'destino');
  return dir;
}
// Aprobación ficticia de los tres documentos en la copia: verificaciones, marcas, firma y aprobación.
function approveAll(dir) {
  const tool = path.join(dir, 'tools', 'versiones-legales.js');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'tools', 'versiones-legales.json'), 'utf8'));
  for (const d of m.documentos) {
    const v = d.versiones[d.versiones.length - 1];
    for (const p of v.pendientes) assert.strictEqual(node(dir, tool, '--verificar', d.tipo, p.id, '--clase', p.exige[0], '--referencia', 'SIMULACION').code, 0);
    for (const f of [d.es, d.en]) {
      const p = path.join(dir, f);
      fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/<span class="legal__pendiente" data-pendiente="[^"]+">([^<]*)<\/span>/g, '$1'));
    }
    assert.strictEqual(node(dir, tool, '--huella', d.tipo).code, 0);
    const r = node(dir, tool, '--aprobar', d.tipo, '--referencia', 'SIMULACION-NO-ES-UNA-APROBACION', '--vigente', '2027-01-15');
    assert.strictEqual(r.code, 0, r.out);
  }
  git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'aprobación ficticia');
}
const transfer = (src, dst, ...a) => node(src, path.join(src, 'tools', 'traslado-vercel.js'), dst, ...a);

// Apellidos de las personas del proyecto, como huellas SHA-256 de la palabra en minúsculas: así el repositorio público
// puede comprobar que no las nombra sin escribirlas.
const APELLIDOS = new Set(['81a159a2dbad606bed6692933f81f69591eb3cbe3d8f8c414ee16c526031ccba', 'b9906d780cc576743a52437819143d6884299a9629e44ebeeea4f9d9298510e7', 'e040591f3205d855af7af30653fe7dc17238de60fdf8f72d07204cde8c659ff9', '986296b9717741ebaf3689424da6a27f3e94acd57fdfcfa7cb0732962138bef6', 'ebb4400e2f685b289bf9ef97c527011805c513e10c4beaaa476111055987a0a4', 'a251fb7db6fa04ee0081563f4023e64248be202ba8d1ce8fcb912025ad581e2e']);
const nombraPersona = text => [...text.toLowerCase().matchAll(/\p{L}+/gu)].some(([w]) => APELLIDOS.has(require('crypto').createHash('sha256').update(w).digest('hex')));

const results = [];
function test(name, fn) {
  try { fn(); results.push('ok'); console.log('ok    ' + name); }
  catch (e) { results.push('FALLO'); console.log('FALLO ' + name + '\n      ' + e.message.split('\n')[0]); }
}

try {
  const draft = source();
  test('rechaza un destino que no es FitSense-2-0/landingpage', () => {
    const dst = target(); git(dst, 'remote', 'set-url', 'origin', 'https://github.com/otra/cosa');
    const r = transfer(draft, dst, '--simular'); assert.strictEqual(r.code, 1); assert.match(r.out, /El destino no es FitSense-2-0\/landingpage/);
  });
  test('con borradores, el traslado real se niega y el destino no cambia', () => {
    const dst = target();
    const r = transfer(draft, dst); assert.strictEqual(r.code, 1); assert.match(r.out, /no están aprobados/);
    assert.strictEqual(git(dst, 'status', '--porcelain').trim(), '');
  });
  test('la simulación copia el sitio, conserva lo propio del destino y no copia tests/, tools/ ni docs/', () => {
    const dst = target();
    const r = transfer(draft, dst, '--simular'); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /SIMULACIÓN/);
    assert.ok(fs.existsSync(path.join(dst, 'eliminar-cuenta.html')));
    assert.strictEqual(fs.readFileSync(path.join(dst, 'README.md'), 'utf8'), 'Vercel\n');
    assert.ok(fs.existsSync(path.join(dst, 'kora.css')));
    assert.ok(!fs.existsSync(path.join(dst, 'tests')) && !fs.existsSync(path.join(dst, 'tools')) && !fs.existsSync(path.join(dst, 'docs')));
    assert.ok(fs.existsSync(path.join(draft, 'docs/procedimientos/D3_DESTRUCCION_EXPORTACIONES.md')), 'el procedimiento D3 está en la rama');
  });
  test('no falla si el destino no tiene en/index.html', () => {
    const dst = target({ 'en/index.html': null });
    const r = transfer(draft, dst, '--simular'); assert.strictEqual(r.code, 0, r.out);
    assert.ok(fs.existsSync(path.join(dst, 'en/index.html')));
  });
  test('se niega si el destino publica una copia fija que esta rama no tiene (reversión que la perdería)', () => {
    const dst = target({ 'terminos-T-1.html': '<!doctype html><title>T-1 aceptada</title>\n' });
    for (const mode of [['--simular'], []]) {
      const r = transfer(draft, dst, ...mode); assert.strictEqual(r.code, 1, r.out);
      if (mode.length) assert.match(r.out, /copias fijas de versiones legales que esta rama no tiene o tiene distintas:\n  terminos-T-1\.html/);
    }
    assert.strictEqual(git(dst, 'status', '--porcelain').trim(), '');
  });

  test('la rama real: con P-2 y C-2 en borrador no se traslada; tras el acta (simulada) se publican T-1, P-2 y C-2 y se borran de Vercel P-1 y C-1', () => {
    const real = source(false);
    // Vercel tiene hoy T-1 y unas copias de P-1 y C-1 editadas a mano: el traslado no debe detenerse por ellas.
    const edited = {}; for (const f of ['terminos-T-1.html', 'en/terms-T-1.html']) edited[f] = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const f of ['privacidad-P-1.html', 'en/privacy-P-1.html', 'consentimiento-C-1.html', 'en/consent-C-1.html']) edited[f] = fs.readFileSync(path.join(ROOT, f), 'utf8') + '<!-- editada en Vercel -->\n';
    const dst = target(edited);
    let r = transfer(real, dst); assert.strictEqual(r.code, 1, r.out); assert.match(r.out, /P-2 sigue en BORRADOR/);
    const priv = tmp('privada'); dirs.push(priv);
    r = spawnSync('bash', ['tools/aprobar-acta.sh', '2027-01-09', '2027-01-10', priv], { cwd: real, encoding: 'utf8', env });
    assert.strictEqual(r.status, 0, (r.stdout || '') + (r.stderr || ''));
    for (const f of ['privacidad-P-1.html', 'en/privacy-P-1.html', 'consentimiento-C-1.html', 'en/consent-C-1.html']) {
      assert.ok(!fs.existsSync(path.join(real, f)), `${f}: sigue en la rama`); assert.ok(fs.existsSync(path.join(priv, 'copias-retiradas', f)), `${f}: no se guardó en privado`);
    }
    const vars = fs.readFileSync(path.join(priv, 'railway-variables.env'), 'utf8');
    assert.strictEqual(vars.trim().split('\n').length, 21);
    for (const v of ['T-1', 'P-2', 'C-2']) assert.match(vars, new RegExp(`_VERSION=${v}\\n`));
    assert.doesNotMatch(vars, /_VERSION=(P-1|C-1)\n|_URL=\S*-(P|C)-1\.html/); assert.ok(!nombraPersona(vars), 'las variables nombran a una persona'); assert.doesNotMatch(vars, /RECONSENTREQUIRED/, 'C-2 es EDITORIAL');
    git(real, 'add', '-A'); git(real, 'commit', '-qm', 'acta simulada');
    r = transfer(real, dst); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /6 copias fijas aprobadas, intactas/);
    assert.match(r.out, /Copias fijas retiradas borradas del destino \(4\)/);
    for (const f of ['terminos-T-1.html', 'privacidad-P-2.html', 'en/privacy-P-2.html', 'consentimiento-C-2.html', 'en/consent-C-2.html']) assert.ok(fs.existsSync(path.join(dst, f)), f);
    for (const f of ['privacidad-P-1.html', 'en/consent-C-1.html']) assert.ok(!fs.existsSync(path.join(dst, f)), `${f}: sigue en Vercel`);
    const html = git(dst, 'ls-files', '--others', '--cached').split('\n').filter(f => f.endsWith('.html') && fs.existsSync(path.join(dst, f)));
    for (const f of html) { const t = fs.readFileSync(path.join(dst, f), 'utf8'); assert.ok(!nombraPersona(t) && !/Vallejo \d/.test(t), `${f}: nombra a una persona`); }
  });
  const approved = source(); approveAll(approved);
  let published;
  test('con todo aprobado, el traslado real copia las copias fijas y comprueba el destino', () => {
    published = target();
    const r = transfer(approved, published); assert.strictEqual(r.code, 0, r.out);
    assert.match(r.out, /Publicable: T-1 APROBADO · P-1 APROBADO · C-1 APROBADO/);
    assert.match(r.out, /Destino seguro: contiene las 6 copias fijas aprobadas, intactas/);
    for (const f of ['terminos-T-1.html', 'en/terms-T-1.html', 'privacidad-P-1.html', 'en/privacy-P-1.html', 'consentimiento-C-1.html', 'en/consent-C-1.html']) {
      assert.ok(fs.readFileSync(path.join(published, f)).equals(fs.readFileSync(path.join(approved, f))), f);
    }
    git(published, 'add', '-A'); git(published, 'commit', '-qm', 'publicación simulada');
  });
  test('versión nueva: T-2 aprobada se publica y T-1 sigue servida e intacta', () => {
    const tool = path.join(approved, 'tools', 'versiones-legales.js');
    assert.strictEqual(node(approved, tool, '--nueva-version', 'TERMS_OF_SERVICE').code, 0);
    for (const [f, a, b] of [['terminos.html', 'El uso de Kora es gratuito.', 'El uso de Kora es gratuito durante el estudio.'], ['en/terms.html', 'Kora is free to use.', 'Kora is free to use during the study.']]) {
      const p = path.join(approved, f); const s = fs.readFileSync(p, 'utf8'); assert.ok(s.includes(a), `${f}: no contiene «${a}»`); fs.writeFileSync(p, s.replace(a, b));
    }
    assert.strictEqual(node(approved, tool, '--huella', 'TERMS_OF_SERVICE').code, 0);
    assert.strictEqual(node(approved, tool, '--verificar', 'TERMS_OF_SERVICE', 'REVISION-LEGAL', '--clase', 'APROBACION_FORMAL', '--referencia', 'SIMULACION').code, 0);
    const a = node(approved, tool, '--aprobar', 'TERMS_OF_SERVICE', '--referencia', 'SIMULACION-NO-ES-UNA-APROBACION', '--vigente', '2027-06-01'); assert.strictEqual(a.code, 0, a.out);
    git(approved, 'add', '-A'); git(approved, 'commit', '-qm', 'T-2 ficticia');
    const t1 = fs.readFileSync(path.join(published, 'terminos-T-1.html'));
    const r = transfer(approved, published); assert.strictEqual(r.code, 0, r.out);
    assert.match(r.out, /contiene las 8 copias fijas aprobadas/);
    assert.ok(fs.readFileSync(path.join(published, 'terminos-T-1.html')).equals(t1), 'T-1 cambió al publicar T-2');
    assert.match(fs.readFileSync(path.join(published, 'terminos.html'), 'utf8'), /data-version="T-2"/);
    git(published, 'add', '-A'); git(published, 'commit', '-qm', 'publicación T-2 simulada');
    const backend = node(approved, tool, '--backend').out;
    assert.match(backend, /version=T-1/); assert.match(backend, /version=T-2/);
  });
  test('reversión: volver al commit anterior perdería T-2 y se detecta; restaurar las copias fijas lo deja seguro', () => {
    const tool = path.join(approved, 'tools', 'versiones-legales.js');
    git(published, 'revert', '--no-edit', 'HEAD');
    let r = node(approved, tool, '--comprobar-destino', published); assert.strictEqual(r.code, 1, r.out);
    assert.match(r.out, /terminos-T-2\.html: no existe en el destino; quedaría inaccesible la versión T-2/);
    git(published, 'checkout', 'HEAD~1', '--', 'terminos-T-2.html', 'en/terms-T-2.html');
    r = node(approved, tool, '--comprobar-destino', published); assert.strictEqual(r.code, 0, r.out);
    assert.match(fs.readFileSync(path.join(published, 'terminos.html'), 'utf8'), /data-version="T-1"/, 'la página vigente vuelve a T-1');
    git(published, 'add', '-A'); git(published, 'commit', '-qm', 'reversión segura simulada');
  });
  test('se niega si la rama perdió o alteró una copia fija ya publicada', () => {
    fs.rmSync(path.join(approved, 'en/privacy-P-1.html'));
    fs.appendFileSync(path.join(approved, 'consentimiento-C-1.html'), '<!-- cambio -->\n');
    git(approved, 'add', '-A'); git(approved, 'commit', '-qm', 'pierde copias');
    const r = transfer(approved, published, '--simular'); assert.strictEqual(r.code, 1);
    assert.match(r.out, /en\/privacy-P-1\.html/); assert.match(r.out, /consentimiento-C-1\.html/);
    assert.strictEqual(git(published, 'status', '--porcelain').trim(), '');
  });
} finally {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
}

const failed = results.filter(r => r !== 'ok').length;
console.log(`\n${results.length - failed} de ${results.length} comprobaciones superadas.`);
process.exit(failed ? 1 : 0);
