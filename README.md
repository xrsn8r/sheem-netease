# NetEase for Sheem

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/deeeeone/sheem-netease)
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fdeeeeone%2Fsheem-netease)
[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/deeeeone/sheem-netease)

Plays full songs from [NetEase Cloud Music](https://music.163.com) inside [Sheem](https://music.sheem.co). Give Sheem a song and this addon finds the same recording on NetEase, then hands back a link to play it, best quality first.

No keys, no accounts, no server to babysit. The free plan of any host below is enough.

## Add it to Sheem

1. Deploy it with one of the buttons above, or run it on your computer (below).
2. Open [Addons in Sheem](https://music.sheem.co/addons) and paste your link. It ends in `/manifest.json`, for example `https://sheem-netease.my-name.workers.dev/manifest.json`.
3. Play a song. Sheem asks every addon you have for a stream, and this one answers with NetEase. When it has no match, Sheem falls back to your other addons and to Deezer previews.

Want a button for your own site? `https://music.sheem.co/addons?add=` followed by your encoded manifest link is an "Add to Sheem" link. Sheem shows what the addon is and who runs it, and the person decides.

## Deploy

| Button | Host | Notes |
| --- | --- | --- |
| Deploy to Cloudflare | [Cloudflare Workers](https://workers.cloudflare.com) | The one to use. Free, fast, and the only host here that caches lookups. |
| Deploy with Vercel | [Vercel](https://vercel.com) | `api/addon.js` wraps the same worker, and `vercel.json` sends every path to it. |
| Deploy to Netlify | [Netlify](https://www.netlify.com) | `netlify/functions/addon.js` does the same. |

All three serve the same addon from `worker.js`.

## Run it on your computer

```sh
npm install
npm run dev
```

Then add `http://localhost:8787/manifest.json` in Sheem. Chrome, Edge and Firefox allow plain `http` on localhost; Safari does not.

## How it works

1. Sheem sends the song it is about to play: title, artists, album, length, ISRC and a Deezer id.
2. The addon fills any gap from the Deezer track, then searches NetEase through [ncm.squid.wtf](https://ncm.squid.wtf), a public API over NetEase Cloud Music, and matches the same recording. Title, version, artist and length must agree, and an ISRC match wins outright.
3. It returns every playable link, best first: lossless, then 320, 192 and 128 kbps. An MP3 is always in the list, so every browser can play the song.
4. Lookups are cached for minutes, so repeat plays are quick. Sheem gives up after 9 seconds and moves on to the next addon.

## What it talks to

- [ncm.squid.wtf](https://ncm.squid.wtf) reads NetEase Cloud Music for you. The addon never talks to NetEase directly.
- [Deezer](https://www.deezer.com)'s public API fills in missing song details from the id Sheem sends.

Songs belong to NetEase and their rights holders. The addon only returns links the public API already exposes. Check their terms before running your own copy.

## Files

| File | What it is |
| --- | --- |
| `worker.js` | The addon. This is the part that is yours. |
| `sheem-addon.js` | The [Sheem addon kit](https://github.com/sheemco/sheem): routing, matching and CORS in one file. MIT, no dependencies. |
| `wrangler.toml` | Cloudflare Workers config. |
| `api/addon.js` and `vercel.json` | The Vercel wrapper. |
| `netlify/functions/addon.js` and `netlify.toml` | The Netlify wrapper. |
| `index.html` | A small page for the site root. |

## Licence

MIT, see [LICENSE](LICENSE). The addon kit is from [Sheem](https://github.com/sheemco/sheem) and is MIT too.
