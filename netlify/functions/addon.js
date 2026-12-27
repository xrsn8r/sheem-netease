// Netlify answers every path with this function. Static files win when they
// exist (preferStatic), so index.html still serves at the root.
import netease from '../../worker.js';

export default {
	fetch: (request) => netease.fetch(request),
	config: { path: '/*', preferStatic: true }
};
