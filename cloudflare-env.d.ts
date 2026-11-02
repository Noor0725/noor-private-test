declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    NOOR_STATUS_CONFIGURATION?: string;
    BUCKET?: R2Bucket;
  }
}
