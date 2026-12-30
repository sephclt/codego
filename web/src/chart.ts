import DOMPurify from "dompurify"

// Reject active input before Mermaid creates its measurement DOM.
export function safeDefinition(source: string) {
  const text = source.trim().replace(/^(?:%%(?!\{)[^\n]*\n\s*)+/, "")
  if (!/^(?:graph|flowchart)\b/.test(text)) throw new Error("Expected a Mermaid flowchart or graph.")
  const directives = /(?:^|[;\r\n])\s*(?:click|links?|style|classDef|linkStyle)\s/i
  if (directives.test(text) || /%%\s*\{|@import|url\s*\(|\bimg\s*:|<\/?[a-z]/i.test(text))
    throw new Error("Active content and diagram styles are disabled.")
  return text
}

export function tagDefinition(text: string, ids: string[], prefix: string) {
  const tags = ids.map((id, index) => {
    if (!/^[\p{L}\p{N}_.-]+$/u.test(id)) throw new Error("Unsupported flowchart node ID.")
    return "class " + id + " " + prefix + index
  })
  return [text, ...tags].join("\n")
}

export function cleanSvg(markup: string, ids: string[], prefix: string) {
  const fragment = DOMPurify.sanitize(markup, {
    USE_PROFILES: { svg: true },
    FORBID_TAGS: ["style", "script", "foreignObject", "image", "use", "a", "animate", "set"],
    FORBID_ATTR: ["style", "href", "xlink:href", "tabindex"],
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  })
  const svg = fragment?.querySelector("svg")
  if (!svg) throw new Error("No diagram produced.")
  for (const element of [svg, ...svg.querySelectorAll("*")]) {
    for (const {name, value} of [...element.attributes]) {
      if (/url\s*\(/i.test(value) && !/^url\(#[\w.-]+\)$/.test(value)) element.removeAttribute(name)
    }
  }
  ids.forEach((id, i) => {
    const node = svg.querySelector("g.node." + prefix + i)
    if (!node) throw new Error("Could not identify a flowchart node.")
    node.setAttribute("data-node-id", id)
    for (const label of node.querySelectorAll("text")) label.setAttribute("text-anchor", "middle")
  })
  // Keep large diagrams readable with scrolling rather than compressing all
  // labels to the width of the pane. Enlarge small graphs only modestly.
  const width = Number(svg.getAttribute("viewBox")?.split(/\s+/)[2])
  if (Number.isFinite(width) && width > 0) svg.setAttribute("width", String(width * 1.18))
  else svg.removeAttribute("width")
  svg.removeAttribute("height")
  return svg
}

async function draw(source: string) {
  const text = safeDefinition(source)
  const { default: mermaid } = await import("mermaid")
  mermaid.initialize({
    handDrawnSeed: 1,
    startOnLoad: false, securityLevel: "strict", suppressErrorRendering: true,
    theme: "dark", fontFamily: '"IBM Plex Mono", monospace', htmlLabels: false,
    flowchart: { htmlLabels: false, useMaxWidth: false, curve: "linear", padding: 20, rankSpacing: 60 },
  })
  await document.fonts.ready
  const parsed = await mermaid.mermaidAPI.getDiagramFromText(text)
  // Mermaid 11 exposes original IDs on the flowchart DB. Tag only real
  // vertices so a stale manifest mapping cannot introduce a phantom node.
  const db = parsed.db as { getVertices(): Map<string, unknown> }
  const ids = [...db.getVertices().keys()]
  const prefix = "cg" + crypto.getRandomValues(new Uint32Array(4)).join("_") + "_"
  const host = document.createElement("div")
  host.style.cssText = "position:absolute;visibility:hidden;pointer-events:none"
  document.body.append(host)
  try {
    const { svg } = await mermaid.render(prefix + "chart", tagDefinition(text, ids, prefix), host)
    return cleanSvg(svg, ids, prefix)
  } finally {
    host.remove()
  }
}

// Mermaid shares parser state. Serialize parse + render, including failed jobs.
let queue = Promise.resolve()
export function renderChart(source: string) {
  const job = queue.then(() => draw(source))
  queue = job.then(() => {}, () => {})
  return job
}
