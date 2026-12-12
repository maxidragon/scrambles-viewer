#!/usr/bin/env bash
# Builds the scrambles ZIP the load-and-unlock flow picks, at the path given as $1.
# It holds two PDFs: one named like TNoodle's PDF for Pyraminx Round 1 Set A of
# WLSListopadII2026 (encrypted, password "set-a-passcode"), and one that matches
# no set, so the app reports "Matched 1 of 2".
set -euo pipefail
out_arg="${1:?usage: make-fixture.sh <out.zip>}"
out="$(cd "$(dirname "$out_arg")" && pwd)/$(basename "$out_arg")"
fixtures="$(cd "$(dirname "$0")/.." && pwd)/desktop/tests/fixtures"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$fixtures/encrypted.pdf" "$work/WLS Listopad II 2026 - Pyraminx Round 1 Scramble Set A.pdf"
cp "$fixtures/plain.pdf" "$work/WLS Listopad II 2026 - Computer Display PDF.pdf"
rm -f "$out"
(cd "$work" && zip -q "$out" ./*.pdf)
