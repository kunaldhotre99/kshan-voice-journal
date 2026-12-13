#!/usr/bin/env python3
"""Download the public-domain verse text and emit a cleaned 700-verse skeleton.

English is not taken from the API. Commentaries on that host are copyrighted
and are discarded here. Chapter 13 follows the 700-verse canon: the vulgate
opening question (often printed as 13.1) is omitted, and the following
teaching verses are numbered 13.1–13.34. Every other chapter keeps the
standard verse numbers.
"""

from __future__ import annotations

import json
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CANON = [47, 72, 43, 42, 29, 47, 30, 28, 34, 42, 55, 20, 34, 27, 20, 24, 28, 78]
SPEAKERS = {
    "श्रीभगवान्": "Krishna",
    "सञ्जय": "Sanjaya",
    "अर्जुन": "Arjuna",
    "धृतराष्ट्र": "Dhritarashtra",
}
UVACA_LINES = (
    "धृतराष्ट्र उवाच",
    "सञ्जय उवाच",
    "अर्जुन उवाच",
    "श्रीभगवानुवाच",
    "श्रीभगवान् उवाच",
)


def get(chapter: int, verse: int) -> dict:
    url = f"https://vedicscriptures.github.io/slok/{chapter}/{verse}/"
    with urllib.request.urlopen(url, timeout=40) as response:
        return json.loads(response.read().decode())


def is_colophon(slok: str) -> bool:
    compact = slok.replace("\n", "").replace(" ", "").replace("|", "")
    return "श्रीमद्भगवद्गीतासूपनिषत्सु" in compact or "ब्रह्मविद्यायांयोगशास्त्रे" in compact


def strip_uvaca(text: str) -> str:
    lines = []
    for line in text.split("\n"):
        cleaned = line.strip().strip("|").strip()
        if any(cleaned.startswith(prefix) for prefix in UVACA_LINES):
            continue
        if cleaned in {"|", "||", ".", ""}:
            continue
        lines.append(line)
    return "\n".join(lines)


def clean_devanagari(slok: str) -> str:
    text = strip_uvaca(slok)
    text = text.replace("||", "॥").replace("|", "।")
    kept = []
    for line in text.split("\n"):
        line = line.strip()
        if not line:
            continue
        # Drop the printed verse number, e.g. "||१-१||" after the danda swap.
        if "॥" in line:
            head, _, _tail = line.partition("॥")
            # A line that is only a verse number has no letters before ॥.
            if not any("\u0900" <= ch <= "\u097f" for ch in head):
                continue
            line = head.strip() + " ॥"
        line = re.sub(r"\s*\([^)]*\)", "", line)
        line = line.replace("  ", " ").strip()
        kept.append(line)
    text = "\n".join(kept).strip()
    if "प्रसिद्ध्येद" in text:
        text = text.replace("प्रसिद्ध्येद", "प्रसिध्येद")
    if not text.endswith("॥"):
        text = text.rstrip("।").rstrip() + " ॥"
    joined = []
    carry = ""
    for line in text.split("\n"):
        if line.endswith("-"):
            carry += line[:-1]
            continue
        joined.append(carry + line)
        carry = ""
    if carry:
        joined.append(carry)
    return "\n".join(joined)


