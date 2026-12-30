# CodeGo v0.1.0-beta.1

CodeGo opens a flowchart alongside its source. Try the included examples offline with a modern browser. The executable contains the viewer, fonts, mapping validator and schema. You do not need Go, Node.js or Python.

The first beta targets Linux x86-64. The macOS Apple silicon and Windows x86-64 builds are for native smoke testing only. These packages are unsigned.

## First run

Check the ZIP against the SHA-256 checksum provided by the distributor. Extract the entire archive, open a terminal in the extracted directory and run the following commands.

```sh
chmod +x ./codego
./codego --version
./codego validate examples/login/codego.json --strict
./codego -local examples/login/codego.json
```

The version should be `codego v0.1.0-beta.1`. Successful validation exits with no output. On Windows skip `chmod` and use `./codego.exe` in PowerShell.

**Keep `-local` when opening projects.** It limits access to your machine. Omitting it listens on all IPv4 interfaces. Anyone who can reach the port can read the manifest and declared files without signing in. Open only trusted projects and stop the server with Ctrl+C when finished.

## What to try

1. Click **Is user falsy?** and check that line 2 of `login.py` is highlighted. Click line 3 to select **Reject**.
2. Press **/**, search for `falsy`, and press Enter. Check that the viewer returns to line 2.
3. Stop the server. Replace `login` with `go`, `javascript` or `rust` in the command above. Click **Above limit?** and check line 4 in Go or line 2 in JavaScript and Rust.

If a browser does not open, visit `http://127.0.0.1:8000`. For a busy port, use `./codego -local -port 0 -no-open examples/login/codego.json` and open the printed URL.

To try your own code, see the [mapping guide](docs/mapping-format.md) and [optional AI workflow](docs/ai-prompt.md). The viewer uses explicit mappings. It does not run your source. Go and Rust currently appear as plain text.

## Feedback

Send the person who shared this beta your OS, browser version, the contents of `BUILD.txt`, steps to reproduce, expected result and actual result. Prefer a reproduction with the included examples. Remove private paths and source text before sharing. Keep logs and screenshots private.

Third-party licenses are in `THIRD-PARTY-NOTICES.txt`.
