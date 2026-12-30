import type { Diagram } from "./workspace"

export type SearchHit = { id: string; node?: string; file?: string; label: string }

export function search(diagrams: Diagram[], query: string) {
  const term = query.trim().toLowerCase()
  const hits: SearchHit[] = []
  if (!term) return hits
  const matches = (value?: string) => value?.toLowerCase().includes(term)
  for (const { id, file, description, nodes } of diagrams) {
    if (matches(file) || matches(description)) hits.push({ id, label: file })
    const files = new Set<string>()
    for (const [node, mapping] of Object.entries(nodes)) {
      if (matches(node) || matches(mapping.description)) {
        hits.push({ id, node, label: mapping.description ? node + " · " + mapping.description : node })
      }
      for (const ref of mapping.sources ?? []) if (matches(ref.file)) files.add(ref.file)
    }
    for (const file of files) hits.push({ id, file, label: file })
  }
  return hits
}
