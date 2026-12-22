import { build } from 'esbuild'
import { readFile, writeFile, mkdtemp, unlink, rmdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

async function bundle() {
  try {
    const output = await build({
      entryPoints: ['game.js'], bundle: true, write: false, minify: true,
      format: 'iife', legalComments: 'inline'
    })
    return output.outputFiles[0].text
  } catch (error) {
    // Some Windows sandboxes disallow the esbuild service's named pipes.
    if (process.platform !== 'win32' || error.code !== 'EPERM' || error.syscall !== 'spawn') throw error
    const binary = createRequire(import.meta.url).resolve(`@esbuild/win32-${process.arch}/esbuild.exe`)
    const dir = await mkdtemp(join(tmpdir(), 'pruva-'))
    const file = join(dir, 'game.js')
    try {
      execFileSync(binary, ['game.js', '--bundle', '--minify', '--format=iife', '--legal-comments=inline',
        '--outfile=' + file], { stdio: 'inherit', windowsHide: true })
      return await readFile(file, 'utf8')
    } finally {
      await unlink(file).catch(error => { if (error.code !== 'ENOENT') throw error })
      await rmdir(dir)
    }
  }
}
const shell = await readFile('index.template.html', 'utf8')
const script = (await bundle()).replaceAll('</script', '<\\/script')
await writeFile('Pruva.html', shell.replace('/*GAME*/', () => script))
