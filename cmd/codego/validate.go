package main

import (
	"errors"
	"fmt"
	"io"
	"strings"

	"codego/internal/project"
)

func validate(args []string, out io.Writer) error {
	const usage = "usage: codego validate [manifest] [--strict]"
	strict := false
	path := ""
	for _, arg := range args {
		switch {
		case arg == "--help" || arg == "-h":
			fmt.Fprintln(out, usage)
			fmt.Fprintln(out, "--strict fails validation on warnings as well as errors.")
			return nil
		case arg == "--strict":
			strict = true
		case strings.HasPrefix(arg, "-") || arg == "" || path != "":
			return errors.New(usage)
		default:
			path = arg
		}
	}
	if path == "" {
		path = "./codego.json"
	}
	p, err := project.Open(path)
	if err != nil {
		return err
	}
	defer p.Close()
	failed := false
	for _, d := range p.Validate().Diagnostics {
		severity := "error"
		if d.Warning {
			severity = "warning"
		}
		fmt.Fprintf(out, "%s: %s\n", severity, d.Message)
		failed = failed || !d.Warning || strict
	}
	if failed {
		return errors.New("validation failed")
	}
	return nil
}
