import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  {
    ignores: [
      ".next/**",
      ".data/**",
      "next-env.d.ts",
      "public/swagger-ui/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
  ...nextVitals,
  ...nextTypescript,
  {
    // Domain services stay framework-free so another client can reuse them.
    files: ["src/modules/**/service.ts", "src/lib/money/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["next", "next/*", "react", "react-dom"] }],
    },
  },
  {
    // Pages and components reach data through services only.
    files: ["src/app/**", "src/components/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["@/lib/db", "@/lib/db/*", "drizzle-orm", "pg"] },
      ],
    },
  },
];

export default config;
