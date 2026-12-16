# Kora — landing page

Landing de Kora, la app de entrenamiento que adapta el plan a tu semana. Incluye una demo interactiva de la semana que se puede probar antes de descargar.

```
index.html      página en español: estructura, contenido, iconos y datos estructurados
en/index.html   la misma página en inglés
privacidad.html, terminos.html, consentimiento.html     documentos legales
eliminar-cuenta.html, en/delete-account.html            eliminación de cuenta (la URL que se declara en Google Play)
en/privacy.html, en/terms.html, en/consent.html         los mismos en inglés
robots.txt, sitemap.xml                                 para buscadores
404.html                                                página de error; sus rutas empiezan por / porque se sirve en cualquier dirección
styles.css      sistema visual: variables, componentes y responsive
script.js       escenas de scroll, demo de la semana, tarjetas y menú móvil
analytics.js    medición de visitas con Cloudflare Web Analytics (se activa al poner el token)
lang.js         conserva la posición de lectura al cambiar de idioma
DESIGN.md       sistema de diseño: color, tipografía, componentes, reglas
assets/         fotografías WebP, isotipo, patrón y prompts de generación
fonts/          Archivo variable (SIL OFL 1.1, ver fonts/OFL.txt)
```

Sin build ni dependencias. Para verla en local hace falta un servidor, porque los enlaces entre páginas apuntan a carpetas (`./`, `en/`) y no a `index.html`: `python3 -m http.server 5173 --bind 127.0.0.1`.

Las direcciones públicas son `https://koralabs.fit/` y `https://koralabs.fit/en/`. `vercel.json` redirige `/index.html` y `/en/index.html` a ellas. La portada inglesa se redirige sola a `/en/` si se abre sin la barra final, porque sus enlaces son relativos.

## Secciones

1. **Portada** (`#top`): qué es Kora, botón «Encuentra tu ritmo» y enlace a «Cómo funciona».
2. **Tu semana** (`#tu-semana`): demo interactiva.
3. **Cómo funciona** (`#como-funciona`): tres pasos con fragmentos de la interfaz.
4. **Descubre** (`#descubre`): tres tarjetas fotográficas que se amplían.
5. **Foto a sangre**: «Menos “debería”. Más “lo hice”.»
6. **Preguntas** (`#preguntas`): desplegables nativos.
7. **Cierre** (`#descargar`): tiendas y acceso a la demo.

## Idiomas

La página existe en español (`index.html`) e inglés (`en/index.html`). El selector ES/EN del menú es un enlace normal entre ambas: funciona sin JavaScript y cada idioma tiene su propia URL. Con JavaScript, `lang.js` conserva la posición de lectura: guarda en qué sección o apartado estabas y a qué altura, y la restaura en la página del otro idioma. Las dos páginas se declaran entre sí con `hreflang`.

- **Un cambio de texto se hace en los dos archivos.** `en/index.html` tiene la misma estructura que `index.html`, con el texto traducido y las rutas con `../`.
- Los textos que cambia el script (mensajes de la demo, «días para ti», tiendas) están en `STRINGS`, al inicio de `script.js`, uno por idioma. El script elige según el atributo `lang` de la página.
- Estilos, script, fotos y fuentes son compartidos.
- El dominio es `https://koralabs.fit`: las URL canónicas, los `hreflang`, la imagen para redes (`assets/og.jpg`, 1200 × 630) y `sitemap.xml` ya lo usan. Si se añade una página, hay que añadirla también al sitemap.

## Documentos legales y contacto

El pie de todas las páginas enlaza la Política de privacidad, los Términos y condiciones, el Consentimiento informado del estudio y el correo `support@koralabs.fit`.

- Los tres documentos existen en español e inglés. La versión en español prevalece; la inglesa lo indica al inicio.
- Son páginas estáticas sin JavaScript que comparten `styles.css` (clases `.legal`).
- Al cambiar un texto, actualiza la fecha de «Última actualización» y la versión en el otro idioma.
- **Deben reflejar lo que la app hace de verdad.** Si cambian los datos que se recogen, los proveedores o la forma de eliminar la cuenta, hay que actualizarlos. Conviene que un abogado los revise antes de darlos por definitivos.

## Comportamiento

- **Demo de la semana.** El contador refleja exactamente los días marcados, de 0 a 7; sin selección muestra 0. «Voy con todo», «Tengo poco tiempo» y «Quiero volver» cargan semanas de 4, 2 y 0 días. La selección solo cambia por acciones de la persona.
- **Tarjetas fotográficas.** Se amplían con clic, Enter, Espacio y flechas. Su enlace lleva a la demo con la semana relacionada.
- **Escenas de scroll.** En pantallas de más de 800px, la foto de portada crece hasta ocupar la pantalla y la foto del paseo se asienta. El scroll es nativo; cada escena lee una variable `--p` (0 → 1). En móvil, con movimiento reducido o sin JavaScript son estáticas.
- **Menú móvil.** Diálogo nativo a pantalla completa: retiene el foco y cierra con Escape.
- **Menú de escritorio.** Marca la sección visible con `aria-current="location"`.

## Pendiente antes de publicar

