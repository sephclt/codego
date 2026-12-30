---
name: verify-codego
description: Build CodeGo from a clean checkout, check the bundled examples, and verify the embedded viewer and beta archives.
---

Use a fresh checkout of the requested commit and disposable examples. Keep logs,
screenshots and recordings private and outside version control. Record the Git
revision, tool versions, commands, exit codes and any skipped checks.

## Build and validate

From the repository root with Go 1.26, Node.js 24, npm and Make, run in Bash.

```sh
set -e
make build
./codego --version
for example in login go javascript rust; do
  ./codego validate "examples/$example/codego.json" --strict
done
./codego -local -port 0 -no-open examples/login/codego.json
```

Each validation must exit zero without diagnostics. Open the printed URL in
a browser. Check that the diagram and source load without a separate Vite
server. Confirm that /api/project matches the login manifest and that
/api/diagrams/login and /api/source?path=login.py return the example files.

Click A through D in order and check that login.py lines 1 through 4 are
highlighted respectively. Click line 3 to select Reject. Search for falsy
with / and press Enter to return to line 2. Stop the server with Ctrl+C.
Repeat with the other manifests. Start, Above, Cap and Keep should highlight
lines 3, 4, 5 and 7 for Go and 1, 2, 3 and 5 for JavaScript and Rust.

## Beta archives

For release verification run `make beta` on Linux with Python 3.11+ and
a clean Git checkout. Verify SHA256SUMS in each output directory. Inspect
each ZIP for unexpected files. Extract the Linux ZIP into an empty directory,
check the version and commit against BUILD.txt and repeat the checks above
with the packaged executable offline. Follow BETA.md for native smoke tests.

Report expected and observed results for each check. Mark mismatches as
failed and unavailable platform or browser checks as unverified. Stop only
servers you started and keep private evidence out of distribution archives.
