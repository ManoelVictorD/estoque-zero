import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/__tests__/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      include: ["src/**/*.ts"],
      exclude: ["src/__tests__/**", "src/scripts/**", "src/index.ts"],
      // Medido 16/12/2026 (onda 4): 66.66/55.01/70.49/71.15 (all files).
      thresholds: { statements: 62, branches: 50, functions: 66, lines: 67 },
    },
  },
});
