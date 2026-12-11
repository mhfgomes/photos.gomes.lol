/// <reference types="astro/client" />
/// <reference types="@cloudflare/workers-types" />

declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    PHOTOS: R2Bucket;
    ACCESS_TEAM_DOMAIN?: string;
    ACCESS_AUD?: string;
    ADMIN_AUTH_PROVIDER?: 'access' | 'clerk';
    CLERK_PUBLISHABLE_KEY?: string;
    CLERK_SECRET_KEY?: string;
    CLERK_JWT_KEY?: string;
    CLERK_ADMIN_USER_ID?: string;
  }
}

declare namespace App {
  interface Locals {
    clerkAdmin?: 'owner' | 'other' | 'anonymous';
  }
}
