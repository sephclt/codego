# CodeGo mapping format v1

Start with the [login example](../examples/login/codego.json). Copy a node ID
from the [flowchart](../examples/login/login.mmd) into the diagram's `nodes`
object. For example, `B` maps the decision to line 2 of
[login.py](../examples/login/login.py). Its visible label can change freely.

## Structure

The [Draft 2020-12 schema](../schema/codego.schema.json) checks JSON structure.
Use exact field names. Unknown fields are errors at every record level.
The keys inside `nodes` are dynamic, case-sensitive Mermaid IDs.
Use nonblank strings for IDs, paths, references and node descriptions.

| Record | Required fields | Optional fields |
| --- | --- | --- |
| Manifest | `version` equal to 1, nonempty `diagrams` array | `title`, `entry` |
| Diagram | `id`, Mermaid `file`, `nodes` object | `title`, `description` |
| Node | At least one of `sources`, `description`, `target` | Any combination of the three |
| Source | `file`, `startLine` | `endLine`, paired `startColumn` and `endColumn`, `label`, `text` |

Use string titles and descriptions for readers. Omit unmapped nodes.
An entire diagram may have `"nodes": {}`. Give a conceptual node a description
alone. Use `target` to link to a diagram by ID. When present, `sources` is a
nonempty array in navigation order, with the first location selected initially.
Use a string `label` to distinguish locations across files.

## Positions

Use positive integers. Lines count from 1 and include both endpoints.
Omitting `endLine` selects just the starting line. Without columns, select
whole lines. Otherwise, count UTF-16 code units from 1 on each endpoint's
line. Include the start column and exclude the end column.
For example, in `a😀b`, columns 2 through 4 select only the emoji.
Optional `text` records the exact expected selection including indentation.

## Loader checks

At startup the Go CLI validates the manifest against the embedded schema.
Duplicate diagram IDs stop startup. Unresolved `entry` or `target` references
are validation errors. Other diagrams remain usable in the viewer.

Use forward-slash paths relative to the manifest directory. Absolute paths,
parent components (`..`), backslashes, and colons are rejected. Diagram IDs
and source paths have separate allowlists. The server checks each requested
file under the manifest directory and only serves regular files.
A symlink that escapes the directory is denied. Missing files return HTTP
404 on request and leave other references available.

The viewer opens the first diagram when `entry` is absent. Clicking a node
uses its first source reference. CodeGo checks the range against the loaded
file, counting CRLF as a single line break. It rejects reversed ranges,
out-of-bounds positions, empty column selections, and columns that split a
UTF-16 surrogate pair. An invalid range clears the previous highlight.
CodeGo compares optional expected text after converting CRLF and CR to LF on both sides. It preserves whitespace and the declared location. Mismatches and unmapped vertices warn even when the range is valid. Run `codego validate codego.json --strict` to treat warnings as failures. See the [correction guide](ai-prompt.md).
