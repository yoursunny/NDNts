#!/bin/bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"/..
ROOTDIR=$(pwd)

corepack pnpm -r --filter='./pkg/**' --reporter-hide-prefix exec -- bash -c "node ${ROOTDIR}/mk/make-pkg-tsconfig.mjs"
node mk/make-solution-tsconfig.mjs
