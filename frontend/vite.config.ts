import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        auth: resolve(__dirname, "auth.html"),
        question: resolve(__dirname, "question.html"),
        ask: resolve(__dirname, "ask.html")
      },
    },
  },
});