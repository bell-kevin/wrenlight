import { cp, mkdir, rm } from 'node:fs/promises'

await rm('dist', { recursive: true, force: true })
await mkdir('dist/vendor', { recursive: true })
for (const name of ['index.html', 'app.css', 'game', 'wren.svg', 'LICENSE', 'icon.svg', 'lantern.html']) {
  await cp(name, 'dist/' + name, { recursive: true })
}
for (const name of ['three.module.js', 'three.core.js']) {
  await cp('node_modules/three/build/' + name, 'dist/vendor/' + name)
}
await cp('node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', 'dist/vendor/geometry.js')
await cp('node_modules/three/LICENSE', 'dist/vendor/LICENSE-three.txt')
