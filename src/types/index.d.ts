// Global environment variable type declarations

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      NODE_ENV: 'development' | 'production' | 'test';
      DATABASE_URL: string;
      AUTH_SECRET: string;
      AUTH_URL?: string;
      AUTH_TRUST_HOST?: string;
      NEXT_PUBLIC_APP_URL?: string;
      NEXT_PUBLIC_MAPBOX_TOKEN?: string;
      RESEND_API_KEY?: string;
      RESEND_FROM_EMAIL?: string;
      UPLOADTHING_TOKEN?: string;
      STRIPE_SECRET_KEY?: string;
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?: string;
      STRIPE_WEBHOOK_SECRET?: string;
      CRON_SECRET?: string;
      UPSTASH_REDIS_REST_URL?: string;
      UPSTASH_REDIS_REST_TOKEN?: string;
      NEXT_PUBLIC_FIREBASE_API_KEY?: string;
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?: string;
      NEXT_PUBLIC_FIREBASE_PROJECT_ID?: string;
      NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?: string;
      NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?: string;
      NEXT_PUBLIC_FIREBASE_APP_ID?: string;
      NEXT_PUBLIC_FIREBASE_VAPID_KEY?: string;
    }
  }
}

export {};
