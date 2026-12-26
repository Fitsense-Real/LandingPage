# Datos para inscribir el banco de datos de Kora en el RNPD

> **Estado al 26/12/2026:** pendiente interno (`D4-ANPD`, antes de distribuir). La inscripción espera a que vuelva a funcionar la plataforma de la ANPD. No bloquea la aprobación de los textos ni las pruebas con cuentas sintéticas, pero sí la distribución a participantes. Los textos públicos y el acta no mencionan la inscripción ni su código.

El trámite se hace en línea en el SIPDP: https://www.gob.pe/8060-inscribir-banco-de-datos-en-el-registro-nacional-de-proteccion-de-datos-personales. Es gratuito para personas naturales desde el 31/03/2025, se aprueba automáticamente (con fiscalización posterior) y entrega una **constancia** y un **código del banco de datos**.

**Los campos pueden haber cambiado.** Están ordenados según los bloques que describe la guía de inscripción de la ANPD (titular, banco de datos y transferencias). Esa guía es anterior al Reglamento de 2024, así que puede que el SIPDP pida algo distinto o en otro orden. En ese caso, adapta estos datos a lo que pida la plataforma.

Todo sale de P-1 y del manifiesto. Lo marcado **[tú]** solo lo conoces tú y no se ha incluido aquí ni en GitHub.

## 1. Titular del banco de datos

| Campo | Dato |
|---|---|
| Tipo de titular | Persona natural |
| Nombre | Juan Alejandro Cuadros Rodríguez |
| Documento de identidad | **[tú]** Lo escribes directamente en el formulario |
| Dirección para notificaciones | **[tú]** La misma que se publicará en P-1 §1 (D4-IDENTIFICACION) |
| Correo de contacto | support@koralabs.fit |
| Canal para los derechos ARCO | support@koralabs.fit. La cuenta y los datos también se eliminan desde la app (Perfil → Cuenta → Participación y privacidad) o en https://koralabs.fit/eliminar-cuenta.html |

## 2. Banco de datos

| Campo | Dato |
|---|---|
| Nombre propuesto | «Usuarios y participantes de la aplicación Kora» |
| Ámbito | Privado (titular persona natural) |
| Sistema de tratamiento | Automatizado |
| Finalidades (P-1 §4) | (1) Hacer funcionar la aplicación: cuenta, plan y progreso. (2) Generar y adaptar planes de entrenamiento personalizados, con inteligencia artificial o con un motor de reglas. (3) Tener en cuenta las restricciones físicas, molestias y reportes de dolor al proponer ejercicios. (4) Enviar notificaciones y avisos de la cuenta. (5) Evaluar los resultados del estudio académico (proyecto de tesis), para quienes aceptan participar |
| Origen de los datos | El propio titular, desde la app |
| Tipos de datos (P-1 §3) | **Identificación y cuenta:** nombres, apellidos, correo electrónico, fecha de nacimiento, credenciales de acceso y zona horaria. **Características físicas:** sexo biológico, estatura y peso. **Datos sensibles de salud ligados al ejercicio:** restricciones físicas, molestias y reportes de dolor. **Entrenamiento y uso:** objetivos, disponibilidad, hábitos, ejercicios realizados, esfuerzo percibido y adherencia. **Dispositivo:** identificador de instalación de Firebase, plataforma, versión de la app y preferencias de notificación. **Registro de aceptaciones:** versión de cada documento aceptado y fecha, y fecha de retiro del estudio |
| ¿Datos sensibles? | Sí: datos de salud. Se tratan con consentimiento (C-1) |
| ¿Datos de menores? | No. La app es solo para mayores de 18 años |
| Ubicación principal | Railway, base de datos PostgreSQL, región Virginia (Estados Unidos) |
| Ubicaciones secundarias | **[tú]** Dónde se guardan las exportaciones del estudio (por ejemplo, el equipo del investigador o una carpeta compartida) |
| Conservación | Mientras la cuenta esté activa. Al eliminar la cuenta se borran sus registros. Las exportaciones afectadas se destruyen según el procedimiento D3 (máximo 5 días hábiles). Solo se conservan resultados irreversiblemente anonimizados |
| Medidas de seguridad | Acceso a la cuenta con correo y contraseña; conexiones cifradas entre la app y el servidor; acceso a la base de datos limitado al equipo (D29-SEGURIDAD); al modelo de IA no se envían el nombre, el correo, el identificador ni los textos libres |

## 3. Transferencias y flujo transfronterizo

**Transferencias nacionales:** ninguna. La UPC solo recibe resultados estadísticos agregados, que no permiten identificar a nadie.

**Flujo transfronterizo:** sí, a Estados Unidos.

| Destinatario | Rol | País | Datos | Finalidad | Garantía |
|---|---|---|---|---|---|
| Railway | Encargado | EE. UU. (Virginia; registros en otra región de EE. UU.) | Todos los del banco | Alojamiento del servidor y de la base de datos | DPA de Railway |
| Resend | Encargado | EE. UU. | Correo electrónico y contenido de los correos de la cuenta | Envío de correos de la cuenta | DPA de Resend |
| Replicate | Encargado | EE. UU. | Edad, sexo biológico, estatura, peso y peso objetivo, nivel, tipo de objetivo, equipamiento, disponibilidad, lugar, resumen de la semana anterior y ejercicios ya filtrados por restricciones o dolor. Sin nombre, correo, identificador ni textos libres | Preparar y adaptar el plan con IA | Política de privacidad de Replicate, que declara actuar como encargado |
| OpenAI (posible, a través de Replicate) | Posible subencargado | EE. UU. | Los mismos que Replicate | Ejecución del modelo GPT-5.6 Luna | Documentación de la API de OpenAI |
| Google (Firebase) | Encargado | EE. UU. y otros países donde Google tenga instalaciones | Identificador de instalación (notificaciones); nombre, correo e identificadores del dispositivo de quienes reciben la invitación (App Distribution) | Notificaciones y distribución privada de la app | Condiciones de tratamiento de datos de Firebase |

**Base de la transferencia:** el consentimiento del titular, informado en P-1 §7 y C-1, junto con las garantías contractuales de cada proveedor (Reglamento, arts. 13 y 18 a 21).

**Denominación social:** si el formulario la pide, cópiala del DPA o de las condiciones de cada proveedor. No la he incluido porque no la he comprobado.

## 4. Después de inscribir

Envíame el **código del banco de datos** y la **fecha de la constancia**. No necesito la constancia completa ni tu documento de identidad. Con eso:

- **Cierro `D4-ANPD`** como APROBACION_FORMAL con esa referencia, lo que permite distribuir (`--distribuible`).
- **No cambian** los textos públicos ni el acta: no mencionan la inscripción.
