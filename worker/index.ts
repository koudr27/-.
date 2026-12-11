import {
  processBookingSubmission,
  processReferralDeletion,
  processReferralSubmission,
  type WorkerEnv,
} from '../shared/referralCore.ts';

interface AssetsFetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface Env extends WorkerEnv {
  ASSETS?: AssetsFetcher;
}

const MAX_BODY_BYTES = 32 * 1024;

const BASE_JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

function jsonResponse(
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...BASE_JSON_HEADERS,
      ...extraHeaders,
    },
  });
}

function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

async function parseJsonBody(
  request: Request
): Promise<{ ok: true; data: unknown } | { ok: false; response: Response }> {
  const contentLength = request.headers.get('content-length');
  if (contentLength) {
    const len = Number(contentLength);
    if (Number.isFinite(len) && len > MAX_BODY_BYTES) {
      return {
        ok: false,
        response: jsonResponse(413, {
          ok: false,
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Payload too large.',
        }),
      };
    }
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: jsonResponse(400, {
        ok: false,
        code: 'INVALID_BODY',
        message: 'Unable to read request body.',
      }),
    };
  }

  const byteLength = new TextEncoder().encode(rawText).byteLength;
  if (byteLength > MAX_BODY_BYTES) {
    return {
      ok: false,
      response: jsonResponse(413, {
        ok: false,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Payload too large.',
      }),
    };
  }

  if (!rawText) {
    return { ok: true, data: {} };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return {
      ok: false,
      response: jsonResponse(400, {
        ok: false,
        code: 'INVALID_JSON',
        message: 'Invalid JSON payload.',
      }),
    };
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    if (pathname === '/api/referrals' || pathname === '/api/bookings') {
      const method = request.method.toUpperCase();

      if (method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            Allow: 'POST, OPTIONS',
            'Cache-Control': 'no-store',
          },
        });
      }

      if (method !== 'POST') {
        return jsonResponse(
          405,
          {
            ok: false,
            code: 'METHOD_NOT_ALLOWED',
            message: 'Method not allowed.',
          },
          { Allow: 'POST, OPTIONS' }
        );
      }

      const parsed = await parseJsonBody(request);
      if (!parsed.ok) {
        return parsed.response;
      }

      const clientIp = getClientIp(request);

      const result =
        pathname === '/api/referrals'
          ? await processReferralSubmission(parsed.data, clientIp, env)
          : await processBookingSubmission(parsed.data, clientIp, env);

      return jsonResponse(result.status, result.body);
    }

    if (pathname.startsWith('/api/referrals/')) {
      const encodedId = pathname.slice('/api/referrals/'.length);
      if (encodedId && !encodedId.includes('/')) {
        const method = request.method.toUpperCase();

        if (method === 'OPTIONS') {
          return new Response(null, {
            status: 204,
            headers: {
              Allow: 'DELETE, OPTIONS',
              'Cache-Control': 'no-store',
            },
          });
        }

        if (method !== 'DELETE') {
          return jsonResponse(
            405,
            {
              ok: false,
              code: 'METHOD_NOT_ALLOWED',
              message: 'Method not allowed.',
            },
            { Allow: 'DELETE, OPTIONS' }
          );
        }

        let referralId = '';
        try {
          referralId = decodeURIComponent(encodedId);
        } catch {
          return jsonResponse(400, {
            ok: false,
            code: 'INVALID_ID',
            message: 'Invalid referral identifier.',
          });
        }

        const authHeader = request.headers.get('authorization') || '';
        const accessToken = authHeader.toLowerCase().startsWith('bearer ')
          ? authHeader.slice(7).trim()
          : '';
        const lang =
          url.searchParams.get('lang') === 'ar' || request.headers.get('x-lang') === 'ar'
            ? 'ar'
            : 'fr';

        const result = await processReferralDeletion(
          { referralId, accessToken, lang },
          env
        );
        return jsonResponse(result.status, result.body);
      }
    }

    if (pathname.startsWith('/api/')) {
      return jsonResponse(404, {
        ok: false,
        code: 'NOT_FOUND',
        message: 'API route not found.',
      });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not found', { status: 404 });
  },
};
