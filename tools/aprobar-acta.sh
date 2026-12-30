#!/usr/bin/env bash
# Aprueba P-2 y C-2 con la referencia del acta firmada por el responsable del tratamiento y retira P-1 y C-1.
# Uso, desde la raíz del repositorio y solo después de firmar el acta (que se guarda en privado, fuera del repositorio):
#   bash tools/aprobar-acta.sh AAAA-MM-DD-de-firma AAAA-MM-DD-de-vigencia CARPETA-PRIVADA
# Cierra REVISION-LEGAL de P-2 y C-2, los aprueba y crea sus copias fijas. Retira P-1 y C-1 (el acta confirma que
# ninguna cuenta los aceptó): mueve sus copias fijas a CARPETA-PRIVADA/copias-retiradas. Comprueba --publicable y escribe
# en CARPETA-PRIVADA/railway-variables.env las 21 variables para Railway (T-1, P-2 y C-2).
# No hace commit, push ni despliegue, y no toca el registro (FITSENSE_REGISTRATION_ENABLED).
set -euo pipefail
FIRMA="${1:?Falta la fecha de firma (AAAA-MM-DD)}"; VIGENCIA="${2:?Falta la fecha de vigencia (AAAA-MM-DD)}"
PRIVADA="${3:?Falta la carpeta privada, fuera del repositorio}"
for d in "$FIRMA" "$VIGENCIA"; do [[ "$d" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || { echo "Fecha no válida: $d" >&2; exit 1; }; done
case "$(cd "$(dirname "$PRIVADA")" 2>/dev/null && pwd)/" in "$(pwd)/"*) echo "La carpeta privada debe estar fuera del repositorio." >&2; exit 1;; esac
T=tools/versiones-legales.js
R="Acta de aprobación de P-2 y C-2 firmada por el responsable del tratamiento el $FIRMA"
node "$T" --comprobar
for d in PRIVACY_POLICY STUDY_PARTICIPATION; do node "$T" --verificar "$d" REVISION-LEGAL --clase APROBACION_FORMAL --referencia "$R"; done
for d in PRIVACY_POLICY STUDY_PARTICIPATION; do node "$T" --aprobar "$d" --referencia "$R" --vigente "$VIGENCIA"; done
node "$T" --retirar PRIVACY_POLICY P-1 --clase CONFIRMACION_PROPIETARIO --referencia "$R, apartado 4: ninguna cuenta aceptó P-1" --guardar "$PRIVADA/copias-retiradas"
node "$T" --retirar STUDY_PARTICIPATION C-1 --clase CONFIRMACION_PROPIETARIO --referencia "$R, apartado 4: ninguna cuenta aceptó C-1" --guardar "$PRIVADA/copias-retiradas"
node "$T" --publicable
mkdir -p "$PRIVADA"
node "$T" --backend --railway 2>/dev/null | grep '^FITSENSE_' > "$PRIVADA/railway-variables.env"
n=$(wc -l < "$PRIVADA/railway-variables.env"); [ "$n" -eq 21 ] || { echo "Se esperaban 21 variables y hay $n" >&2; exit 1; }
echo "Listo: 21 variables en $PRIVADA/railway-variables.env y copias retiradas en $PRIVADA/copias-retiradas."
echo "Siguiente: git add -A (incluye las copias fijas nuevas y el borrado de las retiradas), commit y push; trasladar a Vercel con tools/traslado-vercel.js."
echo "Railway después de publicar en Vercel. FITSENSE_REGISTRATION_ENABLED no se toca."
