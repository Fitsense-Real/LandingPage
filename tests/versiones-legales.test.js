'use strict';

// Control de versiones de los documentos legales (tools/versiones-legales.js).
// Uso, desde la raíz del repositorio:  node tests/versiones-legales.test.js
// Comprueba el repositorio tal como está y simula, en una copia temporal, el ciclo completo:
// editar sin firmar, firmar un borrador, resolver verificaciones, aprobar, alterar una copia fija aprobada (texto,
// fecha visible o metadatos), comprobar un destino de reversión y un sitio publicado, y abrir una versión nueva.
// La aprobación simulada usa una referencia ficticia en la copia temporal; nunca toca el repositorio.

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TOOL = path.join(ROOT, 'tools', 'versiones-legales.js');
// Las simulaciones parten del último estado BORRADOR (tests/fixtures/borrador), no del repositorio ya aprobado.
const FIXTURE = path.join(__dirname, 'fixtures', 'borrador');
const ACTA = 'Acta de aprobación de T-1, P-1 y C-1 firmada por el responsable del tratamiento, el 2026-12-27';
const DOCS = ['terminos.html', 'en/terms.html', 'privacidad.html', 'en/privacy.html', 'consentimiento.html', 'en/consent.html'];

function run(root, ...args) {
  const r = spawnSync(process.execPath, [TOOL, ...args], { env: { ...process.env, KORA_RAIZ: root }, encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kora-versiones-'));
  for (const f of [...DOCS, 'tools/versiones-legales.json']) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
  }
  return dir;
}
const edit = (dir, f, a, b) => { const p = path.join(dir, f); const s = fs.readFileSync(p, 'utf8'); assert.ok(s.includes(a), `${f}: no contiene «${a.slice(0, 40)}»`); fs.writeFileSync(p, s.replace(a, b)); };
const readF = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8');
const verifyAll = (dir, tipo) => {
  const m = JSON.parse(readF(dir, 'tools/versiones-legales.json'));
  const v = m.documentos.find(d => d.tipo === tipo).versiones.slice(-1)[0];
  for (const p of v.pendientes) assert.strictEqual(run(dir, '--verificar', tipo, p.id, '--clase', p.exige[0], '--referencia', 'SIMULACION-NO-ES-UNA-VERIFICACION').code, 0);
};
const clearPending = (dir, f) => { const p = path.join(dir, f); fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/<span class="legal__pendiente" data-pendiente="[^"]+">([^<]*)<\/span>/g, '$1')); };

// Apellidos de las personas del proyecto, como huellas SHA-256 de la palabra en minúsculas: así el repositorio público
// puede comprobar que no las nombra sin escribirlas.
const APELLIDOS = new Set(['81a159a2dbad606bed6692933f81f69591eb3cbe3d8f8c414ee16c526031ccba', 'b9906d780cc576743a52437819143d6884299a9629e44ebeeea4f9d9298510e7', 'e040591f3205d855af7af30653fe7dc17238de60fdf8f72d07204cde8c659ff9', '986296b9717741ebaf3689424da6a27f3e94acd57fdfcfa7cb0732962138bef6', 'ebb4400e2f685b289bf9ef97c527011805c513e10c4beaaa476111055987a0a4', 'a251fb7db6fa04ee0081563f4023e64248be202ba8d1ce8fcb912025ad581e2e']);
const nombraPersona = text => [...text.toLowerCase().matchAll(/\p{L}+/gu)].some(([w]) => APELLIDOS.has(require('crypto').createHash('sha256').update(w).digest('hex')));

const results = [];
function test(name, fn) {
  try { fn(); results.push('ok'); console.log('ok    ' + name); }
  catch (e) { results.push('FALLO'); console.log('FALLO ' + name + '\n      ' + (process.env.DETALLE ? e.message : e.message.split('\n')[0])); }
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'versiones-legales.json'), 'utf8'));

