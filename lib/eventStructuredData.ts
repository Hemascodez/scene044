import type { CheerioAPI } from "cheerio";

const EXTRA_TYPES = new Set(["Festival", "Hackathon", "CourseInstance", "EventSeries"]);
function isEvent(node: Record<string, unknown>): boolean {
  const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
  return types.some(type => {
    const name = typeof type === "string" ? type.split(/[/#]/).pop() ?? "" : "";
    return /Event$/.test(name) || EXTRA_TYPES.has(name);
  });
}

function identity(value: unknown, base: string): string | null {
  if (value && typeof value === "object") value = (value as Record<string, unknown>)["@id"];
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value, base);
    if (!/^https?:$/.test(url.protocol)) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^lu\.ma$/, "luma.com");
    return `${host}${url.pathname.replace(/\/$/, "")}`;
  } catch { return null; }
}

/** Main-event selection is shared by extraction and the cheap past-date
 * gate. Related events must never supply this page's start or end time. */
export function sourceEventNode($: CheerioAPI, pageUrl?: string): {
  event: Record<string, unknown> | null; ambiguous: boolean;
} {
  const nodes: Record<string, unknown>[] = [];
  const visit = (node: unknown, depth = 0) => {
    if (!node || typeof node !== "object" || depth > 6) return;
    if (Array.isArray(node)) { node.forEach(item => visit(item, depth + 1)); return; }
    const record = node as Record<string, unknown>;
    if (isEvent(record)) nodes.push(record);
    visit(record["@graph"], depth + 1);
    visit(record.mainEntity, depth + 1);
    // ItemList/subEvent are deliberately excluded: those describe children.
  };
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    try { visit(JSON.parse($(script).text())); } catch { /* malformed metadata */ }
  }
  if (!nodes.length) return { event: null, ambiguous: false };
  if (pageUrl) {
    const target = identity(pageUrl, pageUrl);
    // An explicit event URL is stronger than a fragment ID on the page that
    // embeds it. Related-event widgets sometimes use local #recommendation IDs.
    const byUrl = nodes.filter(node => identity(node.url, pageUrl) === target);
    const byPage = nodes.filter(node => !node.url && identity(node.mainEntityOfPage, pageUrl) === target);
    const byId = nodes.filter(node => !node.url && identity(node["@id"], pageUrl) === target);
    const own = byUrl.length ? byUrl : byPage.length ? byPage : byId;
    if (own.length) {
      const versions = new Set(own.map(node => JSON.stringify([node.name, node.startDate, node.endDate])));
      return { event: versions.size === 1 ? own[0] : null, ambiguous: versions.size > 1 };
    }
    const unidentified = nodes.filter(node => !node.url && !node["@id"] && !node.mainEntityOfPage);
    if (unidentified.length === 1) return { event: unidentified[0], ambiguous: false };
    return { event: null, ambiguous: nodes.length > 1 };
  }
  return { event: nodes.length === 1 ? nodes[0] : null, ambiguous: nodes.length > 1 };
}
