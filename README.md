# CodeGo

CodeGo is a read-only browser app for exploring code alongside Mermaid flowcharts. Click a node to see its code, or click a mapped line to find the corresponding node. The footer shows the source location and any description supplied by the mapping.

An external AI agent or a developer prepares `codego.json` from the diagram and source files. CodeGo uses those explicit mappings across programming languages. It never scans the project, analyzes or executes source code, generates diagrams, or calls an AI service.

**v0.1.0-beta.1 for Linux x86-64.** Start with the [beta quick start and feedback guide](BETA.md). Native macOS and Windows smoke tests remain open. See the [AI mapping prompt and troubleshooting guide](docs/ai-prompt.md).

See the [version 1 schema](schema/codego.schema.json) and [mapping guide](docs/mapping-format.md) to prepare your own project.

## Open the viewer

Build the frontend first so Go can embed it in the executable. From the repository root with Go 1.26, Node.js 24, and npm installed, run the following commands.

```sh
npm ci --prefix web
npm run build --prefix web
go build -o ./codego ./cmd/codego
./codego -local examples/login/codego.json
```

CodeGo opens [localhost:8000](http://localhost:8000) in your default browser. The executable includes the viewer, scripts, and fonts. You can run it offline with the manifest and its referenced files. Rebuild the frontend and executable after changing the UI. A clean Go build without frontend assets serves only the API.

Use `-no-open` for headless sessions or `-port 0` to request an available port. The default address is `0.0.0.0`. Use `-local` to bind to `127.0.0.1`. Anyone who can reach it can read the declared files without authentication. Use a trusted network and stop the server with Ctrl+C.

- Click **Is user falsy?** in the login example. CodeGo highlights line 2 of `login.py` and shows why the check matters.
- Click the highlighted line or another mapped line to center the matching node. When mappings overlap, CodeGo selects the shortest matching range. Use **Matches** to choose another node.
- Select a node to open its first reference and highlight all its ranges in that file. Use the **Reference** menu to jump between locations, including those in other files. The menu shows each `label` or falls back to the source location.
- Drag the diagram background to pan. Use **+**, **−**, and **Fit** to change the zoom. Tab to a node and press **Space** to select it.
- Double-click a node with a `target` or press **Enter** while it has focus to open its diagram. Choose an earlier diagram in the breadcrumb trail to restore your selection, source position, and diagram view.
- Choosing a different **File** or **Diagram** clears the selection. Choosing a diagram from the picker starts a new trail.
- Choose **Search** or press **/** to find mapped node IDs, descriptions or declared file paths across diagrams. Search ignores case. Press **Enter** for the first match or Tab to another result. Opening a result in another diagram starts a new trail.
- Press **F** to fit the diagram, **R** to reload and **Esc** to close search or clear the selection. Move focus outside text inputs and dropdowns before using shortcuts.
- Drag the divider, use its arrow keys, or double-click it to reset. Narrow screens stack the panes. **Wrap** toggles source line wrapping. Your browser stores the split and wrapping preference locally for this address and port when storage is available.
- CodeMirror highlights Python, JavaScript, and TypeScript. Other file types appear as plain text.
- Use Mermaid `flowchart` or `graph` with simple node IDs. CodeGo blocks actions, diagram directives, custom styles, and embedded content.

For frontend development, start the API with `go run ./cmd/codego -local -no-open examples/login/codego.json` and run `npm run dev --prefix web` in a second terminal. Open the Vite URL. Use `CODEGO_API=http://127.0.0.1:8080` if the API runs on port 8080.

## Install a standalone build

For the Linux beta, download the ZIP and `SHA256SUMS` from your distributor into the same directory. Run `sha256sum -c SHA256SUMS` before extracting. Open the extracted folder and follow [the beta guide](BETA.md). Keep the notices with the executable.

For a developer build, choose the binary for your machine from the build output below. Copy just that file and your example directory to the target machine. Preserve the directory layout under each manifest. The binary includes the viewer, fonts, JSON schema and Mermaid validator. You need a browser but no Go, Node.js or Python installation.

| Platform | Build output | Local name |
| --- | --- | --- |
| Linux x86-64 | `dist/codego-linux-amd64` | `codego` |
| macOS Apple silicon | `dist/codego-darwin-arm64` | `codego` |
| Windows x86-64 | `dist/codego-windows-amd64.exe` | `codego.exe` |

Rename your copy as shown above. On Linux or macOS run `chmod +x ./codego`. From the directory containing the binary and the `examples` folder, run:

```sh
./codego validate examples/login/codego.json --strict
./codego -local examples/login/codego.json
```

In Windows PowerShell use `./codego.exe` for both commands. Use `-local` to restrict the viewer to your own machine. Without it the viewer listens on all IPv4 interfaces without authentication.

### Examples and AI workflow

Try [Python login](examples/login/), or compare the same upper-bound check in [Go](examples/go/), [JavaScript](examples/javascript/) and [Rust](examples/rust/). Pass the corresponding manifest, for example `./codego -local examples/rust/codego.json`. Click **Above limit?** to highlight the comparison.

To install a reusable agent skill, put `codego` on your PATH and run these commands from your project root. Redirection replaces any previous copy.

```sh
mkdir -p ./.agents/skills/generate_codego
codego extract-skill > ./.agents/skills/generate_codego/SKILL.md
```

Invoke `$generate_codego` in a compatible agent and specify the Mermaid diagram and source files it may read. The skill includes the version 1 schema. You can also share the [manual prompt](docs/ai-prompt.md) and schema with your agent.

Save the result beside the project files. Run `./codego validate codego.json --strict`, resolve diagnostics, then open `./codego -local codego.json` and review the highlighted ranges. Use **Reload** after edits.

### Prepare beta archives

On Linux with Git, Python 3.11+, Go 1.26, Node.js 24, npm and Make, run `make beta` from a checkout with no tracked edits. The target exports the current commit, installs locked web dependencies in a temporary directory and builds the three executables. Only the executable, examples, guides, schema, build metadata and notices go into each ZIP.

- `dist/v0.1.0-beta.1/` contains the Linux ZIP and `SHA256SUMS`.
- `dist/v0.1.0-beta.1/smoke-test/` contains macOS and Windows ZIPs and separate checksums. Hold these until native checks pass.
- Each archive includes build metadata, third-party notices, examples and mapping documentation. The archive checksums detect transfer errors. These builds are unsigned.

### Build and check a release

From the repository root with Go 1.26, Node.js 24, npm and Make on the build machine:

```sh
go mod download
npm ci --prefix web
make release
```

The release target rebuilds the frontend before cross-compiling all three binaries.

For each native smoke test, use a clean machine of the listed architecture without Go, Node.js or Python. Disconnect external networking, follow the standalone installation steps above and confirm validation exits zero. Open the login example at localhost:8000, search for `falsy` and press Enter. Confirm line 2 is highlighted, then press Ctrl+C in the terminal. Repeat validation and viewing with each of the other three manifests. **Above limit?** should select line 4 for Go and line 2 for JavaScript and Rust. Record the OS, architecture, binary hash and result before distribution.

## Run the local API

With Go 1.26 installed, run the [login example](examples/login/) from the repository root.

```sh
go run ./cmd/codego -local -no-open examples/login/codego.json
```

Without `-local`, the server binds to `0.0.0.0:8000` by default and prints its listening address. Anyone who can reach the port can read the manifest and declared files without authentication. Use a trusted network or restrict access with a firewall.

Use `-port 0` before the manifest path to select an available port. Omitting the path loads `./codego.json` from the working directory. Press Ctrl+C to stop the server.

From the same machine, connect using `localhost`. From another machine, use the server’s reachable IPv4 address.

```sh
curl http://localhost:8000/api/project
curl http://localhost:8000/api/diagrams/login
curl 'http://localhost:8000/api/source?path=login.py'
```

The project response contains the original manifest as JSON. Diagrams and sources are plain text. URL-encode the diagram ID or exact declared source path. Use **Reload** or `curl -X POST http://localhost:8000/api/reload` after editing the project. The viewer refreshes the manifest, files, diagnostics and navigation indexes together. It keeps the current diagram and node when available and starts a new breadcrumb trail. A malformed manifest leaves the previous view intact. Plain file requests still read from disk. The viewer uses `GET /api/workspace` and the `Codego-Revision` header to read a consistent snapshot.

## Validate a mapping

```sh
codego validate codego.json
codego validate codego.json --strict
```

Validation exits with 1 for errors such as missing files, invalid ranges, unknown IDs or malformed flowcharts. Unmapped vertices and stale expected text produce warnings. Warnings alone exit with 0 unless you use `--strict`. The viewer shows the same diagnostics and keeps usable references available.

The executable embeds Mermaid’s flowchart grammar and runs it in Goja. No Node.js installation is needed at runtime. When upgrading Mermaid, run `node update-parser.mjs` from `web/` after `npm ci`, then rebuild and validate the examples. The parser checks syntax and vertex IDs without rendering.

## Mapping example

Save these three files together. Each key in `nodes` matches a Mermaid node ID exactly. The visible label can change independently.

**login.py**

```python
def login(user):
    if not user:
        return False
    return True
```

**login.mmd**

```mermaid
flowchart TD
    A([Login]) --> B{Is user falsy?}
    B -->|Yes| C[Reject]
    B -->|No| D[Accept]
```

**codego.json**

```json
{
  "version": 1,
  "title": "Login example",
  "entry": "login",
  "diagrams": [
    {
      "id": "login",
      "title": "Login flow",
      "file": "login.mmd",
      "nodes": {
        "A": { "sources": [{ "file": "login.py", "startLine": 1 }] },
        "B": {
          "description": "Reject a missing user or any other falsy value.",
          "sources": [{ "file": "login.py", "startLine": 2, "text": "    if not user:" }]
        },
        "C": { "sources": [{ "file": "login.py", "startLine": 3 }] },
        "D": { "sources": [{ "file": "login.py", "startLine": 4 }] }
      }
    }
  ]
}
```

### Version 1 conventions

- Paths are relative to the directory containing the manifest. Referenced files must stay inside that directory.
- Each diagram has a unique `id`, a Mermaid `file`, and a `nodes` object. Optional fields include `title` and `description`. The first diagram opens by default unless `entry` names another.
- Each mapped node provides at least one of `sources`, `description`, or `target`. A target names another diagram. Conceptual nodes can have an explanation alone.
- Sources are ordered. Each requires `file` and `startLine`. Line numbers are one-based and inclusive. Omitted `endLine` means a single line.
- For precise selections, supply both `startColumn` and `endColumn` as one-based UTF-16 positions. The end column is exclusive.
- A source can include a display `label` and expected `text`. CodeGo warns when the expected text differs from the source. Without expected text, a valid range alone cannot confirm that the code still matches the diagram.
