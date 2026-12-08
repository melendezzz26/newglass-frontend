import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, unlinkSync, rmdirSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'

const directory = mkdtempSync(path.join(os.tmpdir(), 'newglass-e2e-tls-'))
const keyPath = path.join(directory, 'key.pem')
const certPath = path.join(directory, 'certificate.pem')
execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256',
  '-nodes', '-days', '1', '-subj', '/CN=api.newglass.test',
  '-addext', 'subjectAltName=DNS:api.newglass.test,IP:127.0.0.1', '-keyout', keyPath, '-out', certPath],
{ stdio: 'ignore' })
const key = readFileSync(keyPath)
const cert = readFileSync(certPath)
unlinkSync(keyPath)
unlinkSync(certPath)
rmdirSync(directory)

https.createServer({ key, cert }, (request, response) => {
  // Test controls and account fixtures never pass through the browser origin.
  if (request.url.startsWith('/__e2e__/')) {
    response.writeHead(404).end()
    return
  }
  const upstream = http.request({ hostname: '127.0.0.1', port: 8017, path: request.url,
    method: request.method, headers: request.headers }, source => {
    response.writeHead(source.statusCode, source.headers)
    source.pipe(response)
  })
  upstream.on('error', () => response.destroy())
  request.pipe(upstream)
}).listen(8443, '127.0.0.1')
