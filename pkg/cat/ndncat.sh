#!/bin/bash
PKGDIR="$(readlink -f $(dirname "${BASH_SOURCE[0]}"))"
node --import ${PKGDIR}/../../mk/loader.mjs ${PKGDIR}/lib/main_node.js "$@"
