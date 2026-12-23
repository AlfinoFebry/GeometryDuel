// Run on the development machine. A ping checks the WebSocket proxy without
// entering the queue or taking another player's match.
import { WebSocket } from 'ws'
import assert from 'node:assert/strict'

const site = new URL(process.argv[2] || 'https://inkduel.alfino.dev')
assert.ok(['http:', 'https:'].includes(site.protocol), 'Use an HTTP or HTTPS URL')
const socket = new URL('/match', site)
socket.protocol = site.protocol === 'https:' ? 'wss:' : 'ws:'

try {
  for (const [path, marker] of [['/healthz', 'ink-duel ok'], ['/', 'Ink Duel'], ['/app.js', '/match']]) {
    const response = await fetch(new URL(path, site), {redirect: 'error', signal: AbortSignal.timeout(10000)})
    assert.equal(response.status, 200, path + ' returned HTTP ' + response.status)
    assert.ok((await response.text()).includes(marker), path + ' does not look like Ink Duel')
  }
  console.log('Game and health check passed at ' + site.origin)
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(socket, {origin: site.origin, handshakeTimeout: 8000})
    const timeout = setTimeout(() => {
      reject(new Error('WebSocket ping timed out'))
      ws.terminate()
    }, 10000)
    ws.once('open', () => ws.ping('ink-duel'))
    ws.once('pong', payload => {
      if (payload.toString() === 'ink-duel') resolve()
      else reject(new Error('Unexpected ping reply'))
      ws.close()
    })
    ws.once('error', reject)
    ws.once('close', code => {
      clearTimeout(timeout)
      reject(new Error('Socket closed before pong, code ' + code))
    })
  })
  console.log('WebSocket ping passed at ' + socket.href)
} catch (error) {
  console.error('Deployment check failed:', error.cause?.message || error.message)
  process.exitCode = 1
}
