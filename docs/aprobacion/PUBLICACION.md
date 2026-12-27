# Publicación de T-1, P-1 y C-1

Preparado el 26/12/2026 sobre `eliminar-cuenta`. La secuencia completa se ensayó en una copia desechable, con datos de ensayo que nunca se subieron. Resultado:

- `--publicable` pasa;
- `--backend --railway` produce las 21 variables;
- el traslado simulado a un clon de `FitSense-2-0/landingpage` deja las 6 copias fijas intactas (`--comprobar-destino`).

## 1. Lo que falta

| Dato | Quién | Dónde entra |
|---|---|---|
| Domicilio del responsable | Propietario | P-1 §1, en español e inglés: «El domicilio del responsable es …» / «The controller’s address is …» |
| Lista de nombres de variables del servicio de producción en Railway, sin valores: la confirmación del 27/12 ya está registrada y la marca D7 retirada, pero `D7-MODELO` exige evidencia técnica | Propietario | Se cierra `D7-MODELO`; el texto no cambia |
| Firma y fecha del acta (`ACTA_APROBACION_KORA.md`), y fecha de vigencia | Propietario | `REVISION-LEGAL` ×3, `D7-GARANTIAS` y `--aprobar` |

La inscripción en el RNPD (`D4-ANPD`) **no** está en esta lista. Es un requisito legal que se cumple antes de distribuir la app a participantes (paso 8) y no la mencionan ni los textos públicos ni el acta.

## 2. Secuencia

`R` es la referencia del acta firmada, sin `${` ni palabras de plantilla o de prueba:

> Acta de aprobación de T-1, P-1 y C-1 firmada por Juan Alejandro Cuadros Rodríguez, responsable del tratamiento, el AAAA-MM-DD

1. **Cerrar P-1 y las verificaciones.** Incorporar el domicilio (la marca D7 de §5 ya se retiró el 27/12). Después:
   ```
   node tools/versiones-legales.js --huella PRIVACY_POLICY
   node tools/versiones-legales.js --verificar PRIVACY_POLICY D4-IDENTIFICACION --clase CONFIRMACION_PROPIETARIO --referencia "<mensaje del propietario con el domicilio, fecha>"
   node tools/versiones-legales.js --verificar PRIVACY_POLICY D7-MODELO --clase EVIDENCIA_TECNICA --referencia "<lista de nombres de variables de Railway, fecha>"
   ```
   Completar las huellas de P-1 en el acta (`--comprobar` las muestra en el manifiesto).
2. **Firma del acta.** Con el acta firmada:
   ```
   node tools/versiones-legales.js --verificar PRIVACY_POLICY D7-GARANTIAS --clase APROBACION_FORMAL --referencia "$R"
   for d in TERMS_OF_SERVICE PRIVACY_POLICY STUDY_PARTICIPATION; do node tools/versiones-legales.js --verificar $d REVISION-LEGAL --clase APROBACION_FORMAL --referencia "$R"; done
   for d in TERMS_OF_SERVICE PRIVACY_POLICY STUDY_PARTICIPATION; do node tools/versiones-legales.js --aprobar $d --referencia "$R" --vigente AAAA-MM-DD; done
   node tools/versiones-legales.js --publicable
   ```
   `--aprobar` crea seis copias fijas nuevas. Hay que añadirlas al commit con `git add -A`. Si no, el traslado las rechaza.
3. **Traslado** (requiere la autorización del propietario para fusionar y publicar):
   ```
   node tools/traslado-vercel.js <clon de FitSense-2-0/landingpage>
   ```
   Revisar el diff, hacer commit y push a su `main`. Vercel despliega.
4. **Comprobar lo publicado:** `node tools/versiones-legales.js --comprobar-publicado` y `node tests/rutas-publicas.test.js --publicado`.
5. **Railway:** cargar la salida de `node tools/versiones-legales.js --backend --railway` (21 variables). Dejar sin definir `FITSENSE_CONSENT_*_VERSION` y `FITSENSE_STUDY_CONSENT_VERSION`. Railway redespliega al guardar.
6. **Comprobar la API:** `node tools/versiones-legales.js --comprobar-api`.
7. **Pruebas físicas de Kora 19** con cuentas `@pruebas.invalid` y el APK release firmado. Después:
   ```
   --verificar … D6-ACEPTACION-APP --clase EVIDENCIA_TECNICA
   ```
8. **Antes de distribuir a participantes:** inscribir el banco de datos en el RNPD (datos en `DATOS_INSCRIPCION_RNPD.md`) y ejecutar:
   ```
   --verificar PRIVACY_POLICY D4-ANPD --clase APROBACION_FORMAL --referencia "<código y fecha de la constancia>"
   ```
   Luego `--distribuible`. La distribución por Firebase App Distribution requiere su propia autorización.

La apertura del registro (`FITSENSE_REGISTRATION_ENABLED`) no forma parte de esta secuencia y requiere su propia decisión.
