import { build } from 'esbuild'
import {
  cpSync,
  copyFileSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  existsSync,
  rmSync,
} from 'node:fs'
import { gzipSync } from 'node:zlib'

if (existsSync('dist')) rmSync('dist', { recursive: true })
cpSync('public', 'dist', {
  recursive: true,
  filter: (src) => !src.endsWith('sky.webp'),
})
for (let i = 0; i < 78; i++)
  if (!existsSync('dist/cards/' + i + '.webp')) throw Error('Missing card ' + i)
for (const font of ['cormorant-garamond', 'be-vietnam-pro'])
  copyFileSync(
    'node_modules/@fontsource/' + font + '/LICENSE',
    'dist/' + font + '-license.txt',
  )
copyFileSync('node_modules/three/LICENSE', 'dist/three-license.txt')
await build({
  entryPoints: ['src/app.js'],
  outdir: 'dist',
  bundle: true,
  format: 'esm',
  splitting: true,
  external: ['/temple.webp'],
  loader: { '.woff2': 'file', '.woff': 'file' },
  target: 'es2020',
  minify: true,
  legalComments: 'eof',
})
for (const name of readdirSync('dist').filter((n) => /\.(js|css)$/.test(n))) {
  writeFileSync(
    'dist/' + name + '.gz',
    gzipSync(readFileSync('dist/' + name), { level: 9 }),
  )
}
