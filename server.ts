import { onRequestPost as adminExpirePaymentsPost } from './functions/api/admin/expire-payments.js';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { onRequestPost as emonpayCreatePost } from './functions/api/emonpay/create.js';
import {
  onRequestGet as emonpayVerifyGet,
  onRequestPost as emonpayVerifyPost,
} from './functions/api/emonpay/verify.js';
import { onRequestPost as emonpayWebhookPost } from './functions/api/emonpay/webhook.js';
import { onRequestPost as ordersCreatePost } from './functions/api/orders/create.js';
import { onRequestPost as ordersEncryptFieldsPost } from './functions/api/orders/encrypt-fields.js';
import { onRequestPost as ordersRevealFieldPost } from './functions/api/orders/reveal-field.js';
import { onRequestPost as adminBackupPost } from './functions/api/admin/backup.js';
import { onRequestPost as adminPurgeTransactionalPost } from './functions/api/admin/purge-transactional.js';
import { onRequestPost as adminFullResetPost } from './functions/api/admin/full-reset.js';

type PagesContext = {
  request: Request;
  env: Record<string, string | undefined>;
};

type PagesHandler = (context: PagesContext) => Promise<Response>;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

function buildRequestUrl(req: express.Request): string {
  const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = rawProto === 'https' ? 'https' : 'http';
  const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`)
    .split(',')[0]
    .trim();
  const safeHost = /^[a-zA-Z0-9.:[\]-]+$/.test(rawHost) ? rawHost : `localhost:${PORT}`;
  return `${proto}://${safeHost}${req.originalUrl}`;
}

function toWebRequest(req: express.Request): Request {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else {
      headers.set(key, value);
    }
  }

  const method = req.method.toUpperCase();
  const init: RequestInit = { method, headers };

  if (method !== 'GET' && method !== 'HEAD') {
    if (Buffer.isBuffer(req.body)) {
      init.body = new Uint8Array(req.body);
    } else if (typeof req.body === 'string') {
      init.body = req.body;
    }
  }

  return new Request(buildRequestUrl(req), init);
}

function adaptPagesHandler(handler: PagesHandler): express.RequestHandler {
  return async (req, res) => {
    try {
      const request = toWebRequest(req);
      const response = await handler({
        request,
        env: process.env,
      });

      res.status(response.status);
      response.headers.forEach((value, key) => {
        if (key.toLowerCase() !== 'content-encoding' && key.toLowerCase() !== 'transfer-encoding') {
          res.setHeader(key, value);
        }
      });

      const buffer = Buffer.from(await response.arrayBuffer());
      res.send(buffer);
    } catch (err) {
      console.error('[server] API route error:', err);
      res.status(500).json({ error: 'Internal server error.' });
    }
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  // Preserve raw body for EmonPay endpoints (supports JSON and form-encoded webhooks)
  const rawBodyParser = express.raw({ type: '*/*', limit: '2mb' });

  app.post('/api/emonpay/create', rawBodyParser, adaptPagesHandler(emonpayCreatePost));
  app.post('/api/emonpay/verify', rawBodyParser, adaptPagesHandler(emonpayVerifyPost));
  app.get('/api/emonpay/verify', adaptPagesHandler(emonpayVerifyGet));
  app.post('/api/emonpay/webhook', rawBodyParser, adaptPagesHandler(emonpayWebhookPost));
  app.get('/api/emonpay/webhook', adaptPagesHandler(emonpayWebhookPost));
  app.post('/api/orders/create', rawBodyParser, adaptPagesHandler(ordersCreatePost));
  app.post('/api/orders/encrypt-fields', rawBodyParser, adaptPagesHandler(ordersEncryptFieldsPost));
  app.post('/api/orders/reveal-field', rawBodyParser, adaptPagesHandler(ordersRevealFieldPost));
  app.post('/api/admin/expire-payments', rawBodyParser, adaptPagesHandler(adminExpirePaymentsPost));
  app.post('/api/admin/backup', rawBodyParser, adaptPagesHandler(adminBackupPost));
  app.post('/api/admin/purge-transactional', rawBodyParser, adaptPagesHandler(adminPurgeTransactionalPost));
  app.post('/api/admin/full-reset', rawBodyParser, adaptPagesHandler(adminFullResetPost));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`JoldiTopUp server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[server] Failed to start:', err);
  process.exit(1);
});
