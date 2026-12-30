#!/usr/bin/env node
'use strict';

// Control de versiones de los documentos legales (términos, privacidad, consentimiento).
//
// Cada versión tiene un identificador (T-1, P-1, C-1…), un estado (BORRADOR o APROBADO), la lista de verificaciones
// que faltan y la huella SHA-256 del contenido de <main> en español y en inglés, sin la línea de versión. Si un texto
// cambia sin pasar por esta herramienta, la huella deja de coincidir y las pruebas fallan. Una versión APROBADA no se
// puede volver a firmar: cualquier cambio exige una versión nueva. Su copia fija (por ejemplo, terminos-T-1.html) se
// firma entera, byte a byte, incluida la fecha visible y los metadatos de <head>, y no puede cambiar nunca.
//
// Uso, desde la raíz del repositorio:
//   node tools/versiones-legales.js --comprobar              coherencia de páginas, huellas y copias fijas
//   node tools/versiones-legales.js --publicable             además exige todo APROBADO, sin verificaciones ni marcas data-pendiente
//   node tools/versiones-legales.js --huella TIPO            vuelve a firmar un BORRADOR tras editar su texto
//   node tools/versiones-legales.js --verificar TIPO ID --clase CLASE --referencia "…"
//                                                            da por hecha una verificación pendiente, con su evidencia
//   node tools/versiones-legales.js --registrar TIPO ID --clase CLASE --descripcion "…" --referencia "…"
//                                                            registra un hecho verificado que no estaba pendiente
//   node tools/versiones-legales.js --nueva-version TIPO [--cambio EDITORIAL|SUSTANCIAL]
//                                                            abre un BORRADOR nuevo a partir de una versión APROBADA.
//                                                            En STUDY_PARTICIPATION, --cambio es obligatorio: SUSTANCIAL
//                                                            pide volver a aceptar (reconsent-required en el Backend) y
//                                                            añade la verificación D6-ACTIVACION; EDITORIAL no pide nada
//   node tools/versiones-legales.js --aprobar TIPO --referencia "…" --vigente AAAA-MM-DD
//                                                            registra la aprobación real y crea las copias fijas
//   node tools/versiones-legales.js --retirar TIPO VERSION --clase CLASE --referencia "…" --guardar DIR
//                                                            retira de la web una versión aprobada que ya tiene sucesora
//                                                            aprobada y que ninguna cuenta aceptó: mueve sus copias fijas a
//                                                            DIR (fuera del repositorio, privado), deja de enviarla al
//                                                            Backend y exige que el sitio ya no la sirva
//   node tools/versiones-legales.js --distribuible           además de --publicable, exige cerradas las verificaciones
//                                                            «antesDeDistribuir» (pruebas con el APK release firmado en
//                                                            un Android de prueba, que solo pueden hacerse con los
//                                                            documentos ya aprobados y publicados por el Backend)
//   node tools/versiones-legales.js --backend                propiedades del Backend: TODAS las versiones aprobadas
//   node tools/versiones-legales.js --backend --railway      lo mismo como variables de Railway (FITSENSE_LEGALDOCUMENTS_ITEMS_<i>_<CAMPO>)
//                                                            (la línea temporal que usa el reconsentimiento), cada una con
//                                                            la URL de su copia fija en koralabs.fit
//   node tools/versiones-legales.js --comprobar-api [API] [--sitio SITIO]
//                                                            lo que publica GET /api/v1/legal-documents (solo lectura)
//                                                            coincide con versiones APROBADAS, sus copias fijas y su fecha;
//                                                            rechaza borradores, STG, otros dominios y copias alteradas
//   node tools/versiones-legales.js --comprobar-destino DIR  DIR (otro clon, o el commit al que se quiere revertir
//                                                            Vercel) contiene todas las copias fijas aprobadas, intactas
//   node tools/versiones-legales.js --comprobar-publicado [SITIO]
//                                                            el sitio publicado sirve todas las copias fijas, intactas
// TIPO: TERMS_OF_SERVICE, PRIVACY_POLICY o STUDY_PARTICIPATION (los códigos del Backend).
// --aprobar y --verificar solo debe ejecutarlos quien tenga la referencia de una aprobación o evidencia real.
//
// CLASE distingue el origen de cada registro, que nunca se confunden entre sí:
//   DECISION                  decisión del equipo investigador o del propietario sobre qué se hace o qué dice el texto
//   CONFIRMACION_PROPIETARIO  el propietario afirma un hecho; no hay una prueba técnica ni un documento adjunto
//   EVIDENCIA_TECNICA         comprobado en código, configuración, sistema o documento técnico con referencia verificable
//   APROBACION_FORMAL         acta firmada por el responsable del tratamiento, o acta, resolución, inscripción o constancia
//                             de un órgano (UPC, comité, asesoría legal, ANPD); se registra lo que es, sin atribuirlo a otro
// Hay dos momentos de verificación. «pendientes» bloquea la aprobación del texto. «antesDeDistribuir» no bloquea la
// aprobación, sino la distribución a participantes: son pruebas que necesitan el documento ya aprobado y publicado
// (por ejemplo, que el APK release firmado pide aceptarlo en un Android de prueba). Se cierran con --verificar igual.
// Cada verificación pendiente dice en «exige» qué clases pueden cerrarla: una confirmación no cierra lo que exige una
// aprobación formal, y ninguna aprobación del comité de ética se registra sin su constancia.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(process.env.KORA_RAIZ || path.join(__dirname, '..'));
const MANIFEST = path.join(ROOT, 'tools', 'versiones-legales.json');
const ORIGIN = 'https://koralabs.fit';
const PREFIX = { TERMS_OF_SERVICE: 'T', PRIVACY_POLICY: 'P', STUDY_PARTICIPATION: 'C' };
const CLASES = ['DECISION', 'CONFIRMACION_PROPIETARIO', 'EVIDENCIA_TECNICA', 'APROBACION_FORMAL'];
const CAMBIOS = ['EDITORIAL', 'SUSTANCIAL'];
const API = 'https://api.koralabs.fit';
// Lo que exige activar el reconsentimiento antes de aprobar una versión SUSTANCIAL del consentimiento (D6).
const D6_ACTIVACION = {
  id: 'D6-ACTIVACION',
  descripcion: 'Cambio sustancial: antes de aprobarlo, el reconsentimiento debe estar desplegado y activado en el Backend y en un APK release firmado, comprobado de punta a punta en un Android de prueba con una cuenta sintética, sin participantes (Mobile, PROTOCOLO_ANDROID_FISICO.md bloque G2), y deben constar las decisiones D6-a a D6-d y D6-g (qué es sustancial, plazo, efecto sobre los planes y uso de los datos mientras no se acepte). No exige que la app se haya distribuido.',
  exige: ['EVIDENCIA_TECNICA'],
};
// Lo mismo que rechaza el Backend al arrancar en producción (DocumentosLegales.java, generation b08c0385): una referencia
// de aprobación con marcas de plantilla o de pruebas. No sustituye a una aprobación real; solo evita las evidentes.
const REFERENCIA_NO_REAL = /[<>]|staging|\.invalid|placeholder|sint[eé]tic|synthetic|xxx|(^|[^\p{L}\p{N}_])(tbd|test|demo)(?![\p{L}\p{N}_])/iu;
const REVISION = { id: 'REVISION-LEGAL', descripcion: 'Revisión y aprobación del texto por quien corresponda.', exige: ['APROBACION_FORMAL'] };
const META = /<p class="legal__meta"[^>]*>[^<]*<\/p>/;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const read = (f, root = ROOT) => fs.readFileSync(path.join(root, f), 'utf8');
const write = (f, s) => fs.writeFileSync(path.join(ROOT, f), s);
const loadManifest = () => JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const saveManifest = m => fs.writeFileSync(MANIFEST, JSON.stringify(m, null, 2) + '\n');
const current = doc => doc.versiones[doc.versiones.length - 1];
const copyName = (file, version) => file.replace(/\.html$/, `-${version}.html`);
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');

