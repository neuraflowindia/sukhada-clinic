/* /sitemap.xml (lib/site-map.ts): there is none while the copy online is hidden */
import type { APIRoute } from 'astro';
import { isHosted } from '../lib/hosted.ts';
import { getSiteState } from '../lib/site-state.ts';
import { siteMapXml } from '../lib/site-map.ts';

export const GET: APIRoute = async ({ url, cookies }) =>
  isHosted()
    ? new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
    : new Response(siteMapXml(await getSiteState({ url, cookies })), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
