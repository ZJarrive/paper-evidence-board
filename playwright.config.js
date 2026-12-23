import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4181";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.js",
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  webServer: {
    command: "python -m http.server 4181 --bind 127.0.0.1",
    url: baseURL,
    timeout: 15000,
  },
});
