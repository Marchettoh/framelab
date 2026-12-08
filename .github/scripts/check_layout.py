#!/usr/bin/env python3
"""Controlla che header, menu mobile e footer siano uguali in tutte le pagine.

Il sito non ha build: header e footer sono copiati a mano in ogni pagina.
Questo script li estrae, li normalizza e segnala le pagine che differiscono
dalla versione usata dalla maggior parte delle pagine.

Normalizzazione (differenze che NON vengono segnalate):
- percorsi dei link: "#servizi" in home, "./#servizi", "../#servizi" e
  "/#servizi" sono lo stesso link; "index.html" vale come "/";
- la voce attiva della pagina corrente (aria-current, classe is-active);
- spazi e a capo;
- il messaggio precompilato dei link WhatsApp (?text=...), diverso per pagina;
- l'aria-label del logo ("torna all'inizio" in home, "vai alla home" altrove);
- le eccezioni volute elencate in EXCEPTIONS qui sotto.

Uso:  python3 .github/scripts/check_layout.py [cartella-sito]
Esce con codice 1 se trova differenze. Solo libreria standard di Python.
"""
from __future__ import annotations

import difflib
import re
import sys
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

# Pagine escluse: area admin (layout proprio), verifica Google, archivi.
EXCLUDE_DIRS = {"admin", "server", "docs", "node_modules", ".git", ".github"}
EXCLUDE_FILES = {"googlebb128b8b82c6b0a7.html"}

BLOCKS = {
    "header": re.compile(r'<header\b[^>]*class="[^"]*\bsite-header\b'),
    "menu mobile": re.compile(r'<div\b[^>]*class="[^"]*\bmobile-menu\b'),
    "footer": re.compile(r'<footer\b[^>]*class="[^"]*\bsite-footer\b'),
}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link",
        "meta", "source", "track", "wbr", "use", "path", "circle", "rect"}
BASE = "https://sito.invalid"

# Eccezioni volute, per pagina: link della pagina -> link equivalente nelle altre.
# In home la voce "Prezzi" del menu porta alla sezione prezzi della home stessa.
EXCEPTIONS = {
    "index.html": {"/#prezzi": "/prezzi.html"},
}


def page_url(rel: str) -> str:
    return f"{BASE}/{rel}"


def extract(html: str, start_re: re.Pattern) -> str | None:
    """Ritorna l'elemento che inizia al match, fino al tag di chiusura."""
    m = start_re.search(html)
    if not m:
        return None
    tag = re.match(r"<(\w+)", html[m.start():]).group(1)
    depth, pos = 0, m.start()
    tag_re = re.compile(rf"<(/?){tag}\b[^>]*?(/?)>", re.I)
    for t in tag_re.finditer(html, m.start()):
        if t.group(1):
            depth -= 1
        elif not t.group(2):
            depth += 1
        if depth == 0:
            return html[m.start():t.end()]
    return html[m.start():]


def norm_href(href: str, rel: str) -> str:
    if href.startswith("https://wa.me/"):
        return href.split("?", 1)[0]
    if href.startswith(("mailto:", "tel:", "http://", "https://")) and not href.startswith(BASE):
        return href
    u = urlsplit(urljoin(page_url(rel), href))
    path = u.path
    if path.endswith("/index.html"):
        path = path[: -len("index.html")]
    out = path or "/"
    if u.query:
        out += "?" + u.query
    if u.fragment and u.fragment != "top":
        out += "#" + u.fragment
    return EXCEPTIONS.get(rel, {}).get(out, out)


class Normalizer(HTMLParser):
    def __init__(self, rel: str):
        super().__init__(convert_charrefs=True)
        self.rel = rel
        self.lines: list[str] = []
        self.depth = 0

    def _attrs(self, tag: str, attrs) -> str:
        out = []
        is_brand = "brand" in (dict(attrs).get("class") or "").split()
        for k, v in sorted(attrs):
            if k == "aria-current" or (is_brand and k == "aria-label"):
                continue
            if k == "class" and v:
                v = " ".join(c for c in v.split() if c != "is-active")
                if not v:
                    continue
            if k == "href" and v is not None and tag != "use":
                v = norm_href(v, self.rel)
            out.append(k if v is None else f'{k}="{v}"')
        return (" " + " ".join(out)) if out else ""

    def handle_starttag(self, tag, attrs):
        self.lines.append("  " * self.depth + f"<{tag}{self._attrs(tag, attrs)}>")
        if tag not in VOID:
            self.depth += 1

    def handle_startendtag(self, tag, attrs):
        self.lines.append("  " * self.depth + f"<{tag}{self._attrs(tag, attrs)}/>")

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        self.depth = max(0, self.depth - 1)
        self.lines.append("  " * self.depth + f"</{tag}>")

    def handle_data(self, data):
        text = " ".join(data.split())
        if text:
            self.lines.append("  " * self.depth + text)


def normalize(fragment: str, rel: str) -> tuple[str, ...]:
    p = Normalizer(rel)
    p.feed(fragment)
    p.close()
    return tuple(p.lines)


def kind(fragment: str) -> str:
    """Le landing (/inizia/, /fondatori/) hanno un header ridotto: gruppo a parte."""
    return "landing" if re.search(r'class="[^"]*\blp-header\b', fragment) else "sito"


def main() -> int:
    root = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
    pages = sorted(
        p for p in root.rglob("*.html")
        if not any(part in EXCLUDE_DIRS or part.startswith("_")
                   for part in p.relative_to(root).parts[:-1])
        and p.name not in EXCLUDE_FILES
    )
    groups: dict[tuple[str, str], dict[str, tuple[str, ...]]] = {}
    problems = 0
    for page in pages:
        rel = page.relative_to(root).as_posix()
        html = page.read_text(encoding="utf-8")
        header = extract(html, BLOCKS["header"])
        variant = kind(header) if header else "sito"
        for name, rx in BLOCKS.items():
            frag = extract(html, rx)
            if frag is None:
                if name == "menu mobile" and variant == "landing":
                    continue  # le landing non hanno menu
                print(f"✗ {rel}: manca il blocco {name}")
                problems += 1
                continue
            key = (name, variant if name != "footer" else "tutte")
            groups.setdefault(key, {})[rel] = normalize(frag, rel)

    for (name, variant), versions in groups.items():
        counts = Counter(versions.values())
        reference, n_ref = counts.most_common(1)[0]
        ref_pages = [r for r, v in versions.items() if v == reference]
        label = f"{name} ({variant})" if variant != "tutte" else name
        if len(counts) == 1:
            print(f"✓ {label}: uguale in {len(versions)} pagine")
            continue
        if n_ref * 2 <= len(versions):
            print(f"! {label}: nessuna versione è in maggioranza, uso quella di {ref_pages[0]}")
        for rel, v in versions.items():
            if v == reference:
                continue
            problems += 1
            print(f"\n✗ {label}: {rel} è diverso da {ref_pages[0]} (+ altre {n_ref - 1} pagine)")
            diff = difflib.unified_diff(reference, v, ref_pages[0], rel, n=1, lineterm="")
            for line in list(diff)[2:]:
                print("    " + line)
    print()
    if problems:
        print(f"Trovate {problems} differenze. Allinea le pagine segnalate (vedi README, sezione Header e footer).")
        return 1
    print("Header, menu mobile e footer sono allineati in tutte le pagine.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
