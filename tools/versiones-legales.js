#!/usr/bin/env node
'use strict';

// Control de versiones de los documentos legales (términos, privacidad, consentimiento).
//
// Cada versión tiene un identificador (T-1, P-1, C-1…), un estado (BORRADOR o APROBADO) y la huella SHA-256 del
// contenido de <main> en español y en inglés, sin la línea de versión. Si un texto cambia sin pasar por esta
// herramienta, la huella deja de coincidir y las pruebas fallan. Una versión APROBADA no se puede volver a firmar:
// cualquier cambio exige una versión nueva, y su copia fija (por ejemplo, terminos-T-1.html) no puede cambiar nunca.
//
// Uso, desde la raíz del repositorio:
//   node tools/versiones-legales.js --comprobar              coherencia de páginas, huellas y copias fijas
//   node tools/versiones-legales.js --publicable             además exige todo APROBADO y sin marcas data-pendiente
//   node tools/versiones-legales.js --huella TIPO            vuelve a firmar un BORRADOR tras editar su texto
//   node tools/versiones-legales.js --nueva-version TIPO     abre un BORRADOR nuevo a partir de una versión APROBADA
//   node tools/versiones-legales.js --aprobar TIPO --referencia "…" --vigente AAAA-MM-DD
//                                                            registra la aprobación real y crea las copias fijas
//   node tools/versiones-legales.js --backend                propiedades del Backend para las versiones aprobadas
// TIPO: TERMS_OF_SERVICE, PRIVACY_POLICY o STUDY_PARTICIPATION (los códigos del Backend).
// --aprobar solo debe ejecutarlo quien tenga la referencia de una aprobación que exista de verdad.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.env.KORA_RAIZ || path.join(__dirname, '..'));
const MANIFEST = path.join(ROOT, 'tools', 'versiones-legales.json');
const ORIGIN = 'https://koralabs.fit';
const PREFIX = { TERMS_OF_SERVICE: 'T', PRIVACY_POLICY: 'P', STUDY_PARTICIPATION: 'C' };
const META = /<p class="legal__meta"[^>]*>[^<]*<\/p>/;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const write = (f, s) => fs.writeFileSync(path.join(ROOT, f), s);
const loadManifest = () => JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const saveManifest = m => fs.writeFileSync(MANIFEST, JSON.stringify(m, null, 2) + '\n');
const current = doc => doc.versiones[doc.versiones.length - 1];
const copyName = (file, version) => file.replace(/\.html$/, `-${version}.html`);

// Contenido de <main> sin la línea de versión y con los espacios normalizados: lo que firma la huella.
function body(html) {
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  if (!main) throw new Error('la página no tiene <main>');
  return main.replace(META, '').replace(/\s+/g, ' ').trim();
}
const fingerprint = html => crypto.createHash('sha256').update(body(html)).digest('hex');

function metaLine(lang, v) {
  if (v.estado === 'BORRADOR') return lang === 'es'
    ? `<p class="legal__meta" data-version="${v.version}">Versión ${v.version} · Borrador pendiente de aprobación, sin fecha de vigencia</p>`
    : `<p class="legal__meta" data-version="${v.version}">Version ${v.version} · Draft pending approval, no effective date</p>`;
  const [y, m, d] = v.vigenteDesde.split('-').map(Number);
  return lang === 'es'
    ? `<p class="legal__meta" data-version="${v.version}">Versión ${v.version} · Vigente desde el ${d} de ${MESES[m - 1]} de ${y}</p>`
    : `<p class="legal__meta" data-version="${v.version}">Version ${v.version} · Effective from ${MONTHS[m - 1]} ${d}, ${y}</p>`;
}

