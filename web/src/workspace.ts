import { useEffect, useMemo, useState } from "react"
import { Text } from "@codemirror/state"
import { lookup, offsets, reverseIndex, type NodeMapping } from "./mapping"
import { useVisits } from "./visits"
import type { SearchHit } from "./search"
import { renderChart } from "./chart"

export interface Diagram {
  file: string
  description?: string
  id: string
  title?: string
  nodes: Record<string, NodeMapping>
}

interface Project {
  title?: string
  entry?: string
  diagrams: Diagram[]
}

interface Snapshot {
  manifest: Project
  diagnostics: { message: string; warning: boolean }[]
  vertices: Record<string, string[]>
  revision: number
}

type Result<T> = { value: T } | { error: string } | null
type Source = { file: string; text: string }

export function initialDiagram(project: Project) {
  return project.diagrams.find(d => d.id === project.entry) ?? project.diagrams[0]
}

export function pathsFor(diagram?: Diagram) {
  return [...new Set(Object.values(diagram?.nodes ?? {})
    .flatMap(node => node.sources?.map(s => s.file) ?? []))]
}

async function get(path: string, signal?: AbortSignal, revision?: number) {
  const response = await fetch("/api/" + path, {
    signal, method: path === "reload" ? "POST" : "GET",
    headers: revision ? { "Codego-Revision": String(revision) } : {},
  })
  if (!response.ok) throw new Error((await response.text()).trim() || response.statusText)
  return response
}

export async function readSource(files: string[], signal: AbortSignal, revision?: number): Promise<Source> {
  for (const file of files) {
    try {
      const response = await get("source?path=" + encodeURIComponent(file), signal, revision)
      return { file, text: await response.text() }
    } catch (error) {
      if (signal.aborted || files.length === 1) throw error
    }
  }
  throw new Error("None of the mapped files are available.")
}

function useResource<T>(key: string, load: (signal: AbortSignal) => Promise<T>): Result<T> {
  const [state, set] = useState<{ key: string; result: Result<T> }>()
  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    const publish = (result: Result<T>) => {
      if (!controller.signal.aborted) set({ key, result })
    }
    load(controller.signal).then(value => publish({ value }), error => publish({ error: error.message }))
    return () => controller.abort()
  }, [key])
  return state?.key === key ? state.result : null
}

async function snapshot(path: "workspace" | "reload", signal?: AbortSignal): Promise<Snapshot> {
  const result = await (await get(path, signal)).json()
  if (!result.manifest?.diagrams?.length) throw new Error("No diagrams in project.")
  return result
}

