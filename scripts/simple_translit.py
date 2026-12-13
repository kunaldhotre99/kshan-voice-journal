"""Deterministic IAST -> simple plain-English phonetic transliteration for Kshan.
Rules (order matters): aspirated ch first, then digraph-safe single chars.
"""
import unicodedata, re

# Multi-char rules applied before single-char rules
MULTI = [
    ("ch", "chh"),   # IAST ch = aspirated c  (e.g. chandas -> chhandas, icchā -> ichchha)
    ("c", "ch"),     # IAST c = ch sound (cara -> chara)
]
SINGLE = {
    "ā": "a", "ī": "i", "ū": "u",
    "ṛ": "ri", "ṝ": "ri", "ḷ": "li", "ḹ": "li",
    "ś": "sh", "ṣ": "sh",
    "ṅ": "n", "ñ": "n", "ṇ": "n",
    "ṭ": "t", "ḍ": "d",
    "ṃ": "m", "ṁ": "m", # candrabindu (U+0310) is handled in to_simple before this table
    "ḥ": "h",
    "।": "|", "॥": "||",
    "’": "'", "‘": "'", "ʼ": "'",
    "\u2014": ",", "\u2013": ",",
}

def to_simple(iast: str) -> str:
    s = unicodedata.normalize("NFC", iast)
    # candrabindu written as m + U+0310 or as a vowel + U+0310: render as 'n' sound only when not followed by m
    s = s.replace("m\u0310l", "n ").replace("m\u0310", "n").replace("ṁ\u0310", "n").replace("\u0310", "n")
    # protect 'ch' then 'c' with placeholders so 'ch'->'chh' is not re-expanded
    s = s.replace("ch", "\x01").replace("c", "\x02")
    s = s.replace("\x01", "chh").replace("\x02", "ch")
    out = []
    for chx in s:
        out.append(SINGLE.get(chx, chx))
    s = "".join(out)
    s = re.sub(r"[ \t]+", " ", s)
    s = "\n".join(line.strip() for line in s.split("\n"))
    return s

ALLOWED = re.compile(r"^[A-Za-z0-9 \n'|,.;:!?()\-]*$")

def is_clean(s: str) -> bool:
    return bool(ALLOWED.match(s))
