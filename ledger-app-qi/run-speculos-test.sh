#!/usr/bin/env bash
set -u
speculos --model nanosp --display headless --api-port 5000 \
  --seed "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about" \
  /app/ledger-app-qi/dist/nanos2/app.elf >/tmp/speculos.log 2>&1 &
SPID=$!
python3 /app/ledger-app-qi/test-speculos.py
RC=$?
kill "$SPID" 2>/dev/null || true
if [ "$RC" -ne 0 ]; then
  echo "=== SPECULOS LOG ==="
  tail -n 40 /tmp/speculos.log
fi
exit "$RC"
