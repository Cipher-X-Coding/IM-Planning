import { defineConfig, Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'

function systemUpdaterPlugin(): Plugin {
  return {
    name: 'im-system-updater',
    configureServer(server) {
      server.middlewares.use('/api/system/check-update', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        try {
          execSync('git fetch origin main --quiet', { stdio: 'pipe', timeout: 15000 })
          const behindRaw = execSync('git rev-list --count HEAD..origin/main', {
            stdio: 'pipe',
            encoding: 'utf-8',
          }).trim()
          const behindCount = Number(behindRaw) || 0
          const currentCommit = execSync('git rev-parse --short HEAD', {
            stdio: 'pipe',
            encoding: 'utf-8',
          }).trim()
          const latestCommit = execSync('git rev-parse --short origin/main', {
            stdio: 'pipe',
            encoding: 'utf-8',
          }).trim()
          res.end(
            JSON.stringify({
              ok: true,
              upToDate: behindCount === 0,
              behindCount,
              currentCommit,
              latestCommit,
            })
          )
        } catch (err) {
          res.statusCode = 500
          res.end(
            JSON.stringify({
              ok: false,
              error: err instanceof Error ? err.message : 'خطا در بررسی نسخه',
            })
          )
        }
      })

      server.middlewares.use('/api/mizito/upload', async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
          return
        }
        const token = String(req.headers['x-mizito-token'] || '')
        if (!token) {
          res.statusCode = 400
          res.end(JSON.stringify({ ok: false, error: 'missing token' }))
          return
        }
        try {
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(chunk as Buffer)
          const raw = Buffer.concat(chunks)
          const upstream = await fetch('https://app.mizito.ir/api/content/upload', {
            method: 'POST',
            headers: {
              'content-type': String(req.headers['content-type'] || 'multipart/form-data'),
              'x-token': token,
            },
            body: raw,
          })
          const text = await upstream.text()
          res.statusCode = upstream.status
          res.end(text)
        } catch (err) {
          res.statusCode = 502
          res.end(
            JSON.stringify({
              ok: false,
              error: err instanceof Error ? err.message : 'خطا در آپلود فایل در میزیتو',
            })
          )
        }
      })

      server.middlewares.use('/api/mizito/call', async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
          return
        }
        try {
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(chunk as Buffer)
          const body = JSON.parse(Buffer.concat(chunks).toString('utf-8') || '{}')
          const method = String(body.method || '')
          const token = String(body.token || '')
          if (!/^[A-Za-z]+\.[A-Za-z]+$/.test(method)) {
            res.statusCode = 400
            res.end(JSON.stringify({ ok: false, error: 'invalid method name' }))
            return
          }
          if (!token) {
            res.statusCode = 400
            res.end(JSON.stringify({ ok: false, error: 'missing token' }))
            return
          }
          const upstream = await fetch(`https://app.mizito.ir/api/${method}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-token': token,
            },
            body: JSON.stringify(body.payload ?? {}),
          })
          const text = await upstream.text()
          res.statusCode = upstream.status
          res.end(text)
        } catch (err) {
          res.statusCode = 502
          res.end(
            JSON.stringify({
              ok: false,
              error: err instanceof Error ? err.message : 'خطا در ارتباط با میزیتو',
            })
          )
        }
      })

      server.middlewares.use('/api/system/apply-update', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }))
          return
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        try {
          const pullOut = execSync('git pull origin main', {
            stdio: 'pipe',
            encoding: 'utf-8',
            timeout: 30000,
          })
          if (pullOut.includes('package.json') || pullOut.includes('package-lock.json')) {
            execSync('npm install', { stdio: 'pipe', timeout: 120000 })
          }
          res.end(JSON.stringify({ ok: true, message: 'به‌روزرسانی با موفقیت انجام شد.' }))
        } catch (err) {
          res.statusCode = 500
          res.end(
            JSON.stringify({
              ok: false,
              error: err instanceof Error ? err.message : 'خطا در دریافت به‌روزرسانی',
            })
          )
        }
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), systemUpdaterPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
  },
})
