import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

const DEV_WORKER_ENV_KEYS = [
  'SUPABASE_URL',
  'SUPABASE_SECRET_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'REFERRAL_EMAIL',
  'BOOKING_RECIPIENT_EMAIL',
  'RESEND_API_KEY',
  'RESEND_FROM_EMAIL',
] as const;

export default defineConfig(({ command }) => {
  return {
    plugins: [
      cloudflare(
        command === 'serve'
          ? {
              config: (workerConfig) => {
                const devVars: Record<string, string> = {};
                for (const key of DEV_WORKER_ENV_KEYS) {
                  const val = process.env[key];
                  if (typeof val === 'string' && val.trim().length > 0) {
                    devVars[key] = val.trim();
                  }
                }
                if (Object.keys(devVars).length === 0) {
                  return;
                }
                return {
                  vars: {
                    ...workerConfig.vars,
                    ...devVars,
                  },
                };
              },
            }
          : undefined
      ),
      react(),
      tailwindcss(),
      {
        name: 'prepare-pages-direct-upload',
        apply: 'build' as const,
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = import.meta.dirname;
          const distClientDir = path.resolve(rootDir, 'dist/client');
          const distWorkerFile = path.resolve(rootDir, 'dist/clinique_kara_oran/index.js');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distClientDir, 'src/assets');
          if (fs.existsSync(distClientDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }

          if (fs.existsSync(path.join(distClientDir, 'index.html')) && fs.existsSync(distWorkerFile)) {
            const distPagesDir = path.resolve(rootDir, 'dist/pages');
            fs.rmSync(distPagesDir, { recursive: true, force: true });
            fs.cpSync(distClientDir, distPagesDir, {
              recursive: true,
              force: true,
              filter: (src) => path.basename(src) !== '.assetsignore',
            });
            fs.copyFileSync(distWorkerFile, path.join(distPagesDir, '_worker.js'));
            fs.writeFileSync(
              path.join(distPagesDir, '_routes.json'),
              JSON.stringify(
                {
                  version: 1,
                  include: ['/api/*'],
                  exclude: [],
                },
                null,
                2
              ) + '\n',
              'utf8'
            );
          }
        },
      },
      {
        name: 'serve-pages-zip-dev',
        apply: 'serve' as const,
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.method !== 'GET' && req.method !== 'HEAD') {
              next();
              return;
            }
            const reqPath = (req.url || '').split('?')[0];
            if (reqPath !== '/clinique-kara-oran-pages-direct-upload.zip') {
              next();
              return;
            }
            const zipPath = path.resolve(
              import.meta.dirname,
              'clinique-kara-oran-pages-direct-upload.zip'
            );
            if (!fs.existsSync(zipPath)) {
              res.statusCode = 404;
              res.end('ZIP not found');
              return;
            }
            const stat = fs.statSync(zipPath);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/zip');
            res.setHeader('Content-Length', String(stat.size));
            res.setHeader(
              'Content-Disposition',
              'attachment; filename="clinique-kara-oran-pages-direct-upload.zip"'
            );
            res.setHeader('Cache-Control', 'no-store');
            if (req.method === 'HEAD') {
              res.end();
              return;
            }
            fs.createReadStream(zipPath).pipe(res);
          });
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
    },
  };
});
