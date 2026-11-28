import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export function buildInput(architecture, output, platform = 'darwin') {
  mkdirSync(dirname(output), { recursive: true })
  if (platform === 'win32') {
    if (architecture !== 'x64') throw new Error('Windows 版本目前支持 x64')
    const source = fileURLToPath(new URL('../native/input_windows.go', import.meta.url))
    execFileSync('go', ['build', '-trimpath', '-ldflags=-s -w -H=windowsgui', '-o', output, source], {
      stdio: 'inherit', env: { ...process.env, GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0' },
    })
    return
  }
  const architectures = architecture === 'universal' ? ['arm64', 'x86_64']
    : [architecture === 'x64' ? 'x86_64' : architecture]
  const source = fileURLToPath(new URL('../native/input-activity.c', import.meta.url))
  execFileSync('xcrun', ['clang', ...architectures.flatMap(arch => ['-arch', arch]),
    '-mmacosx-version-min=13.0', '-Os', '-Wall', '-Wextra', source,
    '-framework', 'ApplicationServices', '-o', output], { stdio: 'inherit' })
}

if (['darwin', 'win32'].includes(process.platform) && process.argv[1] === fileURLToPath(import.meta.url)) {
  const name = process.platform === 'win32' ? 'input-activity.exe' : 'input-activity'
  buildInput(process.arch, fileURLToPath(new URL('../dist/dev/' + name, import.meta.url)), process.platform)
}
