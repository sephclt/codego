package main

import (
	_ "embed"
	"errors"
	"fmt"
	"io"

	"codego/schema"
)

//go:embed generate_codego.md
var skillInstructions string

func extractSkill(args []string, out, diagnostics io.Writer) error {
	const usage = "usage: codego extract-skill"
	if len(args) == 1 && (args[0] == "-h" || args[0] == "--help") {
		_, err := fmt.Fprintln(diagnostics, usage+"\nWrite the generate_codego SKILL.md to standard output.")
		return err
	}
	if len(args) != 0 {
		return errors.New(usage)
	}
	_, err := fmt.Fprintf(out, "%s\n```json\n%s\n```\n", skillInstructions, schema.Definition())
	return err
}
