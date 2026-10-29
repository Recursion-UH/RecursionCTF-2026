import { cssVar, FLEXOKI } from "./core.js";

function layout(nodes, edges) {
  const w = 300;
  const h = 210;
  const pos = {};
  const n = nodes.length;
  const cx = w / 2;
  const cy = h / 2;

  if (n === 1) {
    pos[nodes[0].id] = { x: cx, y: cy };
  } else {
    // Ring layout: deterministic and never clusters, unlike a force layout
    // with only a handful of nodes.
    const rx = Math.min(w / 2 - 36, 42 + n * 15);
    const ry = Math.min(h / 2 - 32, 32 + n * 11);
    nodes.forEach((node, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pos[node.id] = { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
    });
  }

  const idx = {};
  nodes.forEach((node, i) => (idx[node.id] = i));
  const links = edges
    .filter((e) => pos[e.from] && pos[e.to])
    .map((e) => [idx[e.from], idx[e.to]]);
  return { pos, links };
}

export function renderGraph(g) {
  const svg = document.getElementById("graph");
  if (!svg) return;
  svg.innerHTML = "";
  const nodes = g.nodes || [];
  const edges = g.edges || [];
  if (!nodes.length) {
    const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
    t.setAttribute("x", "150");
    t.setAttribute("y", "104");
    t.setAttribute("text-anchor", "middle");
    t.setAttribute("fill", cssVar("--faint"));
    t.setAttribute("font-size", "11");
    t.textContent = "link notes with [[title]] to grow the graph";
    svg.appendChild(t);
    return;
  }

  const { pos, links } = layout(nodes, edges);
  const NS = "http://www.w3.org/2000/svg";

  for (const [i, j] of links) {
    const a = pos[nodes[i].id];
    const b = pos[nodes[j].id];
    const mx = (a.x + b.x) / 2 + (a.y - b.y) * 0.16;
    const my = (a.y + b.y) / 2 + (b.x - a.x) * 0.16;
    const path = document.createElementNS(NS, "path");
    path.setAttribute("class", "edge");
    path.setAttribute("d", `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`);
    svg.appendChild(path);
  }

  const midY = 210 / 2;
  nodes.forEach((n, i) => {
    const p = pos[n.id];
    const grp = document.createElementNS(NS, "g");
    grp.setAttribute("class", "node");
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", p.x);
    c.setAttribute("cy", p.y);
    c.setAttribute("r", 4.5);
    c.setAttribute("fill", cssVar(FLEXOKI[i % FLEXOKI.length]));
    grp.appendChild(c);
    const label = document.createElementNS(NS, "text");
    label.setAttribute("x", p.x);
    // Label on the outside of the ring so it does not sit on the node.
    label.setAttribute("y", p.y + (p.y >= midY ? 15 : -9));
    label.setAttribute("text-anchor", "middle");
    label.textContent = (n.alias || n.title || "note #" + n.id).slice(0, 16);
    grp.appendChild(label);
    const link = document.createElementNS(NS, "a");
    link.setAttribute("href", "/notes/" + n.id);
    link.appendChild(grp);
    svg.appendChild(link);
  });
}
