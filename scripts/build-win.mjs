import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packager } from '@electron/packager'
import checksums from 'electron/checksums.json' with { type: 'json' }
import { buildInput } from './build-input.mjs'
import { stageApp } from './stage-app.mjs'

const archiveFormat = process.argv[2] ?? 'zip'
if (!['zip', '7z'].includes(archiveFormat)) {
  throw new Error('支持的压缩格式为 zip 和 7z')
}
// The archives need bsdtar (libarchive). macOS and Windows ship it as `tar`;
// on Linux, or to use another build, point BSDTAR at it. On Windows, prefer
// the system copy over GNU tar from Git, which cannot write zip or 7z.
const bsdtar = process.env.BSDTAR
  || (process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar')

const root = fileURLToPath(new URL('../', import.meta.url))
const { version, devDependencies } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const dist = join(root, 'dist')
await mkdir(dist, { recursive: true })
const work = await mkdtemp(join(dist, 'win-package-'))
try {
  const stage = join(work, 'app-source')
  await stageApp(root, stage)
  const helper = join(work, 'input-activity.exe')
  buildInput('x64', helper, 'win32')
  const [folder] = await packager({
    dir: stage, out: work, platform: 'win32', arch: 'x64', asar: true, prune: false,
    electronVersion: devDependencies.electron, download: { checksums }, executableName: 'Siamese-Cat',
    icon: join(root, 'app', 'assets', 'AppIcon.ico'),
    extraResource: [helper, join(root, 'app', 'assets', 'AppIcon.ico')],
  })
  await rename(folder, join(work, 'Siamese-Cat'))
  const archive = `Siamese-Cat-${version}-win-x64.${archiveFormat}`
  const archiveOptions = archiveFormat === '7z'
    ? ['--format=7zip', '--options', '7zip:compression=lzma2,7zip:compression-level=9']
    : ['-a']
  execFileSync(bsdtar, [...archiveOptions, '-cf', join(work, archive), '-C', work, 'Siamese-Cat'], { stdio: 'inherit' })
  await rename(join(work, archive), join(dist, archive))
  console.log(join(dist, archive))
} finally {
  await rm(work, { recursive: true, force: true })
}
