import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'

await rm('dist', { recursive: true, force: true })
await mkdir('dist/vendor', { recursive: true })
for (const name of ['index.html', 'app.css', 'game', 'wren.svg', 'LICENSE', 'icon.svg', 'styles.css']) {
  await cp(name, 'dist/' + name, { recursive: true })
}
// Serve both campaigns as .js modules, including on static hosts without a .mjs MIME type.
for (const name of ['lantern.html', 'app.mjs', 'game.mjs', 'scene.mjs']) {
  const source = await readFile(name, 'utf8')
  await writeFile('dist/' + name.replace('.mjs', '.js'), source.replaceAll('.mjs', '.js'))
}
for (const name of ['three.module.js', 'three.core.js']) {
  await cp('node_modules/three/build/' + name, 'dist/vendor/' + name)
}
await cp('node_modules/three/examples/jsm/utils/BufferGeometryUtils.js', 'dist/vendor/geometry.js')
await cp('node_modules/three/LICENSE', 'dist/vendor/LICENSE-three.txt')
