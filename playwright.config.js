import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run against the BUILT site (dist/), served under /verse/
// like GitHub Pages. Build first: npm run build && npm run static.
const PORT = Number(process.env.E2E_PORT || 4173);
const isCI = Boolean(process.env.CI);

// Pinned so date and number formatting are the same on every machine; tests
// freeze the clock (page.clock) and compute dates in UTC to match.
const shared = { locale: "en-US", timezoneId: "UTC", colorScheme: "light" };

export default defineConfig({
	testDir: "tests/e2e",
	fullyParallel: true,
	forbidOnly: isCI,
	retries: isCI ? 1 : 0,
	workers: isCI ? 4 : undefined,
	timeout: 30_000,
	expect: { timeout: 7_000 },
	reporter: isCI
		? [["github"], ["list"], ["html", { open: "never" }]]
		: [["list"], ["html", { open: "never" }]],
	outputDir: "test-results",
	use: {
		baseURL: `http://127.0.0.1:${PORT}/verse/`,
		trace: "retain-on-failure",
		screenshot: "only-on-failure",
	},
	projects: [
		{
			name: "chromium",
			use: { ...devices["Desktop Chrome"], ...shared },
		},
		{
			name: "mobile-chrome",
			use: { ...devices["Pixel 7"], ...shared },
		},
		{
			name: "webkit-iphone",
			use: { ...devices["iPhone 14"], ...shared },
		},
	],
	webServer: {
		command: `node scripts/serve-dist.js --port ${PORT}`,
		url: `http://127.0.0.1:${PORT}/verse/`,
		reuseExistingServer: !isCI,
		timeout: 20_000,
	},
});
