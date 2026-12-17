// Veripsa Publisher — TikTok API relay Worker (standalone).
//
// The TikTok Content Posting API publish endpoints do not answer CORS
// preflights, so the browser approval screen (publisher-app.html) cannot
// call them directly. This Worker relays only those calls, plus the chunk
// PUT to the upload URL TikTok returns. It stores nothing and logs nothing:
// Authorization headers, secrets, tokens, and bodies pass through in memory
// only. Destinations are allowlisted to prevent SSRF / open-proxy abuse.
//
// Setup: change ALLOWED_ORIGINS to the origin(s) where you host
// publisher-app.html, then deploy with wrangler (see
// wrangler.relay.example.toml).

const API_HOST = 'open.tiktokapis.com';

// Origins allowed to use this relay from a browser. Requests without an
// Origin header (non-browser clients) still face the destination allowlist.
const ALLOWED_ORIGINS = [
  'https://veripsa.com',
  'https://www.veripsa.com',
];

// Publish endpoints the approval screen may call (path after /v2/).
const PUBLISH_PATHS = new Set([
  'post/publish/creator_info/query/',
  'post/publish/video/init/',
  'post/publish/inbox/video/init/',
  'post/publish/status/fetch/',
]);

// Hosts TikTok issues upload URLs on.
function isUploadHost(hostname) {
  return hostname === 'open-upload.tiktokapis.com' ||
    hostname.endsWith('.tiktokapis.com') ||
    hostname.endsWith('.tiktokcdn.com');
}

function jsonError(status, message) {
  return new Response(JSON.stringify({error: message}), {
    status,
    headers: {'Content-Type': 'application/json', 'Cache-Control': 'no-store'},
  });
}

function originAllowed(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  return ALLOWED_ORIGINS.includes(origin);
}

async function relayPublish(request, path) {
  const target = 'https://' + API_HOST + '/v2/' + path;
  const headers = new Headers();
  const auth = request.headers.get('Authorization');
  if (auth) headers.set('Authorization', auth);
  headers.set('Content-Type', 'application/json; charset=UTF-8');
  const upstream = await fetch(target, {
    method: 'POST',
    headers,
    body: request.body,
  });
  return passthrough(upstream);
}

async function relayUpload(request, url) {
  let target;
  try {
    target = new URL(url);
  } catch {
    return jsonError(400, 'invalid upload url');
  }
  if (target.protocol !== 'https:' || target.username || target.password ||
      (target.port && target.port !== '443') || !isUploadHost(target.hostname)) {
    return jsonError(403, 'upload host not allowed');
  }
  const headers = new Headers();
  for (const name of ['Content-Type', 'Content-Range']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const upstream = await fetch(target.toString(), {
    method: 'PUT',
    headers,
    body: request.body,
  });
  return passthrough(upstream);
}

// Return the upstream status/body without leaking its cookies or caching.
function passthrough(upstream) {
  const headers = new Headers();
  const type = upstream.headers.get('Content-Type');
  if (type) headers.set('Content-Type', type);
  headers.set('Cache-Control', 'no-store');
  return new Response(upstream.body, {status: upstream.status, headers});
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/tiktok/')) {
      if (!originAllowed(request)) return jsonError(403, 'origin not allowed');
      const rest = url.pathname.slice('/api/tiktok/'.length);
      if (rest === 'upload') {
        if (request.method !== 'PUT') return jsonError(405, 'method not allowed');
        return relayUpload(request, url.searchParams.get('url') || '');
      }
      if (PUBLISH_PATHS.has(rest)) {
        if (request.method !== 'POST') return jsonError(405, 'method not allowed');
        return relayPublish(request, rest);
      }
      return jsonError(404, 'not found');
    }
    return jsonError(404, 'not found');
  },
};
