import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		environment: "jsdom",
		globals: true,
		// Unit tests only; the Playwright suite in tests/e2e runs with `npm run test:e2e`.
		include: ["test/**/*.test.js"],
		exclude: ["node_modules/**", "dist/**", "tests/**"],
	},
});
