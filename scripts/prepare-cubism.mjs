import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const vendor = new URL('../app/vendor/', import.meta.url)
const core = new URL('live2dcubismcore.min.js', vendor)
const source = 'https://cubism.live2d.com/sdk-web/core/06/live2dcubismcore.min.js'
const expected = '8741f739779b5d5210872bd3d7d99f0f1e56e6c87409e7d26d6bb4b80aa1ef47'
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

const cached = await readFile(core).catch((error) => {
  if (error.code !== 'ENOENT') throw error
})
if (!cached || sha256(cached) !== expected) {
  const response = await fetch(source, { signal: AbortSignal.timeout(45_000) })
  if (!response.ok) throw new Error(`Cubism Core 下载失败 (${response.status})`)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (sha256(bytes) !== expected) throw new Error('Cubism Core 校验失败')
  await mkdir(vendor, { recursive: true })
  await writeFile(core, bytes)
}
