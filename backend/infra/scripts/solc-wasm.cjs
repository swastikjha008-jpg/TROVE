#!/usr/bin/env node
// Offline fallback compiler: lets Forge use the official solc WebAssembly build
// when native binaries cannot be downloaded. Usage: FOUNDRY_SOLC=<this file>.
const path = require('node:path');
const fs = require('node:fs');
const solc = require(require.resolve('solc', { paths: [path.join(__dirname, '../../packages/contracts')] }));

const version = solc.version().replace('.Emscripten.clang', '.Linux.g++');
if (process.argv.includes('--version')) {
  console.log(`solc, the solidity compiler commandline interface\nVersion: ${version}`);
  process.exit(0);
}
const input = fs.readFileSync(0, 'utf8');
process.stdout.write(solc.compile(input));
