#!/bin/sh
# Rebuilds air-wasm.js from air.c (needs clang with the wasm32 target and wasm-ld)
cd "$(dirname "$0")" && T=$(mktemp -d)
clang --target=wasm32 -O3 -fno-math-errno -fno-trapping-math -fno-signed-zeros -msimd128 -mbulk-memory -nostdlib -fvisibility=hidden -Wl,--no-entry -Wl,--export-dynamic -Wl,-z,stack-size=65536 -o $T/a.wasm air.c &&
node -e 'require("fs").writeFileSync("air-wasm.js","/* air.c compiled to WebAssembly by build.sh */\n(function(r){const w=\""+require("fs").readFileSync(process.argv[1]).toString("base64")+"\";if(typeof module!==\"undefined\"&&module.exports)module.exports=w;else r.SAUNA_WASM=w;})(typeof self!==\"undefined\"?self:this);\n")' $T/a.wasm; ls -l $T air-wasm.js; rm -r $T
