package api

import (
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"net/http"
	"os"
	"strconv"
	"sync"
	"sync/atomic"

	"codego/internal/project"
)

type workspace struct {
	p           *project.Project
	files       project.Snapshot
	Manifest    json.RawMessage      `json:"manifest"`
	Revision    int                  `json:"revision"`
	Diagnostics []project.Diagnostic `json:"diagnostics"`
	Vertices    map[string][]string  `json:"vertices"`
}

func build(p *project.Project, n int) *workspace {
	files := p.Validate()
	return &workspace{p, files, p.Manifest, n, files.Diagnostics, files.Nodes}
}

func Handler(p *project.Project) http.Handler {
	var current atomic.Pointer[workspace]
	current.Store(build(p, 1))
	var reload sync.Mutex

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/workspace", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(current.Load())
	})
	mux.HandleFunc("POST /api/reload", func(w http.ResponseWriter, r *http.Request) {
		if !reload.TryLock() {
			http.Error(w, "Reload in progress", http.StatusConflict)
			return
		}
		defer reload.Unlock()
		next, err := p.Reload()
		if err != nil {
			http.Error(w, "Cannot reload manifest: "+err.Error(), http.StatusUnprocessableEntity)
			return
		}
		snapshot := build(next, current.Load().Revision+1)
		current.Store(snapshot)
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(snapshot)
	})
	mux.HandleFunc("GET /api/project", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write(current.Load().Manifest)
	})
	mux.HandleFunc("GET /api/diagrams/{id}", func(w http.ResponseWriter, r *http.Request) {
		s := current.Load()
		id := r.PathValue("id")
		if s.serveSnapshot(w, r, s.files.Diagrams, id) {
			return
		}
		file, err := s.p.Diagram(id)
		serve(w, file, err)
	})
	mux.HandleFunc("GET /api/source", func(w http.ResponseWriter, r *http.Request) {
		paths := r.URL.Query()["path"]
		if len(paths) != 1 || paths[0] == "" {
			http.Error(w, "expected one source path", http.StatusBadRequest)
			return
		}
		s := current.Load()
		if s.serveSnapshot(w, r, s.files.Sources, paths[0]) {
			return
		}
		file, err := s.p.Source(paths[0])
		serve(w, file, err)
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		mux.ServeHTTP(w, r)
	})
}

// The viewer pins its reads to one validated revision. Plain API reads stay live.
func (s *workspace) serveSnapshot(w http.ResponseWriter, r *http.Request, files map[string]string, name string) bool {
	revision := r.Header.Get("Codego-Revision")
	if revision == "" {
		return false
	}
	if revision != strconv.Itoa(s.Revision) {
		http.Error(w, "Project changed. Reload to continue.", http.StatusConflict)
		return true
	}
	text, ok := files[name]
	if !ok {
		http.Error(w, "File unavailable", http.StatusNotFound)
		return true
	}
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	io.WriteString(w, text)
	return true
}

func serve(w http.ResponseWriter, file *os.File, err error) {
	switch {
	case errors.Is(err, project.ErrUndeclared):
		http.Error(w, "undeclared reference", http.StatusNotFound)
	case errors.Is(err, fs.ErrNotExist):
		http.Error(w, "declared file not found", http.StatusNotFound)
	case err != nil:
		http.Error(w, "file access denied", http.StatusForbidden)
	default:
		defer file.Close()
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		io.Copy(w, file)
	}
}
