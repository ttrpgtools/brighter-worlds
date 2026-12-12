import { expect, it } from 'vitest';
import { handle } from '../../hooks.server';
import { access, authService, event } from './test-fixtures';
import { issueGrant } from './ankh';
import { POST as redeem } from '../../routes/api/embed/redeem/+server';
import { POST as renew } from '../../routes/api/embed/renew/+server';
import { GET as session } from '../../routes/api/session/+server';
import type { RequestHandler } from '@sveltejs/kit';
const sessionId = '1234567890abcdef';
function run(ev: ReturnType<typeof event>, handler: RequestHandler) {
  return handle({ event: ev, resolve: async () => handler(ev) } as Parameters<typeof handle>[0]);
}
it('uses the app session for a short grant and verifies issued credentials before returning them', async () => {
  const auth = authService();
  const popup = event('/embed/auth-complete?embedSessionId=' + sessionId, {
    auth,
    token: 'cookie',
  });
  const response = await run(popup, async (e) => Response.json(await issueGrant(e)));
  expect(response.status).toBe(200);
  expect(auth.createEmbedGrant).toHaveBeenCalledWith('cookie', {
    embedSessionId: sessionId,
    expiresInSeconds: 60,
  });
  const exchange = event('/api/embed/redeem', {
    auth,
    method: 'POST',
    body: { grant: 'grant', embedSessionId: sessionId },
  });
  expect(await (await run(exchange, redeem)).json()).toMatchObject({
    embedCredential: 'credential',
    user: { id: 'owner-B' },
  });
  const headers = { Authorization: 'Bearer credential' };
  const result = await run(event('/api/session', { auth, token: 'cookie', headers }), session);
  expect(await result.json()).toMatchObject({ user: { id: 'owner-B' }, allowed: true });
  auth.verifyEmbedCredential.mockClear();
  const renewal = await run(event('/api/embed/renew', { auth, method: 'POST', headers }), renew);
  expect(renewal.status).toBe(200);
  expect(auth.verifyEmbedCredential.mock.calls).toEqual([['next']]);
});
it('rejects wrong-app credentials, denied access and malformed bearer requests without cookie fallback', async () => {
  const auth = authService();
  auth.verifyEmbedCredential.mockResolvedValueOnce({
    valid: true,
    user: { id: 'B', isAnonymous: false },
    permissions: new Set(),
    access: access({ appId: 'other' }),
  });
  const headers = { Authorization: 'Bearer token' };
  expect(
    (await run(event('/api/session', { auth, token: 'cookie', headers }), session)).status,
  ).toBe(503);
  expect(
    (
      await run(
        event('/api/session', { auth, token: 'cookie', headers: { Authorization: 'invalid' } }),
        session,
      )
    ).status,
  ).toBe(401);
  auth.verifyEmbedCredential.mockResolvedValueOnce({
    valid: true,
    user: { id: 'B', isAnonymous: false },
    permissions: new Set(),
    access: access({ allowed: false }),
  });
  const response = await run(
    event('/api/embed/redeem', {
      auth,
      method: 'POST',
      body: { grant: 'grant', embedSessionId: sessionId },
    }),
    redeem,
  );
  expect(response.status).toBe(403);
  expect(await response.text()).not.toContain('embedCredential');
  expect(auth.verifySession).not.toHaveBeenCalled();
});
