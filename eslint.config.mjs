import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    ".agent/**",
    "Internship_1/**",
    "Internship_2/**",
    "playwright-report/**",
    "test-results/**",
    "public/firebase-messaging-sw.js",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
