/**
 * Everything you need to write a Sheem addon, in one file with no dependencies.
 * Runs in Node 20+, Deno, Bun, Cloudflare Workers and browsers. Spec: https://docs.sheem.co
 *
 * @typedef {{ id?: string, isrc?: string, deezer?: string, title: string, artists: string[], album?: string, duration?: number, track?: number, disc?: number, year?: number, explicit?: boolean }} Wanted
 * @typedef {{ url: string, format?: string, bitrate?: number, label?: string, expires?: number, bitDepth?: number, sampleRate?: number, atmos?: boolean }} Stream
 * @typedef {{ config: any, request: Request }} Context
 */
export const PROTOCOL = 1;
const HEADERS = { 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' };
const reply = (body, status = 200, cache = 'no-store') => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, 'content-type': 'application/json; charset=utf-8', 'cache-control': cache } });

/** Throw this from a handler to answer with a status, e.g. new Failed(401, 'Wrong password'). */
export class Failed extends Error { constructor(status, message) { super(message); this.status = status; } }

/** Settings travel inside the addon's address, so your server has nothing to store. */
export const encodeConfig = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function decodeConfig(s) {
	try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); } catch { return null; }
}

const number = (v) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);
/** Read the song Sheem is asking about. @param {URLSearchParams} q @returns {Wanted} */
export const wanted = (q) => ({
	id: q.get('id') || undefined, isrc: q.get('isrc')?.toUpperCase() || undefined, deezer: q.get('deezer') || undefined,
	title: q.get('title') ?? '', artists: q.getAll('artist').filter(Boolean), album: q.get('album') || undefined,
	duration: number(q.get('duration')), track: number(q.get('track')), disc: number(q.get('disc')), year: number(q.get('year')),
	explicit: q.has('explicit') ? q.get('explicit') === '1' : undefined
});

/**
 * Turn handlers into a web server: `addon({...}).fetch(request)` returns a Response.
 * Write only the handlers you list in manifest.resources.
 */
export function addon({ manifest, stream, lyrics, catalog, search, album, artist, playlist, cache = {} }) {
	const age = (k, or) => `private, max-age=${cache[k] ?? or}`;
	const routes = {
		manifest: async (_, ctx) => reply({ sheem: PROTOCOL, ...(typeof manifest === 'function' ? await manifest(ctx) : manifest) }, 200, age('manifest', 300)),
		stream: stream && (async (u, ctx) => reply({ streams: (await stream(wanted(u.searchParams), ctx)) ?? [] }, 200, age('stream', 0))),
		lyrics: lyrics && (async (u, ctx) => { const l = await lyrics(wanted(u.searchParams), ctx); return l ? reply(l, 200, age('lyrics', 3600)) : reply({ error: 'No lyrics' }, 404); }),
		search: search && (async (u, ctx) => reply(await search(u.searchParams.get('q') ?? '', ctx), 200, age('search', 60)))
	};
	const items = { catalog: catalog && ((id, u, ctx) => catalog(id, { skip: Math.max(0, number(u.searchParams.get('skip')) ?? 0) }, ctx)), album: album && ((id, _, ctx) => album(id, ctx)), artist: artist && ((id, _, ctx) => artist(id, ctx)), playlist: playlist && ((id, _, ctx) => playlist(id, ctx)) };
	return {
		/** @param {Request} request */
		async fetch(request) {
			if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...HEADERS, 'access-control-allow-methods': 'GET', 'access-control-allow-headers': '*', 'access-control-allow-private-network': 'true', 'access-control-max-age': '86400' } });
			if (request.method !== 'GET') return reply({ error: 'Only GET' }, 405);
			const url = new URL(request.url);
			try {
				const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
				const last = parts.at(-1) ?? '', kind = parts.at(-2) ?? '';
				// Whatever comes before the route is the config: /<config>/stream or /stream.
				const one = last === 'manifest.json' ? routes.manifest : Object.hasOwn(routes, last) && last !== 'manifest' ? routes[last] : null;
				const many = !one && Object.hasOwn(items, kind) ? items[kind] : null;
				const rest = parts.slice(0, many ? -2 : -1);
				const ctx = { request, config: rest.length ? decodeConfig(rest[0]) : null };
				if (one) return await one(url, ctx);
				if (many) { const got = await many(last, url, ctx); return got ? reply(got, 200, age(kind, 60)) : reply({ error: 'Not found' }, 404); }
				return reply({ error: 'Not found' }, 404);
			} catch (e) {
				if (e instanceof Failed) return reply({ error: e.message }, e.status);
				console.error(e);
				return reply({ error: 'Something went wrong in this addon' }, 500);
			}
		}
	};
}

