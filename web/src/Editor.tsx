import type { Highlight } from "./mapping"
import type { SavedView } from "./visits"
import { useLayoutEffect, useRef, type RefObject } from "react"
import { Compartment, EditorState, type Text } from "@codemirror/state"
import { Decoration, EditorView, lineNumbers } from "@codemirror/view"
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language"
import { tags } from "@lezer/highlight"
import { javascript } from "@codemirror/lang-javascript"
import { python } from "@codemirror/lang-python"

export function language(file: string) {
  const ext = file.toLowerCase().split(".").pop()
  switch (ext) {
    case "py": case "pyi": return { name: "Python", support: python() }
    case "tsx": case "ts": return { name: "TypeScript", support: javascript({ typescript: true, jsx: ext === "tsx" }) }
    case "jsx": case "js": case "mjs": case "cjs": return { name: "JavaScript", support: javascript({ jsx: ext === "jsx" }) }
    default: return { name: "Plain text", support: [] }
  }
}

const palette = HighlightStyle.define([
  { tag: tags.keyword, color: "#b4a1ff" },
  { tag: [tags.number, tags.bool, tags.null], color: "#ffb78b" },
  { tag: tags.string, color: "#a5d6bd" },
  { tag: [tags.function(tags.variableName), tags.typeName], color: "#86ceff" },
  { tag: tags.comment, color: "#8b95a5" },
])

const wrapping = new Compartment()
const mapping = new Compartment()

function decorations(doc: Text, highlight: Highlight) {
  const { from, to, wholeLines } = highlight
  const start = doc.lineAt(from), end = doc.lineAt(to)
  const first = start.number, last = end.number
  const attributes = { "data-codego-range": JSON.stringify({
    startLine: first, endLine: last,
    ...(!wholeLines && { startColumn: from - start.from + 1, endColumn: to - end.from + 1 }),
  }) }
  if (!wholeLines) return [Decoration.mark({ class: "cm-codego-mark", attributes }).range(from, to)]
  const line = Decoration.line({ class: "cm-codego-line", attributes })
  return Array.from({ length: last - first + 1 }, (_, i) => line.range(doc.line(first + i).from))
}

export function Editor({ file, wrap, doc, highlights, jump, restore, view, choosePosition }: {
  file: string
  wrap?: boolean
  doc: Text
  highlights?: Highlight[]
  jump?: Highlight | null
  restore?: SavedView["scroll"]
  view: RefObject<EditorView | null>
  choosePosition: (position: number) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      doc,
      extensions: [
        wrapping.of([]), mapping.of([]), lineNumbers(), language(file).support, syntaxHighlighting(palette),
        EditorState.readOnly.of(true), EditorView.editable.of(false),
        EditorView.contentAttributes.of({ "aria-label": file, "aria-readonly": "true", tabindex: "0" }),
      ],
    })
    view.current = editor
    return () => {
      view.current = null
      editor.destroy()
    }
  }, [file, doc, view])
  useLayoutEffect(() => {
    view.current!.dispatch({ effects: wrapping.reconfigure(wrap ? EditorView.lineWrapping : []) })
  }, [file, doc, wrap, view])
  useLayoutEffect(() => {
    const marks = Decoration.set(highlights?.flatMap(h => decorations(doc, h)) ?? [], true)
    const effects = [mapping.reconfigure(EditorView.decorations.of(marks))]
    if (restore) effects.push(restore)
    else if (jump) effects.push(EditorView.scrollIntoView(jump.from, { y: "center" }))
    view.current!.dispatch({ effects })
  }, [file, doc, highlights, jump, restore, view])
  return <div className="editor min-h-0 grow" ref={host} onClick={event => {
    const editor = view.current
    if (!editor || !(event.target as Element).closest(".cm-line")) return
    const pos = editor.posAtCoords({ x: event.clientX, y: event.clientY })
    if (pos == null) return
    // CodeMirror returns a caret. Both halves of a glyph should select that character.
    const previous = pos > 0 && editor.coordsForChar(pos - 1)
    choosePosition(previous && event.clientX >= previous.left && event.clientX < previous.right ? pos - 1 : pos)
  }} />
}
