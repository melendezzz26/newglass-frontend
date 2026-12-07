import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

export default function teardown() {
  // Playwright sends SIGTERM on POSIX. Python shuts down before its database.
  // Windows does not support the webServer gracefulShutdown option.
  if (process.platform !== 'win32') return
  execFileSync('python', ['-m', 'tests.e2e_server', '--stop'], {
    cwd: process.env.NEWGLASS_E2E_BACKEND_DIR || fileURLToPath(new URL('../../../backend/', import.meta.url)),
    windowsHide: true,
    stdio: 'inherit',
  })
}