def clean_iast(raw: str) -> str:
    speaker_prefixes = (
        "dhṛtarāṣṭra uvāca",
        "sañjaya uvāca",
        "arjuna uvāca",
        "śrībhagavān uvāca",
        "śrībhagavānuvāca",
        "srībhagavānuvāca",
        "śrī-bhagavān uvāca",
    )
    lines = []
    for line in raw.split("\n"):
        line = line.strip().lstrip(".").strip()
        lower = line.lower()
        if not line or any(lower.startswith(prefix) for prefix in speaker_prefixes):
            continue
        # Drop trailing verse numbers like "||1-1||".
        if "||" in line:
            head, _, _tail = line.partition("||")
            line = head
        line = re.sub(r"\s*\([^)]*\)", "", line)
        line = line.replace("||", "").replace("|", "")
        line = re.sub(r"(?<=[A-Za-zāīūṛṝḷṅñṭḍṇśṣṃḥṁ])\.(?=[A-Za-zāīūṛṝḷ])", "'", line)
        line = line.replace(" .", " ।").replace(".", " ।")
        line = line.replace("OM", "oṁ")
        line = " ".join(line.split())
        line = line.replace("prasiddhyed", "prasidhyed")
        line = line.replace("'a", "'").replace("'Nll", "ṃll")
        if line:
            lines.append(line.strip(" ।").strip())
    if not lines:
        return ""
    body = " ।\n".join(lines)
    if not body.endswith("॥"):
        body = body.rstrip("।").rstrip() + " ॥"
    return body


def main() -> None:
    old_path = ROOT / "data" / "corpus.json"
    old = json.loads(old_path.read_text())
    old_verses = old.get("verses", {})
    jobs = []
    for chapter, count in enumerate(CANON, start=1):
        for verse in range(1, count + 1):
            jobs.append((chapter, verse, verse + 1 if chapter == 13 else verse))

    def load(job: tuple[int, int, int]) -> dict:
        chapter, verse, source_verse = job
        payload = get(chapter, source_verse)
        if is_colophon(payload["slok"]):
            raise SystemExit(f"Colophon where a verse was expected: {chapter}.{verse}")
        speaker = SPEAKERS.get(payload.get("speaker", ""), payload.get("speaker"))
        devanagari = clean_devanagari(payload["slok"])
        transliteration = clean_iast(payload["transliteration"])
        vid = f"{chapter}.{verse}"
        if vid == "4.35":
            transliteration = transliteration.replace("bhūtānyaśeṣāṇi", "bhūtānyaśeṣeṇa")
        if vid == "10.41":
            transliteration = transliteration.replace("tejoṃśasambhavam", "tejoṃ'śasambhavam")
        if vid == "1.20":
            transliteration = (
                "atha vyavasthitāndṛṣṭvā dhārtarāṣṭrān kapidhvajaḥ ।\n"
                "pravṛtte śastrasampāte dhanurudyamya pāṇḍavaḥ ।\n"
                "hṛṣīkeśaṃ tadā vākyamidamāha mahīpate ॥"
            )
        if vid == "1.21":
            transliteration = "senayorubhayormadhye rathaṃ sthāpaya me'cyuta ॥"
        if vid == "1.19":
            transliteration = transliteration.replace("tumulo'abhyanunādayan", "tumulo'bhyanunādayan")
        if vid == "17.23":
            transliteration = transliteration.replace("oṁtatsaditi", "oṁ tatsaditi")
        if vid in old_verses:
            previous = old_verses[vid]
            if previous["devanagari"] != devanagari:
                print(f"keep verified devanagari {vid}")
                devanagari = previous["devanagari"]
            if previous["transliteration"] != transliteration:
                print(f"keep verified iast {vid}")
                transliteration = previous["transliteration"]
            speaker = previous["speaker"]
        for prefix in ("धृतराष्ट्र उवाच", "सञ्जय उवाच", "अर्जुन उवाच", "श्रीभगवानुवाच"):
            if prefix in devanagari:
                raise SystemExit(f"speaker line remained in {vid}")
        return {
            "id": vid,
            "chapter": chapter,
            "verse": verse,
            "speaker": speaker,
            "devanagari": devanagari,
            "transliteration": transliteration,
            "sourceVerse": source_verse,
        }

    with ThreadPoolExecutor(max_workers=16) as pool:
        verses = list(pool.map(load, jobs))
    verses.sort(key=lambda row: (row["chapter"], row["verse"]))
    out = ROOT / "data" / "skeleton.json"
    out.write_text(json.dumps(verses, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote", len(verses), out)


if __name__ == "__main__":
    main()
