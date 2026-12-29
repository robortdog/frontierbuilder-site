# usage: bash batch.sh <stage> <bmode> <inbound> <prefix> <n>
cd "$(dirname "$0")/.."
for i in $(seq 1 $5); do id="$4$i"; [ -d "raw/$id" ] && continue; python -I scripts/run.py $1 $2 $3 $id >> raw/batch-$4.log 2>&1; done
