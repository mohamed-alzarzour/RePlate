import { z } from "zod";

const serverSchema = z.object({
  DATABASE_URL: z.string().url(),
  AUTH_SECRET: z.string().min(1),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXTAUTH_URL: z.string().url().optional(),
  // Add other server variables here
});

const clientSchema = z.object({
  // NEXT_PUBLIC_... variables go here
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  NEXT_PUBLIC_MAPBOX_TOKEN: z.string().optional(),
});

/**
 * Validate environment variables
 */
const processEnv = {
  DATABASE_URL: process.env.DATABASE_URL,
  AUTH_SECRET: process.env.AUTH_SECRET,
  NODE_ENV: process.env.NODE_ENV,
  NEXTAUTH_URL: process.env.NEXTAUTH_URL,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
};

// Don't validate if we're in the browser or during linting (sometimes)
// But for "Crash build", we should run it.
// We'll run it immediately.

const parsedServer = serverSchema.safeParse(processEnv);

if (!parsedServer.success) {
  console.error(
    "❌ Invalid environment variables:",
    JSON.stringify(parsedServer.error.flatten().fieldErrors, null, 2)
  );
  throw new Error("Invalid environment variables");
}

export const env = parsedServer.data;
