import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// During development the browser talks to http://localhost:5173 only.
// Every request that starts with /api is forwarded to the backend on port 4000.
// Because the browser sees ONE address, the login cookie just works (no CORS problems).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:4000" },
  },
  test: { environment: "jsdom", testTimeout: 30000 },
});
