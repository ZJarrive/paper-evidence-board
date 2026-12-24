import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4181";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.js",
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  webServer: {
    command: "npm start",
    env: { PORT: "4181", PAPER_AI: "off" },
    url: baseURL,
    timeout: 320000,
  },
});
