#!/bin/sh
# Rebuilds air3d-wasm.js from air3d.c (needs clang with the wasm32 target and wasm-ld). Two versions: short numbers for speed, long ones for checking.
cd "$(dirname "$0")" && T=$(mktemp -d)
F="--target=wasm32 -O3 -fno-math-errno -fno-trapping-math -fno-signed-zeros -ffinite-math-only -msimd128 -mbulk-memory -nostdlib -fvisibility=hidden -Wl,--no-entry -Wl,--export-dynamic -Wl,-z,stack-size=262144"
clang $F -DREAL=float -o $T/f.wasm air3d.c && clang $F -DREAL=double -o $T/d.wasm air3d.c &&
for K in f:air3d-wasm.js:short d:air3d-wasm-long.js:long; do node -e 'const [t,k]=process.argv.slice(1),[f,out,name]=k.split(":");require("fs").writeFileSync(out,"/* air3d.c compiled to WebAssembly by build.sh */\n(function(r){const w=\""+require("fs").readFileSync(t+"/"+f+".wasm").toString("base64")+"\";if(typeof module!==\"undefined\"&&module.exports)module.exports=w;else(r.AIR3D_WASM=r.AIR3D_WASM||{})."+name+"=w;})(typeof self!==\"undefined\"?self:this);\n")' $T $K; done; ls -l $T; rm -r $T
