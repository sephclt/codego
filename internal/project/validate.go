package project

import (
	"fmt"
	"io"
	"slices"
	"strings"
	"unicode/utf16"

	"codego/internal/mermaid"
)

type Diagnostic struct {
	Message string `json:"message"`
	Warning bool   `json:"warning"`
}

type sourceRef struct {
	File                                       string
	StartLine, EndLine, StartColumn, EndColumn int
	Text                                       *string
}

func normalize(s string) string {
	return strings.ReplaceAll(strings.ReplaceAll(s, "\r\n", "\n"), "\r", "\n")
}

// Columns are UTF-16 boundaries, as in CodeMirror. Never split a surrogate pair.
func (r sourceRef) selection(lines []string) (string, bool) {
	end := r.EndLine
	if end == 0 {
		end = r.StartLine
	}
	if r.StartLine < 1 || end < r.StartLine || end > len(lines) {
		return "", false
	}
	block := lines[r.StartLine-1 : end]
	if r.StartColumn == 0 {
		return strings.Join(block, "\n"), true
	}
	first := utf16.Encode([]rune(block[0]))
	last := utf16.Encode([]rune(block[len(block)-1]))
	valid := func(line []uint16, i int) bool {
		return i >= 0 && i <= len(line) && (i == len(line) || line[i] < 0xdc00 || line[i] > 0xdfff)
	}
	a, b := r.StartColumn-1, r.EndColumn-1
	if !valid(first, a) || !valid(last, b) {
		return "", false
	}
	if len(block) == 1 {
		if a >= b {
			return "", false
		}
		return string(utf16.Decode(first[a:b])), true
	}
	parts := slices.Clone(block)
	parts[0] = string(utf16.Decode(first[a:]))
	parts[len(parts)-1] = string(utf16.Decode(last[:b]))
	return strings.Join(parts, "\n"), true
}

func (p *Project) read(name string) (string, error) {
	f, err := p.open(name)
	if err != nil {
		return "", err
	}
	defer f.Close()
	b, err := io.ReadAll(f)
	return string(b), err
}

// Snapshot holds exactly the file contents used for diagnostics and indexes.
type Snapshot struct {
	Diagrams    map[string]string
	Sources     map[string]string
	Nodes       map[string][]string
	Diagnostics []Diagnostic
}

func (p *Project) Validate() Snapshot {
	s := Snapshot{map[string]string{}, map[string]string{}, map[string][]string{}, []Diagnostic{}}
	issue := func(warning bool, format string, args ...any) {
		s.Diagnostics = append(s.Diagnostics, Diagnostic{fmt.Sprintf(format, args...), warning})
	}
	for _, msg := range p.Warnings {
		issue(false, "%s", msg)
	}
	lines := map[string][]string{}
	for path := range p.sources {
		if text, err := p.read(path); err == nil {
			s.Sources[path] = text
			lines[path] = strings.Split(normalize(text), "\n")
		}
	}
	for _, d := range p.definitions {
		prefix := fmt.Sprintf("diagram %q file %q", d.ID, d.File)
		text, err := p.read(d.File)
		if err != nil {
			issue(false, "%s: cannot read diagram", prefix)
		} else {
			s.Diagrams[d.ID] = text
			ids, err := mermaid.Parse(text)
			if err != nil {
				issue(false, "%s: invalid Mermaid: %v", prefix, err)
			} else {
				s.Nodes[d.ID] = ids
				present := make(map[string]bool, len(ids))
				for _, id := range ids {
					present[id] = true
					if _, ok := d.Nodes[id]; !ok {
						issue(true, "%s node %q: unmapped node", prefix, id)
					}
				}
				for id := range d.Nodes {
					if !present[id] {
						issue(false, "%s node %q: missing diagram node", prefix, id)
					}
				}
			}
		}
		for id, node := range d.Nodes {
			for _, ref := range node.Sources {
				location := fmt.Sprintf("diagram %q node %q file %q line %d", d.ID, id, ref.File, ref.StartLine)
				file, ok := lines[ref.File]
				if !ok {
					issue(false, "%s: cannot read source", location)
					continue
				}
				selection, ok := ref.selection(file)
				if !ok {
					issue(false, "%s: invalid source range", location)
				} else if ref.Text != nil && normalize(*ref.Text) != selection {
					issue(true, "%s: stale text (expected text differs)", location)
				}
			}
		}
	}
	slices.SortFunc(s.Diagnostics, func(a, b Diagnostic) int { return strings.Compare(a.Message, b.Message) })
	return s
}
