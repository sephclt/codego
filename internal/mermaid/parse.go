// Package mermaid runs the browser's pinned flowchart grammar without a DOM.
package mermaid

import (
	_ "embed"
	"errors"
	"sync"
	"time"

	"github.com/dop251/goja"
)

//go:embed flow.js
var grammar string

//go:embed collect.js
var collect string

var program = sync.OnceValues(func() (*goja.Program, error) {
	return goja.Compile("flowchart.js", "function __name(fn) { return fn }\n"+grammar+collect, false)
})

func Parse(source string) ([]string, error) {
	if len(source) > 200000 {
		return nil, errors.New("diagram too large")
	}
	code, err := program()
	if err != nil {
		return nil, err
	}
	vm := goja.New()
	vm.SetMaxCallStackSize(1024)
	timer := time.AfterFunc(2*time.Second, func() { vm.Interrupt("diagram parser timed out") })
	defer timer.Stop()
	if err := vm.Set("source", source); err != nil {
		return nil, err
	}
	value, err := vm.RunProgram(code)
	if err != nil {
		var exception *goja.Exception
		if errors.As(err, &exception) {
			return nil, errors.New(exception.Value().String())
		}
		return nil, err
	}
	var ids []string
	err = vm.ExportTo(value, &ids)
	return ids, err
}
