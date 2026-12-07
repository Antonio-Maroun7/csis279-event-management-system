import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // the API only accepts this origin (CLIENT_URL in api-nest/.env, CORS):
    // if 5173 is busy, stop with an error instead of moving to 5174
    port: 5173,
    strictPort: true,
  },
});