test('repositorio: páginas, huellas y versiones coherentes (--comprobar)', () => {
  const r = run(ROOT, '--comprobar'); assert.strictEqual(r.code, 0, r.out);
});
const ACTA2 = 'Acta de aprobación de P-2 y C-2 firmada por el responsable del tratamiento el 2026-12-30';
test('repositorio: T-1, P-2 y C-2 (sin nombres) son publicables, pero aún no distribuibles (D4-ANPD y D6-ACEPTACION-APP)', () => {
  let r = run(ROOT, '--publicable'); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /T-1 APROBADO · P-2 APROBADO · C-2 APROBADO/);
  r = run(ROOT, '--distribuible'); assert.strictEqual(r.code, 1, r.out);
  assert.match(r.out, /P-2: 2 verificaciones antes de distribuir \(D4-ANPD, D6-ACEPTACION-APP\)/);
  assert.match(r.out, /C-2: 1 verificaciones antes de distribuir \(D6-ACEPTACION-APP\)/);
  assert.match(r.out, /T-1: 1 verificaciones antes de distribuir \(D6-ACEPTACION-APP\)/);
  for (const d of manifest.documentos.filter(x => x.tipo !== 'TERMS_OF_SERVICE')) {
    const [v1, v2] = d.versiones;
    assert.strictEqual(v2.estado, 'APROBADO'); assert.strictEqual(v2.vigenteDesde, '2026-12-30'); assert.strictEqual(v2.referenciaAprobacion, ACTA2);
    assert.deepStrictEqual(v2.pendientes, []); assert.strictEqual((v2.resueltos.find(x => x.id === 'D30-SIN-NOMBRES') || {}).clase, 'DECISION', v2.version);
    assert.strictEqual((v2.resueltos.find(x => x.id === 'REVISION-LEGAL') || {}).referencia, ACTA2);
    // P-1 y C-1: retiradas por el acta (ninguna cuenta las aceptó); sus copias se guardan en privado.
    assert.strictEqual(v1.retirada.clase, 'CONFIRMACION_PROPIETARIO'); assert.match(v1.retirada.referencia, new RegExp(`^${ACTA2}, apartado 4: ninguna cuenta aceptó ${v1.version}$`));
    for (const f of [d.es, d.en]) assert.ok(!fs.existsSync(path.join(ROOT, f.replace(/\.html$/, `-${v1.version}.html`))), `${v1.version}: su copia sigue en el repositorio`);
  }
  assert.strictEqual(manifest.documentos.find(x => x.tipo === 'STUDY_PARTICIPATION').versiones[1].cambio, 'EDITORIAL');
});
test('repositorio: T-1, P-1 y C-1 están APROBADAS con el acta firmada del 27/12/2026 y sin verificaciones pendientes', () => {
  for (const d of manifest.documentos) {
    const v = d.versiones[0];
    assert.strictEqual(v.estado, 'APROBADO', v.version); assert.strictEqual(v.vigenteDesde, '2026-12-27', v.version);
    assert.strictEqual(v.referenciaAprobacion, ACTA, v.version); assert.deepStrictEqual(v.pendientes, [], v.version);
    const rev = v.resueltos.find(p => p.id === 'REVISION-LEGAL'); assert.strictEqual((rev || {}).clase, 'APROBACION_FORMAL'); assert.strictEqual(rev.referencia, ACTA);
    for (const r of v.resueltos) assert.ok(r.id && r.descripcion && r.referencia, `${v.version}: resuelto sin referencia`);
  }
});
test('repositorio: las marcas data-pendiente coinciden con verificaciones pendientes (D4, D5, D7)', () => {
  for (const d of manifest.documentos) {
    const ids = d.versiones[d.versiones.length - 1].pendientes.map(p => p.id.split('-')[0]);
    for (const f of [d.es, d.en]) for (const [, code] of fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/data-pendiente="([^"]+)"/g)) {
      assert.ok(ids.includes(code), `${f}: la marca ${code} no tiene verificación pendiente en el manifiesto`);
    }
  }
});
test('repositorio: los textos no afirman más de lo verificado (regiones, exportaciones, M1/M3)', () => {
  const p1 = manifest.documentos.find(d => d.tipo === 'PRIVACY_POLICY').versiones[0];
  const c1 = manifest.documentos.find(d => d.tipo === 'STUDY_PARTICIPATION').versiones[0];
  for (const id of ['D2-SIN-RESPALDOS', 'HECHO-RAILWAY-REGION', 'HECHO-RESEND-REGION']) assert.ok(p1.resueltos.some(r => r.id === id && /propietario/.test(r.referencia)), `${id} sin registrar`);
  const gar = p1.resueltos.find(r => r.id === 'D7-GARANTIAS'); assert.strictEqual((gar || {}).clase, 'APROBACION_FORMAL'); assert.strictEqual(gar.referencia, ACTA);
  // D7-MODELO se cierra con la captura de las variables de Railway (EVIDENCIA_TECNICA), no con la confirmación.
  const mod = p1.resueltos.find(r => r.id === 'D7-MODELO'); assert.strictEqual((mod || {}).clase, 'EVIDENCIA_TECNICA');
  assert.match(mod.referencia, /Railway.*sin valores.*FITSENSE_AI_MODEL, FITSENSE_AI_BASE_URL ni FITSENSE_AI_API_FORMAT/);
  assert.strictEqual((p1.resueltos.find(r => r.id === 'HECHO-MODELO-RAILWAY-PROPIETARIO') || {}).clase, 'CONFIRMACION_PROPIETARIO');
  // D3 (A2) y D2 (A1) son decisiones del propietario del 22/12/2026: DECISION, con su mensaje como referencia.
  for (const [v, id] of [[p1, 'D3-PROCEDIMIENTO'], [c1, 'D3-PROCEDIMIENTO'], [p1, 'D2-RESPALDO-MANUAL']]) {
    const r = v.resueltos.find(x => x.id === id); assert.strictEqual((r || {}).clase, 'DECISION', `${v.version}: ${id}`); assert.match(r.referencia, /22\/12\/2026/);
  }
  // C-1 es la versión inicial: se evalúa sin el reconsentimiento, que solo exige D6-ACTIVACION en una C-n SUSTANCIAL.
  assert.ok(!c1.pendientes.some(r => r.id === 'D6-RECONSENTIMIENTO'), 'C-1 no depende del reconsentimiento de versiones futuras');
  assert.strictEqual((c1.resueltos.find(r => r.id === 'D6-ALCANCE-C1') || {}).clase, 'DECISION', 'C-1: falta la decisión que separa C-1 del reconsentimiento');
  const txt = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const [f, region, other] of [['privacidad.html', /configurados en la región de Virginia/, /también pueden tratar información en otros países para sus propias operaciones/], ['en/privacy.html', /configured in the Virginia region/, /may also handle information in other countries for their own operations/]]) {
    assert.match(txt(f), region, f); assert.match(txt(f), other, f);
    assert.doesNotMatch(txt(f), /procesan la información en Virginia|process the information in Virginia/, `${f}: confunde región configurada con lugar de tratamiento`);
  }
  // D7-REGIONES: §7 dice lo que publican los proveedores, incluido lo que no publican (traslado de Replicate a OpenAI),
  // y deja marcada la parte legal (comunicación del flujo y mecanismo), que solo cierra una aprobación formal.
  for (const [f, res] of [['privacidad.html', [/una hora después de que termina; lo hemos comprobado en nuestra cuenta/, /Replicate no publica si traslada estas solicitudes a OpenAI/, /en un máximo de 180 días/, /durante 30 días/, /se transfieren fuera del Perú/]],
    ['en/privacy.html', [/one hour after the request finishes; we have checked this in our account/, /Replicate does not publish whether it passes these requests on to OpenAI/, /within 180 days at most/, /for 30 days/, /transferred outside Peru/]]]) {
    for (const re of res) assert.match(txt(f), re, f);
    // Decisión del 26/12/2026: los textos públicos no mencionan la inscripción ni el código del RNPD.
    assert.doesNotMatch(txt(f), /Registro Nacional de Protección|National Regist|RNPD|comunicación del flujo transfronterizo|notice of the cross-border flow/, `${f}: menciona la inscripción`);
    assert.match(txt(f), /Autoridad Nacional de Protección de Datos Personales|National Authority for Personal Data Protection/, `${f}: se pierde el derecho a acudir a la ANPD`);
  }
  assert.strictEqual((p1.resueltos.find(r => r.id === 'D7-REGIONES') || {}).clase, 'EVIDENCIA_TECNICA');
  assert.ok(fs.existsSync(path.join(ROOT, 'docs/procedimientos/FUENTES_PROVEEDORES.md')), 'faltan las fuentes de la sección 7');
  for (const f of ['privacidad.html', 'en/privacy.html', 'consentimiento.html', 'en/consent.html']) {
    assert.doesNotMatch(txt(f), /data-pendiente="D3"/, `${f}: D3 ya está decidido`);
    assert.match(txt(f), /5 días hábiles|5 business days/, `${f}: falta el plazo decidido (A2)`);
    assert.match(txt(f), /destruyen los archivos afectados y sus copias derivadas|destroy the affected files and any derived copies/, `${f}: no describe el procedimiento documentado (destruir y exportar de nuevo)`);
    assert.match(txt(f), /no es automático|is not automatic/, `${f}: no aclara que el proceso no es automático`);
    const plain = txt(f).replace(/<[^>]+>/g, ' ');
    for (const frase of plain.split(/(?<=[.:;])\s+/)) {
      if (/autom[aá]tic/i.test(frase) && /export|archivo|\bfiles?\b|copias derivadas|derived cop|destru|destroy/i.test(frase) && !/no es autom[aá]tico|not automatic/i.test(frase)) assert.fail(`${f}: «${frase.trim().slice(0, 120)}» afirma un proceso automático sobre exportaciones`);
    }
    assert.doesNotMatch(txt(f), /\bM1\b|\bM3\b|minimiz/i, `${f}: describe M1/M3 sin verificar su despliegue`);
  }
});
test('repositorio: confirmaciones del propietario, evidencias y aprobaciones formales no se confunden', () => {
  const all = manifest.documentos.flatMap(d => d.versiones[0].resueltos.map(r => ({ ...r, v: d.versiones[0].version })));
  const get = (v, id) => all.find(r => r.v === v && r.id === id);
  assert.strictEqual(get('P-1', 'CONF-RESPONSABLE').clase, 'DECISION');
  assert.strictEqual(get('P-1', 'D8-BUZON').clase, 'CONFIRMACION_PROPIETARIO');
  assert.strictEqual(get('C-1', 'D8-BUZON').clase, 'CONFIRMACION_PROPIETARIO');
  assert.strictEqual(get('C-1', 'CONF-APROBACION-TESIS').clase, 'CONFIRMACION_PROPIETARIO');
  for (const v of ['T-1', 'P-1', 'C-1']) assert.strictEqual(get(v, 'CONF-DISTRIBUCION').clase, 'DECISION');
  assert.strictEqual(get('P-1', 'D3-PROCEDIMIENTO-DOCUMENTADO').clase, 'EVIDENCIA_TECNICA');
  // Las únicas aprobaciones formales son el acta del responsable (27/12/2026): ninguna de la UPC, un comité, un asesor o la ANPD.
  for (const r of all.filter(r => r.clase === 'APROBACION_FORMAL')) { assert.ok(['REVISION-LEGAL', 'D7-GARANTIAS'].includes(r.id), r.id); assert.strictEqual(r.referencia, ACTA, r.id); }
  // Decisiones del 29/11/2026: se registran con su origen y no se vuelven a pedir.
  for (const v of ['T-1', 'P-1', 'C-1']) for (const [id, clase] of [['D29-DOCUMENTOS', 'DECISION'], ['D29-RETIRO-ELIMINACION', 'CONFIRMACION_PROPIETARIO'], ['D29-SALUD', 'DECISION'], ['D29-EDAD', 'DECISION'], ['D29-LEYES', 'DECISION']]) {
    const r = get(v, id); assert.ok(r, `${v}: falta ${id}`); assert.strictEqual(r.clase, clase, `${v}: ${id}`); assert.match(r.referencia, /29\/11\/2026/, `${v}: ${id}`);
  }
  for (const [v, id] of [['P-1', 'D29-DATOS'], ['C-1', 'D29-DATOS'], ['P-1', 'D29-SEGURIDAD']]) assert.strictEqual((get(v, id) || {}).clase, 'CONFIRMACION_PROPIETARIO', `${v}: ${id}`);
  // D5: C-1 ya no afirma una aprobación formal de la UPC (decisión del 22/12/2026), así que no necesita su constancia.
  assert.strictEqual(get('C-1', 'D5-AFIRMACION-RETIRADA').clase, 'DECISION'); assert.match(get('C-1', 'D5-AFIRMACION-RETIRADA').referencia, /22\/12\/2026/);
  assert.ok(!manifest.documentos.find(d => d.tipo === 'STUDY_PARTICIPATION').versiones[0].pendientes.some(p => p.id === 'D5-APROBACION'));
  for (const [f, id] of [['consentimiento.html', /El estudio lo realiza el equipo de Kora como investigación académica desarrollada en el marco de una tesis de Ingeniería de Software de la Universidad Peruana de Ciencias Aplicadas \(UPC\)/], ['en/consent.html', /carried out by the Kora team as academic research within a Software Engineering thesis at Universidad Peruana de Ciencias Aplicadas \(UPC\)/]]) {
    const t = fs.readFileSync(path.join(ROOT, f), 'utf8'); assert.match(t, id, f);
    assert.doesNotMatch(t, /fue aprobado en la UPC|was approved at UPC|data-pendiente="D5"/, `${f}: afirma una aprobación de la UPC sin constancia`);
  }
  // D5-ETICA se cierra por la decisión del 29/11 de no mencionar intervenciones sin constancia; no es una aprobación.
  assert.strictEqual(get('C-1', 'D5-ETICA').clase, 'DECISION'); assert.match(get('C-1', 'D5-ETICA').referencia, /29\/11\/2026.*no afirma ni niega/);
  const pend = Object.fromEntries(manifest.documentos.map(d => [d.versiones[0].version, d.versiones[0].pendientes]));
  for (const [id, clase] of [['D4-IDENTIFICACION', 'CONFIRMACION_PROPIETARIO'], ['D7-MODELO', 'EVIDENCIA_TECNICA']]) {
    assert.ok(!pend['P-1'].some(x => x.id === id), `P-1: ${id} ya está cerrado`); assert.strictEqual(get('P-1', id).clase, clase, id);
  }
  for (const v of Object.values(pend)) for (const p of v) assert.ok(!p.exige.includes('CONFIRMACION_PROPIETARIO') || !/APROBACION|ETICA|ANPD|REVISION|GARANTIAS/.test(p.id), `${p.id}: una confirmación no puede cerrarla`);
  // 30/12/2026: el responsable figura como «equipo de Kora» y el domicilio público es solo «Av. César Vallejo».
  for (const [f, dom] of [['privacidad.html', /es el equipo de Kora\. El domicilio del responsable es Av\. César Vallejo\.<\/p>/], ['en/privacy.html', /is the Kora team\. The controller’s address is Av\. César Vallejo\.<\/p>/]]) assert.match(fs.readFileSync(path.join(ROOT, f), 'utf8'), dom, f);
  const outside = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/<span class="legal__pendiente"[^>]*>[^<]*<\/span>/g, '');
  for (const f of DOCS) assert.doesNotMatch(outside(f), /comit[ée] de [ée]tica|ethics committee/i, `${f}: menciona un comité de ética sin constancia`);
});
test('repositorio: el Backend recibe T-1, P-2 y C-2 con sus copias fijas, y no las retiradas; 21 variables de Railway sin nombres', () => {
  const r = run(ROOT, '--backend'); assert.strictEqual(r.code, 0, r.out);
  for (const [i, t, v, u] of [[0, 'TERMS_OF_SERVICE', 'T-1', 'terminos-T-1'], [1, 'PRIVACY_POLICY', 'P-2', 'privacidad-P-2'], [2, 'STUDY_PARTICIPATION', 'C-2', 'consentimiento-C-2']]) {
    assert.match(r.out, new RegExp(`items\\[${i}\\]\\.type=${t}\\n`)); assert.match(r.out, new RegExp(`items\\[${i}\\]\\.version=${v}\\n`));
    assert.match(r.out, new RegExp(`items\\[${i}\\]\\.url=https://koralabs\\.fit/${u}\\.html\\n`));
  }
  assert.doesNotMatch(r.out, /version=(P-1|C-1)\n/); assert.doesNotMatch(r.out, /reconsent/);
  const env = run(ROOT, '--backend', '--railway').out.split('\n').filter(l => l.startsWith('FITSENSE_'));
  assert.strictEqual(env.length, 21); assert.ok(env.every(l => !l.includes('${') && !/REGISTRATION/.test(l)));
  assert.ok(!nombraPersona(env.join('\n')), 'las variables de Railway nombran a una persona');
  // Las variables y el acta se guardan en privado: no hay documentación de aprobación en el repositorio público.
  assert.ok(!fs.existsSync(path.join(ROOT, 'docs/aprobacion')), 'docs/aprobacion debe conservarse fuera del repositorio');
});
test('repositorio: ninguna página pública ni ningún archivo del repositorio nombra a una persona (30/12/2026)', () => {
  const { execFileSync } = require('child_process');
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).split('\n')
    .filter(f => f && fs.existsSync(path.join(ROOT, f)) && !/\.(png|jpe?g|webp|ico|woff2?|ttf|otf|svg|gif)$/i.test(f));
  const conNombres = files.filter(f => nombraPersona(fs.readFileSync(path.join(ROOT, f), 'utf8')) || /Vallejo \d/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  // Las copias fijas de P-1 y C-1 todavía nombran a personas: se retiran (--retirar) al aprobar P-2 y C-2.
  const retirables = ['privacidad-P-1.html', 'en/privacy-P-1.html', 'consentimiento-C-1.html', 'en/consent-C-1.html'];
  assert.deepStrictEqual(conNombres.filter(f => !retirables.includes(f)), [], 'archivos con nombres de personas');
  for (const f of files.filter(x => x.endsWith('.html') && !retirables.includes(x))) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /Lima, Per[uú]\.<\/p>|Vallejo \d/, `${f}: domicilio con más datos que «Av. César Vallejo»`);
  for (const f of ['privacidad.html', 'en/privacy.html', 'consentimiento.html', 'en/consent.html']) assert.match(fs.readFileSync(path.join(ROOT, f), 'utf8'), /support@koralabs\.fit/, f);
});
test('versiones de producción: T-n, P-n, C-n; ninguna de STG, QA ni de prueba', () => {
  for (const d of manifest.documentos) for (const v of d.versiones) {
    assert.match(v.version, /^[TPC]-\d+$/, v.version);
    const ids = JSON.stringify([v.version, v.referenciaAprobacion, v.vigenteDesde, d.es, d.en]);
    assert.doesNotMatch(ids, /STG|QA|SINTETIC|PRUEBA|TEST/i, v.version);
  }
});
test('español e inglés muestran la misma versión', () => {
  for (const d of manifest.documentos) {
    const v = d.versiones[d.versiones.length - 1].version;
    for (const f of [d.es, d.en]) assert.ok(fs.readFileSync(path.join(ROOT, f), 'utf8').includes(`data-version="${v}"`), `${f} no muestra ${v}`);
  }
});
test('ningún documento aprobado sin referencia real', () => {
  for (const d of manifest.documentos) for (const v of d.versiones) {
    if (v.estado === 'APROBADO') assert.ok(v.referenciaAprobacion && v.vigenteDesde, v.version);
    else assert.strictEqual(v.referenciaAprobacion, null, `${v.version}: un borrador no tiene referencia de aprobación`);
  }
});

