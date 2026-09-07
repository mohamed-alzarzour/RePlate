// Global type declarations

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      DATABASE_URL: string;
      NEXTAUTH_SECRET: string;
      NEXTAUTH_URL?: string;
      NEXT_PUBLIC_MAPBOX_TOKEN: string;
      STRIPE_SECRET_KEY?: string;
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?: string;
      SOCKET_PORT?: string;
      NEXT_PUBLIC_SOCKET_URL?: string;
      NODE_ENV: 'development' | 'production' | 'test';
    }
  }
}

export {};