// Fecha AAAA-MM-DD que existe en el calendario (rechaza 2027-02-30, 2027-13-01, 2027-04-31…).
function validDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

// Contenido de <main> sin la línea de versión y con los espacios normalizados: lo que firma la huella del texto.
function body(html) {
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  if (!main) throw new Error('la página no tiene <main>');
  return main.replace(META, '').replace(/\s+/g, ' ').trim();
}
const fingerprint = html => sha256(body(html));

function metaLine(lang, v) {
  if (v.estado === 'BORRADOR') return lang === 'es'
    ? `<p class="legal__meta" data-version="${v.version}">Versión ${v.version} · Borrador pendiente de aprobación, sin fecha de vigencia</p>`
    : `<p class="legal__meta" data-version="${v.version}">Version ${v.version} · Draft pending approval, no effective date</p>`;
  const [y, m, d] = v.vigenteDesde.split('-').map(Number);
  return lang === 'es'
    ? `<p class="legal__meta" data-version="${v.version}">Versión ${v.version} · Vigente desde el ${d} de ${MESES[m - 1]} de ${y}</p>`
    : `<p class="legal__meta" data-version="${v.version}">Version ${v.version} · Effective from ${MONTHS[m - 1]} ${d}, ${y}</p>`;
}

// Todas las copias fijas aprobadas y publicadas (no retiradas), con la huella completa del archivo.
const vigentes = doc => doc.versiones.filter(x => x.estado === 'APROBADO' && !x.retirada);
function approvedCopies(m = loadManifest(), { retired = false } = {}) {
  const out = [];
  for (const doc of m.documentos) for (const v of doc.versiones) if (v.estado === 'APROBADO' && Boolean(v.retirada) === retired) {
    for (const lang of ['es', 'en']) out.push({ doc, v, lang, file: copyName(doc[lang], v.version), sha: (v.huellaCopia || {})[lang] });
  }
  return out;
}

