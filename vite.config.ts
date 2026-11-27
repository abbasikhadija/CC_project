// Build and test configuration.
// vite-plugin-singlefile inlines all JS and CSS into dist/index.html so the
// built app opens offline by double-click (file://). base "./" keeps paths relative.
import { defineConfig } from "vitest/config";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  base: "./",
  plugins: [viteSingleFile()],
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
  },
});
