import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@commerceops/api-client": path.resolve(__dirname, "../../packages/api-client/src/index.ts"),
      "@commerceops/ui": path.resolve(__dirname, "../../packages/ui/src/index.tsx"),
    },
  },
  test: {
    environment: "node",
    include: ["src/__tests__/**/*.test.{ts,tsx}"],
  },
});
