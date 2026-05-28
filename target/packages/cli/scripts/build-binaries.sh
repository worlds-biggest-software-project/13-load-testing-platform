#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PKG_DIR="$(dirname "$SCRIPT_DIR")"
OUT_DIR="$PKG_DIR/binaries"

echo "Building CLI binaries..."

mkdir -p "$OUT_DIR"

if command -v bun &>/dev/null; then
  echo "Using bun compile..."
  bun build "$PKG_DIR/dist/index.js" --compile --outfile "$OUT_DIR/load-test"
  echo "Binary created: $OUT_DIR/load-test"
else
  echo "bun not found. Falling back to esbuild bundle..."
  npx esbuild "$PKG_DIR/dist/index.js" \
    --bundle \
    --platform=node \
    --target=node22 \
    --outfile="$OUT_DIR/load-test.cjs" \
    --format=cjs \
    --external:@anthropic-ai/sdk
  echo "Bundle created: $OUT_DIR/load-test.cjs"
  echo "Run with: node $OUT_DIR/load-test.cjs"
fi
