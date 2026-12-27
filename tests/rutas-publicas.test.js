'use strict';

// Rutas públicas que usan la app (Mobile, `--dart-define`) y el Backend (enlace del correo de eliminación), y lo que la
// portada dice sobre el acceso: estudio cerrado, solo por invitación y sin tiendas de aplicaciones.
// Uso, desde la raíz del repositorio:
//   node tests/rutas-publicas.test.js              comprueba los archivos de esta rama (sin red)
//   node tests/rutas-publicas.test.js --publicado  además compara cada ruta con el sitio publicado (solo GET)
// KORA_SITIO cambia el sitio que se compara (por defecto https://koralabs.fit).

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'https://koralabs.fit';
const SITE = (process.env.KORA_SITIO || ORIGIN).replace(/\/$/, '');
const LIVE = process.argv.includes('--publicado');

// Cada documento con su versión en el otro idioma. Mobile exige `.html`: Vercel no usa cleanUrls.
const PAIRS = [
  { es: 'privacidad.html', en: 'en/privacy.html', kind: 'legal' },
  { es: 'terminos.html', en: 'en/terms.html', kind: 'legal' },
  { es: 'consentimiento.html', en: 'en/consent.html', kind: 'legal' },
  { es: 'eliminar-cuenta.html', en: 'en/delete-account.html', kind: 'deletion' },
];
const ROUTES = PAIRS.flatMap(p => [p.es, p.en]);
// Rutas configuradas fuera de este repositorio (Mobile `develop` y Backend); si cambian aquí, hay que cambiarlas allí.
const EXTERNAL = ['privacidad.html', 'eliminar-cuenta.html'];

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const results = [];
function test(name, fn) {
  try { fn(); results.push(['ok', name]); console.log('ok    ' + name); }
  catch (error) { results.push(['FALLO', name]); console.log('FALLO ' + name + '\n      ' + error.message.split('\n')[0]); }
}

for (const f of ROUTES) test(`${f}: existe y está en sitemap.xml`, () => {
  assert.ok(fs.existsSync(path.join(ROOT, f)), 'no existe el archivo');
  assert.ok(read('sitemap.xml').includes(`<loc>${ORIGIN}/${f}</loc>`), 'falta en sitemap.xml');
});

for (const p of PAIRS) for (const lang of ['es', 'en']) {
  const f = p[lang];
  test(`${f}: estructura que lee la app, idioma, canonical y versión en el otro idioma`, () => {
    const html = read(f);
    assert.match(html, lang === 'es' ? /<html lang="es-PE">/ : /<html lang="en">/, 'atributo lang');
    assert.strictEqual((html.match(/<main\b/g) || []).length, 1, 'debe tener un único <main> (el lector legal de Mobile lo usa)');
    assert.strictEqual((html.match(/<h1\b/g) || []).length, 1, 'debe tener un único <h1>');
    assert.ok(html.includes(`<link rel="canonical" href="${ORIGIN}/${f}">`), 'canonical');
    assert.ok(html.includes(`hreflang="es" href="${ORIGIN}/${p.es}"`) && html.includes(`hreflang="en" href="${ORIGIN}/${p.en}"`), 'hreflang');
    assert.ok(html.includes('mailto:support@koralabs.fit'), 'contacto de soporte');
    if (p.kind === 'legal') assert.match(html, lang === 'es' ? /<p class="legal__meta" data-version="[TPC]-\d+">Versión [TPC]-\d+ · / : /<p class="legal__meta" data-version="[TPC]-\d+">Version [TPC]-\d+ · /, 'versión visible');
  });
}

