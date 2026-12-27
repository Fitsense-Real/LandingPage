# Publicación de T-1, P-1 y C-1

Actualizado el 27/12/2026 en `eliminar-cuenta`. Los tres textos están cerrados y sin marcas de pendiente. El acta (`ACTA_APROBACION_KORA.md`) tiene sus huellas definitivas. Para aprobarlos solo falta la firma.

`tools/aprobar-acta.sh` se ensayó en una copia desechable: deja los tres documentos aprobados, publicables y con 21 variables.

## Pasos después de firmar

1. **Aprobar** (en este repositorio, rama `eliminar-cuenta`):
   ```
   bash tools/aprobar-acta.sh <fecha de firma AAAA-MM-DD> <fecha de vigencia AAAA-MM-DD>
   ```
   El script hace todo esto:
   - cierra `REVISION-LEGAL` (×3) y `D7-GARANTIAS` con la referencia del acta;
   - aprueba los tres documentos y crea las 6 copias fijas;
   - comprueba `--publicable`;
   - escribe `docs/aprobacion/railway-variables.env` con las 21 variables.

   Se recomienda que la vigencia coincida con el día de la publicación. Después:
   ```
   git add -A
   ```
   Luego commit y push. `git add -A` es necesario para incluir las copias fijas.
2. **Fusionar la PR #1 y trasladar a Vercel:**
   ```
   node tools/traslado-vercel.js <clon de FitSense-2-0/landingpage>
   ```
   Revisar el diff, hacer commit y push a su `main`. Vercel despliega.
3. **Comprobar lo publicado:**
   ```
   node tools/versiones-legales.js --comprobar-publicado
   node tests/rutas-publicas.test.js --publicado
   ```
4. **Railway**, solo cuando el paso 3 pase:
   - añadir las 21 variables de `railway-variables.env`;
   - dejar sin definir `FITSENSE_CONSENT_*_VERSION` y `FITSENSE_STUDY_CONSENT_VERSION`;
   - **no tocar `FITSENSE_REGISTRATION_ENABLED`**, que mantiene cerrado el registro de participantes.

   Railway redespliega al guardar.
5. **Comprobar la API:** `node tools/versiones-legales.js --comprobar-api`. Tiene que dar `documents` con T-1, P-1 y C-1 y `registrationOpen: false`.
6. **Pruebas físicas de Kora 19** con cuentas `@pruebas.invalid` y el APK release firmado. Al terminar:
   ```
   --verificar … D6-ACEPTACION-APP --clase EVIDENCIA_TECNICA
   ```
7. **Antes de distribuir a participantes:** inscribir el banco de datos en el RNPD, con los datos de `DATOS_INSCRIPCION_RNPD.md`. Después:
   ```
   --verificar PRIVACY_POLICY D4-ANPD --clase APROBACION_FORMAL --referencia "<código y fecha de la constancia>"
   ```
   Luego `--distribuible`. La distribución por Firebase App Distribution y la apertura del registro requieren cada una su propia autorización.
