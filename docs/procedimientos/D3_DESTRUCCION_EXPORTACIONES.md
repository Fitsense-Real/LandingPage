# Procedimiento D3: exportaciones afectadas por la eliminación de una cuenta

**Estado:** BORRADOR operativo (19/12/2026). Tiene tres campos pendientes de decisión, marcados como **[DECISIÓN PENDIENTE]**. Mientras sigan sin decidirse, `D3-PROCEDIMIENTO` sigue abierta en P-1 y C-1.
**No es automático.** Lo ejecutan personas. El Backend no puede borrar los archivos que ya se descargaron.
**Fuente técnica:** Backend, `docs/FitSense/integracion_final_estudio/10_RETIRADA_PRIVACIDAD_ELIMINACION_WEB.md` §2. Se comprobó que `AdminExportController` tiene `X-Kora-Export-Id` y `GET /staleness` tanto en `main` 27800dc como en `generation` 9bbc1454.
**Textos que lo describen:** Política de privacidad P-1 §6 y §8, y Consentimiento C-1 §8 (ES/EN).

## 1. Alcance

- **Archivos de exportación** de `GET /api/v1/admin/exports/weekly-metrics`:
  - contienen registros individuales seudonimizados con un código `P-xxx`;
  - `P-xxx` **no** anonimiza.
- **Copias derivadas** que contengan registros individuales, incluidos los seudonimizados:
  - hojas de cálculo, extractos, cuadernos de análisis y bases de datos locales;
  - adjuntos de correo, copias en la nube y en dispositivos.
- **Fuera del alcance:** los resultados estadísticos agregados o irreversiblemente anonimizados, que no permiten identificar a nadie. Se conservan conforme al protocolo del estudio.

## 2. Por qué hay que destruir el archivo entero

El registro de eliminaciones del Backend **no guarda el código `P-xxx`** de la persona eliminada. Lo hace a propósito: así no queda ningún dato que la identifique.

Por eso no se pueden borrar filas sueltas de un archivo antiguo. La única forma de que una persona eliminada deje de figurar es esta:
1. destruir el archivo y todas sus copias derivadas;
2. generar una exportación nueva, que ya no la contiene.

## 3. Registro de exportaciones (sin datos personales)

Cada vez que se exporta, quien lo hace anota en el registro:

| Campo | Ejemplo |
|---|---|
| `X-Kora-Export-Id` (cabecera de la respuesta) | `7f3c…` |
| Fecha y hora de la exportación (UTC) | `2027-01-10T15:04:00Z` |
| Quién exportó | Nombre del investigador |
| Dónde se guarda el archivo | Ruta o carpeta acordada |
| Copias derivadas creadas | Lista de archivos y su ubicación |

**Reglas del registro:**
- No contiene códigos `P-xxx` ni datos de los participantes.
- Las exportaciones se guardan **solo** en la ubicación acordada. No se envían por correo ni se copian a dispositivos personales sin anotarlo.

## 4. Comprobación

Antes de usar o compartir un archivo, y además con la frecuencia que se decida, se consulta:

```
GET /api/v1/admin/exports/staleness?exportedAt=<fecha y hora de la exportación>
```

| Respuesta | Acción |
|---|---|
| `mustReplace=true`: hubo eliminaciones de cuenta después de la exportación | Pasos 5 a 7 |
| `mustReview=true`: hubo retiradas del estudio | Revisión según la decisión sobre los datos de quienes se retiran. No es una destrucción |
| Ambos `false` | Se puede usar el archivo |

**Frecuencia mínima de comprobación:** **[DECISIÓN PENDIENTE: PLAZO]**. Ver §8.

## 5. Destrucción

En cuanto `mustReplace=true`, y dentro del plazo de §8:

1. Localizar en el registro el archivo y **todas** sus copias derivadas.
2. Borrarlos de cada ubicación: carpeta compartida, equipos, almacenamiento en la nube y adjuntos de correo enviados o recibidos.
3. Vaciar las papeleras y las versiones anteriores del almacenamiento en la nube, cuando el servicio las conserve.
4. Si alguien externo al equipo recibió una copia, aunque no debería ocurrir porque los registros individuales no se entregan a la UPC ni a terceros, pedirle por escrito que la destruya y que lo confirme.

## 6. Regeneración

1. Exportar de nuevo. El archivo nuevo ya no incluye a las personas eliminadas.
2. Anotarlo en el registro (§3).
3. Rehacer las copias derivadas a partir del archivo nuevo.

## 7. Constancia de la destrucción

Se registra, sin datos personales:
- la fecha de la destrucción;
- los `X-Kora-Export-Id` destruidos;
- las ubicaciones revisadas;
- quién la hizo;
- el `X-Kora-Export-Id` de la exportación que los sustituye.

**Forma y lugar de la constancia:** **[DECISIÓN PENDIENTE: CONSTANCIA]**. Ver §8.

## 8. Decisiones pendientes del propietario o del equipo investigador

| Campo | Qué decidir | Opciones, solo como referencia (ninguna está decidida) |
|---|---|---|
| **PLAZO** | Plazo máximo entre `mustReplace=true` y la destrucción, y frecuencia de la comprobación | Por ejemplo: antes de cada análisis y, como mínimo, cada semana. Plazo de destrucción en días hábiles |
| **RESPONSABLE** | Quién ejecuta y quién supervisa | Un investigador nombrado y otro que verifica |
| **CONSTANCIA** | Dónde y cómo queda la constancia | Hoja de registro con fecha y firma, o acta breve archivada con la documentación del estudio |

Cuando estén decididas:
1. se completa este documento;
2. se registra `D3-PROCEDIMIENTO` con la clase `DECISION` en P-1 y C-1 (`--verificar`);
3. se retira la marca `[Pendiente D3…]` de los cuatro textos y se firman de nuevo con `--huella`.

## 9. Lo que este procedimiento no hace

- No borra nada de forma automática.
- No modifica el Backend ni su base de datos.
- No convierte los datos seudonimizados en anónimos.
- No permite conservar archivos con registros individuales de personas eliminadas.
