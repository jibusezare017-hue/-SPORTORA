# SPORTORA — Render-ready test channel

This is the cloud demonstration build of SPORTORA. The files are intentionally
flat, to make uploading from a phone easier. It has an original continuously
generated video test signal, sports catalogue, 30 target competitions,
authenticated admin studio and editable plan prices. No actual football
broadcasts or payment processing are included.

## Deploy from Safari

1. Download and extract the ZIP in the Files app.
2. Create a private GitHub repository at https://github.com/new .
3. Upload all the extracted files to the root of that repository (including
   Dockerfile, render.yaml, server.mjs, package.json, index.html, app.js,
   style.css, manifest.webmanifest, and icon.png). Do not upload the ZIP as-is.
4. At https://dashboard.render.com/ connect your GitHub account. Select New,
   then Blueprint, then the repository. Use render.yaml.
5. Review the estimated charges. The configuration requests a Free web
   service. Do not agree to paid resources without understanding their costs.
   Deploy the Blueprint if the review is correct.
6. On the service's dashboard, copy the HTTPS URL allocated by Render.
   That is the app address to open in Safari.

Render's instructions: https://render.com/docs/infrastructure-as-code

A Free service may be slow to start, go to sleep when idle, be restarted, or
reach resource/usage limits. The included low-resolution test stream is
designed to limit resource usage but has not been benchmarked on Render.
This is for testing, not a commercial service.

## Admin access
In Render's service dashboard, Environment contains SPORTORA_ADMIN_TOKEN,
created automatically by the blueprint. Copy it privately into the Admin
screen; never publish it or share it in chat. The public server will refuse to
start without a token at least 32 characters long.
Admin prices and test-channel settings work while the instance is online.
The Free plan filesystem is temporary, so saved prices may reset if the
service sleeps or restarts.

## Scope and verification
- Dockerfile includes Node.js, FFmpeg and a font package; it runs as a
  non-root user. The server binds the provider's PORT.
- Public demo mode only allows the original test signal. Local RTMP is disabled
  when hosted, and the public API never exposes the local encoder key.
- Protective browser headers, private admin authentication, failed-auth
  throttling, limited JSON bodies, media HTTP byte ranges and health checks.
- Backend test successfully served the website, decoded H.264/AAC segments,
  confirmed the live HLS playlist advanced, validated admin access and
  price updates, checked security headers, rejected remote-ingest mode,
  and confirmed read access to settings files is blocked.
- Docker itself was unavailable in the development environment, so the
  actual image build and Render deployment have not been verified.
- Browser/device playback has not been fully verified.

For the commercial launch you will still need content licenses, secure
production ingest, authentication for viewers, entitlement/payment processing,
persistent databases, capacity/bandwidth planning, and production security
review. Native Android, iPhone and TV apps are not part of this demo.