function check({ publishable = false, distributable = false } = {}) {
  if (distributable) publishable = true;
  const m = loadManifest();
  const problems = [];
  const seen = new Set();
  for (const doc of m.documentos) {
    const prefix = PREFIX[doc.tipo];
    if (!prefix) { problems.push(`${doc.tipo}: tipo desconocido para el Backend`); continue; }
    doc.versiones.forEach((v, i) => {
      if (!new RegExp(`^${prefix}-[1-9]\\d{0,5}$`).test(v.version)) problems.push(`${doc.tipo}: versión «${v.version}» con formato no válido (se espera ${prefix}-n, n de 1 a 999999 sin ceros a la izquierda, sin STG, QA ni otros entornos)`);
      if (v.version.length > 20) problems.push(`${v.version}: más de 20 caracteres (el Backend guarda la versión en users.consent_version)`);
      if (seen.has(v.version)) problems.push(`${v.version}: versión repetida`);
      if (doc.tipo === 'STUDY_PARTICIPATION' && i > 0) {
        if (!CAMBIOS.includes(v.cambio)) problems.push(`${v.version}: falta «cambio» (EDITORIAL o SUSTANCIAL): decide si exige volver a aceptar el consentimiento`);
        if (v.cambio === 'SUSTANCIAL' && ![...(v.pendientes || []), ...(v.resueltos || [])].some(x => x.id === D6_ACTIVACION.id)) problems.push(`${v.version}: un cambio SUSTANCIAL necesita la verificación ${D6_ACTIVACION.id}`);
      } else if (v.cambio !== undefined) problems.push(`${v.version}: «cambio» solo se aplica a versiones nuevas del consentimiento (C-2 en adelante)`);
      seen.add(v.version);
      if (!['BORRADOR', 'APROBADO'].includes(v.estado)) problems.push(`${v.version}: estado «${v.estado}» no válido`);
      if (v.estado === 'BORRADOR' && i !== doc.versiones.length - 1) problems.push(`${v.version}: solo la versión actual puede ser un borrador`);
      if (!Array.isArray(v.pendientes) || !Array.isArray(v.resueltos)) problems.push(`${v.version}: faltan las listas «pendientes» y «resueltos»`);
      for (const p of v.pendientes || []) {
        if (!p.id || !p.descripcion) problems.push(`${v.version}: verificación pendiente sin id o descripción`);
        if (!Array.isArray(p.exige) || !p.exige.length || p.exige.some(c => !CLASES.includes(c))) problems.push(`${v.version}: ${p.id} no dice qué clase de registro puede cerrarla («exige»)`);
      }
      if (v.antesDeDistribuir !== undefined && !Array.isArray(v.antesDeDistribuir)) problems.push(`${v.version}: «antesDeDistribuir» debe ser una lista`);
      for (const p of v.antesDeDistribuir || []) {
        if (!p.id || !p.descripcion) problems.push(`${v.version}: verificación antes de distribuir sin id o descripción`);
        if (!Array.isArray(p.exige) || !p.exige.length || p.exige.some(c => !CLASES.includes(c))) problems.push(`${v.version}: ${p.id} no dice qué clase de registro puede cerrarla («exige»)`);
        if ((v.pendientes || []).some(x => x.id === p.id)) problems.push(`${v.version}: ${p.id} está a la vez pendiente y antes de distribuir`);
      }
      for (const r of v.resueltos || []) {
        if (!CLASES.includes(r.clase)) problems.push(`${v.version}: ${r.id} registrado sin clase válida (${CLASES.join(', ')})`);
        if (!r.referencia) problems.push(`${v.version}: ${r.id} registrado sin referencia`);
      }
      if (v.retirada !== undefined) {
        const r = v.retirada || {};
        if (v.estado !== 'APROBADO') problems.push(`${v.version}: solo se retira una versión APROBADA`);
        if (!validDate(r.fecha) || !CLASES.includes(r.clase) || !r.referencia) problems.push(`${v.version}: la retirada necesita fecha, clase y referencia`);
        if (!doc.versiones.slice(i + 1).some(x => x.estado === 'APROBADO' && !x.retirada)) problems.push(`${v.version}: retirada sin una versión posterior aprobada que la sustituya`);
        for (const lang of ['es', 'en']) if (fs.existsSync(path.join(ROOT, copyName(doc[lang], v.version)))) problems.push(`${copyName(doc[lang], v.version)}: la copia fija de una versión retirada no debe estar en el sitio`);
      }
      if (v.estado === 'APROBADO') {
        if (!v.referenciaAprobacion) problems.push(`${v.version}: APROBADO sin referencia de aprobación`);
        else if (REFERENCIA_NO_REAL.test(v.referenciaAprobacion)) problems.push(`${v.version}: la referencia de aprobación parece de plantilla o de pruebas; el Backend de producción no arrancaría`);
        if (!validDate(v.vigenteDesde)) problems.push(`${v.version}: fecha de vigencia inexistente o mal escrita («${v.vigenteDesde}»)`);
        if ((v.pendientes || []).length) problems.push(`${v.version}: APROBADO con verificaciones pendientes`);
      } else if (v.vigenteDesde !== null || v.referenciaAprobacion !== null) {
        problems.push(`${v.version}: un BORRADOR no tiene fecha de vigencia ni referencia de aprobación`);
      }
    });
    // El Backend toma como vigente la PUBLISHED de effective-from más reciente: dos con la misma fecha empatan.
    // El Backend no comprueba que el número y la fecha vayan en el mismo orden (C-2 con fecha anterior a C-1): lo garantiza
    // esta herramienta, con las versiones en orden de número dentro del manifiesto y las fechas crecientes en ese orden.
    const nums = doc.versiones.map(x => Number((x.version.match(/-(\d+)$/) || [])[1]));
    for (let k = 1; k < nums.length; k++) if (!(nums[k] === nums[k - 1] + 1)) problems.push(`${doc.tipo}: las versiones deben ir seguidas y en orden (${doc.versiones[k - 1].version} y ${doc.versiones[k].version})`);
    const dates = doc.versiones.filter(x => x.estado === 'APROBADO' && validDate(x.vigenteDesde)).map(x => x.vigenteDesde);
    for (let k = 1; k < dates.length; k++) if (dates[k] <= dates[k - 1]) problems.push(`${doc.tipo}: las versiones aprobadas deben tener fechas de vigencia crecientes (${dates[k - 1]} y ${dates[k]}); el Backend no puede elegir la vigente`);
    for (const c of approvedCopies({ documentos: [doc] })) {
      if (!fs.existsSync(path.join(ROOT, c.file))) { problems.push(`${c.file}: falta la copia fija de la versión aprobada`); continue; }
      const html = read(c.file);
      if (!c.sha) problems.push(`${c.file}: la versión aprobada no tiene huella de la copia completa`);
      else if (sha256(fs.readFileSync(path.join(ROOT, c.file))) !== c.sha) problems.push(`${c.file}: la copia fija de una versión aprobada cambió (texto, fecha visible o metadatos)`);
      if (fingerprint(html) !== c.v.huella[c.lang]) problems.push(`${c.file}: el texto de la copia fija no es el que se aprobó`);
      if (validDate(c.v.vigenteDesde) && (html.match(META) || [''])[0] !== metaLine(c.lang, c.v)) problems.push(`${c.file}: la fecha o la versión visibles no son las aprobadas`);
      if (!html.includes('<meta name="robots" content="noindex">') || !html.includes(`<link rel="canonical" href="${ORIGIN}/${c.file}">`)) problems.push(`${c.file}: faltan noindex o el canonical de la copia fija`);
    }
    const v = current(doc);
    for (const lang of ['es', 'en']) {
      const html = read(doc[lang]);
      const line = (html.match(META) || [''])[0];
      if (v.estado === 'BORRADOR' || validDate(v.vigenteDesde)) {
        if (line !== metaLine(lang, v)) problems.push(`${doc[lang]}: la línea de versión no corresponde a ${v.version} (${v.estado})`);
      }
      if (fingerprint(html) !== v.huella[lang]) problems.push(`${doc[lang]}: el texto cambió sin actualizar la versión ${v.version} (${v.estado === 'APROBADO' ? 'abre una versión nueva con --nueva-version' : 'vuelve a firmarla con --huella'})`);
      if (publishable) {
        if (v.estado !== 'APROBADO') problems.push(`${doc[lang]}: ${v.version} sigue en BORRADOR`);
        const pending = (html.match(/data-pendiente="[^"]+"/g) || []).length;
        if (pending) problems.push(`${doc[lang]}: ${pending} marcas de decisión pendiente (data-pendiente)`);
      }
    }
    if (publishable && (v.pendientes || []).length) problems.push(`${v.version}: ${v.pendientes.length} verificaciones pendientes (${v.pendientes.map(p => p.id).join(', ')})`);
    if (distributable && (v.antesDeDistribuir || []).length) problems.push(`${v.version}: ${v.antesDeDistribuir.length} verificaciones antes de distribuir (${v.antesDeDistribuir.map(p => p.id).join(', ')})`);
  }
  return problems;
}

function findDoc(m, tipo) {
  const doc = m.documentos.find(d => d.tipo === tipo);
  if (!doc) fail(`Tipo desconocido: ${tipo}. Usa TERMS_OF_SERVICE, PRIVACY_POLICY o STUDY_PARTICIPATION.`);
  return doc;
}
function fail(msg) { console.error(msg); process.exit(1); }
function setMeta(doc, v) {
  for (const lang of ['es', 'en']) {
    const html = read(doc[lang]);
    if (!META.test(html)) fail(`${doc[lang]}: no tiene línea de versión`);
    write(doc[lang], html.replace(META, metaLine(lang, v)));
  }
}
function sign(doc, v) { v.huella = { es: fingerprint(read(doc.es)), en: fingerprint(read(doc.en)) }; }
function arg(name) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; }
function report(problems, okMessage) {
  if (problems.length) { console.error(problems.map(p => '- ' + p).join('\n')); process.exit(1); }
  console.log(okMessage);
}

