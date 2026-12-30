import type { EditorView } from "@codemirror/view"
import { useRef, useState } from "react"

export type Camera = { zoom: number; x: number; y: number }
export type SavedView = { camera: Camera; scroll?: ReturnType<EditorView["scrollSnapshot"]> }
export type Visit = {
  id: string
  file?: string
  node?: string
  refIndex?: number
  position?: number
  reveal?: boolean
  view?: SavedView
}

export function useVisits() {
  const [choice, setChoice] = useState<Visit>()
  const [history, setHistory] = useState<Visit[]>([])
  const camera = useRef<Camera>({ zoom: 1, x: 0, y: 0 })
  const editor = useRef<EditorView | null>(null)

  function open(current: Visit, target: string) {
    const view = {
      camera: camera.current,
      scroll: choice?.node === current.node ? editor.current?.scrollSnapshot() : undefined,
    }
    setHistory([...history, { ...current, view }])
    setChoice({ id: target })
  }

  function back(index: number) {
    setChoice(history[index])
    setHistory(history.slice(0, index))
  }

  function chooseDiagram(id: string) {
    setHistory([])
    setChoice({ id })
  }

  return { choice, setChoice, camera, editor, history, open, back, chooseDiagram }
}
