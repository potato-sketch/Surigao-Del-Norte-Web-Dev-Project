import { defineConfig } from "vite";
import { resolve } from "node:path";

// Multi-page app: every HTML page is its own entry so `npm run build`
// outputs all of them (static assets live in /public).
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        landing: resolve(import.meta.dirname, "landing.html"),
        tours: resolve(import.meta.dirname, "tours.html"),
        adventures: resolve(import.meta.dirname, "my-adventures.html"),
      },
    },
  },
});
