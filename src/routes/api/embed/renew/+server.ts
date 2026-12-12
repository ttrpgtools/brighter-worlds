import { renewEmbed } from '$lib/server/ankh';
import { json, type RequestHandler } from '@sveltejs/kit';
export const POST: RequestHandler = async (event) =>
  json(await renewEmbed(event), { headers: { 'Cache-Control': 'no-store' } });
