#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const result = spawnSync(process.env.INFINITE_ASSET_PYTHON || 'python', [fileURLToPath(new URL('../scripts/convert-assets.py', import.meta.url)), 'unreal', ...process.argv.slice(2)], { stdio: 'inherit' });
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
