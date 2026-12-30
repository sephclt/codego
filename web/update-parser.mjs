// Vendor only the grammar. A Go-only checkout must also build and validate offline.
import { globSync, readFileSync, writeFileSync } from "node:fs"

const dir = "node_modules/mermaid"
const grammar = globSync(dir + "/dist/chunks/mermaid.esm/*.mjs")
  .map(path => readFileSync(path, "utf8"))
  .map(chunk => chunk.match(/\/\/ src\/diagrams\/flowchart\/parser\/flow\.jison[^]*?var flowParser_default = newParser;/)?.[0])
  .filter(Boolean)
if (grammar.length !== 1) throw new Error("Review Mermaid grammar before upgrading")
const license = readFileSync(dir + "/LICENSE", "utf8")
const version = JSON.parse(readFileSync(dir + "/package.json")).version
writeFileSync("../internal/mermaid/flow.js",
  `// Mermaid ${version}. Refresh with node update-parser.mjs in web/ after npm ci.\n/*\n${license}*/\n${grammar[0]}\n`)
