export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif';
export interface ImageAsset {
  assetId: string;
  url: string;
  width: number;
  height: number;
  contentType: 'image/webp';
  sizeBytes: number;
  createdAt: number;
}
export function imageUrlError(value: string) {
  if (!value.trim()) return '';
  try {
    const url = new URL(value.trim());
    if (
      value.trim().length <= 4096 &&
      !/\s/.test(value.trim()) &&
      ['https:', 'http:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      return '';
  } catch {
    /* A portrait must remain portable between browser and account storage. */
  }
  return 'Use a full HTTP or HTTPS image URL.';
}
export function imageFileError(file: Pick<File, 'size' | 'type'>) {
  if (!file.size) return 'Choose a non-empty image.';
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) return 'Choose an image no larger than 5 MiB.';
  if (file.type && !IMAGE_ACCEPT.split(',').includes(file.type))
    return 'Choose a JPEG, PNG, WebP or AVIF image.';
  return '';
}
/** File picker and drag-and-drop share the same selection and validation rules. */
export function imageSelection(files: ArrayLike<File> | null) {
  if (!files?.length) return { file: undefined, error: '' };
  if (files.length !== 1) return { file: undefined, error: 'Choose or drop one image at a time.' };
  const file = files[0];
  return { file, error: imageFileError(file) };
}
export function validImageAsset(value: unknown): value is ImageAsset {
  if (!value || typeof value !== 'object') return false;
  const image = value as ImageAsset;
  return (
    typeof image.assetId === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(image.assetId) &&
    typeof image.url === 'string' &&
    !!image.url &&
    !imageUrlError(image.url) &&
    Number.isInteger(image.width) &&
    image.width > 0 &&
    image.width <= 512 &&
    image.height === image.width &&
    image.contentType === 'image/webp' &&
    Number.isSafeInteger(image.sizeBytes) &&
    image.sizeBytes > 0 &&
    image.sizeBytes <= 1024 * 1024 &&
    Number.isSafeInteger(image.createdAt) &&
    image.createdAt >= 0
  );
}
