#!/usr/bin/env python3
"""Writes src/data/mathSymbols.json: every mathematical character of Unicode
(its name from Python's Unicode data) with its LaTeX command from the
installed KaTeX, for the calculator's symbol browser (symbolCatalog.js, which
puts its own, better named entries first). Run again after a KaTeX update:
python3 scripts/math-symbols.py
"""
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KATEX = (ROOT / "node_modules/katex/dist/katex.mjs").read_text()

# (first, last, group); None: sorted by its name (group_of).
BLOCKS = [
    (0x2190, 0x21FF, "arrows"), (0x27F0, 0x27FF, "arrows"), (0x2900, 0x297F, "arrows"), (0x2B00, 0x2B11, "arrows"), (0x2B30, 0x2B4C, "arrows"),
    (0x2200, 0x22FF, None), (0x27C0, 0x27EF, None), (0x2980, 0x29FF, None), (0x2A00, 0x2AFF, None),
    (0x0370, 0x03FF, "greek"), (0x2100, 0x214F, "letters"), (0x1D400, 0x1D7FF, "fonts"),
    (0x2070, 0x209C, "scripts"), (0x2150, 0x218B, "scripts"), (0x02B0, 0x02B8, "scripts"), (0x1D2C, 0x1D6A, "scripts"),
    (0x0300, 0x0338, "accents"), (0x20D0, 0x20F0, "accents"),
    (0x2300, 0x2300, "misc"), (0x2308, 0x230B, "brackets"), (0x231C, 0x2323, "brackets"), (0x239B, 0x23B7, "brackets"), (0x23D0, 0x23D0, "brackets"), (0x23DC, 0x23E1, "brackets"),
    (0x2016, 0x2016, "misc"), (0x2020, 0x2022, "misc"), (0x2030, 0x2037, "misc"), (0x203B, 0x203C, "misc"), (0x2044, 0x2044, "signs"), (0x2057, 0x2057, "misc"),
    (0x2460, 0x24FF, "marks"), (0x2776, 0x2793, "marks"), (0x25A0, 0x25FF, "shapes"), (0x2B12, 0x2B2F, "shapes"), (0x2B50, 0x2B59, "shapes"),
    (0x2605, 0x2606, "shapes"), (0x2660, 0x2667, "shapes"), (0x266D, 0x266F, "marks"), (0x2690, 0x2691, "marks"), (0x26A0, 0x26A0, "marks"), (0x2713, 0x2718, "marks"),
]
WORDS = [
    ("arrows", r"\bARROWS?\b|HARPOON"),
    ("calculus", r"INTEGRAL|N-ARY|SUMMATION|INCREMENT|NABLA|PARTIAL"),
    ("sets", r"SUBSET|SUPERSET|ELEMENT|CONTAINS|INTERSECTION|UNION|EMPTY SET|MULTISET|JOIN\b|COMPLEMENT"),
    ("logic", r"LOGICAL|TURNSTILE|TACK|TRUE|FORCES|PROVES|THERE EXISTS|FOR ALL|THEREFORE|BECAUSE|NAND|NOR\b|XOR|\bMODELS\b|END OF PROOF|QUANTIFIER"),
    ("brackets", r"BRACKET|PARENTHES|BRACE|FENCE|DELIMITER"),
    ("relations", r"THAN|EQUAL|TILDE|SIMILAR|PRECEDES|SUCCEEDS|IDENTICAL|PARALLEL|PERPENDICULAR|EQUIVALENT|PROPORTION|DIVIDES|SUBGROUP|RATIO|BETWEEN|CONGRUENT|ORTHOGONAL|APPROX"),
    ("misc", r"ANGLE|TRIANGLE|ELLIPSIS|SQUARE\b|DIAMOND|LOZENGE|INFINITY|STAR"),
]


def group_of(name):
    return next((group for group, pattern in WORDS if re.search(pattern, name)), "signs")


def unescape(text):
    return json.loads(f'"{text}"')


