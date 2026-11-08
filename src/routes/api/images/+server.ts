import { uploadImage } from '$lib/server/images';
import type { RequestHandler } from './$types';
export const POST: RequestHandler = uploadImage;
