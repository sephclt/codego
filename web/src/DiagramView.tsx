import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react"
import type { Camera, Visit } from "./visits"

export function fitCamera(width: number, height: number, chartWidth: number, chartHeight: number): Camera {
  const zoom = Math.min(1, (width - 32) / chartWidth, (height - 32) / chartHeight)
  return { x: 0, y: 0, zoom: zoom > 0 ? zoom : 1 }
}

export function zoomCamera(camera: Camera, factor: number) {
  const zoom = Math.max(Math.min(camera.zoom, 0.05), Math.min(5, camera.zoom * factor))
  return { zoom, x: camera.x * zoom / camera.zoom, y: camera.y * zoom / camera.zoom }
}

function nodeOf(target: EventTarget) {
  return (target as Element).closest<SVGElement>("[data-node-id]")
}

export function DiagramView({ svg, choice, fitButton, cameraRef, chooseNode, follow, children }: {
  svg: SVGSVGElement
  choice?: Visit
  fitButton: RefObject<HTMLButtonElement | null>
  cameraRef: RefObject<Camera>
  chooseNode: (id: string) => void
  follow: (id: string) => void
  children: ReactNode
}) {
  const host = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const [camera, setCamera] = useState<Camera | null>(choice?.view?.camera ?? null)
  const [fit, setFit] = useState<Camera>({ zoom: 1, x: 0, y: 0 })
  const active = camera ?? fit

  useLayoutEffect(() => {
    const pane = host.current!
    pane.replaceChildren(svg)
    svg.setAttribute("role", "listbox")
    svg.setAttribute("aria-label", "Flowchart nodes")
    for (const node of svg.querySelectorAll<SVGElement>("[data-node-id]")) {
      node.setAttribute("role", "option")
      node.setAttribute("tabindex", "0")
      node.setAttribute("aria-label", node.textContent?.trim() || node.dataset.nodeId!)
    }
    function resize() {
      const { width, height } = svg.getBoundingClientRect()
      const zoom = cameraRef.current.zoom
      setFit(fitCamera(pane.clientWidth, pane.clientHeight, width / zoom, height / zoom))
    }
    cameraRef.current = { zoom: 1, x: 0, y: 0 }
    resize()
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null
    observer?.observe(pane)
    return () => {
      observer?.disconnect()
      svg.style.removeProperty("transform")
      svg.remove()
    }
  }, [svg, cameraRef])

  useLayoutEffect(() => {
    cameraRef.current = active
    svg.style.transform = `translate(-50%, -50%) translate(${active.x}px, ${active.y}px) scale(${active.zoom})`
  }, [active, svg, cameraRef])

  function center(node: Element, onlyIfHidden = false) {
    const pane = host.current!.getBoundingClientRect()
    const box = node.getBoundingClientRect()
    const zoom = Math.max(active.zoom, 0.8)
    if (onlyIfHidden && zoom === active.zoom && box.left >= pane.left && box.right <= pane.right &&
      box.top >= pane.top && box.bottom <= pane.bottom) return
    setCamera({
      zoom,
      x: (active.x + (pane.left + pane.right - box.left - box.right) / 2) * zoom / active.zoom,
      y: (active.y + (pane.top + pane.bottom - box.top - box.bottom) / 2) * zoom / active.zoom,
    })
  }

  useLayoutEffect(() => {
    for (const node of svg.querySelectorAll<SVGElement>("[data-node-id]")) {
      const selected = node.dataset.nodeId === choice?.node
      node.setAttribute("aria-selected", String(selected))
      if (selected && (choice?.position !== undefined || choice?.reveal) && !choice.view) center(node)
    }
  }, [svg, choice])

  return <>
    <div className="bar">
      {children}
      <div className="zoom" role="group" aria-label="Diagram view">
        <button aria-label="Zoom out" onClick={() => setCamera(zoomCamera(active, 0.8))}>−</button>
        <span>{Math.round(active.zoom * 100)}%</span>
        <button aria-label="Zoom in" onClick={() => setCamera(zoomCamera(active, 1.25))}>+</button>
        <button ref={fitButton} aria-label="Fit to view" aria-keyshortcuts="f" title="Fit (F)" onClick={() => setCamera(null)}>Fit</button>
      </div>
    </div>
    <div className="canvas">
      <div ref={host} className="chart"
        onPointerDown={event => {
          if (event.button !== 0 || nodeOf(event.target)) return
          drag.current = { x: event.clientX - active.x, y: event.clientY - active.y }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onLostPointerCapture={() => { drag.current = null }}
        onPointerMove={event => {
          if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
          setCamera({ zoom: active.zoom, x: event.clientX - drag.current.x, y: event.clientY - drag.current.y })
        }}
        onFocus={event => {
          const node = nodeOf(event.target)
          if (node?.matches(":focus-visible")) center(node, true)
        }}
        onClick={event => {
          const id = nodeOf(event.target)?.dataset.nodeId
          if (id && choice?.node !== id) chooseNode(id)
        }}
        onDoubleClick={event => {
          const id = nodeOf(event.target)?.dataset.nodeId
          if (id) follow(id)
        }}
        onKeyDown={event => {
          const node = nodeOf(event.target)
          const id = node?.dataset.nodeId
          if (!id || !node || event.repeat || ![" ", "Enter"].includes(event.key)) return
          event.preventDefault()
          if (event.key === "Enter") follow(id)
          else chooseNode(id)
        }} />
    </div>
  </>
}
