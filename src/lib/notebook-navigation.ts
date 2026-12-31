import type { Hotspot } from "./planner";
import type { PageMeta } from "./planner-pages";

/** Only an explicit notebook link should bypass the shelf. */
export function requestedNotebook(params: Pick<URLSearchParams, "get">) {
  return params.get("library") === "1" ? null : params.get("planner") || null;
}

export function sourceNumber(sheet?: PageMeta) {
  return sheet?.background.kind === "source" ? sheet.background.sourcePage : undefined;
}

/** Links refer to printed pages, while the viewer navigates the current order.
 * A copied sheet inherits its links. Prefer the original as a destination. */
export function sourcePositions(sheets: PageMeta[]) {
  const positions = new Map<number, number>();
  sheets.forEach((sheet, i) => {
    const source = sourceNumber(sheet);
    if (source && (sheet.slot === source || !positions.has(source))) positions.set(source, i + 1);
  });
  return positions;
}

export function resolveLinks(links: Hotspot[], positions: Map<number, number>) {
  return links.flatMap((link) => {
    const page = positions.get(link.page);
    return page ? [{ ...link, page }] : [];
  });
}
