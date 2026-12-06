declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    NOOR_STATUS_CONFIGURATION?: string;
    BUCKET?: R2Bucket;
    // Pages/Workers secret. Set in the dashboard or with wrangler; never commit a value.
    XIEZUOGOU_API_KEY?: string;
  }
}
