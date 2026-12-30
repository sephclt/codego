import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { DiagramView } from "./DiagramView"
import { Editor, language } from "./Editor"
import { location } from "./mapping"
import { ProjectSearch } from "./ProjectSearch"
import { useWorkspace } from "./workspace"

export function clampSplit(value: number) {
  return Math.min(75, Math.max(25, value))
}

function usePreference<T extends boolean | number>(name: string, fallback: T, parse: (value: string) => T) {
  const key = "codego." + name
  const [value, set] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      if (saved !== null) return parse(saved)
    } catch { /* Storage may be disabled. */ }
    return fallback
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, String(value))
    } catch { /* Keep the in-memory value. */ }
  }, [key, value])
  return [value, set] as const
}

function Split({ left, right }: { left: ReactNode; right: ReactNode }) {
  const workspace = useRef<HTMLElement>(null)
  const [size, setSize] = usePreference("split", 50, raw => {
    const n = Number(raw)
    return n >= 25 && n <= 75 ? n : 50
  })
  return <main ref={workspace} style={{ "--split": size + "%" } as CSSProperties}>
    {left}
    <div role="separator" aria-label="Resize panels" aria-orientation="vertical"
      aria-valuenow={Math.round(size)} aria-valuemin={25} aria-valuemax={75}
      tabIndex={0} className="separator"
      onDoubleClick={() => setSize(50)}
      onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={event => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
        const box = workspace.current!.getBoundingClientRect()
        setSize(clampSplit(100 * (event.clientX - box.left) / box.width))
      }}
      onKeyDown={event => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault()
          setSize(clampSplit(size + (event.key === "ArrowLeft" ? -2 : 2)))
        }
      }} />
    {right}
  </main>
}

function Notice({ error, children }: { error?: boolean; children: ReactNode }) {
  return <div className="notice" role={error ? "alert" : "status"}>{children}</div>
}

