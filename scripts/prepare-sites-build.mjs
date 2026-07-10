import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { extname, relative, resolve, sep } from 'node:path'

const distDirectory = resolve('dist')
const serverDirectory = resolve('dist/server')
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
}

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []

  for (const entry of entries) {
    if (entry.name === 'server' || entry.name === '.openai') continue

    const absolutePath = resolve(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(absolutePath)))
      continue
    }

    const route = `/${relative(distDirectory, absolutePath).split(sep).join('/')}`
    const body = await readFile(absolutePath, 'utf8')
    files.push([route, { body, contentType: contentTypes[extname(entry.name)] ?? 'text/plain; charset=utf-8' }])
  }

  return files
}

const files = await collectFiles(distDirectory)
const serializedFiles = JSON.stringify(files)

await mkdir(serverDirectory, { recursive: true })
await writeFile(
  resolve(serverDirectory, 'index.js'),
  `const files = new Map(${serializedFiles})

export default {
  async fetch(request) {
    const url = new URL(request.url)
    const file = files.get(url.pathname) ?? files.get('/index.html')
    const headers = {
      'content-type': file.contentType,
      'cache-control': url.pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
    }

    return new Response(request.method === 'HEAD' ? null : file.body, { status: 200, headers })
  },
}\n`,
)
