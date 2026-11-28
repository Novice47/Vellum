#!/usr/bin/env python3
"""
Vellum PDF-to-Library Automation Tool (PyMuPDF / fitz)
------------------------------------------------------
Extracts text from any PDF novel using PyMuPDF, stores the cleaned text in
`extracted_books/`, and adds the formatted multi-chapter book directly into
`novels-data.js` so it appears immediately in the Vellum Library.

Usage:
    python add_pdf_book.py "path/to/novel.pdf"
    python add_pdf_book.py "path/to/novel.pdf" --title "My Novel" --author "Jane Doe" --year 1920 --genre "Romance & Society"
    python add_pdf_book.py --folder "pdfs"
"""

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

try:
    import fitz  # PyMuPDF
except ImportError:
    print("Error: PyMuPDF is not installed. Run: pip install pymupdf", file=sys.stderr)
    sys.exit(1)

BASE_DIR = Path(__file__).resolve().parent
NOVELS_JS_PATH = BASE_DIR / "novels-data.js"
EXTRACTED_DIR = BASE_DIR / "extracted_books"

PALETTES = [
    {"bg": "#14263C", "accent": "#E4B865", "ink": "#F8F2E4"},
    {"bg": "#5C2228", "accent": "#E9CFA2", "ink": "#FAF4EA"},
    {"bg": "#1B2D2A", "accent": "#D3B377", "ink": "#F1ECE1"},
    {"bg": "#3B281E", "accent": "#E7BD6D", "ink": "#FBF5E9"},
    {"bg": "#2B2238", "accent": "#DFC178", "ink": "#F5F0FA"},
    {"bg": "#1E3046", "accent": "#E7A85C", "ink": "#F7F3EB"},
]
MOTIFS = ["quill", "compass", "key", "lantern", "crown", "lyre", "mirror", "astrolabe"]

CHAPTER_RE = re.compile(
    r"^(?:CHAPTER|Chapter|BOOK|Book|PART|Part|LETTER|Letter|STAVE|Stave|PROLOGUE|Prologue|EPILOGUE|Epilogue)"
    r"(?:\s+(?:[IVXLCDM]+|\d+|[A-Z][a-z]+))?\b"
)
ROMAN_ONLY_RE = re.compile(r"^[IVXLCDM]{1,7}\.?$")
PAGE_NUM_RE = re.compile(r"^\s*\d{1,4}\s*$")


def slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug or "imported-novel"


def extract_pdf_paragraphs(pdf_path: Path) -> list[str]:
    """Extract clean prose paragraphs from a PDF using PyMuPDF block layout."""
    doc = fitz.open(pdf_path)
    paragraphs: list[str] = []

    for page in doc:
        page_height = page.rect.height
        blocks = page.get_text("blocks")
        # Sort top-to-bottom, left-to-right
        blocks.sort(key=lambda b: (round(b[1], 1), round(b[0], 1)))

        for b in blocks:
            x0, y0, x1, y1, text, *_ = b
            cleaned = text.strip()
            if not cleaned:
                continue
            # Skip standalone page numbers near top/bottom margins
            if PAGE_NUM_RE.match(cleaned) and (y0 < page_height * 0.12 or y1 > page_height * 0.88):
                continue

            # Unwrap hyphenated line breaks and internal newlines
            cleaned = re.sub(r"-\s*\n\s*", "", cleaned)
            cleaned = re.sub(r"\s*\n\s*", " ", cleaned)
            cleaned = re.sub(r"\s{2,}", " ", cleaned).strip()
            if cleaned:
                paragraphs.append(cleaned)

    doc.close()
    return paragraphs


def split_into_chapters(paragraphs: list[str], book_title: str) -> list[dict]:
    """Group extracted paragraphs into chapters by heading or ~2,200-word sections."""
    chapters: list[dict] = []
    current = {"roman": "OPENING", "title": book_title, "paragraphs": []}
    chap_num = 0

    i = 0
    while i < len(paragraphs):
        p = paragraphs[i]
        is_heading = (len(p) < 95 and CHAPTER_RE.match(p)) or (len(p) < 10 and ROMAN_ONLY_RE.match(p))

        if is_heading:
            if current["paragraphs"]:
                chapters.append(current)
            chap_num += 1
            split_m = re.match(r"^([^.:—-]+)[.:—-]+\s*(.+)$", p)
            if split_m and len(split_m.group(1)) < 24:
                roman = split_m.group(1).strip().upper()
                ch_title = split_m.group(2).strip()
            elif len(p) < 24:
                roman = p.upper()
                if i + 1 < len(paragraphs) and len(paragraphs[i + 1]) < 75 and not re.search(r"[.!?]$", paragraphs[i + 1]):
                    ch_title = paragraphs[i + 1]
                    i += 1
                else:
                    ch_title = f"Chapter {chap_num}"
            else:
                roman = f"CHAPTER {chap_num}"
                ch_title = p

            current = {"roman": roman, "title": ch_title, "paragraphs": []}
        else:
            current["paragraphs"].append(p)
        i += 1

    if current["paragraphs"]:
        chapters.append(current)

    # Fallback: chunk into ~2,200-word sections if no chapter headings were found
    if len(chapters) <= 1:
        all_paras = chapters[0]["paragraphs"] if chapters else paragraphs
        chunked: list[dict] = []
        bucket: list[str] = []
        words = 0
        part = 1
        for p in all_paras:
            bucket.append(p)
            words += len(p.split())
            if words >= 2200:
                chunked.append({"roman": f"PART {part}", "title": f"{book_title} (Part {part})", "paragraphs": bucket})
                bucket = []
                words = 0
                part += 1
        if bucket:
            chunked.append({"roman": f"PART {part}", "title": f"{book_title} (Part {part})", "paragraphs": bucket})
        return chunked or [{"roman": "TEXT", "title": book_title, "paragraphs": ["No text could be extracted from this PDF."]}]

    return chapters


