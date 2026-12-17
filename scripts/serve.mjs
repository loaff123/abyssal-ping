// Keep the release playable with only Node and dist/, even without pnpm or network access.
import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
}

// Only the static release bundle gets a URL. Do not join request paths onto the filesystem.
export async function serve(port = 4177) {
  const files = new Map()
  const names = ['index.html', 'sonde.svg']
  for (const entry of await readdir(join(root, 'assets'), { withFileTypes: true })) {
    if (entry.isFile() && ['.js', '.css'].includes(extname(entry.name))) names.push('assets/' + entry.name)
  }
  for (const name of names)
    files.set('/' + name, { type: mime[extname(name)], body: await readFile(join(root, name)) })
  files.set('/', files.get('/index.html'))
  const server = createServer((req, res) => {
    const asset = files.get(req.url.split('?')[0])
    if (!asset || (req.method !== 'GET' && req.method !== 'HEAD')) {
      res.writeHead(asset ? 405 : 404).end()
      return
    }
    res.writeHead(200, {
      'Content-Type': asset.type,
      'Content-Length': asset.body.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(req.method === 'HEAD' ? undefined : asset.body)
  })
  await new Promise((ok, fail) => {
    const listen = (p) => server.listen(p, '127.0.0.1')
    server.once('listening', ok)
    server.once('error', (e) => {
      if (e.code !== 'EADDRINUSE') return fail(e)
      server.once('error', fail)
      listen(0)
    })
    listen(port)
  })
  const url = 'http://127.0.0.1:' + server.address().port + '/'
  return { url, close: () => new Promise((resolve) => server.close(resolve)) }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { url, close } = await serve()
  if (process.argv.includes('--check')) {
    try {
      const index = await fetch(url)
      const html = await index.text()
      const assets = Array.from(html.matchAll(/(?:href|src)="([^"]+)"/g), (m) => new URL(m[1], url))
      if (!index.ok || !assets.some((a) => a.pathname.endsWith('.js'))) throw Error('Invalid release page')
      for (const asset of assets) {
        if (asset.origin !== new URL(url).origin) throw Error('Unexpected external asset')
        const res = await fetch(asset)
        if (!res.ok || !(await res.arrayBuffer()).byteLength) throw Error('Missing ' + asset.pathname)
      }
      console.log('ABYSSAL PING   ' + url + '   index and ' + assets.length + ' assets OK')
    } finally {
      await close()
    }
  } else {
    console.log('ABYSSAL PING   ' + url + '\nKeep this window open. Press Ctrl+C to stop.')
    if (process.platform === 'win32' && !process.argv.includes('--no-open')) {
      const manual = () => console.log('Open the local address above in a browser.')
      const child = spawn('cmd.exe', ['/d', '/c', 'start', '', url], { windowsHide: true, stdio: 'ignore' })
      child.on('error', manual)
      child.on('exit', (code) => {
        if (code) manual()
      })
    }
  }
}
