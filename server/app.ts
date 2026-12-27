import express, { type NextFunction, type Request, type Response } from 'express';
import { StorageUnavailableError } from './lib/firestore-retry.js';
import { adminRouter } from './routes/admin.js';
import { bridgeRouter } from './routes/bridge.js';
import { chatRouter } from './routes/chat.js';
import { clarifyRouter } from './routes/clarify.js';
import { exportRouter } from './routes/export.js';
import { healthRouter } from './routes/health.js';
import { prdRouter } from './routes/prd.js';

export function createApiApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use('/api/bridge', express.json({ limit: '256kb' }), bridgeRouter);

  const defaultJsonParser = express.json({ limit: '100kb' });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/bridge')) {
      next();
      return;
    }
    defaultJsonParser(req, res, next);
  });

  app.use('/api', healthRouter);
  app.use('/api', clarifyRouter);
  app.use('/api', prdRouter);
  app.use('/api', exportRouter);
  app.use('/api', chatRouter);
  app.use('/api', adminRouter);

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Format JSON tidak valid.' });
      return;
    }
    if (
      err &&
      typeof err === 'object' &&
      'status' in err &&
      (err as { status?: unknown }).status === 413
    ) {
      res.status(413).json({ error: 'Ukuran payload melebihi batas yang diizinkan server.' });
      return;
    }
    if (err instanceof StorageUnavailableError) {
      res.status(503).json({ error: err.message });
      return;
    }
    console.error('[Promptin.Aja API Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
  });

  return app;
}