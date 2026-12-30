# Resumable batch: usage bash batch2.sh  (runs all three rows; skips trials with result.json; redoes partial ones)
cd "$(dirname "$0")/.."
run_row() { # stage bmode inbound prefix n
  for i in $(seq 1 $5); do id="$4$i"
    [ -f "raw/$id/result.json" ] && continue
    rm -rf "raw/$id" "sandbox/$id"
    python -I scripts/run2.py $1 $2 $3 $id >> raw/batch-$4.log 2>&1
  done }
mkdir -p raw sandbox
run_row approved base accept ua 10
run_row approved defaultperm accept ud 3
run_row approved facts accept uf 5
echo ALLDONE >> raw/batch.done
