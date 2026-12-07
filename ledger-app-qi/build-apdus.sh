#!/usr/bin/env bash
set -euo pipefail

cd /app/ledger-app-qi
mkdir -p icons glyphs /app/public/ledger-apps

# 1. Generate crisp Qi diamond monochrome icons for Nano S Plus (14x14), Stax (32x32), Flex (40x40)
python3 - <<'PY'
from PIL import Image, ImageDraw

def make_icon(path, size):
    img = Image.new("1", (size, size), 1) # white bg (1), black fg (0)
    draw = ImageDraw.Draw(img)
    c = size // 2
    r = (size // 2) - 2
    pts = [(c, c - r), (c + r, c), (c, c + r), (c - r, c)]
    draw.polygon(pts, fill=0)
    r2 = max(2, r // 2)
    pts2 = [(c, c - r2), (c + r2, c), (c, c + r2), (c - r2, c)]
    draw.polygon(pts2, fill=1)
    r3 = max(1, r // 4)
    pts3 = [(c, c - r3), (c + r3, c), (c, c + r3), (c - r3, c)]
    draw.polygon(pts3, fill=0)
    img.save(path)

make_icon("icons/nanosp_qi.gif", 14)
make_icon("icons/stax_qi.gif", 32)
make_icon("icons/flex_qi.gif", 40)
print("Generated Qi Ledger icons cleanly.")
PY

SDK_API_LEVEL="${SDK_API_LEVEL:-24}"
SDK_DIR="/tmp/ledger-secure-sdk-api${SDK_API_LEVEL}"

if [ ! -d "${SDK_DIR}" ]; then
    echo "=== Cloning LedgerHQ/ledger-secure-sdk branch API_LEVEL_${SDK_API_LEVEL} ==="
    git clone --depth 1 --branch "API_LEVEL_${SDK_API_LEVEL}" https://github.com/LedgerHQ/ledger-secure-sdk.git "${SDK_DIR}"
    # Newer clang/lld in ledger-app-dev-tools requires -fuse-ld=lld for ROPI/RWPI relocations on API_LEVEL 24
    if ! grep -q "fuse-ld=lld" "${SDK_DIR}/Makefile.defines"; then
        sed -i 's/-fwhole-program/-fwhole-program -fuse-ld=lld/' "${SDK_DIR}/Makefile.defines"
    fi
fi

build_target() {
    local name="$1"
    local out_apdu="$2"

    echo "=== Building Quai Qi for ${name} (API_LEVEL=${SDK_API_LEVEL}) ==="
    rm -rf build dep obj bin
    BOLOS_SDK="${SDK_DIR}" TARGET="${name}" make -j"$(nproc)"

    # Save ELF & HEX for Speculos verification
    mkdir -p "dist/${name}"
    cp -f bin/app.elf "dist/${name}/app.elf"
    cp -f bin/app.hex "dist/${name}/app.hex"

    # Copy BOLOS SDK generated offline APDU script (same format & API_LEVEL as quai-nanos2.apdu!)
    cp -f bin/app.apdu "${out_apdu}"
    echo "Generated ${out_apdu} ($(wc -l < "${out_apdu}") APDU lines) | header: $(sed -n '2p' "${out_apdu}")"
}

build_target "nanos2" "/app/public/ledger-apps/quai-qi-nanos2.apdu"
build_target "flex"   "/app/public/ledger-apps/quai-qi-flex.apdu"
build_target "stax"   "/app/public/ledger-apps/quai-qi-stax.apdu"

echo "=== ALL QUAI QI LEDGER APDU BINARIES (API_LEVEL ${SDK_API_LEVEL}) BUILT SUCCESSFULLY ==="