export default function App() {
  const {
    project, diagram, file, files, source, chart, doc, selection, visits, matches,
    reload, busy, error, diagnostics,
    chooseHit, chooseNode, chooseDiagram, chooseFile, choosePosition, follow,
  } = useWorkspace()
  const dialog = useRef<HTMLDialogElement>(null)
  const fitButton = useRef<HTMLButtonElement>(null)
  const [wrap, setWrap] = usePreference("wrap", false, raw => raw === "true")
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!diagram || dialog.current?.open || event.defaultPrevented || event.repeat || event.isComposing ||
        event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
      if (event.target instanceof HTMLElement &&
        (event.target.isContentEditable || event.target.matches("input, textarea, select"))) return
      switch (event.key.toLowerCase()) {
        case "/": dialog.current?.showModal(); break
        case "f": fitButton.current?.click(); break
        case "r": if (!busy) reload(); break
        case "escape":
          if (selection) visits.setChoice({ id: diagram.id, file: visits.choice?.file })
          break
        default: return
      }
      event.preventDefault()
    }
    window.addEventListener("keydown", shortcut)
    return () => window.removeEventListener("keydown", shortcut)
  })
  if (!project) return <Notice>Loading project…</Notice>
  if ("error" in project) return <Notice error>Unable to open project. {project.error}</Notice>
  if (!diagram) return <Notice error>No diagram available.</Notice>
  const count = doc?.lines
  const { choice, history } = visits
  const key = JSON.stringify([diagram.id, history.length])
  const picker = <select aria-label="Diagram" value={diagram.id} onChange={event => chooseDiagram(event.target.value)}>
    {project.value.diagrams.map(d => <option key={d.id} value={d.id}>{d.title || d.id}</option>)}
  </select>
  const target = project.value.diagrams.find(d => d.id === selection?.mapping?.target)
  const ref = selection?.ref
  const range = selection?.highlight && ref
    ? ref.endLine && ref.endLine !== ref.startLine
      ? `Lines ${ref.startLine}–${ref.endLine}`
      : `Line ${ref.startLine}`
    : undefined
  return <>
    <header className="flex items-center gap-3 px-5">
      <h1 className="flex items-center gap-3 font-semibold tracking-[.14em]"><i />CODEGO</h1>
      {history.length ? <nav aria-label="Breadcrumbs">
        {history.map((visit, i) => <button key={i} onClick={() => visits.back(i)}>
          {project.value.diagrams.find(d => d.id === visit.id)?.title || visit.id}
        </button>)}
        <span aria-current="page">{diagram.title || diagram.id}</span>
      </nav> : <span className="truncate">{project.value.title || "Project"} {file && " / " + file}</span>}
      <span className="ml-auto whitespace-nowrap hidden lg:block">Click code or a node to jump · Drag to pan</span>
      <button className="search-button" aria-keyshortcuts="/" title="Search (/)" onClick={() => dialog.current!.showModal()}>Search</button>
      <button aria-keyshortcuts="r" title="Reload (R)" disabled={busy} onClick={reload}>{busy ? "Reloading…" : "Reload"}</button>
    </header>
    <ProjectSearch dialog={dialog} diagrams={project.value.diagrams} choose={chooseHit} />
    {error && <div className="issues" role="alert">{error}</div>}
    {diagnostics.length > 0 && <div className="issues" role="status">
      {diagnostics.map((d, index) => <div key={index}>{d.warning ? "Warning" : "Error"} · {d.message}</div>)}
    </div>}
    <Split left={<section aria-label="Source code">
      <div className="bar">
        <select aria-label="File" value={file ?? ""} disabled={!files.length} onChange={event => chooseFile(event.target.value)}>
          {!files.length && <option value="">No files</option>}
          {files.map(path => <option key={path}>{path}</option>)}
        </select>
        <button aria-pressed={wrap} onClick={() => setWrap(!wrap)}>Wrap</button>
        {count && <span>{range ?? `${count} ${count === 1 ? "line" : "lines"}`}</span>}
      </div>
      {!files.length ? <Notice>No source references in this diagram.</Notice>
        : !source ? <Notice>Loading source…</Notice>
        : "error" in source ? <Notice error>Source unavailable. {source.error}</Notice>
        : <Editor key={key} wrap={wrap} file={source.value.file} doc={doc!} highlights={selection?.highlights}
          jump={choice?.position === undefined ? selection?.highlight : undefined} choosePosition={choosePosition}
          restore={choice?.view?.scroll} view={visits.editor} />}
    </section>}
    right={<section aria-label="Diagram">
      {chart && "value" in chart
        ? <DiagramView key={key} fitButton={fitButton} svg={chart.value} choice={choice} cameraRef={visits.camera}
          chooseNode={chooseNode} follow={follow}>{picker}</DiagramView>
        : <>
          <div className="bar">{picker}</div>
          <div className="canvas">
            {chart ? <Notice error>Diagram unavailable. {chart.error}</Notice> : <Notice>Rendering diagram…</Notice>}
          </div>
        </>}
    </section>} />
    {selection ? <footer className="details" aria-live="polite">
      <strong>{selection.id}</strong>
      {selection.mapping?.sources && selection.mapping.sources.length > 1 &&
        <label className="flex items-center gap-2 min-w-0">Reference
          <select aria-label="Reference" value={selection.index}
            onChange={event => chooseNode(selection.id, Number(event.target.value))}>
            {selection.mapping.sources.map((source, i) =>
              <option key={i} value={i}>{source.label || location(source)}</option>)}
          </select>
        </label>}
      {matches.length > 1 && <div role="group" aria-label="Matching nodes">
        Matches
        {matches.map(hit => <button key={hit.node} aria-pressed={selection.id === hit.node}
          onClick={() => choosePosition(hit.position, hit.node)}>{hit.node}</button>)}
      </div>}
      {selection.mapping?.target && (target
        ? <button onClick={() => follow(selection.id)}>Open {target.title || target.id} ↗</button>
        : <span>Unknown target {selection.mapping.target}</span>)}
      {ref && <span className="location">{location(ref)}</span>}
      {!selection.mapping ? <span>Unmapped node</span> : !ref && <span>No source reference</span>}
      {selection.highlight === null && <span role="alert">Invalid source range</span>}
      {selection.mapping?.description && <span>{selection.mapping.description}</span>}
    </footer> : <footer className="flex items-center justify-between gap-4 px-5">
      <span className="truncate">{diagram.title || diagram.id}</span>
      <span>{file && language(file).name + " · "}Mermaid</span>
    </footer>}
  </>
}
