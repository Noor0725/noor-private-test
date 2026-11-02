# NOOR v37 Cloudflare migration candidate

This branch contains the v37 source and the original, lossless transfer archive
parts. Large binary display assets are recreated locally from those parts.
After checkout run:

```sh
node scripts/restore-transfer-assets.mjs
npm ci
npm run build
```

The restore script verifies the archive SHA-256 and each asset. It stops if an
existing asset differs and does not replace it. The transfer parts are kept on
the repository's main branch as a rollback source.

This is not a production configuration. The candidate has placeholder D1 and
R2 bindings, requires verified owner identity, and intentionally disables
public submissions, agent endpoints, and status APIs. Complete authentication,
storage, access-policy and full-function testing before any deployment. No
production user data or credentials are included.
