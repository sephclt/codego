Vite writes the viewer to `dist/` in this directory. Build it before running
`go build ./cmd/codego` to include the viewer in the executable. Keeping this
directory present also lets Go embed it in API-only checkouts.
