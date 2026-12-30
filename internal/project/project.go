// Package project owns the manifest snapshot and both file allowlists.
package project

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"codego/schema"
)

type Project struct {
	root        *os.Root
	name        string
	definitions []diagram
	Manifest    []byte
	Warnings    []string
	diagrams    map[string]string
	sources     map[string]bool
}

type diagram struct {
	ID, File string
	Nodes    map[string]struct {
		Target  string
		Sources []sourceRef
	}
}

func Open(path string) (*Project, error) {
	dir, name := filepath.Split(path)
	if dir == "" {
		dir = "."
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, err
	}
	p, err := load(root, name)
	if err != nil {
		root.Close()
	}
	return p, err
}

func load(root *os.Root, name string) (*Project, error) {
	p := &Project{root: root, name: name, diagrams: make(map[string]string), sources: make(map[string]bool)}
	if err := p.load(name); err != nil {
		return nil, err
	}
	return p, nil
}

func (p *Project) load(name string) error {
	file, err := p.open(name)
	if err != nil {
		return fmt.Errorf("open manifest %q: %w", name, err)
	}
	defer file.Close()
	p.Manifest, err = io.ReadAll(file)
	if err != nil {
		return err
	}
	var manifest struct {
		Entry    string
		Diagrams []diagram
	}
	if err := schema.Decode(p.Manifest, &manifest); err != nil {
		return fmt.Errorf("manifest: %w", err)
	}

	p.definitions = manifest.Diagrams
	for _, d := range manifest.Diagrams {
		if _, exists := p.diagrams[d.ID]; exists {
			return fmt.Errorf("duplicate diagram ID %q", d.ID)
		}
		if !local(d.File) {
			return fmt.Errorf("diagram %q: unsafe diagram path %q", d.ID, d.File)
		}
		p.diagrams[d.ID] = d.File
	}
	if entry := manifest.Entry; entry != "" && p.diagrams[entry] == "" {
		p.Warnings = append(p.Warnings, fmt.Sprintf("unknown entry %q", entry))
	}
	for _, d := range manifest.Diagrams {
		for id, node := range d.Nodes {
			if node.Target != "" && p.diagrams[node.Target] == "" {
				p.Warnings = append(p.Warnings, fmt.Sprintf("diagram %q node %q file %q: unknown target %q", d.ID, id, d.File, node.Target))
			}
			for _, source := range node.Sources {
				if !local(source.File) {
					return fmt.Errorf("diagram %q node %q: unsafe source path %q", d.ID, id, source.File)
				}
				p.sources[source.File] = true
			}
		}
	}
	slices.Sort(p.Warnings)
	return nil
}

// Reload reuses the original root descriptor, even if the directory was renamed.
func (p *Project) Reload() (*Project, error) {
	return load(p.root, p.name)
}

func local(name string) bool {
	return filepath.IsLocal(name) && !strings.ContainsAny(name, ":\\\x00") &&
		!slices.Contains(strings.Split(name, "/"), "..")
}

func (p *Project) Close() error { return p.root.Close() }

var ErrUndeclared = errors.New("undeclared reference")

func (p *Project) Diagram(id string) (*os.File, error) {
	name, ok := p.diagrams[id]
	if !ok {
		return nil, ErrUndeclared
	}
	return p.open(name)
}

func (p *Project) Source(name string) (*os.File, error) {
	if !p.sources[name] {
		return nil, ErrUndeclared
	}
	return p.open(name)
}

func (p *Project) open(name string) (*os.File, error) {
	// Avoid opening special files such as FIFOs. Recheck the descriptor after open.
	info, err := p.root.Stat(name)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, fs.ErrPermission
	}
	file, err := p.root.Open(name)
	if err != nil {
		return nil, err
	}
	info, err = file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		file.Close()
		return nil, fs.ErrPermission
	}
	return file, nil
}
