// Run from a checkout with npm ci completed in all three packages.
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const env = {...process.env}
for (const name of Object.keys(env)) {
  if (/^(SUPABASE_|CLASSORA_|VITE_)/i.test(name)) delete env[name]
}
function check(cmd, ...args) {
  console.log('>', cmd, ...args)
  const windowsNpm = process.platform === 'win32' && cmd === 'npm'
  const result = spawnSync(windowsNpm ? 'cmd.exe' : cmd,
    windowsNpm ? ['/d', '/c', 'npm.cmd', ...args] : args,
    {cwd: root, env, stdio: 'inherit'})
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
for (const dir of ['backend', 'management-portal', 'student-portal']) {
  check('npm', '--prefix', dir, 'run', 'typecheck')
  if (dir !== 'backend') check('npm', '--prefix', dir, 'run', 'build', '--', '--outDir', '.release-test')
}
check(process.execPath, '--test', 'backend/tests/*.test.ts', 'backend/tests/release.mjs', 'management-portal/tests/*.test.mjs')
if (process.argv.includes('--files')) check(process.execPath, '--test', 'backend/tests/classroom-browser.mjs')
else console.log('Synthetic classroom files skipped. Use --files after preparing the fixtures.')
check('npm', '--prefix', 'student-portal', 'run', 'test:board')
