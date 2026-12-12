import {
  verifyEmbed,
  bearer,
  getAnkhResponse,
  redeemAnkhCompletion,
  requireAccount,
} from '$lib/server/ankh';
import { isHttpError, isRedirect, json, type Handle } from '@sveltejs/kit';
import { parallaxHosts } from '$lib/bridge/hosts';
import { building } from '$app/environment';

export const handle: Handle = async ({ event, resolve }) => {
  // Development also prerenders Arcana, where SvelteKit disallows URL query access.
  // Match the static production response: no cookies, auth completion or service RPCs.
  if (building || /^\/arcana\/?$/.test(event.url.pathname)) return resolve(event);
  event.locals.ankhCookies = new Map();
  event.locals.permissions = new Set();
  const path = event.url.pathname;
  if (path.startsWith('/parallax/')) {
    const response = await resolve(event);
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.headers.set('Content-Security-Policy', 'frame-ancestors ' + parallaxHosts.join(' '));
    return response;
  }
  const authRoute = /^\/auth\/(login|signup|logout)\/?$/.test(path);
  const transferRoute = /^\/migrate\/?$/.test(path);
  const api = path.startsWith('/api/');
  function early(response: Response) {
    for (const cookie of event.locals.ankhCookies?.values() ?? [])
      response.headers.append('Set-Cookie', cookie);
    return response;
  }
  try {
    if (event.request.method === 'GET' && !api && !authRoute) await redeemAnkhCompletion(event);
    // Local recovery must not wait for account verification, even with an existing cookie.
    // Ankh validates the one-time grant or rotated predecessor in the exchange itself.
    const exchange =
      event.request.method === 'POST' && ['/api/embed/redeem', '/api/embed/renew'].includes(path);
    if (!authRoute && !transferRoute && !exchange) {
      if (api && event.request.headers.has('Authorization'))
        await verifyEmbed(event, bearer(event));
      else await getAnkhResponse(event);
      if (api && path !== '/api/session') requireAccount(event);
    }
    const response = await resolve(event);
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('Referrer-Policy', 'no-referrer');
    return response;
  } catch (caught) {
    const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
    if (isRedirect(caught)) {
      return early(
        event.isDataRequest
          ? json({ type: 'redirect', location: caught.location }, { headers })
          : new Response(null, {
              status: caught.status,
              headers: { ...headers, Location: caught.location },
            }),
      );
    }
    if (isHttpError(caught)) {
      return early(
        json(
          { error: caught.body.code ?? 'account_request_failed', ...caught.body },
          {
            status: caught.status,
            headers: { ...headers, ...(caught.status === 503 ? { 'Retry-After': '5' } : {}) },
          },
        ),
      );
    }
    throw caught;
  }
};
