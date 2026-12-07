import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // the API only accepts this origin (CLIENT_URL in api-nest/.env, CORS):
    // if 5173 is busy, stop with an error instead of moving to 5174
    port: 5173,
    strictPort: true,
  },
  // npm test: Vitest + Testing Library in a simulated browser (jsdom)
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.js"],
    include: ["src/**/*.test.{js,jsx}"],
    // a fixed time zone: the date helpers give the same text on every machine
    env: { TZ: "UTC" },
    coverage: {
      include: ["src/**/*.{js,jsx}"],
      exclude: ["src/test/**", "src/**/*.test.{js,jsx}", "src/main.jsx"],
    },
  },
});
