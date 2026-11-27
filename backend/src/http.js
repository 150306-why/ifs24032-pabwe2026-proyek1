/** Lapisan HTTP minimal di atas node:http: router, JSON, CORS, header keamanan, penanganan error. */

export class HttpError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

const MAX_BODY_BYTES = 100 * 1024;

function parseJson(text) {
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Format JSON tidak valid');
  }
}

async function readJson(req) {
  // Sebagian platform serverless sudah mem-parse body.
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) return parseJson(req.body.toString('utf8'));
    if (typeof req.body === 'string') return parseJson(req.body);
    return req.body;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Body permintaan terlalu besar');
    chunks.push(chunk);
  }
  return parseJson(Buffer.concat(chunks).toString('utf8'));
}

function compile(pattern) {
  const keys = [];
  const source = pattern.replace(/\/:([A-Za-z_]+)/g, (_, key) => {
    keys.push(key);
    return '/([^/]+)';
  });
  return { re: new RegExp(`^${source}$`), keys };
}

/** Router sederhana. Argumen terakhir = handler, argumen sebelumnya = guard (middleware). */
export function createRouter() {
  const routes = [];
  const add = (method) => (pattern, ...fns) => {
    const handler = fns.pop();
    routes.push({ method, ...compile(pattern), guards: fns, handler });
  };
  return { get: add('GET'), post: add('POST'), put: add('PUT'), delete: add('DELETE'), routes };
}

export function clientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.socket?.remoteAddress || 'unknown';
}

/** Pembatas laju sederhana di memori (per instance), dipakai untuk endpoint /auth. */
export function rateLimit({ max, windowMs, clock = () => Date.now() }) {
  const hits = new Map();
  return (ctx) => {
    const t = clock();
    if (hits.size > 5000) {
      for (const [key, entry] of hits) if (entry.reset <= t) hits.delete(key);
    }
    let entry = hits.get(ctx.ip);
    if (!entry || entry.reset <= t) {
      entry = { count: 0, reset: t + windowMs };
      hits.set(ctx.ip, entry);
    }
    entry.count += 1;
    if (entry.count > max) throw new HttpError(429, 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.');
  };
}

function applyCors(req, res, corsOrigins) {
  const origin = req.headers.origin;
  if (corsOrigins.length === 0) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (origin && corsOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '600');
}

function send(res, status, payload) {
  const text = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(text));
  res.end(text);
}

/** Membuat handler (req, res) yang dipakai server Node maupun Vercel. */
export function createHandler({ router, config, logger = console }) {
  return async function handler(req, res) {
    try {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Cache-Control', 'no-store');
      applyCors(req, res, config.corsOrigins);
      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      const url = new URL(req.url, 'http://localhost');
      const pathname = url.pathname.replace(/\/+$/, '') || '/';
      if (pathname === '/') {
        send(res, 200, { message: 'Toba Tix API', data: { health: '/api/health' } });
        return;
      }
      if (pathname !== '/api' && !pathname.startsWith('/api/')) throw new HttpError(404, 'Endpoint tidak ditemukan');
      const path = pathname.slice(4) || '/';

      let found;
      for (const route of router.routes) {
        if (route.method !== req.method) continue;
        const m = route.re.exec(path);
        if (m) {
          found = { route, m };
          break;
        }
      }
      if (!found) throw new HttpError(404, 'Endpoint tidak ditemukan');

      const params = {};
      found.route.keys.forEach((key, i) => {
        try {
          params[key] = decodeURIComponent(found.m[i + 1]);
        } catch {
          throw new HttpError(400, 'URL tidak valid');
        }
      });

      const hasBody = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
      const ctx = {
        req,
        res,
        params,
        query: Object.fromEntries(url.searchParams),
        body: hasBody ? await readJson(req) : {},
        user: null,
        ip: clientIp(req),
      };
      for (const guard of found.route.guards) await guard(ctx);
      const out = (await found.route.handler(ctx)) || {};
      send(res, out.status || 200, { data: out.data, message: out.message });
    } catch (err) {
      if (err instanceof HttpError) {
        send(res, err.status, { message: err.message, ...(err.errors ? { errors: err.errors } : {}) });
      } else {
        logger.error('[error]', err);
        send(res, 500, { message: 'Terjadi kesalahan pada server' });
      }
    }
  };
}
