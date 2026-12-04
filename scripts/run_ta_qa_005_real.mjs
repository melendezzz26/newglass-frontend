import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const backend = [
  path.resolve(frontend, '../newglass-backend-phase1'),
  path.resolve(frontend, '../backend'),
].find(directory => existsSync(path.join(directory, 'tests/e2e_server.py')));

if (process.argv.length !== 2 || !backend) {
  console.error('TA-QA-005 requiere un backend de pruebas hermano y no admite destinos ni argumentos.');
  process.exit(1);
}

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
  !/^(PG|DATABASE_|SECRET_KEY$|.*_PROXY$|VITE_API_URL$|NEWGLASS_E2E_)/i.test(name)));
env.NEWGLASS_E2E_BACKEND_DIR = realpathSync(backend);
env.NEWGLASS_REQUIRE_POSTGRES = '1';
env.PYTHON_DOTENV_DISABLED = '1';
const require = createRequire(import.meta.url);
const run = spawnSync(process.execPath, [require.resolve('@playwright/test/cli'), 'test',
  '--reporter=list', 'ta046-keyboard.spec.js', 'hu012-client-order.spec.js',
  'hu018-bulk-import.spec.js', 'ta036-retazo-personalizado.spec.js'], {
  cwd: frontend,
  env,
  stdio: 'inherit',
  windowsHide: true,
});
if (run.error) console.error('No se pudo iniciar Playwright para TA-QA-005.');
process.exitCode = run.status ?? 1;
