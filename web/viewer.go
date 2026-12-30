// Package web serves the Vite output included at compile time.
package web

import (
	"embed"
	"io/fs"
	"net/http"
	"strings"
)

//go:embed all:static
var files embed.FS

func Available() bool {
	_, err := fs.Stat(files, "static/dist/index.html")
	return err == nil
}

func Handler(api http.Handler) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("/api/", api)
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		if !Available() {
			http.Error(w, "Viewer not built. Run npm run build --prefix web before building CodeGo.", http.StatusServiceUnavailable)
			return
		}
		http.ServeFileFS(w, r, files, "static/dist/index.html")
	})
	mux.HandleFunc("GET /assets/{name}", func(w http.ResponseWriter, r *http.Request) {
		name := r.PathValue("name")
		if !fs.ValidPath(name) || name == "." || strings.Contains(name, "/") {
			http.NotFound(w, r)
			return
		}
		asset := "static/dist/assets/" + name
		if info, err := fs.Stat(files, asset); err != nil || !info.Mode().IsRegular() {
			http.NotFound(w, r)
			return
		}
		http.ServeFileFS(w, r, files, asset)
	})
	return mux
}
