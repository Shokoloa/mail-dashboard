import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Same-origin in dev: the session cookie travels with /api calls, no CORS needed.
    proxy: { "/api": "http://localhost:4000" },
  },
});