test('repositorio: IA: M1/M3 solo se da por hecho con el despliegue comprobado, y el modelo no se aprueba sin evidencia de la configuración de Railway', () => {
  const txt = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const outside = f => txt(f).replace(/<span class="legal__pendiente"[^>]*>[^<]*<\/span>/g, '');
  for (const [f, model, noFree, marker] of [
    ['privacidad.html', /desarrollado por OpenAI, que se ejecuta a través de Replicate \(sección 7\): GPT-5\.6 Luna/, /No le enviamos tu nombre, tu correo electrónico, el identificador de tu cuenta ni los textos que escribes libremente/, /configuración del servidor de producción \(Railway\) que no se fija otro modelo.*GPT-5\.6 Luna por omisión.*debe cambiar antes de aprobarse/],
    ['en/privacy.html', /developed by OpenAI and run through Replicate \(section 7\): GPT-5\.6 Luna/, /We do not send it your name, your email address, your account identifier or the texts you write freely/, /production server configuration \(Railway\) that no other model is set.*GPT-5\.6 Luna by default.*must change before it is approved/],
  ]) {
    assert.match(txt(f), model, f); assert.match(txt(f), noFree, f); assert.match(txt(f), /motor de reglas|rules engine/, f);
    // 27/12/2026: el propietario confirma que Railway no fija otro modelo; el texto deja de marcarlo, pero
    // D7-MODELO sigue pendiente (EVIDENCIA_TECNICA) y bloquea la aprobación hasta ver los nombres de las variables.
    assert.doesNotMatch(txt(f), /data-pendiente="D7"/, `${f}: queda una marca D7`); void marker;
    assert.doesNotMatch(txt(f), /gpt-5-mini|GPT-5 mini|todavía no está desplegada|not yet deployed/i, `${f}: describe como futuro lo que ya está desplegado`);
  }
  for (const f of ['terminos.html', 'en/terms.html']) assert.match(txt(f), /motor de reglas|rules engine/, f);
  // El consentimiento no nombra el modelo: es cierto con la configuración actual y con la prevista.
  for (const [f, re] of [['consentimiento.html', /un modelo de inteligencia artificial desarrollado por OpenAI, que se ejecuta a través de Replicate/], ['en/consent.html', /an artificial intelligence model developed by OpenAI, which runs through Replicate/]]) {
    assert.match(txt(f), re, f); assert.doesNotMatch(txt(f), /Luna|gpt-5/i, `${f}: el consentimiento depende del despliegue del modelo`);
  }
  const p1 = manifest.documentos.find(d => d.tipo === 'PRIVACY_POLICY').versiones[0];
  const c1 = manifest.documentos.find(d => d.tipo === 'STUDY_PARTICIPATION').versiones[0];
  for (const id of ['HECHO-DATOS-IA', 'HECHO-REGLAS-RESPALDO']) assert.strictEqual((p1.resueltos.find(r => r.id === id) || {}).clase, 'EVIDENCIA_TECNICA', id);
  for (const v of [p1, c1]) assert.ok(!v.resueltos.some(r => r.id === 'HECHO-MODELO-LUNA'), `${v.version}: da por hecho un modelo sin desplegar`);
  assert.strictEqual((c1.resueltos.find(r => r.id === 'HECHO-PROVEEDOR-IA') || {}).clase, 'EVIDENCIA_TECNICA');
  assert.match(p1.resueltos.find(p => p.id === 'D7-MODELO').descripcion, /a6422505.*FITSENSE_AI_MODEL.*sin valores secretos/);
  // M1/M3 se cierra con evidencia técnica del despliegue (commit desplegado y código), no con una confirmación.
  assert.ok(!p1.pendientes.some(p => p.id === 'D7-M1-M3'), 'P-1: D7-M1-M3 ya está desplegado y verificado');
  const m13 = p1.resueltos.find(r => r.id === 'D7-M1-M3'); assert.strictEqual((m13 || {}).clase, 'EVIDENCIA_TECNICA');
  assert.match(m13.referencia, /a6422505.*success.*AiInputAllowlist/);
  // D2: el hecho nuevo (ninguna copia manual) no cierra la decisión sobre las copias futuras.
  // D2: sin copias manuales en las pruebas sintéticas; en el estudio real, ninguna copia sin una versión nueva de P-1.
  assert.match(p1.resueltos.find(p => p.id === 'D2-RESPALDO-MANUAL').referencia, /pruebas sintéticas.*versión nueva de la política antes de hacer cualquier copia/);
  for (const [f, re] of [['privacidad.html', /no hacemos copias manuales de ella\. Si más adelante se decide hacer copias, automáticas o manuales, antes publicaremos una nueva versión/], ['en/privacy.html', /we do not make manual copies of it\. If it is later decided to make copies, automatic or manual, we will first publish a new version/]]) assert.match(fs.readFileSync(path.join(ROOT, f), 'utf8'), re, f);
});
test('repositorio: D2, D4, D6 y D7 reflejan los pendientes reales sin pedir datos sensibles ni dar nada por cerrado', () => {
  const txt = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const pend = Object.fromEntries(manifest.documentos.map(d => [d.versiones[0].version, d.versiones[0].pendientes]));
  assert.deepStrictEqual(pend['P-1'], [], 'P-1 aprobado sin pendientes');
  // La prueba de aceptación necesita los documentos aprobados y publicados: va antes de distribuir, no antes de aprobar,
  // y se acredita con el APK release firmado en un Android de prueba, sin que la app se haya distribuido.
  for (const d of manifest.documentos) for (const v of [d.versiones[0], d.versiones[d.versiones.length - 1]]) {
    assert.ok(!v.pendientes.some(x => x.id === 'D6-ACEPTACION-APP'), `${v.version}: la prueba de aceptación bloquearía la aprobación que necesita`);
    const p = (v.antesDeDistribuir || []).find(x => x.id === 'D6-ACEPTACION-APP'); assert.ok(p, `${v.version}: falta D6-ACEPTACION-APP antes de distribuir`);
    assert.deepStrictEqual(p.exige, ['EVIDENCIA_TECNICA']);
    assert.match(p.descripcion, /APK release firmado/); assert.match(p.descripcion, /Android de prueba/); assert.match(p.descripcion, /No requiere que la app se haya distribuido/);
    assert.match(p.descripcion, /no valen un build debug, un emulador ni staging/);
  }
  // D4-ANPD: requisito legal que queda como control interno antes de distribuir (26/12/2026); no desaparece.
  const p1v = manifest.documentos.find(d => d.tipo === 'PRIVACY_POLICY').versiones[0];
  assert.ok(!pend['P-1'].some(p => p.id === 'D4-ANPD'), 'D4-ANPD no bloquea la aprobación');
  const anpd = p1v.antesDeDistribuir.find(p => p.id === 'D4-ANPD'); assert.ok(anpd, 'D4-ANPD debe bloquear la distribución');
  assert.deepStrictEqual(anpd.exige, ['APROBACION_FORMAL']); assert.match(anpd.descripcion, /no basta para darlo por cerrado/); assert.match(anpd.descripcion, /flujo transfronterizo/);
  assert.strictEqual((p1v.resueltos.find(r => r.id === 'D4-ANPD-INTERNO') || {}).clase, 'DECISION');
  for (const f of ['privacidad.html', 'en/privacy.html']) {
    assert.doesNotMatch(txt(f), /data-pendiente="D2"/, `${f}: D2 ya está decidido (A1)`);
    assert.doesNotMatch(txt(f), /no quedan copias de la base de datos|no database copies with your data remain/, `${f}: afirma más de lo decidido sobre copias`);
    assert.doesNotMatch(txt(f), /documento de identidad|DNI|identity document/i, `${f}: pide publicar el documento de identidad`);
  }
  for (const f of ['consentimiento.html', 'en/consent.html']) {
    assert.doesNotMatch(txt(f), /data-pendiente="D6"/, `${f}: C-1 no debe depender del reconsentimiento`);
    assert.match(txt(f), /No publicaremos una versión sustancial de este consentimiento mientras la aplicación no pueda pedirte que la aceptes|We will not publish a substantial version of this consent until the app can ask you to accept it/, f);
    assert.match(txt(f), /Cambios editoriales|Editorial changes/); assert.match(txt(f), /Cambios sustanciales|Substantial changes/);
    assert.match(txt(f), /<h2>11\. (Declaración de consentimiento|Statement of consent)<\/h2>/);
    const plain = txt(f).replace(/<span class="legal__pendiente"[^>]*>[^<]*<\/span>/g, '');
    assert.doesNotMatch(plain, /reconsentimiento (está|ya) activ|reconsent(ing)? is (now )?active/i, `${f}: afirma que el reconsentimiento está activo`);
  }
});


