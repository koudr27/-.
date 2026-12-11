import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import type { IncomingMessage, ServerResponse } from 'http';
import path from 'path';
import { build as viteBuild, defineConfig, type Plugin } from 'vite';
import {
  processBookingSubmission,
  processReferralDeletion,
  processReferralSubmission,
  type WorkerEnv,
} from './shared/referralCore.ts';

const rootDir = import.meta.dirname;
const MAX_BODY_BYTES = 32 * 1024;

function readDevWorkerEnv(): WorkerEnv {
  return {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    REFERRAL_EMAIL: process.env.REFERRAL_EMAIL,
    BOOKING_RECIPIENT_EMAIL: process.env.BOOKING_RECIPIENT_EMAIL,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
  };
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: unknown,
  extraHeaders?: Record<string, string>
): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      res.setHeader(k, v);
    }
  }
  res.end(JSON.stringify(payload));
}

async function readJsonBody(
  req: IncomingMessage
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; body: unknown }> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.byteLength;
    if (totalBytes > MAX_BODY_BYTES) {
      return {
        ok: false,
        status: 413,
        body: { ok: false, code: 'PAYLOAD_TOO_LARGE', message: 'Payload too large.' },
      };
    }
    chunks.push(buf);
  }

  const rawText = Buffer.concat(chunks).toString('utf8');
  if (!rawText) {
    return { ok: true, data: {} };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return {
      ok: false,
      status: 400,
      body: { ok: false, code: 'INVALID_JSON', message: 'Invalid JSON payload.' },
    };
  }
}

function cloudflarePagesApiDevPlugin(): Plugin {
  return {
    name: 'cloudflare-pages-api-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '/';
        const parsedUrl = new URL(rawUrl, 'http://localhost');
        const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';

        if (!pathname.startsWith('/api/')) {
          next();
          return;
        }

        if (pathname.startsWith('/api/referrals/')) {
          const encodedId = pathname.slice('/api/referrals/'.length);
          if (encodedId && !encodedId.includes('/')) {
            const method = (req.method || 'GET').toUpperCase();
            if (method === 'OPTIONS') {
              res.statusCode = 204;
              res.setHeader('Allow', 'DELETE, OPTIONS');
              res.setHeader('Cache-Control', 'no-store');
              res.end();
              return;
            }
            if (method !== 'DELETE') {
              sendJson(
                res,
                405,
                {
                  ok: false,
                  code: 'METHOD_NOT_ALLOWED',
                  message: 'Method not allowed.',
                },
                { Allow: 'DELETE, OPTIONS' }
              );
              return;
            }
            let referralId = '';
            try {
              referralId = decodeURIComponent(encodedId);
            } catch {
              sendJson(res, 400, {
                ok: false,
                code: 'INVALID_ID',
                message: 'Invalid referral identifier.',
              });
              return;
            }
            const authHeader =
              typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
            const accessToken = authHeader.toLowerCase().startsWith('bearer ')
              ? authHeader.slice(7).trim()
              : '';
            const lang =
              parsedUrl.searchParams.get('lang') === 'ar' || req.headers['x-lang'] === 'ar'
                ? 'ar'
                : 'fr';
            const result = await processReferralDeletion(
              { referralId, accessToken, lang },
              readDevWorkerEnv()
            );
            sendJson(res, result.status, result.body);
            return;
          }
        }

        if (pathname !== '/api/referrals' && pathname !== '/api/bookings') {
          sendJson(res, 404, {
            ok: false,
            code: 'NOT_FOUND',
            message: 'API route not found.',
          });
          return;
        }

        const method = (req.method || 'GET').toUpperCase();
        if (method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Allow', 'POST, OPTIONS');
          res.setHeader('Cache-Control', 'no-store');
          res.end();
          return;
        }

        if (method !== 'POST') {
          sendJson(
            res,
            405,
            {
              ok: false,
              code: 'METHOD_NOT_ALLOWED',
              message: 'Method not allowed.',
            },
            { Allow: 'POST, OPTIONS' }
          );
          return;
        }

        const parsed = await readJsonBody(req);
        if (!parsed.ok) {
          sendJson(res, parsed.status, parsed.body);
          return;
        }

        const xForwardedFor = req.headers['x-forwarded-for'];
        const forwardedIp = Array.isArray(xForwardedFor)
          ? xForwardedFor[0]
          : xForwardedFor?.split(',')[0]?.trim();
        const clientIp =
          (typeof req.headers['cf-connecting-ip'] === 'string' &&
            req.headers['cf-connecting-ip']) ||
          forwardedIp ||
          req.socket.remoteAddress ||
          'unknown';

        const env = readDevWorkerEnv();
        const result =
          pathname === '/api/referrals'
            ? await processReferralSubmission(parsed.data, clientIp, env)
            : await processBookingSubmission(parsed.data, clientIp, env);

        sendJson(res, result.status, result.body);
      });
    },
  };
}

function cloudflarePagesBuildPlugin(): Plugin {
  return {
    name: 'cloudflare-pages-dist-worker',
    apply: 'build',
    async closeBundle(error?: Error): Promise<void> {
      if (error) {
        return;
      }

      const distDir = path.resolve(rootDir, 'dist');
      const srcAssets = path.resolve(rootDir, 'src/assets');
      const distSrcAssets = path.resolve(distDir, 'src/assets');
      if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
        fs.cpSync(srcAssets, distSrcAssets, { recursive: true, force: true });
      }

      // Bundle worker/index.ts into dist/_worker.js for Cloudflare Pages Advanced Mode
      await viteBuild({
        configFile: false,
        root: rootDir,
        logLevel: 'warn',
        resolve: {
          conditions: ['workerd', 'worker', 'browser', 'module', 'import', 'default'],
        },
        ssr: {
          noExternal: true,
          target: 'webworker',
        },
        build: {
          ssr: path.resolve(rootDir, 'worker/index.ts'),
          outDir: distDir,
          emptyOutDir: false,
          target: 'es2022',
          minify: true,
          rolldownOptions: {
            output: {
              entryFileNames: '_worker.js',
              format: 'es',
            },
          },
        },
      });

      fs.writeFileSync(
        path.join(distDir, '_routes.json'),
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
    },
  };
}

export default defineConfig(() => {
  return {
    root: rootDir,
    plugins: [
      react(),
      tailwindcss(),
      cloudflarePagesApiDevPlugin(),
      cloudflarePagesBuildPlugin(),
    ],
    resolve: {
      alias: {
        '@': rootDir,
      },
    },
    build: {
      outDir: path.resolve(rootDir, 'dist'),
      emptyOutDir: true,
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
