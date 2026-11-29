# Kora — landing page

Landing de Kora, la app de entrenamiento que adapta el plan a tu semana. Incluye una demo interactiva de la semana que se puede probar antes de descargar.

```
index.html      estructura, contenido, iconos (símbolos SVG) y datos estructurados
styles.css      sistema visual: variables, componentes y responsive
script.js       escenas de scroll, demo de la semana, tarjetas y menú móvil
DESIGN.md       sistema de diseño: color, tipografía, componentes, reglas
assets/         fotografías WebP, isotipo, patrón y prompts de generación
fonts/          Archivo variable (SIL OFL 1.1, ver fonts/OFL.txt)
```

Sin build ni dependencias: se abre `index.html` y funciona. Para servirla en local: `python3 -m http.server 5173 --bind 127.0.0.1`.

## Secciones

1. **Portada** (`#top`): qué es Kora, botón «Encuentra tu ritmo» y enlace a «Cómo funciona».
2. **Tu semana** (`#tu-semana`): demo interactiva.
3. **Cómo funciona** (`#como-funciona`): tres pasos con fragmentos de la interfaz.
4. **Descubre** (`#descubre`): tres tarjetas fotográficas que se amplían.
5. **Foto a sangre**: «Menos “debería”. Más “lo hice”.»
6. **Preguntas** (`#preguntas`): desplegables nativos.
7. **Cierre** (`#descargar`): tiendas y acceso a la demo.

## Comportamiento

- **Demo de la semana.** El contador refleja exactamente los días marcados, de 0 a 7; sin selección muestra 0. «Voy con todo», «Tengo poco tiempo» y «Quiero volver» cargan semanas de 3, 2 y 0 días. La selección solo cambia por acciones de la persona.
- **Tarjetas fotográficas.** Se amplían con clic, Enter, Espacio y flechas. Su enlace lleva a la demo con la semana relacionada.
- **Escenas de scroll.** En pantallas de más de 800px, la foto de portada crece hasta ocupar la pantalla y la foto del paseo se asienta. El scroll es nativo; cada escena lee una variable `--p` (0 → 1). En móvil, con movimiento reducido o sin JavaScript son estáticas.
- **Menú móvil.** Diálogo nativo a pantalla completa: retiene el foco y cierra con Escape.
- **Menú de escritorio.** Marca la sección visible con `aria-current="location"`.

## Pendiente antes de publicar

- **Enlaces de App Store y Google Play.** Se ponen en `STORE_LINKS`, al inicio de `script.js`. Mientras estén vacíos, las tiendas muestran «Próximamente» y no son clicables, y los botones llevan a la demo. Con enlaces, las tiendas pasan a «Descargar gratis» y el botón del menú a «Descargar».
- **Imagen para redes.** Cambia `og:image` a una URL absoluta cuando haya dominio.
- **Preguntas.** Si cambian, actualiza también el JSON-LD al final de `index.html`.

## Accesibilidad y calidad

- Enlace para saltar al contenido, foco visible en todo control, objetivos táctiles de 44px o más.
- Las casillas de día son `role="checkbox"` con `aria-checked`; el resultado se anuncia con `aria-live`.
- Iconos decorativos con `aria-hidden`; fotos con texto alternativo, dimensiones explícitas y carga diferida (la de portada, con prioridad).
- `prefers-reduced-motion` desactiva escenas y animaciones sin ocultar contenido.

Comprobado en navegador a 320, 360, 390, 768, 1024, 1280, 1440 y 1920px: sin desplazamiento horizontal ni errores de consola; contador de 0 a 7, opciones, tarjetas por clic y teclado, menú móvil, movimiento reducido y página sin JavaScript.