for (const p of PAIRS.filter(x => x.kind === 'legal')) test(`${p.es} y ${p.en}: mismas secciones y misma versión`, () => {
  const es = read(p.es), en = read(p.en);
  const count = h => (h.match(/<h2\b/g) || []).length;
  assert.strictEqual(count(es), count(en), `secciones: ${count(es)} en español y ${count(en)} en inglés`);
  const version = h => (h.match(/data-version="([^"]+)"/) || [])[1];
  assert.strictEqual(version(es), version(en), 'la versión no coincide entre idiomas');
  const pending = h => (h.match(/data-pendiente="[^"]+"/g) || []).join(' ');
  assert.strictEqual(pending(es), pending(en), 'las decisiones pendientes no coinciden entre idiomas');
});

test('los documentos legales enlazan la eliminación web en su idioma', () => {
  for (const p of PAIRS.filter(x => x.kind === 'legal')) {
    assert.ok(read(p.es).includes('eliminar-cuenta.html'), `${p.es} no enlaza eliminar-cuenta.html`);
    assert.ok(read(p.en).includes('delete-account.html'), `${p.en} no enlaza delete-account.html`);
  }
});

test('las páginas de eliminación enlazan la política de privacidad en su idioma', () => {
  assert.ok(read('eliminar-cuenta.html').includes('privacidad.html'));
  assert.ok(read('en/delete-account.html').includes('privacy.html'));
});

test('vercel.json no redirige ni reescribe las rutas que usan Mobile y el Backend', () => {
  const v = JSON.parse(read('vercel.json'));
  assert.ok(!v.cleanUrls, 'cleanUrls redirigiría las rutas .html que tienen configuradas Mobile y el Backend');
  for (const r of [...(v.redirects || []), ...(v.rewrites || [])]) for (const f of ROUTES) {
    assert.ok(!new RegExp('^' + r.source + '$').test('/' + f), `${r.source} afecta a /${f}`);
  }
  for (const f of EXTERNAL) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
});

test('ninguna página publicada apunta a localhost ni a un Backend que no sea el de producción', () => {
  const files = execFileSync('git', ['ls-files', '*.html', '*.js'], { cwd: ROOT, encoding: 'utf8' }).split('\n')
    .filter(f => f && !f.startsWith('tests/') && !f.startsWith('tools/'));
  for (const f of files) {
    const t = read(f);
    assert.ok(!/localhost|127\.0\.0\.1|10\.0\.2\.2|onrender\.com|railway\.app/.test(t), `${f} contiene una dirección local o de otro entorno`);
    for (const m of t.match(/https:\/\/api\.[a-z0-9.-]+/g) || []) assert.strictEqual(m, 'https://api.koralabs.fit', `${f}: ${m}`);
  }
});

test('eliminación: describe lo mismo que la política (exportaciones destruidas a mano, sin «excepciones legales» que no existen)', () => {
  for (const [f, manual] of [['eliminar-cuenta.html', /destruyen esos archivos y generan una nueva que no te incluye; este proceso no es automático/], ['en/delete-account.html', /destroy those files and generate a new one that does not include you; this process is not automatic/]]) {
    const s = read(f);
    assert.match(s, manual, f);
    assert.doesNotMatch(s, /excepciones legales|legal exceptions/i, `${f}: alude a excepciones legales que la política no describe`);
    assert.doesNotMatch(s, /no quedan copias|no copies remain/i, `${f}: afirma que no quedan copias (D2 sigue pendiente)`);
    assert.match(s, /<form[^>]*>/, `${f}: el formulario de eliminación por correo debe seguir ahí`);
    assert.doesNotMatch(s, /type="password"/, `${f}: el formulario web no pide contraseña`);
  }
});
test('portada: estudio por invitación, sin tiendas ni promoción de descarga (ES y EN)', () => {
  for (const [f, words] of [['index.html', ['Solo por invitación', 'Firebase App Distribution', 'UPC', 'consentimiento.html', 'support@koralabs.fit']],
    ['en/index.html', ['By invitation only', 'Firebase App Distribution', 'UPC', 'consent.html', 'support@koralabs.fit']]]) {
    const t = read(f);
    assert.doesNotMatch(t, /App Store|Google Play|Play Store/, `${f}: nombra una tienda de aplicaciones`);
    assert.doesNotMatch(t, /data-store|class="stores?"|id="descargar"|Próximamente|Coming soon|Descargar|Download|iOS y Android|iOS and Android/i, `${f}: queda promoción de descarga`);
    for (const w of words) assert.ok(t.includes(w), `${f}: falta «${w}»`);
    assert.match(t, /<section class="closing" id="participar"/, `${f}: el cierre no es la sección de participación`);
    const faq = [...t.matchAll(/<details class="faq__item"><summary>([^<]+)<svg/g)].map(m => m[1]);
    const ld = JSON.parse(t.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]).mainEntity.map(q => q.name);
    assert.deepStrictEqual(ld, faq, `${f}: el JSON-LD no coincide con las preguntas visibles`);
  }
  const count = f => (read(f).match(/class="study__item"/g) || []).length;
  assert.strictEqual(count('index.html'), count('en/index.html'));
  assert.doesNotMatch(read('script.js'), /STORE_LINKS|data-store|#descargar/, 'script.js conserva la lógica de las tiendas');
  assert.doesNotMatch(read('styles.css'), /\.stores?\b/, 'styles.css conserva estilos de tiendas sin uso');
});

if (LIVE) {
  const sha = b => crypto.createHash('sha256').update(b).digest('hex');
  for (const f of ['', ...ROUTES]) test(`publicado: ${SITE}/${f} responde 200 y coincide con esta rama`, () => {
    const out = execFileSync('curl', ['-sS', '--max-time', '20', '-o', '-', '-w', '\n%{http_code}', `${SITE}/${f}`], { maxBuffer: 1 << 24 });
    const status = out.slice(out.lastIndexOf('\n') + 1).toString();
    const body = out.slice(0, out.lastIndexOf('\n'));
    assert.strictEqual(status, '200', `HTTP ${status}`);
    const local = fs.readFileSync(path.join(ROOT, f || 'index.html'));
    assert.strictEqual(sha(body), sha(local), 'el contenido publicado es distinto del de esta rama');
  });
}

const failed = results.filter(r => r[0] !== 'ok').length;
console.log(`\n${results.length - failed} de ${results.length} comprobaciones superadas${LIVE ? ` (incluye ${SITE})` : ''}.`);
process.exit(failed ? 1 : 0);
