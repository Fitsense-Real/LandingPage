# Kora — sistema de diseño

Fuente de verdad visual de la landing. Los valores viven como variables en `styles.css`; si cambias uno aquí, cámbialo allí.

## 1. Tema y atmósfera

Kora es una app de entrenamiento sin culpa: calmada, cercana, nunca agresiva. La página es clara (marfil), con un verde bosque profundo como tinta y un lima reservado para lo que está *activo o hecho*. La fotografía muestra a personas reales y distintas moviéndose a su manera, no cuerpos de anuncio. Nada parpadea ni gira: el movimiento existe para responder a quien usa la página.

## 2. Color

| Rol | Variable | Valor | Uso |
|---|---|---|---|
| Tinta | `--ink` | `#0F2E25` | Texto, botones principales, fondos oscuros |
| Tinta elevada | `--ink-raised` | `#1A3F32` | Casillas sobre fondo oscuro |
| Marfil | `--cream` | `#F7F8F3` | Fondo principal |
| Papel | `--paper` | `#EDF0E5` | Fondo alterno (Descubre) |
| Lima | `--lime` | `#D9FF59` | Estado activo o hecho, icono del botón, cifras sobre oscuro |
| Lima suave | `--lime-soft` | `#EAF2D6` | Cierre, sección activa del menú |
| Salvia | `--sage` | `#5C7D5A` | Segunda línea de los titulares sobre claro |
| Texto suave | `--text-soft` | `#47604F` | Párrafos sobre claro (6:1 sobre marfil) |
| Sobre oscuro | `--on-ink` / `--on-ink-soft` / `--on-ink-accent` | `#F7F8F3` / `#B5C7B5` / `#A3BF9F` | Texto, párrafos y segunda línea sobre tinta |

Reglas: el lima nunca es color de texto sobre claro ni fondo de sección. El texto secundario se tiñe del verde de la marca, nunca gris neutro. Sin degradados decorativos; el único degradado es el velo que hace legible el texto sobre una foto.

## 3. Tipografía

Archivo variable, alojada en `fonts/` (pesos 400–700).

| Nivel | Tamaño | Interlínea | Tracking | Peso |
|---|---|---|---|---|
| Display (`h1`, cierre) | `clamp(3.25rem, 7.4vw, 6rem)` | 0.98 | −0.04em | 600 |
| Titular (`h2`) | `clamp(2.375rem, 4.8vw, 4rem)` | 1.04 | −0.035em | 600 |
| Subtítulo (`h3`) | `1.5rem`–`2rem` | 1.15 | −0.02em / −0.03em | 600 |
| Entradilla (`.lede`) | `clamp(1.0625rem, 1.5vw, 1.25rem)` | 1.55 | 0 | 400 |
| Cuerpo | `1rem`–`1.0625rem` | 1.5–1.6 | 0 | 400 |
| Pequeño | `0.875rem`–`0.9375rem` | 1.5 | 0 | 400–500 |

Reglas: el display no pasa de 6rem ni el tracking de −0.04em. Ningún texto baja de 0.75rem y el cuerpo nunca de 1rem. Los titulares van en dos frases: la segunda (`<em>`) en salvia y en su propia línea. Sin mayúsculas sostenidas ni etiquetas encima de los titulares. `text-wrap: balance` en titulares, `pretty` en párrafos, cifras tabulares en números que cambian.

## 4. Componentes

