# Kora: requisitos legales y controles internos pendientes

22/12/2026. Ya cerrados hoy: D2 (A1), D3 (A2), D7-REGIONES, NEON-SIN-DATOS y D5 (C-1 ya no afirma una aprobación formal de la UPC).

## Requisitos legales

Exigidos por la Ley 29733 y su Reglamento (D.S. 016-2024-JUS).

| Requisito | Fuente | Pendiente | Qué falta |
|---|---|---|---|
| Informar la identidad y el domicilio del titular del banco de datos | Ley 29733, deber de información | D4-IDENTIFICACION | Tu domicilio para notificaciones, en P-1 §1 |
| Inscribir el banco de datos en el RNPD | Ley 29733 y Reglamento; trámite gob.pe/8060 | D4-ANPD | Inscripción en el SIPDP: código y fecha |
| Comunicar el flujo transfronterizo a la Dirección General e inscribirlo en el RNPD | Reglamento, art. 21 | D7-GARANTIAS (comunicación) | Se declara en la misma inscripción |
| Consentimiento del titular para la transferencia y para los datos de salud | Reglamento, art. 13; Ley 29733 | — | Ya implementado: aceptación obligatoria en el registro (`enforcedOnSignup=true`) |

## Controles internos del manifiesto

No los exige la ley. Están para que lo publicado sea exacto y verificable.

| Control | Pendiente | Qué falta |
|---|---|---|
| Acta de aprobación de cada texto | REVISION-LEGAL (T-1, P-1, C-1) | Firmar el acta preparada. La firma el responsable; no hace falta ninguna aprobación institucional |
| Valoración del mecanismo de transferencia | D7-GARANTIAS (valoración) | Incluida en el acta (punto 3.2). La revisión de un abogado es opcional |
| La política nombra el modelo que realmente se usa | D7-MODELO | Confirmar que Railway no define `FITSENSE_AI_MODEL`, `FITSENSE_AI_BASE_URL` ni `FITSENSE_AI_API_FORMAT` |
| Copias fijas, huellas y comprobación del Backend | Automático (`--aprobar`, `--comprobar-publicado`, `--comprobar-api`) | — |
| Prueba con el APK firmado antes de distribuir | D6-ACEPTACION-APP (antes de distribuir) | Pruebas físicas de Kora 19, después de publicar |

No he encontrado en la Ley ni en el Reglamento ninguna exigencia de que un tercero apruebe estos textos. No he hecho un análisis legal exhaustivo.
