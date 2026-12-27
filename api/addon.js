// Vercel answers every path with this function (see vercel.json). The addon
// only reads the last part of the path, so /manifest.json and /stream work as is.
import netease from '../worker.js';

export default {
	fetch: (request) => netease.fetch(request)
};
