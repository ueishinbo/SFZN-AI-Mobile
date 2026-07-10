import { mkdir, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const serverDirectory = resolve('dist/server')

await Promise.all([
  rm(resolve('dist/assets'), { recursive: true, force: true }),
  rm(resolve('dist/index.html'), { force: true }),
])
await mkdir(serverDirectory, { recursive: true })
await writeFile(
  resolve(serverDirectory, 'index.js'),
  `export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request)

    if (response.status !== 404) {
      return response
    }

    const url = new URL(request.url)
    url.pathname = '/index.html'
    return env.ASSETS.fetch(new Request(url, request))
  },
}\n`,
)

await writeFile(
  resolve(serverDirectory, 'wrangler.json'),
  `${JSON.stringify(
    {
      name: 'sfzn-ai-mobile',
      compatibility_date: '2026-05-15',
      compatibility_flags: ['nodejs_compat'],
      main: 'index.js',
      no_bundle: true,
      rules: [{ type: 'ESModule', globs: ['**/*.js', '**/*.mjs'] }],
      assets: { directory: '../client' },
    },
    null,
    2,
  )}\n`,
)
