#!/bin/sh
# All tests, four at a time. About 15 s.
cd "$(dirname "$0")" && D=$(mktemp -d) && seq 1 18 | xargs -P 4 -I{} sh -c "node test.js {} > $D/{} 2>&1"; for i in $(seq 1 18); do cat "$D/$i"; done | grep -v 'checks passed\|^$'; if grep -l FAIL "$D"/* >/dev/null; then echo 'SOME FAILED'; exit 1; else echo "All passed"; fi