const cmd = process.argv[2];
if (cmd === '--comprobar' || cmd === '--publicable' || cmd === '--distribuible') {
  const m = loadManifest();
  report(check({ publishable: cmd === '--publicable', distributable: cmd === '--distribuible' }),
    ({ '--publicable': 'Publicable: ', '--distribuible': 'Distribuible (comprueba también --comprobar-api): ' }[cmd] || 'Coherente: ') + m.documentos.map(d => `${current(d).version} ${current(d).estado}`).join(' · '));
} else if (cmd === '--huella') {
  const m = loadManifest(); const doc = findDoc(m, process.argv[3]); const v = current(doc);
  if (v.estado !== 'BORRADOR') fail(`${v.version} está APROBADO y no se puede volver a firmar. Para cambiar el texto: --nueva-version ${doc.tipo}`);
  setMeta(doc, v); sign(doc, v); saveManifest(m);
  console.log(`${v.version} (BORRADOR) firmado de nuevo.`);
} else if (cmd === '--verificar') {
  const m = loadManifest(); const doc = findDoc(m, process.argv[3]); const v = current(doc); const id = process.argv[4];
  const ref = (arg('--referencia') || '').trim(); const clase = arg('--clase');
  const list = (v.antesDeDistribuir || []).some(p => p.id === id) ? v.antesDeDistribuir : v.pendientes;
  if (list === v.pendientes && v.estado !== 'BORRADOR') fail(`${v.version} ya está APROBADO.`);
  const i = (list || []).findIndex(p => p.id === id);
  if (i < 0) fail(`${v.version} no tiene la verificación pendiente «${id}».`);
  const p = list[i];
  if (!p.exige.includes(clase)) fail(`${id} solo se cierra con ${p.exige.join(' o ')} (--clase ${clase || 'ausente'}).`);
  if (!ref) fail('Falta --referencia: la evidencia real de la verificación.');
  v.resueltos.push({ id: p.id, descripcion: p.descripcion, clase, referencia: ref });
  list.splice(i, 1);
  saveManifest(m);
  console.log(`${v.version}: ${id} verificado. Quedan ${list.length}${list === v.pendientes ? '' : ' antes de distribuir'}.`);
} else if (cmd === '--registrar') {
  const m = loadManifest(); const doc = findDoc(m, process.argv[3]); const v = current(doc); const id = process.argv[4];
  const desc = (arg('--descripcion') || '').trim(); const ref = (arg('--referencia') || '').trim(); const clase = arg('--clase');
  if (v.estado !== 'BORRADOR') fail(`${v.version} ya está APROBADO: registra el hecho en una versión nueva.`);
  if (!CLASES.includes(clase)) fail(`Falta --clase: ${CLASES.join(', ')}.`);
  if (!id || id.startsWith('--')) fail('Falta el identificador del hecho.');
  if ([...v.pendientes, ...(v.antesDeDistribuir || [])].some(p => p.id === id)) fail(`${id} es una verificación pendiente: ciérrala con --verificar.`);
  if (v.resueltos.some(p => p.id === id)) fail(`${v.version} ya tiene registrado ${id}.`);
  if (!desc || !ref) fail('Faltan --descripcion (qué se verificó) y --referencia (quién y cuándo lo verificó).');
  v.resueltos.push({ id, descripcion: desc, clase, referencia: ref });
  saveManifest(m);
  console.log(`${v.version}: ${id} registrado.`);
} else if (cmd === '--nueva-version') {
  const m = loadManifest(); const doc = findDoc(m, process.argv[3]); const v = current(doc);
  const cambio = arg('--cambio');
  if (doc.tipo === 'STUDY_PARTICIPATION' && !CAMBIOS.includes(cambio)) fail('Falta --cambio EDITORIAL o SUSTANCIAL: un cambio sustancial del consentimiento exige volver a aceptarlo (D6).');
  if (doc.tipo !== 'STUDY_PARTICIPATION' && cambio) fail('--cambio solo se aplica al consentimiento: una versión nueva de términos o privacidad siempre se vuelve a aceptar.');
  if (v.estado !== 'APROBADO') fail(`${v.version} todavía es un BORRADOR: edítalo y usa --huella ${doc.tipo}.`);
  const next = { version: `${PREFIX[doc.tipo]}-${Number(v.version.split('-')[1]) + 1}`, estado: 'BORRADOR', vigenteDesde: null, referenciaAprobacion: null, pendientes: [{ ...REVISION }], resueltos: [], huella: {} };
  // Lo que falta antes de distribuir sigue faltando con el texto nuevo: no se pierde al abrir otra versión.
  if ((v.antesDeDistribuir || []).length) next.antesDeDistribuir = JSON.parse(JSON.stringify(v.antesDeDistribuir));
  if (cambio) { next.cambio = cambio; if (cambio === 'SUSTANCIAL') next.pendientes.push({ ...D6_ACTIVACION }); }
  doc.versiones.push(next); setMeta(doc, next); sign(doc, next); saveManifest(m);
  console.log(`Nuevo borrador ${next.version}. La copia fija de ${v.version} no cambia.`);
} else if (cmd === '--aprobar') {
  const m = loadManifest(); const doc = findDoc(m, process.argv[3]); const v = current(doc);
  const ref = (arg('--referencia') || '').trim(); const from = arg('--vigente') || '';
  if (v.estado !== 'BORRADOR') fail(`${v.version} ya está APROBADO.`);
  if (!ref) fail('Falta --referencia: la referencia real de la aprobación (acta, resolución o correo).');
  if (REFERENCIA_NO_REAL.test(ref)) fail(`--referencia «${ref}» parece de plantilla o de pruebas (<, >, staging, placeholder, tbd, test, demo…): el Backend de producción no arrancaría con ella.`);
  if (!validDate(from)) fail(`--vigente debe ser una fecha AAAA-MM-DD que exista («${from}» no lo es).`);
  const prev = doc.versiones.filter(x => x.estado === 'APROBADO').map(x => x.vigenteDesde).sort().pop();
  if (prev && from <= prev) fail(`--vigente debe ser posterior a ${prev}, la vigencia de la versión aprobada anterior: el Backend elige la vigente por fecha.`);
  if (v.pendientes.length) fail(`${v.version} tiene verificaciones pendientes: ${v.pendientes.map(p => p.id).join(', ')}. Resuélvelas con --verificar.`);
  const before = check().filter(p => p.includes(doc.es) || p.includes(doc.en) || p.startsWith(v.version));
  if (before.length) fail('Antes de aprobar, corrige:\n' + before.map(p => '- ' + p).join('\n'));
  for (const lang of ['es', 'en']) if (/data-pendiente=/.test(read(doc[lang]))) fail(`${doc[lang]} tiene marcas de decisión pendiente: resuélvelas, firma con --huella y vuelve a aprobar.`);
  for (const lang of ['es', 'en']) if (fs.existsSync(path.join(ROOT, copyName(doc[lang], v.version)))) fail(`${copyName(doc[lang], v.version)} ya existe: una copia fija no se sobrescribe.`);
  Object.assign(v, { estado: 'APROBADO', vigenteDesde: from, referenciaAprobacion: ref });
  setMeta(doc, v); sign(doc, v);
  v.huellaCopia = {};
  for (const lang of ['es', 'en']) {
    const copy = copyName(doc[lang], v.version);
    const html = read(doc[lang])
      .replace(`<link rel="canonical" href="${ORIGIN}/${doc[lang]}">`, `<link rel="canonical" href="${ORIGIN}/${copy}">`)
      .replace('<meta name="viewport"', '<meta name="robots" content="noindex">\n<meta name="viewport"');
    write(copy, html);
    v.huellaCopia[lang] = sha256(fs.readFileSync(path.join(ROOT, copy)));
  }
  saveManifest(m);
  console.log(`${v.version} APROBADO (vigente desde ${from}). Copias fijas: ${copyName(doc.es, v.version)} y ${copyName(doc.en, v.version)}.`);
  if ((v.antesDeDistribuir || []).length) console.log(`Antes de distribuir la app a participantes faltan: ${v.antesDeDistribuir.map(p => p.id).join(', ')} (--distribuible).`);
} else if (cmd === '--retirar') {
  const m = loadManifest(); const doc = findDoc(m, process.argv[3]); const id = process.argv[4];
  const v = doc.versiones.find(x => x.version === id);
  const clase = arg('--clase'); const ref = (arg('--referencia') || '').trim(); const dir = arg('--guardar');
  if (!v) fail(`${doc.tipo}: no existe la versión ${id}.`);
  if (v.estado !== 'APROBADO') fail(`${id} no está APROBADO: un borrador no se retira, se edita.`);
  if (v.retirada) fail(`${id} ya está retirada.`);
  if (!doc.versiones.slice(doc.versiones.indexOf(v) + 1).some(x => x.estado === 'APROBADO' && !x.retirada)) fail(`${id} no tiene una versión posterior aprobada: retirarla dejaría al Backend sin ${doc.tipo}.`);
  if (!['CONFIRMACION_PROPIETARIO', 'EVIDENCIA_TECNICA', 'APROBACION_FORMAL'].includes(clase)) fail('--clase debe ser CONFIRMACION_PROPIETARIO, EVIDENCIA_TECNICA o APROBACION_FORMAL: quién afirma que ninguna cuenta aceptó esta versión.');
  if (!ref) fail('Falta --referencia: dónde consta que ninguna cuenta aceptó esta versión y que se retira.');
  if (!dir) fail('Falta --guardar DIR: carpeta privada, fuera del repositorio, donde se conservan las copias fijas retiradas.');
  const out = path.resolve(dir);
  if (out === ROOT || out.startsWith(ROOT + path.sep)) fail('--guardar debe estar fuera del repositorio: las copias retiradas no se publican.');
  for (const lang of ['es', 'en']) {
    const copy = copyName(doc[lang], v.version); const src = path.join(ROOT, copy);
    if (!fs.existsSync(src)) fail(`${copy}: no existe; no se puede conservar la copia retirada.`);
    if (sha256(fs.readFileSync(src)) !== (v.huellaCopia || {})[lang]) fail(`${copy}: no es la copia aprobada; recupérala antes de retirarla.`);
  }
  for (const lang of ['es', 'en']) {
    const copy = copyName(doc[lang], v.version); const src = path.join(ROOT, copy); const dest = path.join(out, copy);
    fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(src, dest); fs.unlinkSync(src);
  }
  v.retirada = { fecha: new Date().toISOString().slice(0, 10), clase, referencia: ref };
  saveManifest(m);
  console.log(`${id} retirada: copias fijas guardadas en ${out}. El Backend (--backend) y el sitio ya no deben publicarla.`);
} else if (cmd === '--backend') {
  const problems = check();
  if (problems.length) fail('El control de versiones no es coherente:\n' + problems.map(p => '- ' + p).join('\n'));
  const m = loadManifest(); const lines = []; let i = 0; const railway = process.argv.includes('--railway');
  for (const doc of m.documentos) {
    // Todas las aprobadas, de la más antigua a la más reciente: el Backend calcula la vigente por fecha y necesita las
    // anteriores para el historial de aceptaciones y para saber qué versión marcada falta por aceptar (D6).
    // Las retiradas no se envían: ninguna cuenta las aceptó y su copia ya no está publicada.
    const approved = vigentes(doc);
    if (!approved.length) { console.error(`${doc.tipo}: sin versión aprobada; no se publica en el Backend.`); continue; }
    for (const v of approved) {
      const n = i++;
      const fields = [['type', doc.tipo], ['version', v.version], ['title', doc.titulo], ['url', `${ORIGIN}/${copyName(doc.es, v.version)}`],
        ['status', 'PUBLISHED'], ['effective-from', v.vigenteDesde], ['approval-reference', v.referenciaAprobacion]];
      if (v.cambio === 'SUSTANCIAL') fields.push(['reconsent-required', 'true']);
      // --railway: variables de entorno de Railway con la forma que Spring Boot enlaza con la lista
      // (fitsense.legal-documents.items[0].effective-from -> FITSENSE_LEGALDOCUMENTS_ITEMS_0_EFFECTIVEFROM).
      for (const [k, val] of fields) lines.push(railway
        ? `FITSENSE_LEGALDOCUMENTS_ITEMS_${n}_${k.replace(/-/g, '').toUpperCase()}=${val}`
        : `fitsense.legal-documents.items[${n}].${k}=${val}`);
    }
  }
  console.log(lines.join('\n'));
} else if (cmd === '--comprobar-api') {
  // Solo lectura: GET público, sin autenticación ni datos de nadie.
  const api = (process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : API).replace(/\/$/, '');
  // --sitio: de dónde descargar las copias para compararlas (por omisión, la URL publicada; una réplica local en las
  // pruebas). La URL que publica el Backend tiene que ser siempre la de koralabs.fit.
  const site = (arg('--sitio') || ORIGIN).replace(/\/$/, '');
  const m = loadManifest(); const problems = []; let data;
  try {
    const out = execFileSync('curl', ['-sS', '--max-time', '30', '--noproxy', '127.0.0.1,localhost', '-H', 'Accept: application/json', `${api}/api/v1/legal-documents`], { maxBuffer: 1 << 24 });
    data = JSON.parse(out.toString());
  } catch (e) { fail(`${api}/api/v1/legal-documents: no se pudo leer (${String(e.message).split('\n')[0]})`); }
  const docs = Array.isArray(data && data.documents) ? data.documents : fail('Respuesta sin «documents».');
  for (const d of docs) {
    const doc = m.documentos.find(x => x.tipo === d.type);
    const v = doc && doc.versiones.find(x => x.version === d.version);
    const where = `${d.type} ${d.version}`;
    if (!doc) { problems.push(`${where}: tipo desconocido`); continue; }
    if (!v) { problems.push(`${where}: versión que no está en el manifiesto (¿staging o prueba?)`); continue; }
    if (v.estado !== 'APROBADO') { problems.push(`${where}: el Backend publica un BORRADOR`); continue; }
    if (v.retirada) { problems.push(`${where}: el Backend publica una versión retirada; actualiza las variables de Railway`); continue; }
    const url = `${ORIGIN}/${copyName(doc.es, v.version)}`;
    if (d.url !== url) problems.push(`${where}: URL «${d.url}»; debe ser la copia fija ${url}`);
    if (d.effectiveFrom !== v.vigenteDesde) problems.push(`${where}: vigente desde ${d.effectiveFrom} en el Backend y ${v.vigenteDesde} en el manifiesto`);
    if (d.status !== 'PUBLISHED') problems.push(`${where}: estado ${d.status}`);
    try {
      const copy = `${site}/${copyName(doc.es, v.version)}`;
      const body = execFileSync('curl', ['-sS', '--fail', '--max-time', '20', '--noproxy', '127.0.0.1,localhost', copy], { maxBuffer: 1 << 24 });
      if (sha256(body) !== (v.huellaCopia || {}).es) problems.push(`${where}: ${copy} no sirve la copia aprobada`);
    } catch (e) { problems.push(`${where}: la copia fija no responde (${String(e.message).split('\n')[0]})`); }
  }
  const missing = m.documentos.filter(doc => !docs.some(d => d.type === doc.tipo) && doc.versiones.some(x => x.estado === 'APROBADO'));
  for (const doc of missing) console.log(`Aviso: ${doc.tipo} tiene una versión aprobada que el Backend todavía no publica.`);
  report(problems, docs.length ? `${api}: ${docs.length} documentos publicados, todos aprobados, con su copia fija intacta.`
    : `${api}: el Backend no publica todavía ningún documento legal (lista vacía).`);
} else if (cmd === '--comprobar-destino') {
  // Antes de revertir Vercel a un despliegue anterior, o de trasladar a otro clon: ese contenido debe incluir todas
  // las copias fijas que el Backend ya puede haber publicado y que los usuarios pueden haber aceptado.
  const dir = process.argv[3] && path.resolve(process.argv[3]);
  if (!dir || !fs.existsSync(dir)) fail('Indica el directorio que se quiere comprobar.');
  const copies = approvedCopies(); const problems = [];
  for (const c of copies) {
    const p = path.join(dir, c.file);
    if (!fs.existsSync(p)) problems.push(`${c.file}: no existe en el destino; quedaría inaccesible la versión ${c.v.version}`);
    else if (sha256(fs.readFileSync(p)) !== c.sha) problems.push(`${c.file}: en el destino no es la copia aprobada`);
  }
  report(problems, `Destino seguro: contiene las ${copies.length} copias fijas aprobadas, intactas.`);
} else if (cmd === '--comprobar-publicado') {
  const site = (process.argv[3] || ORIGIN).replace(/\/$/, '');
  const copies = approvedCopies(); const problems = [];
  for (const c of copies) {
    try {
      const out = execFileSync('curl', ['-sS', '--max-time', '20', '--noproxy', '127.0.0.1,localhost', '-o', '-', '-w', '\n%{http_code}', `${site}/${c.file}`], { maxBuffer: 1 << 24 });
      const status = out.slice(out.lastIndexOf('\n') + 1).toString();
      const data = out.slice(0, out.lastIndexOf('\n'));
      if (status !== '200') problems.push(`${site}/${c.file}: HTTP ${status}`);
      else if (sha256(data) !== c.sha) problems.push(`${site}/${c.file}: el contenido publicado no es la copia aprobada`);
    } catch (e) { problems.push(`${site}/${c.file}: ${String(e.message).split('\n')[0]}`); }
  }
  const retired = approvedCopies(undefined, { retired: true });
  for (const c of retired) {
    try {
      const status = execFileSync('curl', ['-sS', '--max-time', '20', '--noproxy', '127.0.0.1,localhost', '-o', '/dev/null', '-w', '%{http_code}', `${site}/${c.file}`]).toString();
      if (status === '200') problems.push(`${site}/${c.file}: sigue publicada una copia retirada (${c.v.version})`);
    } catch (e) { problems.push(`${site}/${c.file}: ${String(e.message).split('\n')[0]}`); }
  }
  report(problems, `${site} sirve las ${copies.length} copias fijas aprobadas, intactas${retired.length ? `, y no sirve las ${retired.length} retiradas` : ''}.`);
} else {
  console.error('Uso: --comprobar | --publicable | --distribuible | --huella TIPO | --verificar TIPO ID --clase CLASE --referencia "…" | --registrar TIPO ID --clase CLASE --descripcion "…" --referencia "…" | --nueva-version TIPO [--cambio EDITORIAL|SUSTANCIAL] | --aprobar TIPO --referencia "…" --vigente AAAA-MM-DD | --retirar TIPO VERSION --clase CLASE --referencia "…" --guardar DIR | --backend [--railway] | --comprobar-api [API] | --comprobar-destino DIR | --comprobar-publicado [SITIO]');
  process.exit(2);
}
