import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'

const state = mkdtempSync(join(tmpdir(), 'portfolio-d1-'))
const clean = () => rmSync(state, { recursive: true, force: true })
process.on('exit', clean)
const wrangler = 'node_modules/wrangler/bin/wrangler.js'
const migration = spawnSync(process.execPath, [wrangler, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', state], { stdio: 'inherit' })
if (migration.status !== 0) process.exit(migration.status || 1)
const worker = spawn(process.execPath, [wrangler, 'dev', '--local', '--port', '8787', '--persist-to', state], { stdio: 'inherit' })
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => worker.kill(signal))
worker.on('exit', code => { process.exitCode = code ?? 1 })
