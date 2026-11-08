import { error, json, type RequestEvent } from '@sveltejs/kit';
import { requireSameOrigin } from './ankh';
import { requireAegis, storageCall } from './aegis';
import { MAX_IMAGE_UPLOAD_BYTES, validImageAsset } from '$lib/data/images';

async function reserveUpload(event: RequestEvent) {
  const { service, ctx } = requireAegis(event);
  const collection = 'image-upload-rate';
  const result = await storageCall(() =>
    service.get<{ start: number; count: number }>(ctx, collection, 'uploads'),
  );
  const previous = result.found ? result.doc.data : undefined;
  if (
    previous &&
    (!Number.isSafeInteger(previous.start) ||
      !Number.isSafeInteger(previous.count) ||
      previous.start < 0 ||
      previous.count < 0)
  )
    error(503, {
      code: 'image_upload_unavailable',
      message: 'Image uploads are temporarily unavailable.',
    });
  const now = Date.now();
  const current = previous && now - previous.start < 60_000 ? previous : { start: now, count: 0 };
  if (current.count >= 10)
    error(429, {
      code: 'image_upload_rate',
      message: 'Too many image uploads. Try again in a minute.',
    });
  const next = { start: current.start, count: current.count + 1 };
  const saved = await storageCall(() =>
    result.found
      ? service.update(ctx, collection, 'uploads', next, result.doc.version, null)
      : service.create(ctx, collection, 'uploads', next, null),
  );
  if (!saved.ok) {
    if (saved.reason === 'quota_exceeded')
      error(507, { code: 'storage_quota', message: 'Your account storage allowance is full.' });
    error(429, {
      code: 'image_upload_rate',
      message: 'Another upload is starting. Try again shortly.',
    });
  }
  return { service, ctx };
}

export async function uploadImage(event: RequestEvent) {
  requireSameOrigin(event);
  if (
    event.request.headers.get('X-Brighter-Worlds-Upload') !== '1' ||
    !event.request.headers.get('X-Brighter-Worlds-Owner')
  )
    error(403, {
      code: 'image_upload_origin',
      message: 'Start the image upload from Brighter Worlds.',
    });
  const access = requireAegis(event);
  if (!access.service.uploadImage)
    error(503, {
      code: 'images_unconfigured',
      message: 'Image uploads are not configured. You can still use an image URL.',
    });
  if (!event.request.body) error(400, { code: 'image_required', message: 'Choose an image.' });
  const length = Number(event.request.headers.get('Content-Length'));
  if (length > MAX_IMAGE_UPLOAD_BYTES)
    error(413, { code: 'image_too_large', message: 'Choose an image no larger than 5 MiB.' });
  const { service, ctx } = await reserveUpload(event);
  let bytes = 0;
  const body = event.request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > MAX_IMAGE_UPLOAD_BYTES)
          throw new Error('too_large: Image upload exceeds 5 MiB');
        controller.enqueue(chunk);
      },
    }),
  );
  let result: Awaited<ReturnType<NonNullable<typeof service.uploadImage>>>;
  try {
    result = await service.uploadImage!(ctx, { body });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (message.includes('too_large:'))
      error(413, {
        code: 'image_too_large',
        message: 'Choose an image no larger than 5 MiB and no more than 25 million pixels.',
      });
    if (message.includes('invalid_image:'))
      error(400, {
        code: 'invalid_image',
        message: 'Choose a valid JPEG, PNG, WebP or AVIF image.',
      });
    error(503, {
      code: 'image_upload_unavailable',
      message:
        'Image upload is temporarily unavailable. An interrupted upload may have completed; do not retry automatically.',
    });
  }
  if (!result.ok)
    error(507, {
      code: 'image_quota',
      message:
        'Your image allowance is full (1,000 images or 100 MiB for Brighter Worlds). You can still use an external image URL.',
    });
  if (!validImageAsset(result.image))
    error(503, {
      code: 'image_upload_unavailable',
      message: 'The image service returned an invalid upload result.',
    });
  return json(result.image, { status: 201, headers: { 'Cache-Control': 'no-store' } });
}
