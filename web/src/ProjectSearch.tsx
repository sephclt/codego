import { useState, type RefObject } from "react"
import { search, type SearchHit } from "./search"
import type { Diagram } from "./workspace"

export function ProjectSearch({ dialog, diagrams, choose }: {
  dialog: RefObject<HTMLDialogElement | null>
  diagrams: Diagram[]
  choose: (hit: SearchHit) => void
}) {
  const [query, setQuery] = useState("")
  const hits = search(diagrams, query)
  function open(hit: SearchHit) {
    dialog.current!.close()
    choose(hit)
  }
  return <dialog ref={dialog} aria-label="Search project" onClose={() => setQuery("")}>
    <div className="flex gap-2">
      <input type="search" aria-label="Search project" placeholder="Node ID, description or file"
        value={query} onChange={event => setQuery(event.target.value)}
        onKeyDown={event => {
          if (event.key === "Enter" && hits.length && !event.nativeEvent.isComposing) open(hits[0])
        }} />
      <button onClick={() => dialog.current!.close()}>Close</button>
    </div>
    <div role="status">{query.trim() && !hits.length ? "No matches" : "Enter opens the first match · Tab to browse"}</div>
    <div className="results">
      {hits.map((hit, i) => <button key={i} onClick={() => open(hit)}>
        <span>{hit.id}</span> {hit.label}
      </button>)}
    </div>
  </dialog>
}
