import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { StorageUnavailableError } from './lib/firestore-retry.js';
import { adminRouter } from './routes/admin.js';
import { chatRouter } from './routes/chat.js';
import { clarifyRouter } from './routes/clarify.js';
import { exportRouter } from './routes/export.js';
import { healthRouter } from './routes/health.js';
import { prdRouter } from './routes/prd.js';

async function startServer(): Promise<void> {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', healthRouter);
  app.use('/api', clarifyRouter);
  app.use('/api', prdRouter);
  app.use('/api', exportRouter);
  app.use('/api', chatRouter);
  app.use('/api', adminRouter);

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // Never expose server source, Firebase project internals, or config files
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isViteDevConfigModule =
      process.env.NODE_ENV !== 'production' &&
      req.path === '/firebase-applet-config.json' &&
      Object.prototype.hasOwnProperty.call(req.query, 'import');

    if (
      !isViteDevConfigModule &&
      /^\/(server|dist-server|tests|docs|\.superpowers|firebase-|firestore\.rules|\.env|package(?:-lock)?\.json|tsconfig|eslint\.config)/i.test(
        req.path
      )
    ) {
      res.status(404).type('text/plain; charset=utf-8').send('Not found');
      return;
    }
    next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      root: config.rootDir,
      server: { middlewareMode: true, hmr: false },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(config.rootDir, 'dist');
    const distIndex = path.join(distDir, 'index.html');
    app.use(
      express.static(distDir, {
        dotfiles: 'ignore'
      })
    );
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      if (!fs.existsSync(distIndex)) {
        res.status(404).type('text/plain; charset=utf-8').send('Build output not found.');
        return;
      }
      res.sendFile(distIndex);
    });
  }

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Format JSON tidak valid.' });
      return;
    }
    if (err instanceof StorageUnavailableError) {
      if (req.path.startsWith('/api')) {
        res.status(503).json({ error: err.message });
        return;
      }
      res.status(503).type('text/plain; charset=utf-8').send(err.message);
      return;
    }
    console.error('[Promptin.Aja Server Error]', err instanceof Error ? err.message : 'Unknown error');
    if (req.path.startsWith('/api')) {
      res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
      return;
    }
    res.status(500).type('text/plain; charset=utf-8').send('Internal Server Error');
  });

  app.use((_req: Request, res: Response) => {
    res.status(404).type('text/plain; charset=utf-8').send('Not found');
  });

  app.listen(config.port, config.host, () => {
    console.log(`Promptin.Aja server listening on http://${config.host}:${config.port}`);
  });
}

void startServer().catch((error: unknown) => {
  console.error(
    '[Promptin.Aja Fatal Startup Error]',
    error instanceof Error ? error.message : 'Unknown error'
  );
  process.exit(1);
});
