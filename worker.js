/**
 * NetEase for Sheem — plays tracks from NetEase Cloud Music (through ncm.squid.wtf).
 * Given a song from Sheem (Deezer id, title, artist), it searches NetEase,
 * picks the same recording, and returns its playable links, best first.
 */
import { addon, Failed, match, parse } from './sheem-addon.js';

const NCM = 'https://ncm.squid.wtf/api';
const DEEZER = 'https://api.deezer.com';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
// `br` is in bits per second, best first.
const QUALITIES = [['lossless', 999000], ['320', 320000], ['192', 192000], ['128', 128000]];
const PAGE = 120;

async function getJson(url, ttl = 600) {
	// `caches` only exists on Workers and other Cache API runtimes. Everywhere else the addon still works, it just does not cache.
	const cache = globalThis.caches?.default;
	const key = new Request(url);
	try {
		const hit = await cache.match(key);
		if (hit) return await hit.json();
	} catch {}
	let res;
	try {
		res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
	} catch {
		throw new Failed(502, 'NetEase did not answer');
	}
	if (!res.ok) throw new Failed(502, `NetEase answered ${res.status}`);
	const body = await res.json();
	if (ttl > 0) {
		try {
			await cache.put(key, new Response(JSON.stringify(body), {
				headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${ttl}` }
			}));
		} catch {}
	}
	return body;
}

/** Search NetEase songs and shape them as candidates for `match`. */
async function ncmSearch(query, limit = 10) {
	const q = new URLSearchParams({ keywords: query, type: '1', limit: String(limit) });
	const data = await getJson(`${NCM}/search?${q}`, 1800);
	const songs = data?.result?.songs ?? [];
	return songs.map((s) => ({
		id: String(s.id),
		title: s.name ?? '',
		artists: (s.artists ?? []).map((a) => a.name).filter(Boolean),
		album: s.album?.name ?? '',
		duration: Math.round((Number(s.duration) || 0) / 1000)
	}));
}

/** Fill the fields Sheem did not send from the Deezer track. */
async function resolveWant(want) {
	if (!want.deezer) return want;
	const dz = await getJson(`${DEEZER}/track/${encodeURIComponent(want.deezer)}`, 3600).catch(() => null);
	if (!dz || dz.error) return want;
	return {
		...want,
		title: want.title || dz.title || '',
		artists: want.artists?.length ? want.artists : [dz.artist?.name].filter(Boolean),
		album: want.album || dz.album?.title,
		duration: want.duration || dz.duration,
		isrc: want.isrc || dz.isrc
	};
}

/** Find the NetEase song that is the same recording, or null. */
async function findSong(want) {
	const title = parse(want.title).core;
	if (!title) return null;
	const queries = [[title, want.artists?.[0]].filter(Boolean).join(' '), title];
	for (const query of [...new Set(queries)]) {
		const found = match(want, await ncmSearch(query));
		if (found) return found;
	}
	return null;
}

/** Every playable link for a NetEase song id, best quality first. */
async function streamLinks(id) {
	const rows = await Promise.all(QUALITIES.map(async ([quality, br]) => {
		const data = await getJson(`${NCM}/song/url?id=${encodeURIComponent(id)}&br=${br}`, 300).catch(() => null);
		return { quality, row: data?.data?.[0] };
	}));
	const out = [], seen = new Set(), now = Math.floor(Date.now() / 1000);
	for (const { quality, row } of rows) {
		const url = row?.url;
		if (!url || row.freeTrialInfo) continue; // no stream, or only a short trial
		const https = url.replace(/^http:\/\//, 'https://');
		if (seen.has(https)) continue;
		seen.add(https);
		out.push({
			url: https,
			format: (row.type || (https.includes('.flac') ? 'flac' : 'mp3')).toLowerCase(),
			bitrate: Math.round((Number(row.br) || Number(quality) * 1000 || 0) / 1000) || undefined,
			expires: now + (Number(row.expi) || 1200) - 60 // stop 60 s before the link dies
		});
	}
	// End with an MP3 so every browser can play the song.
	out.sort((a, b) => (a.format === 'mp3') - (b.format === 'mp3') || (b.bitrate ?? 0) - (a.bitrate ?? 0));
	return out.slice(0, 10);
}

export default addon({
	manifest: {
		id: 'com.example.netease',
		name: 'NetEase',
		version: '1.0.0',
		description: 'Play songs from NetEase Cloud Music, matched by Deezer track',
		resources: ['stream']
	},
	async stream(want) {
		// Fill gaps from the Deezer track first, so a bare Deezer id still finds a song.
		const w = await resolveWant(want);
		if (!w.title) return [];
		const song = await findSong(w);
		if (!song) return [];
		return streamLinks(song.id);
	}
});