- **Botón principal (`.btn`)**: píldora tinta de 56px, texto marfil, círculo lima de 44px con flecha al final. Al pasar el cursor aclara y la flecha se desplaza 2px; al pulsar baja a `scale(.98)`. Variante `.btn--small` (44px, sin círculo) para el menú.
- **Selector de idioma (`.lang`)**: píldora con contorno y dos enlaces, ES y EN; el idioma actual lleva fondo lima suave, igual que la sección activa del menú. Siempre visible en el menú, también en móvil.
- **Enlace (`.link`)**: peso 600, subrayado al 35% que pasa a pleno al pasar el cursor.
- **Píldoras de opción (`.scenarios`)**: borde fino; la elegida se rellena de tinta.
- **Demo (`.demo`)**: el único panel elevado de la página. Fondo tinta, radio 28px, sombra suave con desplazamiento. Dentro no hay cajas anidadas: anillo, casillas de día y un desplegable separados por líneas finas.
- **Casilla de día (`.day`)**: 76px de alto; marcada pasa a lima con el visto bueno.
- **Tarjeta fotográfica (`.mood`)**: foto a sangre con velo inferior; la activa crece y muestra detalle y enlace.
- **Tiendas (`.store`)**: contorno tinta; sin enlace real muestran «Próximamente» y no son clicables.
- **Página legal (`.legal`)**: una columna de 760px, título, fecha y secciones numeradas. Solo la política de privacidad lleva un resumen inicial sobre lima suave. Menú reducido a logotipo, idioma y «Volver al inicio».
- **Iconos**: un único juego en línea (`<symbol>` al inicio de `index.html`), trazo 1.75 sobre rejilla de 24px. Nunca glifos Unicode ni emoji.

## 5. Layout

- Contenedor `.wrap`: ancho máximo 1240px con margen lateral `clamp(20px, 5vw, 56px)`. Menú, secciones y pie comparten exactamente los mismos bordes izquierdo y derecho.
- Separación vertical entre secciones: `clamp(88px, 11vw, 152px)`.
- Radios: 12px (casillas), 20px (tiendas), 28px (paneles y fotos), píldora.
- Ritmo: ninguna sección repite la estructura de la anterior — portada partida, demo partida, pasos en filas con líneas, tarjetas fotográficas, foto a sangre, preguntas partidas, cierre tipográfico.
- Fondos en orden: marfil → marfil → tinta → papel → foto → marfil → lima suave → tinta.

## 6. Profundidad y movimiento

- Una sola sombra (`--shadow`), solo en la demo. Lo demás es plano y se separa con líneas de 1px.
- Curva única: `cubic-bezier(.16, 1, .3, 1)`. Estados 200ms; entradas 400–900ms.
- Dos momentos ligados al scroll, solo en pantallas de más de 800px: la foto de portada crece hasta ocupar la pantalla y la foto del paseo se asienta. Cada escena lee una sola variable, `--p` (0 → 1), que escribe `script.js`.
- La portada entra una vez al cargar. Las secciones **no** aparecen con fundidos al hacer scroll, no hay bucles automáticos ni texto con parallax.
- Con `prefers-reduced-motion`, sin JavaScript o en móvil, las escenas son estáticas y todo el contenido es visible.

## 7. Sí y no

**Sí**
- Decir en la primera pantalla qué es Kora, con un botón principal y un enlace secundario.
- Mostrar la app con su propia interfaz viva (la demo), no con capturas.
- Una foto distinta por sección; personas de edades y cuerpos diversos.
- Objetivos táctiles de 44px o más y foco visible en todo control.

**No**
- Etiquetas en mayúsculas sobre los titulares, pegatinas, sellos giratorios o marquesinas.
- Elementos inclinados, sombras duras sin desenfoque, cajas dentro de cajas.
- Testimonios, cifras o valoraciones inventadas.
- Un diálogo para algo que cabe en la página.

## 8. Comportamiento responsive

| Ancho | Cambios |
|---|---|
| > 1000px | Menú completo, portada partida en dos mitades |
| ≤ 1000px | El menú pasa a un panel a pantalla completa |
| ≤ 800px | Todo en una columna; sin escenas fijadas: primero el texto, luego la foto en su marco (retrato en portada) |
| ≤ 640px | Tarjetas fotográficas apiladas (la activa crece en alto), botones a todo el ancho |
| ≤ 360px | El anillo de la demo pasa encima de su texto |

Comprobado a 320, 360, 390, 768, 1024, 1280, 1440 y 1920px sin desplazamiento horizontal.
