---
title: "Acta de aprobación de los documentos legales de Kora"
subtitle: "Términos y condiciones T-1 · Política de privacidad P-1 · Consentimiento informado C-1"
---

> **Borrador para revisión.** No se firma hasta que se cumplan las condiciones del apartado 6. Las huellas del apartado 2 se completan con los textos finales. Si después cambia cualquier carácter de un texto, su huella cambia y el acta se firma de nuevo.

## 1. Otorgante y naturaleza del acta

Yo, **Juan Alejandro Cuadros Rodríguez**, persona natural, investigador del proyecto de tesis en el que se enmarca la aplicación Kora, responsable del tratamiento de los datos personales que se recopilan a través de ella y titular del banco de datos inscrito con el código **[código RNPD]**, apruebo los documentos indicados en el apartado 2.

Esta aprobación la otorga el responsable del tratamiento, en ejercicio de su propia responsabilidad.

**No es una aprobación institucional:**
- no es ni sustituye una aprobación de la Universidad Peruana de Ciencias Aplicadas (UPC);
- tampoco de un comité de ética, de la Autoridad Nacional de Protección de Datos Personales ni de un asesor legal;
- no se declara aquí ninguna aprobación de esas entidades.

## 2. Documentos aprobados

Cada documento se aprueba en español y en inglés, con el contenido exacto que identifica su huella SHA-256.

| Documento | Versión | Archivo | Huella SHA-256 | Vigente desde |
|---|---|---|---|---|
| Términos y condiciones | T-1 | `terminos.html` · `en/terms.html` | ES: [huella]<br>EN: [huella] | [AAAA-MM-DD] |
| Política de privacidad | P-1 | `privacidad.html` · `en/privacy.html` | ES: [huella]<br>EN: [huella] | [AAAA-MM-DD] |
| Consentimiento informado para participar en el estudio | C-1 | `consentimiento.html` · `en/consent.html` | ES: [huella]<br>EN: [huella] | [AAAA-MM-DD] |

Al aprobarse se publican como copias fijas en `https://koralabs.fit/terminos-T-1.html`, `/privacidad-P-1.html` y `/consentimiento-C-1.html`, con sus equivalentes en inglés.

## 3. Lo que apruebo expresamente

1. **Los textos** de T-1, P-1 y C-1 identificados en el apartado 2.
2. **El mecanismo de transferencia internacional** descrito en la sección 7 de P-1:
   - Los datos se transfieren principalmente a Estados Unidos, a Railway, Resend, Replicate y Google (Firebase). OpenAI puede recibir solicitudes a través de Replicate.
   - La transferencia se ampara en el consentimiento del titular, informado en P-1 y en C-1.
   - Se rige por los acuerdos de tratamiento de datos de cada proveedor: los DPA de Railway y de Resend, las condiciones de tratamiento de datos de Firebase y la política de privacidad de Replicate, en la que declara actuar como encargado. Para Replicate no se ha encontrado un DPA público.
   - El flujo transfronterizo consta en la inscripción del banco de datos con el código **[código RNPD]**.
3. **Las copias de la base de datos.**
   - En la etapa de pruebas con cuentas sintéticas no se hacen copias manuales de la base de datos de producción.
   - En el estudio con participantes no se hará ninguna copia, automática o manual, sin publicar antes una nueva versión de la política de privacidad. Esa versión indicará cuánto tiempo se conserva la copia, quién la elimina y cómo se evita que restaure cuentas eliminadas.
4. **La destrucción de exportaciones afectadas por una eliminación de cuenta:**
   - se comprueba antes de cada análisis y, como mínimo, cada lunes;
   - los archivos afectados se destruyen en un máximo de 5 días hábiles desde la comprobación;
   - lo hago yo, y dejo constancia en un acta fechada y firmada, sin datos personales.

## 4. Hechos en los que se basa la aprobación

Cada hecho está registrado en el manifiesto `tools/versiones-legales.json` con su origen.

| Hecho | Origen |
|---|---|
| Producción en Railway (Virginia, EE. UU.), PostgreSQL sin copias automáticas | Confirmación del responsable y configuración |
| Neon y Render solo contienen datos sintéticos | Confirmación del responsable (22/12/2026) |
| No se hizo copia manual antes del despliegue | Confirmación del responsable y de Backend |
| El modelo de IA no recibe nombre, correo, identificador ni textos libres (M1/M3) | Evidencia técnica: Backend `main` a6422505 desplegado |
| El modelo de IA por defecto es GPT-5.6 Luna y Railway no fija otro modelo | Evidencia técnica (D7-MODELO): **[referencia]** |
| Regiones, retención y acuerdos de cada proveedor | Documentación oficial de cada proveedor (`docs/procedimientos/FUENTES_PROVEEDORES.md`) |
| Distribución solo mediante Firebase App Distribution, por invitación | Confirmación del responsable |
| La UPC solo recibe resultados estadísticos agregados | Decisión del responsable |
| El estudio es una investigación académica desarrollada en el marco de una tesis de Ingeniería de Software de la UPC. C-1 no afirma que la UPC lo haya aprobado formalmente | Decisión del responsable (22/12/2026) |

## 5. Lo que esta acta no declara

- No declara que exista una revisión ni una aprobación de un comité de ética.
- No declara que un asesor legal haya revisado los textos.
- No declara que la UPC haya aprobado estos documentos o el proyecto, ni que sea responsable del tratamiento.
- No es un dictamen sobre la suficiencia legal del mecanismo de transferencia.

## 6. Condiciones previas a la firma

1. Banco de datos inscrito en el RNPD, con su flujo transfronterizo, y código incorporado a esta acta y a P-1.
2. Domicilio del responsable incorporado a P-1, en la sección 1 (D4-IDENTIFICACION).
3. Evidencia de que Railway no fija otro modelo de IA (D7-MODELO).
4. Textos finales sin marcas de pendiente y huellas del apartado 2 completadas.

## 7. Firma

Lugar y fecha: ______________________________

Firma: ______________________________

Juan Alejandro Cuadros Rodríguez
Responsable del tratamiento de los datos personales de Kora

---

**Referencia que se registrará con `--aprobar` y en Railway:**

> Acta de aprobación de T-1, P-1 y C-1 firmada por Juan Alejandro Cuadros Rodríguez, responsable del tratamiento, el [AAAA-MM-DD]

No debe contener `${` ni palabras de plantilla o de prueba: la herramienta y el Backend las rechazan.

---

## Anexo: textos que sustituirán las últimas marcas de P-1

Solo se insertan los datos que aportes; el resto del texto ya está cerrado. T-1 y C-1 no tienen marcas.

| Marca | Sección de P-1 | Texto final (ES) | Texto final (EN) |
|---|---|---|---|
| D4 | §1 | Domicilio: [DOMICILIO]. El banco de datos personales de Kora está inscrito en el Registro Nacional de Protección de Datos Personales con el código [CÓDIGO RNPD]. | Address: [DOMICILIO]. Kora’s personal data bank is registered in the National Register of Personal Data Protection under code [CÓDIGO RNPD]. |
| D7 | §5 | La marca se retira sin añadir texto, cuando se confirme D7-MODELO. | Same. |
| D7 | §7 | Este flujo transfronterizo se comunicó a la Autoridad Nacional de Protección de Datos Personales y consta en la inscripción del banco de datos con el código [CÓDIGO RNPD]. | This cross-border flow was notified to the National Authority for Personal Data Protection and is recorded in the registration of the data bank under code [CÓDIGO RNPD]. |
