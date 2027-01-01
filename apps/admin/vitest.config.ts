import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "src") },
      {
        find: "@commerceops/api-client",
        replacement: path.resolve(__dirname, "../../packages/api-client/src/index.ts"),
      },
      {
        find: "@commerceops/ui/web-vitals/panel",
        replacement: path.resolve(__dirname, "../../packages/ui/src/web-vitals/panel.tsx"),
      },
      {
        find: "@commerceops/ui/web-vitals",
        replacement: path.resolve(__dirname, "../../packages/ui/src/web-vitals/index.ts"),
      },
      {
        find: "@commerceops/ui",
        replacement: path.resolve(__dirname, "../../packages/ui/src/index.tsx"),
      },
    ],
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/__tests__/setup.ts"],
    include: ["src/__tests__/**/*.test.{ts,tsx}"],
  },
});
