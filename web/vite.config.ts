import { defineConfig } from "vite"
import tailwind from "@tailwindcss/vite"

const server = {
  host: "0.0.0.0",
  proxy: { "/api": process.env.CODEGO_API || "http://localhost:8000" },
}

export default defineConfig({
  plugins: [tailwind()],
  build: { outDir: "static/dist", license: { fileName: ".vite/licenses.json" } },
  oxc: { jsx: { runtime: "automatic" } },
  server,
  preview: server,
})