// Servidor estático mínimo para --comprobar-publicado; responde 404 a lo que no existe.
function serve(dir) {
  const code = `const http=require('http'),fs=require('fs'),path=require('path');const d=${JSON.stringify(dir)};
http.createServer((q,r)=>{const f=path.join(d,decodeURIComponent(q.url.split('?')[0]));
fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);r.end('no');}else{r.writeHead(200,{'content-type':'text/html'});r.end(b);}});})
.listen(0,'127.0.0.1',function(){fs.writeFileSync(path.join(d,'.puerto'),String(this.address().port));});`;
  try { fs.rmSync(path.join(dir, '.puerto')); } catch {}
  const child = spawn(process.execPath, ['-e', code], { stdio: 'ignore' });
  for (let i = 0; i < 100 && !fs.existsSync(path.join(dir, '.puerto')); i++) spawnSync('sleep', ['0.05']);
  return { child, url: `http://127.0.0.1:${fs.readFileSync(path.join(dir, '.puerto'), 'utf8')}` };
}

const dir = sandbox();
const extra = [];
try {
  test('simulación: cambiar un texto sin firmar se detecta', () => {
    edit(dir, 'terminos.html', 'El uso de Kora es gratuito.', 'El uso de Kora es gratuito por ahora.');
    const r = run(dir, '--comprobar'); assert.strictEqual(r.code, 1); assert.match(r.out, /terminos\.html: el texto cambió sin actualizar la versión T-1/);
  });
  test('simulación: un borrador editado se vuelve a firmar con --huella', () => {
    assert.strictEqual(run(dir, '--huella', 'TERMS_OF_SERVICE').code, 0);
    assert.strictEqual(run(dir, '--comprobar').code, 0);
  });
  test('simulación: --registrar guarda un hecho con su clase y evidencia, y no sustituye a --verificar', () => {
    assert.match(run(dir, '--registrar', 'TERMS_OF_SERVICE', 'REVISION-LEGAL', '--clase', 'DECISION', '--descripcion', 'X', '--referencia', 'Y').out, /ciérrala con --verificar/);
    assert.match(run(dir, '--registrar', 'TERMS_OF_SERVICE', 'HECHO-X', '--descripcion', 'X', '--referencia', 'Y').out, /Falta --clase/);
    assert.match(run(dir, '--registrar', 'TERMS_OF_SERVICE', 'HECHO-X', '--clase', 'RUMOR', '--descripcion', 'X', '--referencia', 'Y').out, /Falta --clase/);
    assert.match(run(dir, '--registrar', 'TERMS_OF_SERVICE', 'HECHO-X', '--clase', 'DECISION', '--descripcion', 'X').out, /Faltan --descripcion/);
    assert.strictEqual(run(dir, '--registrar', 'TERMS_OF_SERVICE', 'HECHO-X', '--clase', 'CONFIRMACION_PROPIETARIO', '--descripcion', 'Hecho simulado', '--referencia', 'SIMULACION').code, 0);
    assert.match(run(dir, '--registrar', 'TERMS_OF_SERVICE', 'HECHO-X', '--clase', 'DECISION', '--descripcion', 'X', '--referencia', 'Y').out, /ya tiene registrado HECHO-X/);
    const v = JSON.parse(readF(dir, 'tools/versiones-legales.json')).documentos[0].versiones[0];
    assert.ok(v.resueltos.some(r => r.id === 'HECHO-X' && r.clase === 'CONFIRMACION_PROPIETARIO' && r.referencia === 'SIMULACION'));
    assert.strictEqual(run(dir, '--comprobar').code, 0);
  });
  test('simulación: una confirmación del propietario no cierra lo que exige una aprobación formal', () => {
    assert.match(run(dir, '--verificar', 'PRIVACY_POLICY', 'D4-ANPD', '--clase', 'CONFIRMACION_PROPIETARIO', '--referencia', 'X').out, /solo se cierra con APROBACION_FORMAL/);
    assert.match(run(dir, '--verificar', 'PRIVACY_POLICY', 'D4-ANPD', '--referencia', 'X').out, /--clase ausente/);
    assert.match(run(dir, '--verificar', 'TERMS_OF_SERVICE', 'D6-ACEPTACION-APP', '--clase', 'CONFIRMACION_PROPIETARIO', '--referencia', 'X').out, /solo se cierra con EVIDENCIA_TECNICA/);
    const mf = path.join(dir, 'tools/versiones-legales.json'); const before = fs.readFileSync(mf, 'utf8');
    let m = JSON.parse(before); delete m.documentos[1].versiones[0].resueltos[0].clase; delete m.documentos[2].versiones[0].pendientes[0].exige; fs.writeFileSync(mf, JSON.stringify(m));
    const out = run(dir, '--comprobar').out;
    assert.match(out, /registrado sin clase válida/); assert.match(out, /no dice qué clase de registro puede cerrarla/);
    fs.writeFileSync(mf, before);
    assert.strictEqual(run(dir, '--comprobar').code, 0);
  });
  test('simulación: no se aprueba con verificaciones pendientes; --verificar exige una referencia y un pendiente existente', () => {
    assert.match(run(dir, '--aprobar', 'TERMS_OF_SERVICE', '--referencia', 'X', '--vigente', '2027-01-15').out, /verificaciones pendientes: .*REVISION-LEGAL/);
    assert.match(run(dir, '--verificar', 'TERMS_OF_SERVICE', 'REVISION-LEGAL', '--clase', 'APROBACION_FORMAL').out, /Falta --referencia/);
    assert.match(run(dir, '--verificar', 'TERMS_OF_SERVICE', 'NO-EXISTE', '--clase', 'DECISION', '--referencia', 'X').out, /no tiene la verificación pendiente/);
    verifyAll(dir, 'TERMS_OF_SERVICE');
    const v = JSON.parse(readF(dir, 'tools/versiones-legales.json')).documentos[0].versiones[0];
    assert.deepStrictEqual(v.pendientes, []); assert.ok(v.resueltos.some(r => r.id === 'REVISION-LEGAL' && r.referencia));
  });
  test('simulación: no se aprueba con marcas data-pendiente aunque no queden verificaciones', () => {
    // Los textos reales ya no tienen marcas: se añade una en el sandbox para comprobar que bloquea la aprobación.
    edit(dir, 'privacidad.html', 'El domicilio del responsable es', '<span class="legal__pendiente" data-pendiente="D4">[Pendiente D4: simulación.]</span> El domicilio del responsable es');
    assert.strictEqual(run(dir, '--huella', 'PRIVACY_POLICY').code, 0);
    verifyAll(dir, 'PRIVACY_POLICY');
    assert.match(run(dir, '--aprobar', 'PRIVACY_POLICY', '--referencia', 'X', '--vigente', '2027-01-15').out, /marcas de decisión pendiente/);
  });
  test('simulación: no se aprueba sin referencia, sin fecha o con una fecha inexistente (30 de febrero, mes 13, 31 de abril)', () => {
    assert.match(run(dir, '--aprobar', 'TERMS_OF_SERVICE', '--vigente', '2027-01-15').out, /Falta --referencia/);
    for (const bad of [undefined, '2027-02-30', '2027-02-29', '2027-13-01', '2027-04-31', '2027-00-10', '2027-1-15', '15/01/2027']) {
      const r = run(dir, '--aprobar', 'TERMS_OF_SERVICE', '--referencia', 'X', ...(bad ? ['--vigente', bad] : []));
      assert.strictEqual(r.code, 1, `${bad} aceptada`); assert.match(r.out, /fecha AAAA-MM-DD que exista/, String(bad));
    }
    assert.match(readF(dir, 'terminos.html'), /Borrador pendiente de aprobación/);
  });
  test('Backend: la herramienta rechaza lo mismo que el Backend de producción al arrancar (versión sin ceros a la izquierda, referencia de plantilla o de pruebas)', () => {
    for (const bad of ['<referencia de la aprobación>', 'Aprobado en staging', 'placeholder', 'TBD', 'Acta de test', 'demo', 'cuenta sintética', 'x.invalid', 'XXX']) {
      const r = run(dir, '--aprobar', 'TERMS_OF_SERVICE', '--referencia', bad, '--vigente', '2027-01-15');
      assert.strictEqual(r.code, 1, bad); assert.match(r.out, /parece de plantilla o de pruebas/, bad);
    }
    const mf = path.join(dir, 'tools/versiones-legales.json'); const before = fs.readFileSync(mf, 'utf8');
    for (const bad of ['T-01', 'T-0', 'T-1234567']) {
      const m = JSON.parse(before); m.documentos[0].versiones[0].version = bad; fs.writeFileSync(mf, JSON.stringify(m));
      assert.match(run(dir, '--comprobar').out, /formato no válido/, bad);
    }
    { const m = JSON.parse(before); m.documentos[2].versiones.push({ ...m.documentos[2].versiones[0] }); m.documentos[2].versiones[0] = { ...m.documentos[2].versiones[0], version: 'C-2', cambio: 'EDITORIAL' }; fs.writeFileSync(mf, JSON.stringify(m));
      assert.match(run(dir, '--comprobar').out, /las versiones deben ir seguidas y en orden \(C-2 y C-1\)/, 'el número y la fecha irían en orden distinto'); }
    const m = JSON.parse(before); Object.assign(m.documentos[0].versiones[0], { estado: 'APROBADO', vigenteDesde: '2027-01-15', referenciaAprobacion: 'Acta TBD', pendientes: [] }); fs.writeFileSync(mf, JSON.stringify(m));
    assert.match(run(dir, '--comprobar').out, /T-1: la referencia de aprobación parece de plantilla o de pruebas/);
    fs.writeFileSync(mf, before); assert.strictEqual(run(dir, '--comprobar').code, 0);
  });
  test('simulación: aprobar muestra la fecha de vigencia, crea copias fijas sin indexar y firma cada copia completa', () => {
    const r = run(dir, '--aprobar', 'TERMS_OF_SERVICE', '--referencia', 'SIMULACION-NO-ES-UNA-APROBACION', '--vigente', '2028-02-29');
    assert.strictEqual(r.code, 0, r.out);
    assert.match(r.out, /Antes de distribuir la app a participantes faltan: D6-ACEPTACION-APP/, 'la aprobación no cierra la prueba con el APK release');
    assert.ok(readF(dir, 'terminos.html').includes('Versión T-1 · Vigente desde el 29 de febrero de 2028'));
    assert.ok(readF(dir, 'en/terms.html').includes('Version T-1 · Effective from February 29, 2028'));
    const copy = readF(dir, 'terminos-T-1.html');
    assert.ok(copy.includes('<meta name="robots" content="noindex">') && copy.includes('href="https://koralabs.fit/terminos-T-1.html"'));
    assert.ok(copy.includes('Vigente desde el 29 de febrero de 2028'));
    assert.ok(fs.existsSync(path.join(dir, 'en/terms-T-1.html')));
    const v = JSON.parse(readF(dir, 'tools/versiones-legales.json')).documentos[0].versiones[0];
    assert.match(v.huellaCopia.es, /^[0-9a-f]{64}$/); assert.match(v.huellaCopia.en, /^[0-9a-f]{64}$/);
    assert.strictEqual(run(dir, '--comprobar').code, 0);
  });
  test('simulación: el Backend recibe la versión aprobada con su URL fija, y solo esa', () => {
    const out = run(dir, '--backend').out;
    assert.match(out, /items\[0\]\.type=TERMS_OF_SERVICE/);
    assert.match(out, /items\[0\]\.version=T-1/);
    assert.match(out, /items\[0\]\.url=https:\/\/koralabs\.fit\/terminos-T-1\.html/);
    assert.match(out, /items\[0\]\.status=PUBLISHED/);
    assert.match(out, /items\[0\]\.effective-from=2028-02-29/);
    assert.doesNotMatch(out, /type=(PRIVACY_POLICY|STUDY_PARTICIPATION)/);
    // Mismos valores como variables de Railway (enlace flexible de Spring Boot), sin las propiedades en otra forma.
    const env = run(dir, '--backend', '--railway').out.split('\n').filter(l => l.startsWith('FITSENSE_'));
    assert.deepStrictEqual(env.map(l => l.split('=')[0]), ['TYPE', 'VERSION', 'TITLE', 'URL', 'STATUS', 'EFFECTIVEFROM', 'APPROVALREFERENCE'].map(k => `FITSENSE_LEGALDOCUMENTS_ITEMS_0_${k}`));
    assert.ok(env.includes('FITSENSE_LEGALDOCUMENTS_ITEMS_0_URL=https://koralabs.fit/terminos-T-1.html'));
    assert.ok(env.includes('FITSENSE_LEGALDOCUMENTS_ITEMS_0_EFFECTIVEFROM=2028-02-29'));
    assert.deepStrictEqual(env.map(l => l.slice(l.indexOf('=') + 1)), out.split('\n').filter(l => l.startsWith('fitsense.')).map(l => l.slice(l.indexOf('=') + 1)));
  });
  test('API: --comprobar-api acepta solo versiones aprobadas con su copia fija de koralabs.fit (staging, borradores y copias alteradas se rechazan)', () => {
    const site = fs.mkdtempSync(path.join(os.tmpdir(), 'kora-api-')); extra.push(site);
    fs.cpSync(dir, site, { recursive: true });
    fs.mkdirSync(path.join(site, 'api/v1'), { recursive: true });
    const doc = o => ({ type: 'TERMS_OF_SERVICE', version: 'T-1', title: 'Términos y condiciones', url: 'https://koralabs.fit/terminos-T-1.html', status: 'PUBLISHED', effectiveFrom: '2028-02-29', requiredForSignup: false, ...o });
    const put = docs => fs.writeFileSync(path.join(site, 'api/v1/legal-documents'), JSON.stringify({ enforcedOnSignup: false, privacyRecord: 'ACEPTACION', documents: docs }));
    const s = serve(site);
    try {
      const api = (...a) => run(dir, '--comprobar-api', s.url, '--sitio', s.url, ...a);
      put([]); let r = api(); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /no publica todavía ningún documento/); assert.match(r.out, /TERMS_OF_SERVICE tiene una versión aprobada que el Backend todavía no publica/);
      put([doc()]); r = api(); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /1 documentos publicados, todos aprobados/);
      for (const [o, msg] of [
        [{ version: 'T-1-STG' }, /no está en el manifiesto/],
        [{ url: 'https://staging.koralabs.fit/terminos-T-1.html' }, /debe ser la copia fija https:\/\/koralabs\.fit\/terminos-T-1\.html/],
        [{ url: 'https://koralabs.fit/terminos.html' }, /debe ser la copia fija/],
        [{ effectiveFrom: '2028-03-01' }, /vigente desde 2028-03-01 en el Backend/],
        [{ type: 'PRIVACY_POLICY', version: 'P-1', url: 'https://koralabs.fit/privacidad-P-1.html' }, /publica un BORRADOR/],
      ]) { put([doc(o)]); r = api(); assert.strictEqual(r.code, 1, JSON.stringify(o)); assert.match(r.out, msg); }
      put([doc()]); edit(site, 'terminos-T-1.html', 'Vigente desde el 29', 'Vigente desde el 28');
      r = api(); assert.strictEqual(r.code, 1); assert.match(r.out, /no sirve la copia aprobada/);
    } finally { s.child.kill(); }
  });
  test('simulación: cambiar la fecha visible de una copia fija se detecta', () => {
    const before = readF(dir, 'terminos-T-1.html');
    edit(dir, 'terminos-T-1.html', 'Vigente desde el 29 de febrero de 2028', 'Vigente desde el 1 de marzo de 2028');
    const out = run(dir, '--comprobar').out;
    assert.match(out, /terminos-T-1\.html: la copia fija de una versión aprobada cambió/);
    assert.match(out, /terminos-T-1\.html: la fecha o la versión visibles no son las aprobadas/);
    fs.writeFileSync(path.join(dir, 'terminos-T-1.html'), before);
    assert.strictEqual(run(dir, '--comprobar').code, 0);
  });
  test('simulación: cambiar los metadatos de una copia fija (título, descripción, noindex, canonical) se detecta', () => {
    for (const [f, a, b] of [
      ['terminos-T-1.html', '<title>Términos y condiciones — Kora</title>', '<title>Términos — Kora</title>'],
      ['en/terms-T-1.html', '<meta name="description" content="', '<meta name="description" content="Updated. '],
      ['terminos-T-1.html', '<meta name="robots" content="noindex">\n', ''],
      ['en/terms-T-1.html', 'href="https://koralabs.fit/en/terms-T-1.html"', 'href="https://koralabs.fit/en/terms.html"'],
    ]) {
      const before = readF(dir, f);
      edit(dir, f, a, b);
      const r = run(dir, '--comprobar');
      assert.strictEqual(r.code, 1, `${f}: «${a}» cambiado sin detectar`);
      assert.match(r.out, new RegExp(f.replace(/[.]/g, '\\.') + ': la copia fija de una versión aprobada cambió'));
      fs.writeFileSync(path.join(dir, f), before);
    }
    assert.strictEqual(run(dir, '--comprobar').code, 0);
  });
  test('simulación: cambiar en el manifiesto la fecha aprobada, o poner una inexistente, se detecta', () => {
    const mf = path.join(dir, 'tools/versiones-legales.json'); const before = fs.readFileSync(mf, 'utf8');
    for (const [date, msg] of [['2028-03-01', /la fecha o la versión visibles no son las aprobadas/], ['2027-02-30', /fecha de vigencia inexistente/]]) {
      const m = JSON.parse(before); m.documentos[0].versiones[0].vigenteDesde = date; fs.writeFileSync(mf, JSON.stringify(m));
      const r = run(dir, '--comprobar'); assert.strictEqual(r.code, 1, date); assert.match(r.out, msg);
    }
    const m = JSON.parse(before); delete m.documentos[0].versiones[0].huellaCopia; fs.writeFileSync(mf, JSON.stringify(m));
    assert.match(run(dir, '--comprobar').out, /no tiene huella de la copia completa/);
    fs.writeFileSync(mf, before);
    assert.strictEqual(run(dir, '--comprobar').code, 0);
  });
  test('reversión: --comprobar-destino acepta un destino con todas las copias fijas y rechaza uno sin ellas o alteradas', () => {
    const ok = fs.mkdtempSync(path.join(os.tmpdir(), 'kora-destino-')); extra.push(ok);
    fs.cpSync(dir, ok, { recursive: true });
    let r = run(dir, '--comprobar-destino', ok); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /2 copias fijas aprobadas, intactas/);
    fs.rmSync(path.join(ok, 'en/terms-T-1.html'));
    r = run(dir, '--comprobar-destino', ok); assert.strictEqual(r.code, 1); assert.match(r.out, /en\/terms-T-1\.html: no existe en el destino; quedaría inaccesible la versión T-1/);
    fs.copyFileSync(path.join(dir, 'en/terms-T-1.html'), path.join(ok, 'en/terms-T-1.html'));
    edit(ok, 'terminos-T-1.html', 'Vigente desde el 29', 'Vigente desde el 28');
    r = run(dir, '--comprobar-destino', ok); assert.strictEqual(r.code, 1); assert.match(r.out, /terminos-T-1\.html: en el destino no es la copia aprobada/);
    assert.strictEqual(run(dir, '--comprobar-destino', path.join(ok, 'no-existe')).code, 1);
  });
  test('reversión: --comprobar-publicado comprueba por HTTP que el sitio sirve las copias fijas intactas', () => {
    const site = fs.mkdtempSync(path.join(os.tmpdir(), 'kora-sitio-')); extra.push(site);
    fs.cpSync(dir, site, { recursive: true });
    const s = serve(site);
    try {
      let r = run(dir, '--comprobar-publicado', s.url); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /sirve las 2 copias fijas aprobadas/);
      fs.rmSync(path.join(site, 'terminos-T-1.html'));
      r = run(dir, '--comprobar-publicado', s.url); assert.strictEqual(r.code, 1); assert.match(r.out, /terminos-T-1\.html: HTTP 404/);
      fs.copyFileSync(path.join(dir, 'terminos-T-1.html'), path.join(site, 'terminos-T-1.html'));
      edit(site, 'en/terms-T-1.html', 'Effective from', 'In force from');
      r = run(dir, '--comprobar-publicado', s.url); assert.strictEqual(r.code, 1); assert.match(r.out, /en\/terms-T-1\.html: el contenido publicado no es la copia aprobada/);
    } finally { s.child.kill(); }
  });
  test('simulación: un texto aprobado no se puede cambiar ni volver a firmar', () => {
    edit(dir, 'terminos.html', 'El uso de Kora es gratuito por ahora.', 'El uso de Kora es gratuito.');
    assert.match(run(dir, '--comprobar').out, /abre una versión nueva con --nueva-version/);
    assert.match(run(dir, '--huella', 'TERMS_OF_SERVICE').out, /APROBADO y no se puede volver a firmar/);
  });
  test('simulación: --nueva-version abre T-2 en borrador y la copia fija de T-1 sigue intacta', () => {
    const r = run(dir, '--nueva-version', 'TERMS_OF_SERVICE'); assert.strictEqual(r.code, 0, r.out);
    assert.ok(readF(dir, 'terminos.html').includes('data-version="T-2"'));
    assert.strictEqual(run(dir, '--comprobar').code, 0);
    assert.match(run(dir, '--backend').out, /version=T-1/);
    assert.deepStrictEqual(JSON.parse(readF(dir, 'tools/versiones-legales.json')).documentos[0].versiones[1].pendientes.map(p => p.id), ['REVISION-LEGAL'], 'una versión nueva empieza con la revisión legal pendiente');
    assert.strictEqual(run(dir, '--comprobar-destino', dir).code, 0);
    const intact = readF(dir, 'terminos-T-1.html');
    edit(dir, 'terminos-T-1.html', 'El uso de Kora es gratuito por ahora.', 'Texto alterado.');
    assert.match(run(dir, '--comprobar').out, /terminos-T-1\.html: la copia fija de una versión aprobada cambió/);
    fs.writeFileSync(path.join(dir, 'terminos-T-1.html'), intact);
    assert.strictEqual(run(dir, '--comprobar').code, 0);
  });
  test('D6: una versión nueva del consentimiento exige decidir si el cambio es EDITORIAL o SUSTANCIAL', () => {
    for (const f of ['consentimiento.html', 'en/consent.html']) clearPending(dir, f);
    assert.strictEqual(run(dir, '--huella', 'STUDY_PARTICIPATION').code, 0);
    verifyAll(dir, 'STUDY_PARTICIPATION');
    let r = run(dir, '--aprobar', 'STUDY_PARTICIPATION', '--referencia', 'SIMULACION-NO-ES-UNA-APROBACION', '--vigente', '2028-03-01'); assert.strictEqual(r.code, 0, r.out);
    assert.match(run(dir, '--nueva-version', 'STUDY_PARTICIPATION').out, /Falta --cambio EDITORIAL o SUSTANCIAL/);
    assert.match(run(dir, '--nueva-version', 'STUDY_PARTICIPATION', '--cambio', 'MENOR').out, /Falta --cambio/);
    assert.match(run(dir, '--nueva-version', 'TERMS_OF_SERVICE', '--cambio', 'EDITORIAL').out, /solo se aplica al consentimiento/);
    r = run(dir, '--nueva-version', 'STUDY_PARTICIPATION', '--cambio', 'SUSTANCIAL'); assert.strictEqual(r.code, 0, r.out);
    const c2 = JSON.parse(readF(dir, 'tools/versiones-legales.json')).documentos[2].versiones[1];
    assert.strictEqual(c2.cambio, 'SUSTANCIAL'); assert.deepStrictEqual(c2.pendientes.map(p => p.id), ['REVISION-LEGAL', 'D6-ACTIVACION']);
    assert.match(run(dir, '--verificar', 'STUDY_PARTICIPATION', 'D6-ACTIVACION', '--clase', 'CONFIRMACION_PROPIETARIO', '--referencia', 'X').out, /solo se cierra con EVIDENCIA_TECNICA/);
    assert.match(run(dir, '--aprobar', 'STUDY_PARTICIPATION', '--referencia', 'X', '--vigente', '2028-06-01').out, /D6-ACTIVACION/);
    assert.match(run(dir, '--aprobar', 'STUDY_PARTICIPATION', '--referencia', 'X', '--vigente', '2028-03-01').out, /posterior a 2028-03-01/, 'misma fecha que C-1: el Backend no sabría cuál es la vigente');
    const mf = path.join(dir, 'tools/versiones-legales.json'); const before = fs.readFileSync(mf, 'utf8');
    let m = JSON.parse(before); delete m.documentos[2].versiones[1].cambio; fs.writeFileSync(mf, JSON.stringify(m));
    assert.match(run(dir, '--comprobar').out, /C-2: falta «cambio»/);
    m = JSON.parse(before); m.documentos[2].versiones[1].pendientes = m.documentos[2].versiones[1].pendientes.filter(p => p.id !== 'D6-ACTIVACION'); fs.writeFileSync(mf, JSON.stringify(m));
    assert.match(run(dir, '--comprobar').out, /SUSTANCIAL necesita la verificación D6-ACTIVACION/);
    m = JSON.parse(before); Object.assign(m.documentos[2].versiones[1], { estado: 'APROBADO', vigenteDesde: '2028-03-01', referenciaAprobacion: 'X', pendientes: [] }); fs.writeFileSync(mf, JSON.stringify(m));
    assert.match(run(dir, '--comprobar').out, /fechas de vigencia crecientes \(2028-03-01 y 2028-03-01\)/);
    m = JSON.parse(before); m.documentos[0].versiones[0].cambio = 'EDITORIAL'; fs.writeFileSync(mf, JSON.stringify(m));
    assert.match(run(dir, '--comprobar').out, /«cambio» solo se aplica a versiones nuevas del consentimiento/);
    fs.writeFileSync(mf, before);
    assert.strictEqual(run(dir, '--comprobar').code, 0);
  });
  test('D6: el Backend recibe todas las versiones aprobadas y reconsent-required solo en un cambio SUSTANCIAL aprobado', () => {
    verifyAll(dir, 'STUDY_PARTICIPATION');
    const r = run(dir, '--aprobar', 'STUDY_PARTICIPATION', '--referencia', 'SIMULACION-NO-ES-UNA-APROBACION', '--vigente', '2028-06-01'); assert.strictEqual(r.code, 0, r.out);
    const out = run(dir, '--backend').out;
    const items = {}; for (const [, i, k, v] of out.matchAll(/items\[(\d+)\]\.([a-z-]+)=(.*)/g)) (items[i] = items[i] || {})[k] = v;
    const cs = Object.values(items).filter(x => x.type === 'STUDY_PARTICIPATION');
    assert.deepStrictEqual(cs.map(x => x.version), ['C-1', 'C-2']);
    assert.deepStrictEqual(cs.map(x => x['reconsent-required']), [undefined, 'true']);
    assert.deepStrictEqual(cs.map(x => x.url), ['https://koralabs.fit/consentimiento-C-1.html', 'https://koralabs.fit/consentimiento-C-2.html']);
    assert.ok(Object.values(items).every(x => x.status === 'PUBLISHED' && x['approval-reference'] && /^[TPC]-\d+$/.test(x.version)));
    assert.doesNotMatch(out, /reconsent-grace-days/, 'el plazo (D6-b) no lo decide la herramienta');
    const ed = run(dir, '--nueva-version', 'STUDY_PARTICIPATION', '--cambio', 'EDITORIAL'); assert.strictEqual(ed.code, 0, ed.out);
    assert.deepStrictEqual(JSON.parse(readF(dir, 'tools/versiones-legales.json')).documentos[2].versiones[2].pendientes.map(p => p.id), ['REVISION-LEGAL']);
  });
  test('distribución: --distribuible exige, además de todo aprobado, la prueba con el APK release, que se cierra después de aprobar sin tocar las copias fijas', () => {
    const d2 = sandbox(); extra.push(d2);
    const mf = path.join(d2, 'tools/versiones-legales.json');
    const docs = JSON.parse(readF(d2, 'tools/versiones-legales.json')).documentos;
    docs.forEach((doc, k) => {
      verifyAll(d2, doc.tipo); clearPending(d2, doc.es); clearPending(d2, doc.en);
      assert.strictEqual(run(d2, '--huella', doc.tipo).code, 0);
      const r = run(d2, '--aprobar', doc.tipo, '--referencia', 'SIMULACION-NO-ES-UNA-APROBACION', '--vigente', `2028-0${k + 1}-01`); assert.strictEqual(r.code, 0, r.out);
    });
    assert.strictEqual(run(d2, '--publicable').code, 0, run(d2, '--publicable').out);
    let r = run(d2, '--distribuible'); assert.strictEqual(r.code, 1, r.out);
    assert.match(r.out, /T-1: 1 verificaciones antes de distribuir \(D6-ACEPTACION-APP\)/); assert.match(r.out, /C-1: 1 verificaciones antes de distribuir/);
    const copies = docs.flatMap(doc => [doc.es, doc.en].map(f => f.replace(/\.html$/, `-${doc.versiones[0].version}.html`)));
    const before = copies.map(f => readF(d2, f));
    assert.match(run(d2, '--verificar', 'TERMS_OF_SERVICE', 'D6-ACEPTACION-APP', '--clase', 'CONFIRMACION_PROPIETARIO', '--referencia', 'X').out, /solo se cierra con EVIDENCIA_TECNICA/);
    assert.match(run(d2, '--verificar', 'TERMS_OF_SERVICE', 'REVISION-LEGAL', '--clase', 'APROBACION_FORMAL', '--referencia', 'X').out, /ya está APROBADO|no tiene la verificación pendiente/);
    for (const doc of docs) { r = run(d2, '--verificar', doc.tipo, 'D6-ACEPTACION-APP', '--clase', 'EVIDENCIA_TECNICA', '--referencia', 'SIMULACION-NO-ES-UNA-PRUEBA-EN-DISPOSITIVO'); assert.strictEqual(r.code, 0, r.out); }
    // La inscripción en el RNPD (D4-ANPD) es un requisito legal que bloquea la distribución, no la aprobación.
    r = run(d2, '--distribuible'); assert.strictEqual(r.code, 1, r.out); assert.match(r.out, /P-1: 1 verificaciones antes de distribuir \(D4-ANPD\)/);
    assert.match(run(d2, '--verificar', 'PRIVACY_POLICY', 'D4-ANPD', '--clase', 'CONFIRMACION_PROPIETARIO', '--referencia', 'X').out, /solo se cierra con APROBACION_FORMAL/);
    r = run(d2, '--verificar', 'PRIVACY_POLICY', 'D4-ANPD', '--clase', 'APROBACION_FORMAL', '--referencia', 'SIMULACION-NO-ES-UNA-INSCRIPCION'); assert.strictEqual(r.code, 0, r.out);
    r = run(d2, '--distribuible'); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /comprueba también --comprobar-api/);
    assert.deepStrictEqual(copies.map(f => readF(d2, f)), before, 'cerrar la prueba no cambia las copias fijas');
    assert.strictEqual(run(d2, '--comprobar').code, 0);
    const m = JSON.parse(fs.readFileSync(mf, 'utf8')); m.documentos[0].versiones[0].antesDeDistribuir = [{ id: 'X', descripcion: 'Y' }]; fs.writeFileSync(mf, JSON.stringify(m));
    assert.match(run(d2, '--comprobar').out, /X no dice qué clase de registro puede cerrarla/);
  });
  test('retirada: P-1 solo se retira con P-2 aprobada; sus copias van a una carpeta privada y dejan de publicarse', () => {
    const d3 = sandbox(); extra.push(d3); const priv = fs.mkdtempSync(path.join(os.tmpdir(), 'kora-privada-')); extra.push(priv);
    const docs = JSON.parse(readF(d3, 'tools/versiones-legales.json')).documentos;
    docs.forEach((doc, k) => {
      verifyAll(d3, doc.tipo); clearPending(d3, doc.es); clearPending(d3, doc.en);
      assert.strictEqual(run(d3, '--huella', doc.tipo).code, 0);
      assert.strictEqual(run(d3, '--aprobar', doc.tipo, '--referencia', 'SIMULACION-NO-ES-UNA-APROBACION', '--vigente', `2028-0${k + 1}-01`).code, 0);
    });
    const args = ['--clase', 'CONFIRMACION_PROPIETARIO', '--referencia', 'SIMULACION-NINGUNA-CUENTA', '--guardar', priv];
    assert.match(run(d3, '--retirar', 'PRIVACY_POLICY', 'P-1', ...args).out, /no tiene una versión posterior aprobada/);
    // La versión nueva hereda lo que falta antes de distribuir (D4-ANPD, D6-ACEPTACION-APP).
    assert.strictEqual(run(d3, '--nueva-version', 'PRIVACY_POLICY').code, 0);
    let m = JSON.parse(readF(d3, 'tools/versiones-legales.json'));
    assert.deepStrictEqual(m.documentos[1].versiones[1].antesDeDistribuir.map(p => p.id), m.documentos[1].versiones[0].antesDeDistribuir.map(p => p.id));
    assert.ok(m.documentos[1].versiones[1].antesDeDistribuir.some(p => p.id === 'D4-ANPD'));
    edit(d3, 'privacidad.html', 'Kora busca evaluar', 'Kora quiere evaluar'); edit(d3, 'en/privacy.html', 'Kora seeks to evaluate', 'Kora aims to evaluate');
    assert.strictEqual(run(d3, '--huella', 'PRIVACY_POLICY').code, 0); verifyAll(d3, 'PRIVACY_POLICY');
    assert.match(run(d3, '--retirar', 'PRIVACY_POLICY', 'P-1', ...args).out, /no tiene una versión posterior aprobada/, 'P-2 en borrador no sustituye a P-1');
    assert.strictEqual(run(d3, '--aprobar', 'PRIVACY_POLICY', '--referencia', 'SIMULACION-NO-ES-UNA-APROBACION', '--vigente', '2028-05-01').code, 0);
    assert.match(run(d3, '--retirar', 'PRIVACY_POLICY', 'P-1', '--clase', 'DECISION', '--referencia', 'X', '--guardar', priv).out, /--clase debe ser/);
    assert.match(run(d3, '--retirar', 'PRIVACY_POLICY', 'P-1', '--clase', 'CONFIRMACION_PROPIETARIO', '--referencia', 'X', '--guardar', path.join(d3, 'privada')).out, /fuera del repositorio/);
    edit(d3, 'privacidad-P-1.html', 'Kora busca evaluar', 'Kora busca medir');
    assert.match(run(d3, '--retirar', 'PRIVACY_POLICY', 'P-1', ...args).out, /no es la copia aprobada/, 'no se guarda una copia alterada como la aprobada');
    edit(d3, 'privacidad-P-1.html', 'Kora busca medir', 'Kora busca evaluar');
    let r = run(d3, '--retirar', 'PRIVACY_POLICY', 'P-1', ...args); assert.strictEqual(r.code, 0, r.out);
    for (const f of ['privacidad-P-1.html', 'en/privacy-P-1.html']) { assert.ok(!fs.existsSync(path.join(d3, f)), f); assert.ok(fs.existsSync(path.join(priv, f)), f); }
    assert.strictEqual(run(d3, '--comprobar').code, 0, run(d3, '--comprobar').out);
    assert.match(run(d3, '--retirar', 'PRIVACY_POLICY', 'P-1', ...args).out, /ya está retirada/);
    const out = run(d3, '--backend').out; assert.doesNotMatch(out, /version=P-1/); assert.match(out, /version=P-2/);
    // La copia retirada no puede volver al sitio: ni al repositorio (--comprobar) ni a la web (--comprobar-publicado).
    fs.copyFileSync(path.join(priv, 'privacidad-P-1.html'), path.join(d3, 'privacidad-P-1.html'));
    assert.match(run(d3, '--comprobar').out, /privacidad-P-1\.html: la copia fija de una versión retirada no debe estar en el sitio/);
    const site = fs.mkdtempSync(path.join(os.tmpdir(), 'kora-sitio-')); extra.push(site); fs.cpSync(d3, site, { recursive: true });
    fs.rmSync(path.join(d3, 'privacidad-P-1.html'));
    const srv = serve(site);
    try {
      r = run(d3, '--comprobar-publicado', srv.url); assert.strictEqual(r.code, 1, r.out); assert.match(r.out, /sigue publicada una copia retirada \(P-1\)/);
      fs.rmSync(path.join(site, 'privacidad-P-1.html'));
      r = run(d3, '--comprobar-publicado', srv.url); assert.strictEqual(r.code, 0, r.out); assert.match(r.out, /no sirve las 2 retiradas/);
    } finally { srv.child.kill(); }
    m = JSON.parse(readF(d3, 'tools/versiones-legales.json')); delete m.documentos[1].versiones[1].huellaCopia; m.documentos[1].versiones[1].estado = 'BORRADOR';
    fs.writeFileSync(path.join(d3, 'tools/versiones-legales.json'), JSON.stringify(m));
    assert.match(run(d3, '--comprobar').out, /P-1: retirada sin una versión posterior aprobada/);
  });
} finally {
  for (const d of [dir, ...extra]) fs.rmSync(d, { recursive: true, force: true });
}

const failed = results.filter(r => r !== 'ok').length;
console.log(`\n${results.length - failed} de ${results.length} comprobaciones superadas.`);
process.exit(failed ? 1 : 0);
