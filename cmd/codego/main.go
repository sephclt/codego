package main

import (
	"errors"
	"flag"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"runtime/debug"
	"time"

	"codego/internal/api"
	"codego/internal/project"
	"codego/web"
)

var releaseVersion string

type options struct {
	path   string
	port   int
	noOpen bool
	local  bool
}

func parse(args []string) (options, error) {
	flags := flag.NewFlagSet("codego", flag.ContinueOnError)
	flags.Usage = func() {
		fmt.Fprintln(flags.Output(), "Usage: codego --version\n       codego extract-skill\n       codego [-local] [-port N] [-no-open] [manifest]\n       codego validate [manifest] [--strict]")
		flags.PrintDefaults()
	}
	local := flags.Bool("local", false, "listen only on 127.0.0.1 instead of all IPv4 interfaces")
	port := flags.Int("port", 8000, "listening port, or 0 for an available port")
	noOpen := flags.Bool("no-open", false, "do not open a browser")
	if err := flags.Parse(args); err != nil {
		return options{}, err
	}
	if *port < 0 || *port > 65535 || flags.NArg() > 1 {
		return options{}, errors.New("expected a port in 0..65535 and at most one manifest")
	}
	path := "./codego.json"
	if flags.NArg() == 1 {
		path = flags.Arg(0)
	}
	return options{path: path, port: *port, noOpen: *noOpen, local: *local}, nil
}

func listen(opts options) (net.Listener, error) {
	host := "0.0.0.0"
	if opts.local {
		host = "127.0.0.1"
	}
	return net.Listen("tcp4", fmt.Sprintf("%s:%d", host, opts.port))
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("open", url)
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	if err := cmd.Run(); err != nil {
		fmt.Fprintf(os.Stderr, "Could not open a browser. Visit %s\n", url)
	}
}

func run(args []string) error {
	if len(args) == 1 && args[0] == "--version" {
		if releaseVersion != "" {
			fmt.Println("codego", releaseVersion)
			return nil
		}
		info, ok := debug.ReadBuildInfo()
		if !ok || info.Main.Version == "" {
			return errors.New("missing CodeGo build version")
		}
		fmt.Println("codego", info.Main.Version)
		return nil
	}
	if len(args) > 0 && args[0] == "extract-skill" {
		return extractSkill(args[1:], os.Stdout, os.Stderr)
	}
	if len(args) > 0 && args[0] == "validate" {
		return validate(args[1:], os.Stderr)
	}
	opts, err := parse(args)
	if err != nil {
		return err
	}
	p, err := project.Open(opts.path)
	if err != nil {
		return err
	}
	defer p.Close()
	for _, issue := range p.Warnings {
		fmt.Fprintln(os.Stderr, "error:", issue)
	}

	listener, err := listen(opts)
	if err != nil {
		return err
	}
	server := &http.Server{Handler: web.Handler(api.Handler(p)), ReadHeaderTimeout: 5 * time.Second}
	fmt.Printf("http://%s\n", listener.Addr())
	if !opts.noOpen && web.Available() {
		go openBrowser(fmt.Sprintf("http://localhost:%d", listener.Addr().(*net.TCPAddr).Port))
	}
	return server.Serve(listener)
}

func main() {
	if err := run(os.Args[1:]); err != nil && !errors.Is(err, flag.ErrHelp) {
		fmt.Fprintln(os.Stderr, "codego:", err)
		os.Exit(1)
	}
}