def append_book_to_novels_js(book_obj: dict) -> bool:
    """Insert the book object into `novels-data.js` before the closing `];`."""
    content = NOVELS_JS_PATH.read_text(encoding="utf-8")
    if f'id: "{book_obj["id"]}"' in content or f'"id": "{book_obj["id"]}"' in content:
        print(f"Skipping '{book_obj['title']}' — id '{book_obj['id']}' already exists in novels-data.js.")
        return False

    idx = content.rfind("];")
    if idx == -1:
        raise RuntimeError("Could not find closing '];' in novels-data.js")

    serialized = json.dumps(book_obj, indent=2, ensure_ascii=False)
    indented = "\n".join("  " + line for line in serialized.splitlines())

    before = content[:idx].rstrip()
    if not before.endswith(","):
        before += ","
    updated = f"{before}\n{indented}\n];\n"
    NOVELS_JS_PATH.write_text(updated, encoding="utf-8")
    return True


def process_pdf(pdf_path: Path, title: str | None, author: str | None, year: int | None, genre: str) -> None:
    if not pdf_path.exists():
        print(f"File not found: {pdf_path}", file=sys.stderr)
        return

    doc = fitz.open(pdf_path)
    meta = doc.metadata or {}
    doc.close()

    resolved_title = title or (meta.get("title") or "").strip() or pdf_path.stem.replace("_", " ").replace("-", " ").title()
    resolved_author = author or (meta.get("author") or "").strip() or "Imported Author"
    resolved_year = year or 2026

    print(f"Extracting text from: {pdf_path.name} ...")
    paragraphs = extract_pdf_paragraphs(pdf_path)
    if not paragraphs:
        print(f"Warning: No extractable text found in {pdf_path.name} (it may be a scanned image PDF).", file=sys.stderr)
        return

    # Save extracted text file
    EXTRACTED_DIR.mkdir(parents=True, exist_ok=True)
    book_id = f"pdf-{slugify(resolved_title)}"
    txt_out = EXTRACTED_DIR / f"{book_id}.txt"
    txt_out.write_text("\n\n".join(paragraphs), encoding="utf-8")

    chapters = split_into_chapters(paragraphs, resolved_title)
    h = int(hashlib.md5(book_id.encode("utf-8")).hexdigest(), 16)
    palette = PALETTES[h % len(PALETTES)]
    motif = MOTIFS[h % len(MOTIFS)]

    first_quote = next((p for p in paragraphs if 40 <= len(p) <= 180), paragraphs[0][:160])

    book_obj = {
        "id": book_id,
        "title": resolved_title,
        "author": resolved_author,
        "year": resolved_year,
        "genre": genre,
        "themes": ["PDF Import", "Personal Library"],
        "cover": {**palette, "motif": motif},
        "quote": first_quote,
        "synopsis": f"Imported from {pdf_path.name} ({len(chapters)} chapters, ~{sum(len(p.split()) for p in paragraphs):,} words).",
        "chapters": chapters,
    }

    if append_book_to_novels_js(book_obj):
        print(f"Added '{resolved_title}' ({len(chapters)} chapters) to {NOVELS_JS_PATH.name}")
        print(f"Saved extracted text to: {txt_out}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract PDF novel text with PyMuPDF and add it to Vellum.")
    parser.add_argument("pdf", nargs="*", help="Path(s) to PDF file(s)")
    parser.add_argument("--folder", help="Import all .pdf files inside a folder")
    parser.add_argument("--title", help="Book title (overrides PDF metadata)")
    parser.add_argument("--author", help="Author name (overrides PDF metadata)")
    parser.add_argument("--year", type=int, help="Publication year")
    parser.add_argument(
        "--genre",
        default="Modern & Philosophical",
        choices=[
            "Gothic & Mystery",
            "Romance & Society",
            "Victorian & Historical",
            "Adventure & Fantasy",
            "Modern & Philosophical",
        ],
        help="Vellum library genre",
    )
    args = parser.parse_args()

    targets: list[Path] = [Path(p) for p in args.pdf]
    if args.folder:
        targets.extend(sorted(Path(args.folder).glob("*.pdf")))

    if not targets:
        parser.print_help()
        sys.exit(1)

    for pdf_file in targets:
        process_pdf(pdf_file, args.title, args.author, args.year, args.genre)


if __name__ == "__main__":
    main()
