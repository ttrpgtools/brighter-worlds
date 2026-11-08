import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';
import { clear, get } from 'idb-keyval';
import { uploadImage } from './image-upload';
import { createAccountSession } from './account-session';
const asset = {
  assetId: '00000000-0000-4000-8000-000000000001',
  url: 'https://images.example.test/pip.webp',
  width: 512,
  height: 512,
  contentType: 'image/webp',
  sizeBytes: 4000,
  createdAt: 1,
};
const file = () => new File(['image bytes'], 'pip.png', { type: 'image/png' });
beforeEach(() => clear());
function setup() {
  let owner: string | null = 'A';
  const session = createAccountSession(async () =>
    Response.json({
      state: owner ? 'authenticated' : 'signed-out',
      user: owner ? { id: owner, displayName: owner } : null,
      allowed: !!owner,
      storageConfigured: true,
    }),
  );
  return {
    session,
    change: (value: string | null) => {
      owner = value;
    },
  };
}
it('sends the file once to the same-origin upload endpoint with expected-owner protection and privately retains metadata', async () => {
  const api = setup();
  const fetcher = vi.fn(async () => Response.json(asset, { status: 201 }));
  const selected = file();
  expect(await uploadImage(selected, api.session, 'A', fetcher)).toEqual(asset);
  expect(fetcher).toHaveBeenCalledExactlyOnceWith(
    '/api/images',
    expect.objectContaining({
      credentials: 'same-origin',
      redirect: 'error',
      body: selected,
      headers: {
        'Content-Type': 'image/png',
        'X-Brighter-Worlds-Upload': '1',
        'X-Brighter-Worlds-Owner': 'A',
      },
    }),
  );
  expect(await get(`bw-image:v1:A:${asset.assetId}`)).toEqual(asset);
});
it('does not apply an image after an account switch and keeps the receipt under the uploading owner', async () => {
  const api = setup();
  const fetcher = vi.fn(async () => {
    api.change('B');
    await api.session.refresh();
    return Response.json(asset, { status: 201 });
  });
  await expect(uploadImage(file(), api.session, 'A', fetcher)).rejects.toThrow('account changed');
  expect(await get(`bw-image:v1:A:${asset.assetId}`)).toEqual(asset);
  expect(await get(`bw-image:v1:B:${asset.assetId}`)).toBeUndefined();
});
it('rejects a different editing account or a signed-out session before sending bytes', async () => {
  const api = setup();
  const fetcher = vi.fn();
  await expect(uploadImage(file(), api.session, 'B', fetcher)).rejects.toThrow('Sign in');
  api.change(null);
  await expect(uploadImage(file(), api.session, null, fetcher)).rejects.toThrow('Sign in');
  expect(fetcher).not.toHaveBeenCalled();
});
it('reports quota and ambiguous network failure without retrying or returning a new URL', async () => {
  const api = setup();
  const full = vi.fn(async () =>
    Response.json({ message: 'Image allowance is full.' }, { status: 507 }),
  );
  await expect(uploadImage(file(), api.session, 'A', full)).rejects.toThrow('allowance is full');
  expect(full).toHaveBeenCalledOnce();
  const lost = vi.fn(async () => {
    throw new Error('Disconnected');
  });
  await expect(uploadImage(file(), api.session, 'A', lost)).rejects.toThrow('may have completed');
  expect(lost).toHaveBeenCalledOnce();
});
