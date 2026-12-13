#!/usr/bin/env python3
"""Merge the cleaned verse text with original English into data/corpus.json.

The 58 hand-written reflections in lib/verseMeta.ts keep their own translation
and takeaway. Every other verse uses the gloss files. Kind and theme tags are
stamped here so the web app and the Expo app share one file.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))

from simple_translit import is_clean, to_simple  # noqa: E402
CANON = [47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 34, 27, 20, 24, 28, 78]
VISION_STAGE = {"11.5", "11.6", "11.7", "11.8", "11.49"}

# Inclusive ranges. Later rows override earlier ones.
THEME_RANGES: list[tuple[int, int, int, list[str]]] = [
    (1, 1, 19, ["fear"]),
    (1, 20, 27, ["relationships"]),
    (1, 28, 47, ["grief", "overwhelm"]),
    (2, 1, 10, ["grief", "self-doubt"]),
    (2, 11, 25, ["grief", "change"]),
    (2, 26, 30, ["grief", "change"]),
    (2, 31, 38, ["decisions", "work"]),
    (2, 39, 46, ["work", "attachment"]),
    (2, 49, 53, ["work", "equanimity"]),
    (2, 54, 61, ["peace", "discipline"]),
    (2, 66, 69, ["peace", "anxiety"]),
    (2, 72, 72, ["peace"]),
    (3, 1, 9, ["work", "discipline"]),
    (3, 10, 16, ["work", "gratitude"]),
    (3, 17, 18, ["peace"]),
    (3, 20, 26, ["work", "ego"]),
    (3, 28, 29, ["ego", "equanimity"]),
    (3, 31, 34, ["discipline", "anger"]),
    (3, 36, 36, ["anger"]),
    (3, 38, 43, ["anger", "discipline"]),
    (4, 1, 6, ["hope", "change"]),
    (4, 9, 15, ["hope", "discipline"]),
    (4, 16, 24, ["work", "attachment"]),
    (4, 25, 33, ["work", "gratitude"]),
    (4, 34, 42, ["discipline", "peace"]),
    (5, 2, 6, ["work", "peace"]),
    (5, 7, 16, ["peace", "equanimity"]),
    (5, 17, 26, ["peace", "discipline"]),
    (5, 27, 29, ["peace"]),
    (6, 1, 4, ["discipline", "work"]),
    (6, 7, 15, ["discipline", "peace"]),
    (6, 18, 23, ["peace", "discipline"]),
    (6, 24, 28, ["anxiety", "discipline"]),
    (6, 29, 32, ["relationships", "peace"]),
    (6, 33, 36, ["discipline", "anxiety"]),
    (6, 37, 47, ["hope", "discipline"]),
    (7, 1, 7, ["hope", "discipline"]),
    (7, 8, 19, ["ego", "hope"]),
    (7, 20, 30, ["hope", "decisions"]),
    (8, 1, 8, ["change", "discipline"]),
    (8, 9, 16, ["discipline", "hope"]),
    (8, 17, 28, ["change", "hope"]),
    (9, 1, 11, ["hope"]),
    (9, 12, 19, ["hope", "gratitude"]),
    (9, 20, 25, ["gratitude", "work"]),
    (9, 28, 34, ["hope", "equanimity"]),
    (10, 1, 11, ["hope", "ego"]),
    (10, 12, 18, ["gratitude"]),
    (10, 19, 42, ["hope", "change"]),
    (11, 1, 8, ["overwhelm", "fear"]),
    (11, 9, 31, ["fear", "overwhelm"]),
    (11, 32, 34, ["decisions", "fear"]),
    (11, 35, 46, ["fear", "grief"]),
    (11, 47, 55, ["hope", "fear"]),
    (12, 2, 12, ["hope", "discipline"]),
    (12, 16, 20, ["peace", "relationships"]),
    (13, 1, 7, ["self-doubt", "change"]),
    (13, 8, 12, ["discipline", "peace"]),
    (13, 13, 19, ["peace", "equanimity"]),
    (13, 20, 34, ["change", "equanimity"]),
    (14, 1, 10, ["change", "equanimity"]),
    (14, 11, 20, ["equanimity", "discipline"]),
    (14, 22, 27, ["equanimity", "peace"]),
    (15, 1, 6, ["change", "discipline"]),
    (15, 7, 15, ["hope", "change"]),
    (15, 16, 20, ["hope", "peace"]),
    (16, 1, 6, ["peace", "discipline"]),
    (16, 7, 20, ["ego", "anger"]),
    (16, 22, 24, ["hope", "discipline"]),
    (17, 2, 6, ["decisions", "discipline"]),
    (17, 7, 13, ["discipline"]),
    (17, 14, 22, ["discipline", "work"]),
    (17, 23, 28, ["gratitude", "discipline"]),
    (18, 2, 12, ["decisions", "work"]),
    (18, 13, 22, ["work", "discipline"]),
    (18, 23, 28, ["attachment", "work"]),
    (18, 29, 35, ["decisions", "discipline"]),
    (18, 36, 40, ["discipline", "peace"]),
    (18, 41, 48, ["work", "decisions"]),
    (18, 49, 57, ["work", "equanimity"]),
    (18, 58, 66, ["hope", "decisions"]),
    (18, 67, 73, ["discipline", "hope"]),
    (18, 74, 78, ["hope", "gratitude"]),
]


def kind_for(speaker: str, vid: str) -> str:
    if vid == "18.78":
        return "guidance"
    if speaker != "Krishna" or vid in VISION_STAGE:
        return "narrative"
    return "guidance"


def themes_for(chapter: int, verse: int) -> list[str]:
    found = ["peace"]
    for ch, start, end, themes in THEME_RANGES:
        if ch == chapter and start <= verse <= end:
            found = themes
    return found


def verse_meta_copy(path: Path) -> dict[str, dict]:
    text = path.read_text()
    parts = re.split(r'\n  "(\d+\.\d+)": \{', text)
    found: dict[str, dict] = {}
    for index in range(1, len(parts), 2):
        vid, body = parts[index], parts[index + 1]
        translation = re.search(r"translation: `([\s\S]*?)`,\n", body)
        takeaway = re.search(r"takeaway: `([\s\S]*?)`,\n", body)
        fallback = re.search(r"topicFallback: `([\s\S]*?)`,\n", body)
        themes = re.search(r"themes: \[([^\]]+)\]", body)
        if not translation or not takeaway or not themes:
            raise SystemExit(f"Could not read verse copy for {vid}")
        theme_list = re.findall(r'"([^"]+)"', themes.group(1))
        line = takeaway.group(1).replace("{topic}", fallback.group(1) if fallback else "this")
        found[vid] = {
            "translation": " ".join(translation.group(1).split()),
            "takeaway": " ".join(line.split()),
            "themes": theme_list,
        }
    return found


def main() -> None:
    skeleton = json.loads((ROOT / "data" / "skeleton.json").read_text())
    gloss: dict[str, dict] = {}
    for name in ("gloss-1-3.json", "gloss-4-10.json", "gloss-11-18.json"):
        gloss.update(json.loads((ROOT / "data" / name).read_text()))
    hand = verse_meta_copy(ROOT / "lib" / "verseMeta.ts")
    if len(skeleton) != 700:
        raise SystemExit(f"expected 700 verses, found {len(skeleton)}")
    verses = []
    for raw in skeleton:
        vid = raw["id"]
        if vid in hand:
            english = hand[vid]
        elif vid in gloss:
            english = {
                "translation": gloss[vid]["translation"].strip(),
                "takeaway": gloss[vid]["takeaway"].strip(),
                "themes": themes_for(raw["chapter"], raw["verse"]),
            }
        else:
            raise SystemExit(f"missing English for {vid}")
        if re.search(r"\d+\.\d+", english["translation"]):
            raise SystemExit(f"translation contains a verse number: {vid}")
        if not is_clean(to_simple(raw["transliteration"])):
            raise SystemExit(f"transliteration is not plain ASCII: {vid}")
        verses.append(
            {
                "id": vid,
                "chapter": raw["chapter"],
                "verse": raw["verse"],
                "speaker": raw["speaker"],
                "kind": kind_for(raw["speaker"], vid),
                "devanagari": raw["devanagari"],
                "transliteration": to_simple(raw["transliteration"]),
                "translation": english["translation"],
                "takeaway": english["takeaway"],
                "themes": english["themes"],
            }
        )
    counts: dict[int, int] = {}
    for verse in verses:
        counts[verse["chapter"]] = counts.get(verse["chapter"], 0) + 1
    if [counts[i] for i in range(1, 19)] != CANON:
        raise SystemExit(f"canon mismatch {counts}")
    payload = {
        "source": (
            "Devanagari is the public-domain Bhagavad Gita verse text from the "
            "vedicscriptures corpus (https://vedicscriptures.github.io), with a few upstream "
            "typos corrected. The transliteration is a plain English spelling (ASCII, no "
            "diacritics) generated by scripts/simple_translit.py from the IAST text in data/skeleton.json. "
            "Chapter-end colophons are omitted. Chapter 13 follows the 700-verse canon: the extra opening question "
            "often printed as 13.1 is not counted, so 13.1 here is idaṃ śarīraṃ and 13.34 is "
            "the last verse of the chapter. Every other chapter keeps the standard numbers. "
            "Speaker lines were removed. Editorial variant notes were removed. In 3.8 the "
            "corpus typo प्रसिद्ध्येद is corrected to प्रसिध्येद. English is an original "
            "plain-language rendering, not a copied commentary."
        ),
        "sourceUrl": "https://vedicscriptures.github.io",
        "canon": CANON,
        "verses": verses,
    }
    out = ROOT / "data" / "corpus.json"
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    guidance = sum(1 for verse in verses if verse["kind"] == "guidance")
    print(f"wrote {len(verses)} verses, {guidance} guidance, {len(verses) - guidance} narrative")


if __name__ == "__main__":
    main()
