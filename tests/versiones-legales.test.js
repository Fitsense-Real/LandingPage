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
const DOCS = ['terminos.html', 'en/terms.html', 'privacidad.html', 'en/privacy.html', 'consentimiento.html', 'en/consent.html'];

function run(root, ...args) {
  const r = spawnSync(process.execPath, [TOOL, ...args], { env: { ...process.env, KORA_RAIZ: root }, encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kora-versiones-'));
  for (const f of [...DOCS, 'tools/versiones-legales.json']) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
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

const results = [];
function test(name, fn) {
  try { fn(); results.push('ok'); console.log('ok    ' + name); }
  catch (e) { results.push('FALLO'); console.log('FALLO ' + name + '\n      ' + (process.env.DETALLE ? e.message : e.message.split('\n')[0])); }
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'versiones-legales.json'), 'utf8'));

test('repositorio: páginas, huellas y versiones coherentes (--comprobar)', () => {
  const r = run(ROOT, '--comprobar'); assert.strictEqual(r.code, 0, r.out);
});
test('repositorio: no es publicable mientras haya borradores, decisiones o verificaciones pendientes (--publicable)', () => {
  const r = run(ROOT, '--publicable'); assert.strictEqual(r.code, 1, r.out);
  assert.match(r.out, /BORRADOR/); assert.match(r.out, /data-pendiente/); assert.match(r.out, /verificaciones pendientes/);
});
test('repositorio: las tres versiones siguen en BORRADOR, con verificaciones pendientes y decisiones resueltas con su origen', () => {
  for (const d of manifest.documentos) {
    const v = d.versiones[d.versiones.length - 1];
    assert.strictEqual(v.estado, 'BORRADOR', v.version);
    assert.ok(v.pendientes.length > 0, `${v.version}: sin verificaciones pendientes`);
    assert.ok(v.pendientes.some(p => p.id === 'REVISION-LEGAL'), `${v.version}: falta la revisión legal`);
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
  const p1 = manifest.documentos.find(d => d.tipo === 'PRIVACY_POLICY').versiones.slice(-1)[0];
  const c1 = manifest.documentos.find(d => d.tipo === 'STUDY_PARTICIPATION').versiones.slice(-1)[0];
  for (const id of ['D2-SIN-RESPALDOS', 'HECHO-RAILWAY-REGION', 'HECHO-RESEND-REGION']) assert.ok(p1.resueltos.some(r => r.id === id && /propietario/.test(r.referencia)), `${id} sin registrar`);
  for (const id of ['D3-PROCEDIMIENTO', 'D7-M1-M3', 'D7-REGIONES']) assert.ok(p1.pendientes.some(r => r.id === id), `P-1: ${id} debe seguir pendiente`);
  for (const id of ['D3-PROCEDIMIENTO', 'D6-RECONSENTIMIENTO']) assert.ok(c1.pendientes.some(r => r.id === id), `C-1: ${id} debe seguir pendiente`);
  const txt = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const [f, region, other] of [['privacidad.html', /configurados en la región de Virginia/, /No son necesariamente los únicos lugares/], ['en/privacy.html', /configured in the Virginia region/, /not necessarily the only places/]]) {
    assert.match(txt(f), region, f); assert.match(txt(f), other, f);
    assert.doesNotMatch(txt(f), /procesan la información en Virginia|process the information in Virginia/, `${f}: confunde región configurada con lugar de tratamiento`);
  }
  for (const f of ['privacidad.html', 'en/privacy.html', 'consentimiento.html', 'en/consent.html']) {
    assert.match(txt(f), /data-pendiente="D3"/, `${f}: D3 sin marca mientras el procedimiento no esté verificado`);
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
  const all = manifest.documentos.flatMap(d => d.versiones.slice(-1)[0].resueltos.map(r => ({ ...r, v: d.versiones.slice(-1)[0].version })));
  const get = (v, id) => all.find(r => r.v === v && r.id === id);
  assert.strictEqual(get('P-1', 'CONF-RESPONSABLE').clase, 'DECISION');
  assert.strictEqual(get('P-1', 'D8-BUZON').clase, 'CONFIRMACION_PROPIETARIO');
  assert.strictEqual(get('C-1', 'D8-BUZON').clase, 'CONFIRMACION_PROPIETARIO');
  assert.strictEqual(get('C-1', 'CONF-APROBACION-TESIS').clase, 'CONFIRMACION_PROPIETARIO');
  for (const v of ['T-1', 'P-1', 'C-1']) assert.strictEqual(get(v, 'CONF-DISTRIBUCION').clase, 'DECISION');
  assert.strictEqual(get('P-1', 'D3-PROCEDIMIENTO-DOCUMENTADO').clase, 'EVIDENCIA_TECNICA');
  assert.deepStrictEqual(all.filter(r => r.clase === 'APROBACION_FORMAL'), [], 'hoy no existe ninguna aprobación formal registrada');
  const pend = Object.fromEntries(manifest.documentos.map(d => [d.versiones.slice(-1)[0].version, d.versiones.slice(-1)[0].pendientes]));
  for (const [v, id, exige] of [['C-1', 'D5-APROBACION', ['APROBACION_FORMAL']], ['C-1', 'D5-ETICA', null], ['P-1', 'D4-ANPD', ['APROBACION_FORMAL']], ['P-1', 'D4-IDENTIFICACION', null],
    ['P-1', 'D3-PROCEDIMIENTO', null], ['C-1', 'D3-PROCEDIMIENTO', null], ['C-1', 'D6-RECONSENTIMIENTO', ['EVIDENCIA_TECNICA']], ['P-1', 'D7-M1-M3', ['EVIDENCIA_TECNICA']]]) {
    const p = pend[v].find(x => x.id === id); assert.ok(p, `${v}: ${id} debe seguir pendiente`);
    if (exige) assert.deepStrictEqual(p.exige, exige, `${v}: ${id}`);
    assert.ok(!p.exige.includes('CONFIRMACION_PROPIETARIO') || !/APROBACION|ETICA|ANPD/.test(id), `${id}: una confirmación no puede cerrarla`);
  }
  const outside = f => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/<span class="legal__pendiente"[^>]*>[^<]*<\/span>/g, '');
  for (const f of DOCS) assert.doesNotMatch(outside(f), /comit[ée] de [ée]tica|ethics committee/i, `${f}: menciona un comité de ética sin constancia`);
});
test('repositorio: el Backend no recibe ninguna versión sin aprobación (--backend)', () => {
  const r = run(ROOT, '--backend'); assert.strictEqual(r.code, 0, r.out); assert.doesNotMatch(r.out, /status=PUBLISHED/);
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
test('ningún documento aprobado sin referencia real: hoy no hay ninguno aprobado', () => {
  for (const d of manifest.documentos) for (const v of d.versiones) {
    if (v.estado === 'APROBADO') assert.ok(v.referenciaAprobacion && v.vigenteDesde, v.version);
    else assert.strictEqual(v.referenciaAprobacion, null, `${v.version}: un borrador no tiene referencia de aprobación`);
  }
});

test('repositorio: IA descrita según el estado real (Luna vía Replicate, motor de reglas, textos libres aún enviados en producción)', () => {
  const txt = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const [f, re] of [
    ['privacidad.html', [/GPT-5\.6 Luna, desarrollado por OpenAI, que se ejecuta a través de Replicate/, /motor de reglas/, /No le enviamos tu nombre, tu correo electrónico ni el identificador de tu cuenta/, /En la versión actual del servidor también se envían los textos que escribes libremente/]],
    ['en/privacy.html', [/GPT-5\.6 Luna, developed by OpenAI and run through Replicate/, /rules engine/, /We do not send it your name, your email address or your account identifier/, /In the current version of the server, the texts you write freely/]],
    ['terminos.html', [/motor de reglas/]], ['en/terms.html', [/rules engine/]],
    ['consentimiento.html', [/GPT-5\.6 Luna/, /fuera del Perú/]], ['en/consent.html', [/GPT-5\.6 Luna/, /outside Peru/]],
  ]) for (const r of re) assert.match(txt(f), r, `${f}: ${r}`);
  for (const f of DOCS) assert.doesNotMatch(txt(f), /gpt-5-mini|GPT-5 mini/i, `${f}: nombra el modelo retirado`);
  const p1 = manifest.documentos.find(d => d.tipo === 'PRIVACY_POLICY').versiones.slice(-1)[0];
  for (const id of ['HECHO-MODELO-LUNA', 'HECHO-DATOS-IA', 'HECHO-REGLAS-RESPALDO']) assert.strictEqual((p1.resueltos.find(r => r.id === id) || {}).clase, 'EVIDENCIA_TECNICA', id);
  assert.match(p1.pendientes.find(p => p.id === 'D7-M1-M3').descripcion, /no desplegados/);
});
test('repositorio: D2, D4, D6 y D7 reflejan los pendientes reales sin pedir datos sensibles ni dar nada por cerrado', () => {
  const txt = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const pend = Object.fromEntries(manifest.documentos.map(d => [d.versiones.slice(-1)[0].version, d.versiones.slice(-1)[0].pendientes]));
  for (const [v, id, exige] of [['P-1', 'D2-RESPALDO-MANUAL', ['DECISION']], ['P-1', 'D7-GARANTIAS', ['APROBACION_FORMAL']], ['T-1', 'D6-ACEPTACION-APP', ['EVIDENCIA_TECNICA']], ['P-1', 'D6-ACEPTACION-APP', ['EVIDENCIA_TECNICA']]]) {
    const p = pend[v].find(x => x.id === id); assert.ok(p, `${v}: falta ${id}`); assert.deepStrictEqual(p.exige, exige, id);
  }
  assert.match(pend['P-1'].find(p => p.id === 'D4-ANPD').descripcion, /no basta para darlo por cerrado/);
  for (const f of ['privacidad.html', 'en/privacy.html']) {
    assert.match(txt(f), /data-pendiente="D2"/, `${f}: falta D2 (respaldo manual previsto antes de actualizar el servidor)`);
    assert.doesNotMatch(txt(f), /no quedan copias de la base de datos|no database copies with your data remain/, `${f}: afirma que no quedan copias pese al respaldo manual previsto`);
    assert.doesNotMatch(txt(f), /documento de identidad|DNI|identity document/i, `${f}: pide publicar el documento de identidad`);
  }
  for (const f of ['consentimiento.html', 'en/consent.html']) {
    assert.match(txt(f), /data-pendiente="D6"/, `${f}: D6 sin marca`);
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
    assert.match(run(dir, '--verificar', 'STUDY_PARTICIPATION', 'D5-APROBACION', '--clase', 'CONFIRMACION_PROPIETARIO', '--referencia', 'X').out, /solo se cierra con APROBACION_FORMAL/);
    assert.match(run(dir, '--verificar', 'STUDY_PARTICIPATION', 'D5-ETICA', '--referencia', 'X').out, /--clase ausente/);
    assert.match(run(dir, '--verificar', 'PRIVACY_POLICY', 'D7-M1-M3', '--clase', 'CONFIRMACION_PROPIETARIO', '--referencia', 'X').out, /solo se cierra con EVIDENCIA_TECNICA/);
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
  test('simulación: aprobar muestra la fecha de vigencia, crea copias fijas sin indexar y firma cada copia completa', () => {
    const r = run(dir, '--aprobar', 'TERMS_OF_SERVICE', '--referencia', 'SIMULACION-NO-ES-UNA-APROBACION', '--vigente', '2028-02-29');
    assert.strictEqual(r.code, 0, r.out);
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
} finally {
  for (const d of [dir, ...extra]) fs.rmSync(d, { recursive: true, force: true });
}

const failed = results.filter(r => r !== 'ok').length;
console.log(`\n${results.length - failed} de ${results.length} comprobaciones superadas.`);
process.exit(failed ? 1 : 0);
