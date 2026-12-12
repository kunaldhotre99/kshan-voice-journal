/** Lowercase, expand contractions, and collapse punctuation so matching stays stable. */
export function normalize(text: string): string {
  let s = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
  const contractions: Array<[RegExp, string]> = [
    [/\bi'm\b/g, "i am"],
    [/\bi've\b/g, "i have"],
    [/\bdon't\b/g, "do not"],
    [/\bcan't\b/g, "cannot"],
    [/\bwon't\b/g, "will not"],
    [/\bit's\b/g, "it is"],
    [/\bwe're\b/g, "we are"],
    [/\bthey're\b/g, "they are"],
    [/\bdidn't\b/g, "did not"],
    [/\bhaven't\b/g, "have not"],
    [/\bcouldn't\b/g, "could not"],
    [/\bisn't\b/g, "is not"],
    [/\bthat's\b/g, "that is"],
    [/\bi'll\b/g, "i will"],
  ];
  for (const [pattern, replacement] of contractions) s = s.replace(pattern, replacement);
  s = s.replace(/[^a-z0-9'\s]/g, " ").replace(/\s+/g, " ").trim();
  return s;
}
