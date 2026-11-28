import { cp, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

export async function stageApp(root, stage) {
  await import('./prepare-cubism.mjs')
  await mkdir(stage)
  await cp(join(root, 'app'), join(stage, 'app'), {
    recursive: true,
    filter: path => !path.endsWith('.DS_Store') && !path.endsWith('AppIcon.icns') && !path.endsWith('AppIcon.ico'),
  })
  await cp(join(root, 'package.json'), join(stage, 'package.json'))
}