commands = {}
for mode, char, command in re.findall(r'defineSymbol\((\w+), \w+, \w+, "((?:[^"\\]|\\.)*)", "((?:[^"\\]|\\.)*)"', KATEX):
    char, command = unescape(char), unescape(command)
    if mode == "math" and re.fullmatch(r"\\[A-Za-z]+", command) and "@" not in command and command not in commands.get(char, []):
        commands.setdefault(char, []).append(command)
for command, char in re.findall(r'defineMacro\("(\\\\[A-Za-z]+)", "\\\\html@mathml\{.*?\}\{\\\\mathop\{\\\\char`(.)\}\}"', KATEX):
    commands.setdefault(char, []).append(unescape(command))

FONTS = [("BOLD FRAKTUR", r"\boldsymbol{\mathfrak{%s}}"), ("BOLD SCRIPT", r"\boldsymbol{\mathcal{%s}}"), ("SANS-SERIF BOLD ITALIC", r"\boldsymbol{\mathsf{%s}}"), ("SANS-SERIF BOLD", r"\mathbf{\mathsf{%s}}"),
         ("SANS-SERIF ITALIC", r"\mathsfit{%s}"), ("SANS-SERIF", r"\mathsf{%s}"), ("DOUBLE-STRUCK", r"\mathbb{%s}"), ("BOLD ITALIC", r"\boldsymbol{%s}"), ("MONOSPACE", r"\mathtt{%s}"),
         ("FRAKTUR", r"\mathfrak{%s}"), ("SCRIPT", r"\mathscr{%s}"), ("BOLD", r"\mathbf{%s}"), ("ITALIC", r"\mathit{%s}")]


# Marks over a letter: KaTeX draws these; the rest only exist as characters.
ACCENTS = {0x300: "grave", 0x301: "acute", 0x302: "hat", 0x303: "tilde", 0x304: "bar", 0x305: "overline", 0x306: "breve", 0x307: "dot", 0x308: "ddot", 0x30A: "mathring", 0x30C: "check", 0x332: "underline",
           0x20D6: "overleftarrow", 0x20D7: "vec", 0x20DB: "dddot", 0x20DC: "ddddot", 0x20E1: "overleftrightarrow"}


def latex_of(char, code, name):
    if code in ACCENTS:
        return "\\%s{§}" % ACCENTS[code]
    if char in commands:
        return commands[char][0]
    base = unicodedata.normalize("NFKC", char)
    if 0x1D400 <= code <= 0x1D7FF:
        inner = commands.get(base, [base])[0]
        return next((form % inner for word, form in FONTS if word in name), char)
    if 0x2460 <= code <= 0x2473:
        return r"\text{\textcircled{%s}}" % base
    if name.startswith("SUPERSCRIPT") or name.startswith("MODIFIER LETTER"):
        return "^{%s}" % base.replace("−", "-") if len(base) == 1 and base.isascii() or base == "−" else char
    if "SUBSCRIPT" in name and (len(base) == 1 and base.isascii() or base == "−"):
        return "_{%s}" % base.replace("−", "-")
    return char


out = {}
for first, last, group in BLOCKS:
    for code in range(first, last + 1):
        char = chr(code)
        name = unicodedata.name(char, "")
        # Unassigned, or Coptic letters that share the Greek block.
        if not name or "COPTIC" in name or unicodedata.category(char) == "Cn":
            continue
        latex = latex_of(char, code, name)
        words = re.sub(r"^MATHEMATICAL ", "", name).lower()
        words = words.replace("combining ", "").replace("n-ary", "big")
        more = [command[1:] for command in commands.get(char, [])[1:]]
        out.setdefault(group or group_of(name), []).append([char, "" if latex == char else latex, ", ".join([words, *more])])

target = ROOT / "src/data/mathSymbols.json"
target.write_text("{\n" + ",\n".join(f'"{group}":{json.dumps(rows, ensure_ascii=False, separators=(",", ":"))}' for group, rows in out.items()) + "\n}\n")
print(f"{sum(map(len, out.values()))} symbols, {target.stat().st_size // 1024} KB:", {group: len(rows) for group, rows in out.items()})
print("KaTeX symbols without an entry:", " ".join(sorted({names[0] for char, names in commands.items() if not any(char == row[0] for rows in out.values() for row in rows)})))
