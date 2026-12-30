# Prepare a CodeGo mapping with an external agent

Give the agent the diagram, exact source revision and [version 1 schema](../schema/codego.schema.json). Share only files it may read. CodeGo itself makes no AI calls.

> Write a version 1 codego.json using only the supplied files. Preserve diagram IDs and Mermaid node IDs exactly, even when labels repeat or change. Check each target against a diagram ID. Use relative paths within the manifest directory.
>
> Read the actual files and verify every range. Count lines from 1 through the final included line. For partial lines, give both columns as one-based UTF-16 positions with an exclusive end. Copy the exact selected text, including indentation, into text. Order multiple sources by relevance.
>
> Explain conceptual nodes with a description alone. Never invent a file, line, range or ID. Flag uncertain matches for human review. Run codego validate codego.json --strict and fix discrepancies against the supplied revision. Return the mapping and unresolved questions.

## Review an example

Suppose an agent maps this flow to a two-line file named `calc.py`.

```mermaid
graph LR
Read[Value] --> Test{Value} --> Done((Done))
```

```py
x = 3
print(x)
```

Check the generated file with `codego validate codego.json`. A correct `Read` source spanning both lines is `{"file":"calc.py","startLine":1,"endLine":2,"text":"x = 3\nprint(x)"}`. Give `Test` and `Done` descriptions if they express conceptual steps.

- A warning about stale text such as `x = 2` means you should inspect the declared range. Update the range if code moved. Update the text only after confirming the new code still implements that step.
- An unmapped `Done` produces a warning. Add the verified mapping or explain the concept. Repeated labels such as Value never identify a node.
- Line 99 is an error. Recount the file and correct the location. For missing files check spelling, case and the manifest directory.
- A mapping named `Ghost` or a target named `missing` is an error when the corresponding node or diagram does not exist. Correct the ID or remove the unsupported reference.
- Fix Mermaid syntax in the declared diagram before checking node names again.

Rerun with `--strict` and review selections in the viewer after **Reload**. A successful check cannot establish that a mapping explains the right behavior.
