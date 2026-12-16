import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { adminRouter } from './routes/admin.js';
import { clarifyRouter } from './routes/clarify.js';
import { exportRouter } from './routes/export.js';
import { healthRouter } from './routes/health.js';
import { prdRouter } from './routes/prd.js';

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

app.use('/api', healthRouter);
app.use('/api', clarifyRouter);
app.use('/api', prdRouter);
app.use('/api', exportRouter);
app.use('/api', adminRouter);

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

app.use(
  '/assets',
  express.static(path.join(config.rootDir, 'assets'), {
    dotfiles: 'ignore'
  })
);

app.get('/firebase-applet-config.json', (_req: Request, res: Response) => {
  const cfgPath = path.join(config.rootDir, 'firebase-applet-config.json');
  if (!fs.existsSync(cfgPath)) {
    res.status(404).json({ error: 'Konfigurasi Firebase belum tersedia.' });
    return;
  }
  res.sendFile(cfgPath);
});

app.get('/', (_req: Request, res: Response) => {
  res.sendFile(path.join(config.rootDir, 'index.html'));
});

app.get('/index.html', (_req: Request, res: Response) => {
  res.sendFile(path.join(config.rootDir, 'index.html'));
});

app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'Format JSON tidak valid.' });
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
