// Vitest loads itself twice, and every suite fails, when the working directory has a
// lowercase drive letter (as VS Code terminals on Windows can). Restore the uppercase one.
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const cwd = process.cwd().replace(/^[a-z]:/, d => d.toUpperCase())
const r = spawnSync(process.execPath, [join(cwd, 'node_modules/vitest/vitest.mjs'), 'run', ...process.argv.slice(2)], { cwd, stdio: 'inherit' })
process.exit(r.status ?? 1)
