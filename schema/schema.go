// Package schema checks manifests against the same contract used by authors.
package schema

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"fmt"
	"sync"
	"unicode/utf8"

	"github.com/santhosh-tekuri/jsonschema/v6"
)

//go:embed codego.schema.json
var definition []byte

// Definition returns the embedded JSON schema used to validate manifests.
func Definition() string {
	return string(definition)
}

var compiled = sync.OnceValues(func() (*jsonschema.Schema, error) {
	const name = "codego.schema.json"
	doc, err := jsonschema.UnmarshalJSON(bytes.NewReader(definition))
	if err != nil {
		return nil, err
	}
	c := jsonschema.NewCompiler()
	if err := c.AddResource(name, doc); err != nil {
		return nil, err
	}
	return c.Compile(name)
})

func Decode(raw []byte, target any) error {
	s, err := compiled()
	if err != nil {
		return fmt.Errorf("compile embedded schema: %w", err)
	}
	if !utf8.Valid(raw) {
		return fmt.Errorf("manifest is not UTF-8")
	}
	doc, err := jsonschema.UnmarshalJSON(bytes.NewReader(raw))
	if err != nil {
		return fmt.Errorf("invalid manifest JSON: %w", err)
	}
	if err := s.Validate(doc); err != nil {
		return err
	}
	// Decode the validated object. Decoding raw into a struct could merge
	// duplicate fields and expose references absent from the validated value.
	normalized, err := json.Marshal(doc)
	if err != nil {
		return err
	}
	return json.Unmarshal(normalized, target)
}