export function useWorkspace() {
  const initial = useResource("workspace", signal => snapshot("workspace", signal))
  const [updated, setUpdated] = useState<Snapshot>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const current = updated ?? (initial && "value" in initial ? initial.value : undefined)
  const data = current?.manifest
  const project: Result<Project> = data ? { value: data } : initial && "error" in initial ? initial : null
  const revision = current?.revision
  const visits = useVisits()
  const { choice, setChoice } = visits
  const diagram = data && (data.diagrams.find(d => d.id === choice?.id) ?? initialDiagram(data))
  const files = useMemo(() => pathsFor(diagram), [diagram])
  const chart = useResource(diagram ? JSON.stringify([revision, diagram.id]) : "", async signal => {
    const response = await get("diagrams/" + encodeURIComponent(diagram!.id), signal, revision)
    return renderChart(await response.text())
  })
  const source = useResource(files.length ? JSON.stringify([revision, diagram?.id, choice?.file]) : "",
    signal => readSource(choice?.file ? [choice.file] : files, signal, revision))
  const file = source && "value" in source ? source.value.file : choice?.file ?? files[0]
  const loaded = source && "value" in source ? source.value : undefined
  const doc = useMemo(() => loaded && Text.of(loaded.text.split(/\r\n?|\n/)), [loaded])
  const findMatches = useMemo(() => {
    if (!diagram || !doc || !file || !chart || !("value" in chart)) return
    const ids = Array.from(chart.value.querySelectorAll("[data-node-id]"), el => el.getAttribute("data-node-id")!)
    return reverseIndex(doc, file, diagram.nodes, new Set(ids))
  }, [diagram, doc, file, chart])
  const selection = useMemo(() => {
    if (!diagram || !choice?.node) return
    const mapping = lookup(diagram.nodes, choice.node)
    const index = choice.refIndex ?? 0
    const ref = mapping?.sources?.[index]
    const ranges = mapping?.sources?.map(r => doc && file === r.file ? offsets(doc, r) : undefined) ?? []
    const highlights = ranges.filter(r => r != null)
    return { id: choice.node, mapping, ref, index, highlight: ranges[index], highlights }
  }, [diagram, choice, file, doc])

  async function reload() {
    setBusy(true)
    setError("")
    try {
      const next = await snapshot("reload")
      const target = next.manifest.diagrams.find(d => d.id === diagram?.id) ?? initialDiagram(next.manifest)
      const retained = target.id === diagram?.id
      const node = retained && choice?.node && Object.hasOwn(next.vertices, target.id)
        && next.vertices[target.id].includes(choice.node) ? choice.node : undefined
      const refs = node ? lookup(target.nodes, node)?.sources : undefined
      const prior = selection?.ref
      let refIndex = prior && refs ? refs.findIndex(r =>
        r.file === prior.file && r.startLine === prior.startLine &&
        (r.endLine ?? r.startLine) === (prior.endLine ?? prior.startLine) &&
        r.startColumn === prior.startColumn && r.endColumn === prior.endColumn) : -1
      if (refIndex < 0) {
        const index = choice?.refIndex ?? 0
        refIndex = refs && refs[index]?.file === file ? index : Math.max(0, refs?.findIndex(r => r.file === file) ?? -1)
      }
      const selected = refs?.[refIndex]?.file ?? (retained && file && pathsFor(target).includes(file) ? file : undefined)
      visits.chooseDiagram(target.id)
      setChoice({ id: target.id, node, refIndex, file: selected })
      setUpdated(next)
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }

  function chooseNode(node: string, refIndex = 0) {
    if (!diagram) return
    const ref = lookup(diagram.nodes, node)?.sources?.[refIndex]
    setChoice({ id: diagram.id, node, refIndex, file: ref && ref.file !== loaded?.file ? ref.file : choice?.file })
  }

  function choosePosition(position: number, node?: string) {
    const match = findMatches?.(position).find(hit => !node || hit.node === node)
    if (diagram && match) {
      setChoice({ id: diagram.id, file: choice?.file, node: match.node, refIndex: match.refIndex, position })
    }
  }

  function follow(node: string) {
    if (!diagram) return
    const mapping = lookup(diagram.nodes, node)
    const target = mapping?.target
    if (target && data?.diagrams.some(d => d.id === target)) {
      const current = choice?.node === node ? { ...choice, file }
        : { id: diagram.id, node, file: mapping.sources?.[0]?.file ?? file }
      visits.open(current, target)
    } else chooseNode(node)
  }

  function chooseHit({ id, node, file }: SearchHit) {
    const target = data?.diagrams.find(d => d.id === id)
    if (!target) return
    if (id !== diagram?.id) visits.chooseDiagram(id)
    const ref = node && lookup(target.nodes, node)?.sources?.[0]
    setChoice({ id, node, file: ref ? ref.file : file, reveal: true })
  }

  const position = choice?.position
  const matches = position === undefined ? [] : findMatches?.(position).map(hit => ({ node: hit.node, position })) ?? []
  return {
    project, diagram, files, file, chart, source, doc, selection, visits,
    reload, busy, error, diagnostics: current?.diagnostics ?? [],
    chooseNode, choosePosition, follow, chooseDiagram: visits.chooseDiagram,
    matches, chooseHit,
    chooseFile: (file: string) => setChoice({ id: diagram!.id, file }),
  }
}
