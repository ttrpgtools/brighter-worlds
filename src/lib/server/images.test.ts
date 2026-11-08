import { expect, it, vi } from 'vitest';
import { handle } from '../../hooks.server';
import { POST } from '../../routes/api/images/+server';
import { authService, event, storeService } from './test-fixtures';
import type { ImageAsset } from '$lib/data/images';

const image: ImageAsset = {
  assetId: '00000000-0000-4000-8000-000000000001',
  url: 'https://images.example.test/portrait.webp',
  width: 512,
  height: 512,
  sizeBytes: 4000,
  createdAt: 1,
  contentType: 'image/webp',
};
function setup(
  options: {
    owner?: string;
    token?: string;
    requestOrigin?: string;
    rawBody?: string;
    headers?: Record<string, string>;
  } = {},
) {
  const store = {
    ...storeService(),
    uploadImage: vi.fn(async (_ctx: unknown, input: { body: ReadableStream<Uint8Array> }) => {
      await new Response(input.body).arrayBuffer();
      return { ok: true as const, image };
    }),
  };
  const ev = event('/api/images', {
    auth: authService(),
    store,
    token: options.token ?? 'session',
    method: 'POST',
    rawBody: options.rawBody ?? 'test image bytes',
    requestOrigin: options.requestOrigin,
    headers: {
      'Content-Type': 'image/png',
      'X-Brighter-Worlds-Upload': '1',
      'X-Brighter-Worlds-Owner': options.owner ?? 'owner-A',
      ...options.headers,
    },
  });
  return {
    store,
    ev,
    run: () =>
      handle({ event: ev, resolve: () => POST(ev as never) } as Parameters<typeof handle>[0]),
  };
}
it('uploads raw bytes for the verified owner after a durable rate reservation and returns only processed image metadata', async () => {
  const api = setup();
  const response = await api.run();
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual(image);
  expect(api.store.create).toHaveBeenCalledWith(
    { userId: 'owner-A' },
    'image-upload-rate',
    'uploads',
    { start: expect.any(Number), count: 1 },
    null,
  );
  expect(api.store.uploadImage).toHaveBeenCalledWith(
    { userId: 'owner-A' },
    { body: expect.any(ReadableStream) },
  );
  expect(response.headers.get('Cache-Control')).toBe('no-store');
});
it.each([
  [{ token: '' }, 401],
  [{ owner: 'owner-B' }, 409],
  [{ requestOrigin: 'https://foreign.test' }, 403],
  [{ headers: { 'X-Brighter-Worlds-Upload': '' } }, 403],
])('refuses unauthorized or foreign uploads before any image work: %j', async (options, status) => {
  const api = setup(options);
  expect((await api.run()).status).toBe(status);
  expect(api.store.uploadImage).not.toHaveBeenCalled();
  expect(api.store.create).not.toHaveBeenCalled();
});
it('bounds actual streamed bytes rather than trusting Content-Length', async () => {
  const api = setup({
    rawBody: 'x'.repeat(5 * 1024 * 1024 + 1),
    headers: { 'Content-Length': '1' },
  });
  expect((await api.run()).status).toBe(413);
});
it('enforces the upload rate before processing and refuses simultaneous reservation conflicts', async () => {
  const api = setup();
  api.store.get.mockResolvedValueOnce({
    found: true,
    doc: { data: { start: Date.now(), count: 10 }, version: 1 },
  } as never);
  expect((await api.run()).status).toBe(429);
  expect(api.store.uploadImage).not.toHaveBeenCalled();
  const concurrent = setup();
  concurrent.store.create.mockResolvedValueOnce({ ok: false, reason: 'exists' } as never);
  expect((await concurrent.run()).status).toBe(429);
  expect(concurrent.store.uploadImage).not.toHaveBeenCalled();
});
it('reports image quota rejection without removing the editor’s existing URL', async () => {
  const api = setup();
  api.store.uploadImage.mockResolvedValueOnce({ ok: false, reason: 'quota_exceeded' } as never);
  const response = await api.run();
  expect(response.status).toBe(507);
  expect(await response.json()).toMatchObject({
    code: 'image_quota',
    message: expect.stringContaining('100 MiB'),
  });
});
it.each([
  ['invalid_image: bad', 400],
  ['too_large: pixels', 413],
  ['image_processing_failed: private binding detail', 503],
])('maps service failures without exposing RPC details: %s', async (message, status) => {
  const api = setup();
  api.store.uploadImage.mockRejectedValueOnce(new Error(message));
  const response = await api.run();
  expect(response.status).toBe(status);
  expect(await response.text()).not.toContain('private binding detail');
});
it('does not return an unsafe URL or malformed processing result', async () => {
  const api = setup();
  api.store.uploadImage.mockResolvedValueOnce({
    ok: true,
    image: { ...image, url: 'javascript:alert(1)' },
  });
  expect((await api.run()).status).toBe(503);
});
