import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, rename, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packager } from '@electron/packager'
import checksums from 'electron/checksums.json' with { type: 'json' }
import { buildInput } from './build-input.mjs'
import { stageApp } from './stage-app.mjs'

if (process.platform !== 'darwin') throw new Error('请在 macOS 上生成 DMG')
const architecture = process.argv[2] ?? 'universal'
if (!['universal', 'arm64', 'x64'].includes(architecture)) {
  throw new Error('支持的架构为 universal、arm64 和 x64')
}

const root = fileURLToPath(new URL('../', import.meta.url))
const manifestPath = join(root, 'package.json')
const { productName, version, devDependencies } = JSON.parse(await readFile(manifestPath, 'utf8'))
const dist = join(root, 'dist')
const work = await mkdtemp(join(tmpdir(), 'siamese-package-'))
const stage = join(work, 'app-source')
const image = join(work, 'disk-image')
const output = join(dist, `Siamese-Cat-${version}-mac-${architecture}.dmg`)
const run = (tool, args) => execFileSync(tool, args, { stdio: 'inherit' })
// hdiutil occasionally reports "Resource busy" on shared build machines.
// A short pause and another attempt is enough.
function runWithRetry(tool, args, attempts = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      return run(tool, args)
    } catch (error) {
      if (attempt >= attempts) throw error
      console.warn(`${tool} failed (attempt ${attempt} of ${attempts}); retrying`)
      execFileSync('sleep', [String(5 * attempt)])
    }
  }
}

try {
  await stageApp(root, stage)
  await mkdir(image)
  await mkdir(dist, { recursive: true })

  const [bundleDirectory] = await packager({
    dir: stage,
    out: join(work, 'packaged'),
    platform: 'darwin',
    arch: architecture,
    electronVersion: devDependencies.electron,
    download: { checksums },
    asar: true,
    prune: false,
    icon: join(root, 'app', 'assets', 'AppIcon'),
    appBundleId: 'com.momeak9.siamese-desktop-pet',
    appCategoryType: 'public.app-category.entertainment',
    darwinDarkModeSupport: true,
  })

  const sourceBundle = join(bundleDirectory, `${productName}.app`)
  const imageBundle = join(image, `${productName}.app`)
  await rename(sourceBundle, imageBundle)
  buildInput(architecture, join(imageBundle, 'Contents', 'Helpers', 'input-activity'))
  for (const notice of ['LICENSE', 'LICENSES.chromium.html']) {
    await cp(join(bundleDirectory, notice), join(imageBundle, 'Contents', 'Resources', notice))
  }
  await symlink('/Applications', join(image, 'Applications'))
  run('codesign', ['--force', '--deep', '--sign', '-', imageBundle])
  run('codesign', ['--verify', '--deep', '--strict', imageBundle])
  const temporaryDmg = join(work, 'Siamese-Cat.dmg')
  runWithRetry('hdiutil', ['create', '-ov', '-volname', productName, '-fs', 'HFS+', '-format', 'ULMO', '-srcfolder', image, temporaryDmg])
  run('hdiutil', ['verify', temporaryDmg])
  await rename(temporaryDmg, output)
  console.log(output)
} finally {
  await rm(work, { recursive: true, force: true })
}
