import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
const output = await build({
  entryPoints: ['game.js'], bundle: true, write: false, minify: true,
  format: 'iife', legalComments: 'inline'
})
const shell = await readFile('index.template.html', 'utf8')
const script = output.outputFiles[0].text.replaceAll('</script', '<\\/script')
await writeFile('Pruva.html', shell.replace('/*GAME*/', () => script))
