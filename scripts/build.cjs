// Stockwise serves plain HTML/CSS/JS directly; this build validates source rather than bundling it.
const { spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const root = join(__dirname, '..');
process.chdir(root);
for (const name of ['web/index.html', 'web/styles.css', 'web/app.js', 'web/favicon.svg', 'app/main.py']) {
  if (!existsSync(name)) throw new Error(`Missing source file: ${name}`);
}
const js = spawnSync(process.execPath, ['--check', 'web/app.js'], { stdio: 'inherit' });
if (js.status !== 0) process.exit(1);
console.log('JavaScript syntax and required assets: OK');
const candidates = [process.env.PYTHON, join(root, '.venv', 'Scripts', 'python.exe'), join(root, '.venv', 'bin', 'python'), 'python3', 'python', 'py'].filter(Boolean);
for (const cmd of candidates) {
  const result = spawnSync(cmd, ['-m', 'compileall', '-q', 'app', 'tests'], { stdio: 'inherit' });
  if (result.error && result.error.code === 'ENOENT') continue;
  if (result.status !== 0) process.exit(1);
  console.log('Python source compilation: OK');
  process.exit(0);
}
console.error('Python not found. Install Python or set PYTHON to its executable.');
process.exit(1);
