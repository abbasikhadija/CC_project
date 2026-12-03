// Config for `npm run cases` only: runs scripts/cases.ts, which writes
// docs/TEST_CASES.md from real compiler output. Kept apart from the normal
// test run so `npm test` never rewrites the docs.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["scripts/cases.ts"] },
});
