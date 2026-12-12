import { set } from 'idb-keyval';
import { canSaveAccount, type AccountSession } from './account-session';
import { imageFileError, validImageAsset } from './images';

export async function uploadImage(
  file: File,
  session: AccountSession,
  expectedOwner?: string | null,
  fetcher: typeof fetch = session.fetcher ?? fetch,
) {
  const invalid = imageFileError(file);
  if (invalid) throw new Error(invalid);
  await session.refresh();
  const { account, epoch } = session.current();
  const owner = account?.user?.id;
  if (!owner || !canSaveAccount(session, owner) || (expectedOwner && expectedOwner !== owner))
    throw new Error('Sign in to the account editing this image before uploading.');
  let response: Response;
  try {
    response = await fetcher('/api/images', {
      method: 'POST',
      credentials: 'same-origin',
      redirect: 'error',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'X-Brighter-Worlds-Upload': '1',
        'X-Brighter-Worlds-Owner': owner,
      },
      body: file,
    });
  } catch {
    throw new Error(
      'The upload response was interrupted. It may have completed; retrying creates another image.',
    );
  }
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      typeof result?.message === 'string' ? result.message : 'The image could not be uploaded.',
    );
  if (!validImageAsset(result))
    throw new Error('The image service returned an invalid upload result.');
  // Keep asset metadata privately for recovery/management; native sheets store only the URL.
  await set(`bw-image:v1:${encodeURIComponent(owner)}:${result.assetId}`, result).catch(() => {});
  if (!canSaveAccount(session, owner) || session.current().epoch !== epoch)
    throw new Error(
      'The account changed during upload. The previous account’s image was not applied.',
    );
  return result;
}