function check({ publishable = false } = {}) {
  const m = loadManifest();
  const problems = [];
  const seen = new Set();
  for (const doc of m.documentos) {
    const prefix = PREFIX[doc.tipo];
    if (!prefix) { problems.push(`${doc.tipo}: tipo desconocido para el Backend`); continue; }
    doc.versiones.forEach((v, i) => {
      if (!new RegExp(`^${prefix}-\\d+$`).test(v.version)) problems.push(`${doc.tipo}: versión «${v.version}» con formato no válido (se espera ${prefix}-n, sin STG, QA ni otros entornos)`);
      if (seen.has(v.version)) problems.push(`${v.version}: versión repetida`);
      seen.add(v.version);
      if (!['BORRADOR', 'APROBADO'].includes(v.estado)) problems.push(`${v.version}: estado «${v.estado}» no válido`);
      if (v.estado === 'BORRADOR' && i !== doc.versiones.length - 1) problems.push(`${v.version}: solo la versión actual puede ser un borrador`);
      if (v.estado === 'APROBADO') {
        if (!v.referenciaAprobacion || !/^\d{4}-\d{2}-\d{2}$/.test(v.vigenteDesde || '')) problems.push(`${v.version}: APROBADO sin referencia de aprobación o sin fecha de vigencia`);
        for (const lang of ['es', 'en']) {
          const copy = copyName(doc[lang], v.version);
          if (!fs.existsSync(path.join(ROOT, copy))) { problems.push(`${copy}: falta la copia fija de la versión aprobada`); continue; }
          if (fingerprint(read(copy)) !== v.huella[lang]) problems.push(`${copy}: la copia fija de una versión aprobada cambió`);
        }
      }
    });
    const v = current(doc);
    for (const lang of ['es', 'en']) {
      const html = read(doc[lang]);
      const line = (html.match(META) || [''])[0];
      if (line !== metaLine(lang, v)) problems.push(`${doc[lang]}: la línea de versión no corresponde a ${v.version} (${v.estado})`);
      if (fingerprint(html) !== v.huella[lang]) problems.push(`${doc[lang]}: el texto cambió sin actualizar la versión ${v.version} (${v.estado === 'APROBADO' ? 'abre una versión nueva con --nueva-version' : 'vuelve a firmarla con --huella'})`);
      if (publishable) {
        if (v.estado !== 'APROBADO') problems.push(`${doc[lang]}: ${v.version} sigue en BORRADOR`);
        const pending = (html.match(/data-pendiente="[^"]+"/g) || []).length;
        if (pending) problems.push(`${doc[lang]}: ${pending} marcas de decisión pendiente (data-pendiente)`);
      }
    }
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

const cmd = process.argv[2];
if (cmd === '--comprobar' || cmd === '--publicable') {
  const problems = check({ publishable: cmd === '--publicable' });
  if (problems.length) { console.error(problems.map(p => '- ' + p).join('\n')); process.exit(1); }
  const m = loadManifest();
  console.log((cmd === '--publicable' ? 'Publicable: ' : 'Coherente: ') + m.documentos.map(d => `${current(d).version} ${current(d).estado}`).join(' · '));
} else if (cmd === '--huella') {
  const m = loadManifest(); const doc = findDoc(m, process.argv[3]); const v = current(doc);
  if (v.estado !== 'BORRADOR') fail(`${v.version} está APROBADO y no se puede volver a firmar. Para cambiar el texto: --nueva-version ${doc.tipo}`);
  setMeta(doc, v); sign(doc, v); saveManifest(m);
  console.log(`${v.version} (BORRADOR) firmado de nuevo.`);
} else if (cmd === '--nueva-version') {
  const m = loadManifest(); const doc = findDoc(m, process.argv[3]); const v = current(doc);
  if (v.estado !== 'APROBADO') fail(`${v.version} todavía es un BORRADOR: edítalo y usa --huella ${doc.tipo}.`);
  const next = { version: `${PREFIX[doc.tipo]}-${Number(v.version.split('-')[1]) + 1}`, estado: 'BORRADOR', vigenteDesde: null, referenciaAprobacion: null, huella: {} };
  doc.versiones.push(next); setMeta(doc, next); sign(doc, next); saveManifest(m);
  console.log(`Nuevo borrador ${next.version}. La copia fija de ${v.version} no cambia.`);
} else if (cmd === '--aprobar') {
  const m = loadManifest(); const doc = findDoc(m, process.argv[3]); const v = current(doc);
  const ref = (arg('--referencia') || '').trim(); const from = arg('--vigente') || '';
  if (v.estado !== 'BORRADOR') fail(`${v.version} ya está APROBADO.`);
  if (!ref) fail('Falta --referencia: la referencia real de la aprobación (acta, resolución o correo).');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || isNaN(Date.parse(from))) fail('Falta --vigente AAAA-MM-DD.');
  const before = check().filter(p => p.includes(doc.es) || p.includes(doc.en) || p.startsWith(v.version));
  if (before.length) fail('Antes de aprobar, corrige:\n' + before.map(p => '- ' + p).join('\n'));
  for (const lang of ['es', 'en']) if (/data-pendiente=/.test(read(doc[lang]))) fail(`${doc[lang]} tiene marcas de decisión pendiente: resuélvelas, firma con --huella y vuelve a aprobar.`);
  Object.assign(v, { estado: 'APROBADO', vigenteDesde: from, referenciaAprobacion: ref });
  setMeta(doc, v); sign(doc, v);
  for (const lang of ['es', 'en']) {
    const copy = copyName(doc[lang], v.version);
    if (fs.existsSync(path.join(ROOT, copy))) fail(`${copy} ya existe: una copia fija no se sobrescribe.`);
    const html = read(doc[lang])
      .replace(`<link rel="canonical" href="${ORIGIN}/${doc[lang]}">`, `<link rel="canonical" href="${ORIGIN}/${copy}">`)
      .replace('<meta name="viewport"', '<meta name="robots" content="noindex">\n<meta name="viewport"');
    write(copy, html);
  }
  saveManifest(m);
  console.log(`${v.version} APROBADO (vigente desde ${from}). Copias fijas: ${copyName(doc.es, v.version)} y ${copyName(doc.en, v.version)}.`);
} else if (cmd === '--backend') {
  const problems = check();
  if (problems.length) fail('El control de versiones no es coherente:\n' + problems.map(p => '- ' + p).join('\n'));
  const m = loadManifest(); const lines = []; let i = 0;
  for (const doc of m.documentos) {
    const v = [...doc.versiones].reverse().find(x => x.estado === 'APROBADO');
    if (!v) { console.error(`${doc.tipo}: sin versión aprobada; no se publica en el Backend.`); continue; }
    const p = `fitsense.legal-documents.items[${i++}]`;
    lines.push(`${p}.type=${doc.tipo}`, `${p}.version=${v.version}`, `${p}.title=${doc.titulo}`, `${p}.url=${ORIGIN}/${copyName(doc.es, v.version)}`,
      `${p}.status=PUBLISHED`, `${p}.effective-from=${v.vigenteDesde}`, `${p}.approval-reference=${v.referenciaAprobacion}`);
  }
  console.log(lines.join('\n'));
} else {
  console.error('Uso: --comprobar | --publicable | --huella TIPO | --nueva-version TIPO | --aprobar TIPO --referencia "…" --vigente AAAA-MM-DD | --backend');
  process.exit(2);
}
