import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    https: {
      cert: fs.readFileSync(process.env.HOME + "/.office-addin-dev-certs/localhost.crt"),
      key: fs.readFileSync(process.env.HOME + "/.office-addin-dev-certs/localhost.key"),
    },
    strictPort: true,
  },
});