- **Enlaces de App Store y Google Play.** Se ponen en `STORE_LINKS`, al inicio de `script.js`. Mientras estén vacíos, las tiendas muestran «Próximamente» y no son clicables, y los botones llevan a la demo. Con enlaces, las tiendas pasan a «Descargar gratis» y el botón del menú a «Descargar».
- **Versiones de los documentos legales.** Términos (`T-n`), privacidad (`P-n`) y consentimiento (`C-n`) muestran su versión al inicio, con el mismo identificador que publica el Backend en `GET /api/v1/legal-documents`. `tools/versiones-legales.json` guarda el estado de cada versión (`BORRADOR` o `APROBADO`), la fecha de vigencia, la referencia de aprobación y la huella SHA-256 del texto en español e inglés. Con `tools/versiones-legales.js`:
  - `--comprobar` detecta cualquier cambio de texto que no haya pasado por la herramienta;
  - `--huella TIPO` vuelve a firmar un borrador después de editarlo;
  - `--aprobar TIPO --referencia "…" --vigente AAAA-MM-DD` registra una aprobación real y crea la copia fija `terminos-T-1.html`, que no puede cambiar nunca;
  - `--nueva-version TIPO` abre el borrador siguiente;
  - `--backend` imprime las propiedades `fitsense.legal-documents.items[…]` solo de las versiones aprobadas, con la URL fija;
  - `--publicable` exige todo aprobado y sin marcas `data-pendiente`, que señalan en los borradores las decisiones legales o éticas abiertas (D1–D7).
  Pruebas: `node tests/versiones-legales.test.js`. Nunca uses versiones de `STG` o `QA` aquí.
- **Traslado a Vercel.** El sitio se publica desde `FitSense-2-0/landingpage` `main`. `node tools/traslado-vercel.js <clon>` copia esta rama a un clon limpio de ese repositorio, sin hacer commit ni push, y solo si `--publicable` pasa. `--simular` hace una copia de verificación que no debe publicarse. Conserva su README, su `.gitignore`, sus archivos propios y su `en/index.html` sin el script de redirección.
- **Eliminación de cuenta web.** `deletion.js` conecta `eliminar-cuenta.html` con la API del Backend (`/account-deletion/requests`, `/confirm`, `/requests/{reference}`). Mientras `API_BASE`, al inicio del archivo, esté vacío, la página solo muestra la vía de soporte por correo y no promete un borrado automático. Para configurarlo usa `node tools/configurar-api-eliminacion.js https://<host-de-la-api>`: escribe `API_BASE` y añade ese origen, y solo ese, a `connect-src` en la CSP de `vercel.json` (`--comprobar` verifica que coinciden; `--quitar` vuelve a la vía de soporte). Pruebas: `node tests/eliminar-cuenta.test.js` usa un simulador del contrato; `tests/integracion-real.test.js` es la prueba real contra un Backend aislado (PostgreSQL desechable y Mailpit; instrucciones en su cabecera). Contrato de referencia: Fitsense-Real/Backend `generation` `bea8de8`. Plantilla del enlace en el Backend: `FITSENSE_ACCOUNT_DELETION_WEB_LINK_TEMPLATE=https://koralabs.fit/eliminar-cuenta.html#token={token}`; CORS: `FITSENSE_CORS_ORIGINS=https://koralabs.fit,https://www.koralabs.fit`. Comprobación no destructiva de la API pública (CORS de los dos dominios, orígenes no autorizados, endpoints con datos inventados y navegador con la CSP de producción): `node tests/api-publica.test.js`. Rutas públicas que usan Mobile, Google Play y el correo del Backend (archivos, sitemap, canonical, estructura que lee la app, coherencia entre idiomas y ausencia de direcciones locales): `node tests/rutas-publicas.test.js`; con `--publicado` compara además cada ruta con el sitio publicado (solo GET), útil tras un despliegue. `tests/` y `tools/` no se despliegan (`.vercelignore`). La ruta de la app ya está actualizada con `tools/ruta-app-pr43.patch` (Mobile #43 fusionada en `generation`, verificada en `1a5d850`): Perfil → Cuenta → Participación y privacidad → «Eliminar mi cuenta y mis datos personales».
- **API pública configurada.** `API_BASE` apunta a `https://api.koralabs.fit/api/v1` y `connect-src` permite solo ese origen. Antes de publicar, el Backend debe responder a `koralabs.fit` y `www.koralabs.fit` con `Access-Control-Allow-Origin` (`FITSENSE_CORS_ORIGINS`); sin eso, el navegador bloquea las peticiones y la página muestra el error de conexión.
- **Analítica.** Pega el token de Cloudflare Web Analytics en `CLOUDFLARE_TOKEN`, al inicio de `analytics.js`. Mientras esté vacío no se carga nada ni se mide nada. Todas las páginas cargan ese archivo, así que basta con cambiarlo ahí. Si se cambia de herramienta, hay que actualizar la sección «Este sitio web» de la política de privacidad en los dos idiomas.
- **Preguntas.** Si cambian, actualiza también el JSON-LD al final de cada página.

## Accesibilidad y calidad

- Enlace para saltar al contenido, foco visible en todo control, objetivos táctiles de 44px o más.
- Las casillas de día son `role="checkbox"` con `aria-checked`; el resultado se anuncia con `aria-live`.
- Iconos decorativos con `aria-hidden`; fotos con texto alternativo, dimensiones explícitas y carga diferida (la de portada, con prioridad).
- `prefers-reduced-motion` desactiva escenas y animaciones sin ocultar contenido.

Comprobado en navegador a 320, 360, 390, 768, 1024, 1280, 1440 y 1920px: sin desplazamiento horizontal ni errores de consola; contador de 0 a 7, opciones, tarjetas por clic y teclado, menú móvil, movimiento reducido y página sin JavaScript.
