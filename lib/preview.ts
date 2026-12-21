/** Collapse a moment to a single line of readable text. */
export function flattenMoment(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function momentNeedsExpand(text: string, limit = 72): boolean {
  return flattenMoment(text).length > limit;
}

export function nextPreviewOpen(open: boolean): boolean {
  return !open;
}
