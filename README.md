# Veripsa Publisher

A browser-based TikTok posting tool that anyone can self-host with their own
TikTok developer app. You review each video on an approval screen — preview,
caption, privacy level, interaction toggles, commercial-content disclosure —
and only the videos you explicitly approve are sent, via TikTok's official
Content Posting API (Direct Post or inbox draft).

There is no server-side account system and no database. Your TikTok client
key/secret, authorization code, and access token are held **only in your
browser's memory** while the page is open. Nothing is written to
localStorage, cookies, or any server.

Live deployment (the author's instance): https://veripsa.com/publisher-app.html

## Components

| File | Role |
| --- | --- |
| `publisher-app.html` | The approval screen. Connects to TikTok (OAuth), fetches the latest `creator_info`, renders the posting form from it, and sends only after your explicit approval checkbox. |
| `tiktok-callback.html` | OAuth callback relay. Forwards only `code` / `state` / `error` to the approval screen (or a local app callback) — the destination is a fixed allowlist, so it cannot be used as an open redirect. |
| `worker-relay.js` | A Cloudflare Worker that relays the publish API calls and the chunked upload PUT. TikTok's publish endpoints do not answer CORS preflights, so the browser cannot call them directly. The relay stores nothing and logs nothing, and only forwards to allowlisted TikTok hosts/endpoints. |
| `wrangler.relay.example.toml` | Example configuration for deploying the relay on its own. |

The posting form follows TikTok's Content Sharing Guidelines: the privacy
selector is populated only from `creator_info.privacy_level_options` with no
default selection, comment/duet/stitch toggles start OFF and are greyed out
when the creator's own settings disable them, commercial-content disclosure
starts OFF with the "Paid partnership" / "Promotional content" labeling rules
applied, and the Music Usage Confirmation (or Branded Content Policy)
declaration is shown before posting.

## Setup (use your own TikTok app)

1. Create your own app at https://developers.tiktok.com and enable the
   Content Posting API with the scopes `user.info.basic`, `video.publish`,
   and `video.upload`.
2. Register your callback URL (where you will host `tiktok-callback.html`)
   as the app's redirect URI.
3. Host `publisher-app.html` and `tiktok-callback.html` on your own domain
   (HTTPS). In `publisher-app.html`, change `REDIRECT_URI` to your own
   registered callback URL.
4. Deploy `worker-relay.js` (see `wrangler.relay.example.toml`) so that
   `/api/tiktok/` on the same origin reaches the Worker, and change
   `ALLOWED_ORIGINS` in `worker-relay.js` to your own origin(s).
5. Open the approval screen, enter **your own** client key and secret
   (they never leave your browser except to TikTok's token endpoint),
   connect, review, and post.

The header links and icon in the HTML files point at the author's
veripsa.com pages (`veripsa-publisher.html`, `privacy.html`, `terms.html`,
`favicon.svg`). Replace them with your own product, privacy, and terms
pages — TikTok's app review requires all three to exist on your site.

## About the audit

Approving a TikTok app and being allowed to post publicly are separate
steps. Until your client passes TikTok's Content Posting API audit, it is
an *unaudited client*: `creator_info` returns only `SELF_ONLY`, and Direct
Post works only while the connected account is private. Public posting
requires passing the audit. This repository contains no credentials, and
using it does not change your audit status.

## Security model

- No secrets in this repository. Client keys/secrets are typed into the
  page by the user and kept in page memory only; the disconnect button
  wipes them.
- The relay forwards `Authorization` headers and bodies in memory only,
  restricts destinations to TikTok's publish endpoints and upload hosts,
  restricts browser origins, and returns `Cache-Control: no-store`.
- The callback page never displays authorization codes and strips them
  from the address bar after relaying.

## License

MIT — see `LICENSE`.
