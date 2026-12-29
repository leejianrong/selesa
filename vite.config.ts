import { defineConfig } from "vite";

export default defineConfig({ build: { rolldownOptions: { input: ["index.html", "review.html", "gallery.html", "show.html"] } } });
