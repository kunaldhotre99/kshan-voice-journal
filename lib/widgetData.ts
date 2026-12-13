import { citation, getShloka } from "./shlokas";
import type { Entry, WidgetClusterItem } from "./types";

export type WidgetClusterLine = {
  verseId: string;
  citation: string;
  devanagari: string;
  meaning: string;
  takeaway: string;
};

export type WidgetPayload = {
  verseId: string;
  citation: string;
  devanagari: string;
  takeaway: string;
  cluster: WidgetClusterLine[];
};

function lineFrom(item: WidgetClusterItem, fallbackTakeaway: string): WidgetClusterLine | null {
  const verse = getShloka(item.verseId);
  if (!verse || verse.kind !== "guidance") return null;
  return {
    verseId: verse.id,
    citation: citation(verse),
    devanagari: verse.devanagari,
    meaning: item.meaning,
    takeaway: item.takeaway || fallbackTakeaway,
  };
}

/** The home-screen snapshot. Index 0 is the verse the reader chose. */
export function widgetPayload(entry: Pick<Entry, "verseId" | "takeaway" | "widgetCluster">): WidgetPayload | null {
  const clusterSource = entry.widgetCluster?.length
    ? entry.widgetCluster
    : [{ verseId: entry.verseId, meaning: "", takeaway: entry.takeaway }];
  const cluster = clusterSource
    .map((item) => lineFrom(item, entry.takeaway))
    .filter((item): item is WidgetClusterLine => item !== null)
    .slice(0, 6);
  const lead = cluster.find((item) => item.verseId === entry.verseId) ?? cluster[0];
  if (!lead) return null;
  const ordered = [lead, ...cluster.filter((item) => item.verseId !== lead.verseId)];
  return {
    verseId: lead.verseId,
    citation: lead.citation,
    devanagari: lead.devanagari,
    takeaway: lead.takeaway,
    cluster: ordered,
  };
}
