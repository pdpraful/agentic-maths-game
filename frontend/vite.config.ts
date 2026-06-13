/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 5173 },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    globals: true,
    include: ["tests/**/[^._]*.test.ts", "tests/**/[^._]*.test.tsx", "src/**/[^._]*.test.ts", "src/**/[^._]*.test.tsx"],
    exclude: ["node_modules/**"],
  },
});
