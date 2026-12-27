#!/usr/bin/env bash
# Aprueba T-1, P-1 y C-1 con la referencia del acta firmada por el responsable del tratamiento.
# Uso, desde la raíz del repositorio y solo después de firmar el acta:
#   bash tools/aprobar-acta.sh AAAA-MM-DD-de-firma AAAA-MM-DD-de-vigencia
# Cierra REVISION-LEGAL (×3) y D7-GARANTIAS con esa referencia, aprueba los tres documentos, crea las seis copias
# fijas, comprueba --publicable y escribe en docs/aprobacion/railway-variables.env las 21 variables para Railway.
# No hace commit, push ni despliegue, y no toca el registro (FITSENSE_REGISTRATION_ENABLED).
set -euo pipefail
FIRMA="${1:?Falta la fecha de firma (AAAA-MM-DD)}"; VIGENCIA="${2:?Falta la fecha de vigencia (AAAA-MM-DD)}"
for d in "$FIRMA" "$VIGENCIA"; do [[ "$d" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || { echo "Fecha no válida: $d" >&2; exit 1; }; done
T=tools/versiones-legales.js
R="Acta de aprobación de T-1, P-1 y C-1 firmada por Juan Alejandro Cuadros Rodríguez, responsable del tratamiento, el $FIRMA"
node "$T" --comprobar
node "$T" --verificar PRIVACY_POLICY D7-GARANTIAS --clase APROBACION_FORMAL --referencia "$R"
for d in TERMS_OF_SERVICE PRIVACY_POLICY STUDY_PARTICIPATION; do node "$T" --verificar "$d" REVISION-LEGAL --clase APROBACION_FORMAL --referencia "$R"; done
for d in TERMS_OF_SERVICE PRIVACY_POLICY STUDY_PARTICIPATION; do node "$T" --aprobar "$d" --referencia "$R" --vigente "$VIGENCIA"; done
node "$T" --publicable
node "$T" --backend --railway 2>/dev/null | grep '^FITSENSE_' > docs/aprobacion/railway-variables.env
n=$(wc -l < docs/aprobacion/railway-variables.env); [ "$n" -eq 21 ] || { echo "Se esperaban 21 variables y hay $n" >&2; exit 1; }
echo "Listo: 21 variables en docs/aprobacion/railway-variables.env."
echo "Siguiente: git add -A (incluye las 6 copias fijas), commit y push en eliminar-cuenta; fusionar la PR y trasladar a Vercel con tools/traslado-vercel.js."
echo "Railway solo después de --comprobar-publicado. FITSENSE_REGISTRATION_ENABLED no se toca."
