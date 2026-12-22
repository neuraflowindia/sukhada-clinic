/* /robots.txt (lib/site-map.ts) */
import type { APIRoute } from 'astro';
import { isHosted } from '../lib/hosted.ts';
import { getSiteState } from '../lib/site-state.ts';
import { robotsText } from '../lib/site-map.ts';

export const GET: APIRoute = async ({ url, cookies }) =>
  new Response(robotsText(await getSiteState({ url, cookies }), isHosted()), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
