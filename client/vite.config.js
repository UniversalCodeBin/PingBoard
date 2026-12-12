import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // The 3D view is a lazy chunk of about 1 MB (250 kB gzipped), loaded only on the overview and sign-in pages.
  build: { chunkSizeWarningLimit: 1000 },
  server: {
    proxy: { "/api": "http://localhost:5000" },
  },
});