/** Run an addon with Node. */
export async function serve(it, port = 7070) {
	const { createServer } = await import(/* @vite-ignore */ 'node:' + 'http');
	createServer(async (req, res) => {
		const out = await it.fetch(new Request(`http://${req.headers.host ?? 'localhost'}${req.url}`, { method: req.method }));
		res.writeHead(out.status, Object.fromEntries(out.headers)).end(new Uint8Array(await out.arrayBuffer()));
	}).listen(port, () => console.log(`Addon ready. Add this link in Sheem: http://localhost:${port}/manifest.json`));
}

/* ---- Matching ---- */

/** Letters and digits only, no accents, lower case. Works for any script. */
export const plain = (s) => (s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/['’`´]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/* Words that make it a different recording, so both sides must agree on them. */
const VERSIONS = { live: /\blive\b/, remix: /\b(re)?mix(ed)?\b/, acoustic: /\bacoustic\b/, instrumental: /\binstrumental\b/, karaoke: /\bkaraoke\b/, demo: /\bdemo\b/, slowed: /\bslowed\b/, sped: /\b(sped|speed) up\b/, cover: /\bcover\b/, acapella: /\ba ?cappella\b|\bacapella\b/, orchestral: /\borchestral\b/ };
const NOISE = /\b(feat|ft|featuring|with|remaster(ed)?|deluxe|expanded|anniversary|explicit|clean|bonus|album version|single version|original mix|stereo|mono|from)\b/i;
/** Split a title into its core and what kind of version it is. */
export function parse(title) {
	const extra = [];
	let core = (title ?? '').replace(/\s*[([]([^)\]]*)[)\]]/g, (all, inner) => { const p = plain(inner); if (NOISE.test(inner) || Object.values(VERSIONS).some((r) => r.test(p))) { extra.push(inner); return ' '; } return all; });
	core = core.replace(/\s+-\s+([^-]+)$/, (all, tail) => { const p = plain(tail); if (NOISE.test(tail) || Object.values(VERSIONS).some((r) => r.test(p))) { extra.push(tail); return ''; } return all; }).replace(/\s+(feat\.?|ft\.?|featuring)\s.*$/i, '');
	const tail = plain(extra.join(' ')).replace(/\boriginal mix\b/, '');
	return { core: plain(core) || plain(title), versions: Object.keys(VERSIONS).filter((k) => VERSIONS[k].test(tail)).join() };
}
const people = (list) => new Set((list ?? []).flatMap((a) => [a, ...a.split(/\s*(?:,|;|\/|&|\bfeat\.?|\bft\.?|\bx\b|\band\b)\s*/i)]).map(plain).filter(Boolean));

/**
 * Pick the candidate that is the same recording, or null. An ISRC match wins outright;
 * otherwise title, version, artist and length must all agree.
 * @template {{ title: string, artists: string[], album?: string, duration?: number, isrc?: string | string[] }} T
 * @param {Wanted} want @param {T[]} candidates @returns {T | null}
 */
export function match(want, candidates) {
	const code = (s) => String(s).replace(/[^a-z0-9]/gi, '').toUpperCase();
	if (want.isrc) { const hit = candidates.find((c) => [c.isrc].flat().some((x) => x && code(x) === code(want.isrc))); if (hit) return hit; }
	const w = parse(want.title), who = people(want.artists), album = parse(want.album).core;
	let best = null, top = 0;
	for (const c of candidates) {
		const p = parse(c.title);
		if (!w.core || p.core !== w.core || p.versions !== w.versions) continue;
		if (who.size && ![...people(c.artists)].some((a) => who.has(a))) continue;
		const off = want.duration && c.duration ? Math.abs(want.duration - c.duration) : null;
		if (off !== null && off > Math.max(4, want.duration * 0.025)) continue;
		const score = 1 + (album && parse(c.album).core === album ? 3 : 0) + (off === null ? 0 : 2 - off / 4) + (plain(c.title) === plain(want.title) ? 1 : 0);
		if (score > top) { top = score; best = c; }
	}
	return best;
}
