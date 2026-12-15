import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/api/pay": {
        target: "http://localhost:8011",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
      "/health/gateway": {
        target: "http://localhost:8011",
        rewrite: () => "/health",
      },
      "/health/ledger": {
        target: "http://localhost:8012",
        rewrite: () => "/health",
      },
      "/health/fraud": {
        target: "http://localhost:8013",
        rewrite: () => "/health",
      },
    },
  },
});
