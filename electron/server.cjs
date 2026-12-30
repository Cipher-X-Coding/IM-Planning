/**
 * سرور نهفتهٔ Electron برای «مسترپلن» — همین منطق vite.config.ts (پروکسی میزیتو + آپدیت)
 * تا اپ نصب‌شده بدون ترمینال و بدون وابستگی به سرور dev کار کند.
 * اگر چیزی اینجا تغییر کرد، vite.config.ts را هم هم‌راستا نگه دارید.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

function run(cmd, timeoutMs = 60000) {
  try {
    const out = execSync(cmd, {
      stdio: 'pipe',
      encoding: 'utf-8',
      timeout: timeoutMs,
      maxBuffer: 10 * 1024 * 1024,
    });
    return { ok: true, out: String(out || '').trim() };
  } catch (err) {
    const e = err || {};
    const detail = [e.stderr, e.stdout, e.message].filter(Boolean).join('\n').trim();
    return { ok: false, out: detail.split('\n').slice(-12).join('\n') };
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function asJson(status, contentType, text, url) {
  const trimmed = (text || '').trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return text;
  const looksHtml = /<\s*(html|!doctype|body)/i.test(trimmed);
  return JSON.stringify({
    ok: false,
    upstreamStatus: status,
    upstreamType: contentType,
    upstreamUrl: url || '',
    error: looksHtml
      ? 'میزیتو به‌جای JSON یک صفحه HTML داد (معمولاً یعنی مسیر یا نشست نامعتبر است).'
      : 'پاسخ غیرJSON از میزیتو.',
    body: trimmed.slice(0, 400),
  });
}

const cleanToken = (raw) =>
  String(raw || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, '');
const hostFrom = (raw) => {
  const v = String(raw || '').trim().replace(/\/+$/, '');
  if (!v) return 'https://app.mizito.ir';
  return /^https:\/\//.test(v) ? v : `https://${v}`;
};
const mizitoHeaders = (token, contentType) => ({
  'content-type': contentType,
  accept: 'application/json, text/plain, */*',
  'x-token': token,
});
const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
// اگر وضعیت 2xx نباشد یا بدنه JSON نباشد، پاسخ «بد» است و باید با هدر دیگر تکرار شود
const isBadMizitoResponse = (status, text) =>
  status < 200 || status >= 300 || !/^\s*[{\[]/.test(String(text || ''));

/** مسیرهای API؛ false اگر رسیدگی نشد */
async function handleApi(req, res, opts) {
  const u = new URL(req.url, 'http://127.0.0.1');
  const pathname = u.pathname;

  /* ---------- آپدیت سیستم ---------- */
  if (pathname === '/api/system/check-update') {
    if (opts.isPackaged) {
      return json(res, 200, {
        ok: true,
        branch: 'desktop',
        desktop: true,
        upToDate: true,
        behindCount: 0,
        aheadCount: 0,
        dirty: false,
        currentCommit: opts.appVersion,
        latestCommit: opts.appVersion,
        message: 'نسخهٔ نصب‌شده است؛ به‌روزرسانی‌ها خودکار با ریلیز جدید انجام می‌شود.',
      });
    }
    try {
      const branch = run('git rev-parse --abbrev-ref HEAD').out || 'unknown';
      const fetch = run('git fetch origin main --quiet --prune', 20000);
      if (!fetch.ok) {
        return json(res, 500, { ok: false, branch, error: 'دریافت اطلاعات از گیت‌هاب ناموفق بود.', log: fetch.out });
      }
      const behind = Number(run('git rev-list --count HEAD..origin/main').out) || 0;
      const ahead = Number(run('git rev-list --count origin/main..HEAD').out) || 0;
      const dirty = Boolean(run('git status --porcelain').out);
      return json(res, 200, {
        ok: true,
        branch,
        upToDate: behind === 0,
        behindCount: behind,
        aheadCount: ahead,
        diverged: behind > 0 && ahead > 0,
        dirty,
        currentCommit: run('git rev-parse --short HEAD').out,
        latestCommit: run('git rev-parse --short origin/main').out,
      });
    } catch (err) {
      return json(res, 500, { ok: false, error: err instanceof Error ? err.message : 'خطا در بررسی نسخه' });
    }
  }

  if (pathname === '/api/system/apply-update') {
    if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' });
    if (opts.isPackaged) {
      return json(res, 400, {
        ok: false,
        error: 'این نسخهٔ نصب‌شده است؛ برای به‌روزرسانی، ریلیز جدید را از گیت‌هاب نصب کنید (یا صبر کنید خودکار اعمال شود).',
      });
    }
    const steps = [];
    const log = (label, r) => steps.push(`${r.ok ? '✓' : '✗'} ${label}${r.out ? `\n${r.out}` : ''}`);
    try {
      const branch = run('git rev-parse --abbrev-ref HEAD').out || 'unknown';
      steps.push(`• شاخه فعلی: ${branch}`);
      const dirty = Boolean(run('git status --porcelain').out);
      let stashed = false;
      if (dirty) {
        const st = run('git stash push --include-untracked -m "masterplan-auto-update"');
        log('ذخیره تغییرات محلی (stash)', st);
        stashed = st.ok;
        if (!st.ok) return json(res, 500, { ok: false, branch, steps, error: st.out });
      }
      const fetch = run('git fetch origin main --quiet --prune', 30000);
      log('git fetch origin main', fetch);
      if (!fetch.ok) {
        if (stashed) log('بازگردانی تغییرات محلی', run('git stash pop'));
        return json(res, 500, {
          ok: false,
          branch,
          steps,
          error: fetch.out + '\n\nراهنمایی: اگر خطای authentication دیدید یعنی دسترسی گیت‌هاب این کامپیوتر باید دوباره وارد شود.',
        });
      }
      const pull = run(
        'git merge --ff-only FETCH_HEAD 2>&1',
        60000
      );
      log('git pull origin main', pull);
      if (stashed) log('بازگردانی تغییرات محلی (stash pop)', run('git stash pop', 30000));
      if (!pull.ok) {
        return json(res, 500, {
          ok: false,
          branch,
          steps,
          error:
            pull.out +
            '\n\nراهنمایی: آپدیت فقط به‌صورت «fast-forward» اعمال می‌شود (بدون commit ادغام محلی و بدون نیاز به تنظیم نام/ایمیل گیت). اگر خطای «non-fast-forward» یا «diverged» دیدید یعنی این پوشه commit‌های محلی دارد که در main نیستند: آن‌ها را حفظ و push کنید؛ یا اگر مطمئنید commit‌های محلی مهم نیستند، در ترمینال `git reset --hard origin/main` را بزنید (این commit‌های محلی را پاک می‌کند) و دوباره «npm run dev» را اجرا کنید.',
        });
      }
      const needInstall = /package(-lock)?\.json/.test(pull.out);
      if (needInstall) {
        const inst = run('npm install --no-audit --no-fund', 240000);
        log('npm install', inst);
        if (!inst.ok) return json(res, 500, { ok: false, branch, steps, error: inst.out });
      } else {
        steps.push('• نیازی به npm install نبود.');
      }
      return json(res, 200, {
        ok: true,
        branch,
        steps,
        message: 'به‌روزرسانی با موفقیت انجام شد.',
        newCommit: run('git rev-parse --short HEAD').out,
      });
    } catch (err) {
      return json(res, 500, { ok: false, steps, error: err instanceof Error ? err.message : 'خطای نامشخص در آپدیت' });
    }
  }

  /* ---------- پروکسی میزیتو ---------- */
  if (pathname === '/api/mizito/ping') {
    return json(res, 200, { ok: true, mizitoProxy: true, node: process.version, time: new Date().toISOString() });
  }

  if (pathname === '/api/mizito/probe') {
    if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' });
    try {
      const body = JSON.parse((await readBody(req)).toString('utf-8') || '{}');
      const token = cleanToken(body.token);
      if (!token) return json(res, 400, { ok: false, error: 'missing token' });
      const attempts = [
        { label: 'GET app.mizito.ir/ (کنترل: بدون توکن)', url: 'https://app.mizito.ir/', init: { method: 'GET' } },
        { label: 'POST app.mizito.ir حداقل هدر', url: 'https://app.mizito.ir/api/workspace/userId', init: { method: 'POST', headers: mizitoHeaders(token, 'application/json'), body: '{}' } },
        { label: 'POST app.mizito.ir + User-Agent کروم', url: 'https://app.mizito.ir/api/workspace/userId', init: { method: 'POST', headers: { ...mizitoHeaders(token, 'application/json'), 'user-agent': CHROME_UA }, body: '{}' } },
        { label: 'POST office.mizito.ir حداقل هدر', url: 'https://office.mizito.ir/api/workspace/userId', init: { method: 'POST', headers: mizitoHeaders(token, 'application/json'), body: '{}' } },
        { label: 'POST office.mizito.ir + User-Agent کروم', url: 'https://office.mizito.ir/api/workspace/userId', init: { method: 'POST', headers: { ...mizitoHeaders(token, 'application/json'), 'user-agent': CHROME_UA }, body: '{}' } },
      ];
      const results = [];
      for (const a of attempts) {
        try {
          const r = await fetch(a.url, a.init);
          const t = await r.text();
          const isJson = t.trim().startsWith('{');
          results.push({
            label: a.label,
            status: r.status,
            type: r.headers.get('content-type') || '',
            json: isJson,
            preview: isJson ? t.slice(0, 160) : t.replace(/\s+/g, ' ').slice(0, 120),
          });
        } catch (err) {
          results.push({ label: a.label, status: 0, type: 'network-error', json: false, preview: err instanceof Error ? err.message : String(err) });
        }
      }
      const working = results.find((r) => r.json && r.status === 200);
      return json(res, 200, {
        ok: true,
        tokenLength: token.length,
        tokenStart: `${token.slice(0, 6)}…${token.slice(-4)}`,
        workingUrl: working ? working.label : null,
        results,
      });
    } catch (err) {
      return json(res, 500, { ok: false, error: err instanceof Error ? err.message : 'خطا در تشخیص' });
    }
  }

  if (pathname === '/api/mizito/upload') {
    if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' });
    const token = cleanToken(req.headers['x-mizito-token']);
    const apiHost = hostFrom(req.headers['x-mizito-host']);
    if (!token) return json(res, 400, { ok: false, error: 'missing token' });
    try {
      const raw = await readBody(req);
      let upstream = await fetch(`${apiHost}/api/content/upload`, {
        method: 'POST',
        headers: mizitoHeaders(token, String(req.headers['content-type'] || 'multipart/form-data')),
        body: raw,
      });
      let text = await upstream.text();
      if (isBadMizitoResponse(upstream.status, text)) {
        console.log(`[mizito-proxy] POST ${apiHost}/api/content/upload (بدون UA کروم) → HTTP ${upstream.status} :: ${text.replace(/\s+/g, ' ').slice(0, 200)}`);
        // لبهٔ میزیتو گاهی هدر ساده را رد می‌کند؛ با User-Agent کروم دوباره امتحان کن
        const retry = await fetch(`${apiHost}/api/content/upload`, {
          method: 'POST',
          headers: {
            ...mizitoHeaders(token, String(req.headers['content-type'] || 'multipart/form-data')),
            'user-agent': CHROME_UA,
          },
          body: raw,
        });
        const retryText = await retry.text();
        if (!isBadMizitoResponse(retry.status, retryText)) {
          console.log(`[mizito-proxy] تلاش با UA کروم موفق شد → HTTP ${retry.status}`);
          upstream = retry;
          text = retryText;
        } else {
          console.log(`[mizito-proxy] تلاش با UA کروم هم رد شد → HTTP ${retry.status} :: ${retryText.replace(/\s+/g, ' ').slice(0, 200)}`);
        }
      }
      res.statusCode = upstream.status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(asJson(upstream.status, upstream.headers.get('content-type') || '', text, `${apiHost}/api/content/upload`));
      return true;
    } catch (err) {
      return json(res, 502, { ok: false, error: err instanceof Error ? err.message : 'خطا در ارتباط با میزیتو' });
    }
  }

  if (pathname === '/api/mizito/call') {
    if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Method not allowed' });
    try {
      const body = JSON.parse((await readBody(req)).toString('utf-8') || '{}');
      const method = String(body.method || '');
      const token = cleanToken(body.token);
      const apiHost = hostFrom(body.apiHost);
      if (!/^[A-Za-z]+\.[A-Za-z]+$/.test(method)) {
        return json(res, 400, { ok: false, error: 'invalid method name' });
      }
      if (!token) return json(res, 400, { ok: false, error: 'missing token' });
      const url = `${apiHost}/api/${method.replace('.', '/')}`;
      const callBody = JSON.stringify(body.payload ?? {});
      let upstream = await fetch(url, {
        method: 'POST',
        headers: mizitoHeaders(token, 'application/json'),
        body: callBody,
      });
      let text = await upstream.text();
      if (isBadMizitoResponse(upstream.status, text)) {
        console.log(`[mizito-proxy] POST ${url} (بدون UA کروم) → HTTP ${upstream.status} :: ${text.replace(/\s+/g, ' ').slice(0, 200)}`);
        // لبهٔ میزیتو گاهی هدر ساده را رد می‌کند؛ با User-Agent کروم دوباره امتحان کن
        const retry = await fetch(url, {
          method: 'POST',
          headers: { ...mizitoHeaders(token, 'application/json'), 'user-agent': CHROME_UA },
          body: callBody,
        });
        const retryText = await retry.text();
        if (!isBadMizitoResponse(retry.status, retryText)) {
          console.log(`[mizito-proxy] تلاش با UA کروم موفق شد → HTTP ${retry.status}`);
          upstream = retry;
          text = retryText;
        } else {
          console.log(`[mizito-proxy] تلاش با UA کروم هم رد شد → HTTP ${retry.status} :: ${retryText.replace(/\s+/g, ' ').slice(0, 200)}`);
        }
      }
      res.statusCode = upstream.status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(asJson(upstream.status, upstream.headers.get('content-type') || '', text, url));
      return true;
    } catch (err) {
      return json(res, 502, { ok: false, error: err instanceof Error ? err.message : 'خطا در ارتباط با میزیتو' });
    }
  }

  return false;
}

function serveStatic(req, res, distDir) {
  const u = new URL(req.url, 'http://127.0.0.1');
  let pathname = decodeURIComponent(u.pathname);
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  const filePath = path.normalize(path.join(distDir, pathname));
  if (!filePath.startsWith(path.normalize(distDir))) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      if (!path.extname(pathname)) {
        return fs.readFile(path.join(distDir, 'index.html'), (e2, html) => {
          if (e2) {
            res.statusCode = 404;
            return res.end('Not found');
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', MIME['.html']);
          res.setHeader('Cache-Control', 'no-cache');
          res.end(html);
        });
      }
      res.statusCode = 404;
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', pathname === '/index.html' ? 'no-cache' : 'public, max-age=31536000, immutable');
    res.end(data);
  });
}

/**
 * سرور نهفته را روی 127.0.0.1 (پورت تصادفی) بالا می‌آورد.
 */
async function startEmbeddedServer(opts) {
  const distDir = opts.distDir;
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error(`فایل‌های برنامه پیدا نشد (${distDir}). اول «npm run build» را اجرا کنید.`);
  }
  const server = http.createServer(async (req, res) => {
    try {
      if (req.url && req.url.startsWith('/api/')) {
        const handled = await handleApi(req, res, opts);
        if (handled === false) json(res, 404, { ok: false, error: 'unknown api route' });
        return;
      }
      serveStatic(req, res, distDir);
    } catch (err) {
      json(res, 500, { ok: false, error: err instanceof Error ? err.message : 'خطای سرور نهفته' });
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(undefined));
  });
  return {
    port: server.address().port,
    close: () => server.close(),
  };
}

module.exports = { startEmbeddedServer };
