import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { config } from './config.js';
import { adminRouter } from './routes/admin.js';
import { authRouter } from './routes/auth.js';
import { billingRouter } from './routes/billing.js';
import { eventsRouter } from './routes/events.js';
import { guestRouter } from './routes/guest.js';
import { photosRouter } from './routes/photos.js';
import { publicRouter } from './routes/public.js';
import { slideshowRouter } from './routes/slideshow.js';
import { webhooksRouter } from './routes/webhooks.js';

export function createApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  const allowedOrigins = config.appOrigin
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.use(
    cors((req, cb) => {
      const origin = req.headers.origin;
      const sameHostOrigin = req.get('host')
        ? `${req.protocol}://${req.get('host')}`
        : null;
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        (sameHostOrigin && origin === sameHostOrigin)
      ) {
        cb(null, { origin: true, credentials: true });
        return;
      }
      cb(new Error('CORS origin blocked'));
    }),
  );

  // Webhooks must read exact raw body bytes before JSON body parser runs
  app.use('/api', webhooksRouter);

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again shortly.' },
  });
  app.use('/api/auth/login', authRateLimit);
  app.use('/api/auth/register', authRateLimit);

  app.use('/api', publicRouter);
  app.use('/api', authRouter);
  app.use('/api', billingRouter);
  app.use('/api', eventsRouter);
  app.use('/api', photosRouter);
  app.use('/api', guestRouter);
  app.use('/api', slideshowRouter);
  app.use('/api', adminRouter);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Serve built frontend bundle in production
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const webDist = path.resolve(__dirname, '..', '..', 'web', 'dist');
  if (config.isProd && fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const message =
        err instanceof Error ? err.message : 'An unexpected server error occurred.';
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      res.status(status).json({ error: message });
    },
  );

  return app;
}
