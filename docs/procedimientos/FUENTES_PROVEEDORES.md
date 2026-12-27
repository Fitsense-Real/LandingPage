# Fuentes de la sección 7 de la política de privacidad (P-1)

Consultadas el 22/12/2026. Este documento no se despliega con el sitio.

**Cómo se leyeron.** Desde la sesión de preparación no se pudieron abrir directamente las páginas de los proveedores, porque la red del entorno no lo permite. El texto se obtuvo con una búsqueda web restringida a los dominios oficiales de cada proveedor. Antes de aprobar P-1, conviene abrir cada enlace y confirmar que dice lo mismo, porque los proveedores cambian estas páginas sin previo aviso. Si alguna cambió, la sección 7 se corrige antes de aprobar.

## Railway: servidor y base de datos PostgreSQL

| Dato | Fuente |
|---|---|
| Existe un Data Processing Addendum (DPA) que complementa los Términos del servicio. Railway lo sitúa por encima de los Términos, y solo las cláusulas contractuales tipo le tienen precedencia | https://railway.com/legal/dpa |
| Según el DPA, las operaciones principales de tratamiento se realizan en Estados Unidos y la transferencia a ese país es necesaria para prestar el servicio | https://railway.com/legal/dpa |
| La política de privacidad dice que los datos pueden llevarse a EE. UU. al amparo de un acuerdo de tratamiento con cláusulas tipo o del Data Privacy Framework | https://railway.com/legal/privacy |
| Región configurada: Virginia (EE. UU.) | Verificada por el propietario (`HECHO-RAILWAY-REGION`) |
| Los registros se almacenan en «US West» sea cual sea la región. El texto solo dice «otra región de ese país», porque la fuente es una respuesta informal del personal de Railway en su foro, no el contrato | https://station.railway.com (respuestas del personal) |

## Replicate: ejecución de GPT-5.6 Luna

| Dato | Fuente |
|---|---|
| Borra por defecto los datos de entrada, de salida, los archivos y los registros de cada predicción hecha por la API una hora después de terminar | https://replicate.com/docs/topics/predictions/data-retention |
| **Comprobación técnica en la cuenta de Kora (22/12/2026):** `GET /v1/predictions` sobre las 100 predicciones más recientes, todas de `openai/gpt-5.6-luna` y hechas por la API. Se leyeron solo los metadatos: `data_removed=true`, sin `input` ni `output`. No se imprimió ningún contenido | API de Replicate, solo lectura |
| Actúa como «processor» o «service provider» cuando trata información personal de sus clientes. Puede haber copias residuales en respaldos durante un periodo limitado | https://replicate.com/privacy |
| Lista de subencargados: todos en EE. UU. OpenAI no aparece en ella | https://replicate.com/docs/topics/site-policy/subprocessors |
| No se encontró un DPA público ni para firmar. Replicate no publica si traslada a OpenAI las solicitudes de los modelos oficiales | Búsqueda en replicate.com |

## OpenAI: solo si Replicate le traslada las solicitudes

| Dato | Fuente |
|---|---|
| Los datos de la API no se usan para entrenar los modelos, salvo que el cliente lo acepte expresamente. Los registros de supervisión de abuso se conservan hasta 30 días por defecto | https://developers.openai.com/api/docs/guides/your-data |
| Kora no tiene contrato directo con OpenAI. El cliente de OpenAI, si lo hay, sería Replicate | — |

## Firebase (Google): FCM y App Distribution

| Dato | Fuente |
|---|---|
| Google actúa en general como encargado, según los Firebase Data Processing and Security Terms, que forman parte de las condiciones de Firebase | https://firebase.google.com/support/privacy |
| Los datos pueden tratarse en cualquier país donde Google o sus subencargados tengan instalaciones. Fuera de Europa, las transferencias se amparan en el Data Privacy Framework o en las cláusulas tipo | https://firebase.google.com/terms/data-processing-terms |
| FCM usa el identificador de instalación (FID). Se conserva hasta que se llama a la API de eliminación; después se borra de los sistemas activos y de los respaldos en un máximo de 180 días | https://firebase.google.com/support/privacy |
| App Distribution trata nombre, correo, identificadores del dispositivo (Secure Android ID, FID) y comentarios de quienes prueban la app. Los conserva hasta que el cliente pide borrarlos, y luego los elimina en un máximo de 180 días | https://firebase.google.com/support/privacy |
| Las condiciones de Firebase solo se aceptan en la consola (no por la CLI ni por la API), una vez por cuenta de Google | https://firebase.google.com/support/faq/#privacy |

## Resend: correos de la cuenta

| Dato | Fuente |
|---|---|
| La región solo decide desde dónde se envía el correo. Todos los datos de la cuenta, incluidos los metadatos y registros, se almacenan en EE. UU. | https://resend.com/docs/dashboard/domains/regions |
| El contenido y los registros de los correos se conservan 30 días en los planes Free, Pro y Scale | https://resend.com/security/gdpr |
| El DPA viene ya firmado por Resend y se aplica a toda cuenta desde el registro. Las operaciones principales de tratamiento se realizan en EE. UU. | https://resend.com/security/gdpr y https://resend.com/legal/dpa |

## Perú: transferencia internacional y registro

| Dato | Fuente |
|---|---|
| Reglamento de la Ley 29733 (D.S. 016-2024-JUS), art. 13: toda transferencia requiere el consentimiento del titular, salvo las excepciones del art. 14 de la Ley, y debe informarse | https://cdn.www.gob.pe/uploads/document/file/7568330/6426760-decreto-supremo-n-016-2024-jus-reglamento-de-la-ley-n-29733-ley-de-proteccion-de-datos-personales-publicado-nov-2024.pdf |
| Arts. 18 a 20: si el país de destino no tiene un nivel adecuado, el exportador ofrece garantías, por ejemplo cláusulas contractuales modelo, salvo las excepciones del art. 15 de la Ley | Mismo documento |
| Art. 21: se puede pedir una opinión a la Dirección General (plazo máximo de 30 días), y el flujo transfronterizo se comunica a la Dirección General y se inscribe en el RNPD | Mismo documento |
| Inscripción del banco de datos: virtual (SIPDP), gratuita para personas naturales desde el 31/03/2025, con aprobación automática sujeta a fiscalización. Se obtiene una constancia y un código del banco | https://www.gob.pe/8060-inscribir-banco-de-datos-en-el-registro-nacional-de-proteccion-de-datos-personales |

No se ha emitido ningún juicio legal sobre si estos mecanismos bastan. Ese juicio corresponde a `D7-GARANTIAS` y `REVISION-LEGAL`.
