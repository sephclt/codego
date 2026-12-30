// Only the grammar sees the input. Supply a vertex collector in place of FlowDB.
const ids = new Set()
let first = true
parser.yy = {
  lex: { firstGraph() { const result = first; first = false; return result } },
  addVertex(id) {
    if (!/^[\p{L}\p{N}_.-]+$/u.test(id)) throw new Error("Unsupported flowchart node ID.")
    ids.add(id)
  },
  destructLink() { return {} },
  addLink() {}, setClass() {}, setDirection() {},
  setAccTitle() {}, setAccDescription() {},
  addSubGraph(id) { return id?.text },
}
const text = source.trim().replace(/^(?:%%(?!\{)[^\n]*\n\s*)+/, "")
if (!/^(?:graph|flowchart)\b/.test(text)) throw new Error("Expected a Mermaid flowchart or graph.")
if (/(?:^|[;\r\n])\s*(?:click|links?|style|classDef|linkStyle)\s|%%\s*\{|@import|url\s*\(|\bimg\s*:|<\/?[a-z]/i.test(text))
  throw new Error("Active content and diagram styles are disabled.")
flowParser_default.parse(text.replace(/^\s*%%.*$/gm, "") + "\n")
Array.from(ids)
