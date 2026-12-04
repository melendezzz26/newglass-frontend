import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

export default function teardown() {
  execFileSync('python', ['-m', 'tests.e2e_server', '--stop'], {
    cwd: process.env.NEWGLASS_E2E_BACKEND_DIR || fileURLToPath(new URL('../../../backend/', import.meta.url)),
    windowsHide: true,
    stdio: 'inherit',
  })
}
