import type { Text } from "@codemirror/state"

export type SourceRef = {
  label?: string
  file: string
  startLine: number
  endLine?: number
  startColumn?: number
  endColumn?: number
}
export type NodeMapping = { target?: string; description?: string; sources?: SourceRef[] }
export type Highlight = { from: number; to: number; wholeLines: boolean }

export function lookup(nodes: Record<string, NodeMapping>, id: string) {
  return Object.hasOwn(nodes, id) ? nodes[id] : undefined
}

function splitsPair(line: string, column: number) {
  return /[\uD800-\uDBFF]/.test(line.charAt(column - 2)) && /[\uDC00-\uDFFF]/.test(line.charAt(column - 1))
}

// CodeMirror's document counts UTF-16 code units and a single position per line break.
export function offsets(doc: Text, ref: SourceRef): Highlight | null {
  const { startLine, endLine = startLine, startColumn, endColumn } = ref
  if (!Number.isSafeInteger(startLine) || !Number.isSafeInteger(endLine)
    || startLine < 1 || endLine < startLine || endLine > doc.lines) return null
  const first = doc.line(startLine)
  const last = doc.line(endLine)
  if (startColumn === undefined && endColumn === undefined)
    return { from: first.from, to: last.to, wholeLines: true }
  if (startColumn === undefined || endColumn === undefined
    || !Number.isSafeInteger(startColumn) || !Number.isSafeInteger(endColumn)
    || startColumn < 1 || startColumn > first.length + 1
    || endColumn < 1 || endColumn > last.length + 1
    || splitsPair(first.text, startColumn) || splitsPair(last.text, endColumn)) return null
  const from = first.from + startColumn - 1
  const to = last.from + endColumn - 1
  return from < to ? { from, to, wholeLines: false } : null
}

export function location(ref: SourceRef) {
  const end = ref.endLine ?? ref.startLine
  if (ref.startColumn !== undefined)
    return `${ref.file}:${ref.startLine}:${ref.startColumn}–${end}:${ref.endColumn}`
  return `${ref.file}:${ref.startLine}` + (end === ref.startLine ? "" : "–" + end)
}

export function reverseIndex(doc: Text, file: string, nodes: Record<string, NodeMapping>, rendered: Set<string>) {
  const ranges: (Highlight & { node: string; refIndex: number })[] = []
  for (const [node, mapping] of Object.entries(nodes)) {
    if (!rendered.has(node)) continue
    mapping.sources?.forEach((ref, refIndex) => {
      if (ref.file !== file) return
      const range = offsets(doc, ref)
      if (range) ranges.push({ ...range, node, refIndex })
    })
  }
  // Whole-line ranges also include the caret at end of line. Stable ties retain mapping order.
  const size = (span: Highlight) => span.to - span.from + Number(span.wholeLines)
  ranges.sort((a, b) => size(a) - size(b))
  return (position: number) => {
    const seen = new Set<string>()
    return ranges.filter(range => {
      if (seen.has(range.node) || position < range.from || position >= range.from + size(range)) return false
      seen.add(range.node)
      return true
    })
  }
}
