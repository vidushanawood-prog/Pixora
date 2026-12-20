import express from 'express';
import path from 'path';
import fs from 'fs';
import {fileURLToPath} from 'url';
import {createPixoraApiApp} from './server/app.ts';
import {refreshScheduler, warmInitialDiscoveryIndex} from './server/discovery/engine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = createPixoraApiApp({isServerless: false});

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, '..', 'dist');
    const fallbackDist = path.resolve(__dirname, 'dist');
    const cwdDist = path.resolve(process.cwd(), 'dist');
    const staticDir = fs.existsSync(distPath)
      ? distPath
      : fs.existsSync(fallbackDist)
        ? fallbackDist
        : cwdDist;

    app.use(
      '/assets',
      express.static(path.join(staticDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      }),
    );
    app.use(express.static(staticDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PIXORA server listening on http://localhost:${PORT}`);
    refreshScheduler();
    warmInitialDiscoveryIndex();
  });
}

startServer().catch((err) => {
  console.error('Failed to start PIXORA server:', err);
  process.exit(1);
});
