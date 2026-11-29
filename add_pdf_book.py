#!/usr/bin/env python3
"""
Vellum PDF-to-Library Automation Tool (PyMuPDF)
-----------------------------------------------
Extracts real book chapters and properly segmented paragraphs from PDF novels
using PyMuPDF (`pymupdf`), stores cleaned text in `extracted_books/`, and updates
`novels-data.js` so books appear cleanly in the Vellum Library.

Usage:
    python add_pdf_book.py "path/to/novel.pdf"
    python add_pdf_book.py --folder "pdfs"
    python add_pdf_book.py --folder "pdfs" --rebuild
"""

import argparse
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path

try:
    import pymupdf
except ImportError:
    try:
        import fitz as pymupdf  # Fallback for older PyMuPDF installs
    except ImportError:
        print("Error: PyMuPDF is not installed. Run: pip install pymupdf", file=sys.stderr)
        sys.exit(1)

BASE_DIR = Path(__file__).resolve().parent
NOVELS_JS_PATH = BASE_DIR / "novels-data.js"
EXTRACTED_DIR = BASE_DIR / "extracted_books"
COVERS_DIR = BASE_DIR / "covers"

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
WATERMARK_RE = re.compile(r"oceanofpdf\.com", re.IGNORECASE)

SKIP_TOC_RE = re.compile(
    r"^(?:cover|title\s*page|copyright|books\s+by|also\s+by|contents|table\s+of\s+contents|"
    r"dedication|content\s+note|trigger\s+warning|warning!?|description|acknowledg(?:e)?ments|"
    r"about\s+the\s+author|newsletter|connect\s+with)\b",
    re.IGNORECASE,
)


def slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug or "imported-novel"


def clean_filename_meta(pdf_path: Path) -> tuple[str, str]:
    """Parse clean title & author from filenames like `_OceanofPDF.com_Title_-_Author.pdf`."""
    stem = re.sub(r"^_?OceanofPDF\.com_?", "", pdf_path.stem, flags=re.IGNORECASE)
    stem = stem.replace("_", " ").strip(" -_")
    if " - " in stem:
        parts = stem.split(" - ", 1)
        return parts[0].strip(), parts[1].strip()
    return stem.title(), "Imported Author"


def estimate_book_layout(doc: pymupdf.Document) -> tuple[float, float, float]:
    """Estimate modal left margin, right margin, and body font size across sample pages."""
    lefts: list[float] = []
    rights: list[float] = []
    sizes: list[float] = []
    sample_indices = range(min(len(doc), 40))

    for idx in sample_indices:
        page_dict = doc[idx].get_text("dict")
        for block in page_dict.get("blocks", []):
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                spans = [s for s in line.get("spans", []) if s.get("text", "").strip()]
                if not spans:
                    continue
                text = "".join(s["text"] for s in spans).strip()
                if len(text) < 25:
                    continue
                x0, _, x1, _ = line["bbox"]
                lefts.append(round(x0, 0))
                rights.append(round(x1, 0))
                sizes.append(round(spans[0]["size"], 1))

    body_left = Counter(lefts).most_common(1)[0][0] if lefts else 72.0
    body_right = max(rights) if rights else 500.0
    body_size = Counter(sizes).most_common(1)[0][0] if sizes else 11.0
    return body_left, body_right, body_size


def extract_page_paragraphs(
    page: pymupdf.Page, body_left: float, body_right: float, body_size: float
) -> list[str]:
    """Extract properly segmented prose paragraphs from a single PDF page."""
    page_h = page.rect.height
    page_dict = page.get_text("dict")
    lines_data: list[dict] = []

    for block in page_dict.get("blocks", []):
        if block.get("type") != 0:
            continue
        for line in block.get("lines", []):
            spans = [s for s in line.get("spans", []) if s.get("text", "").strip()]
            if not spans:
                continue
            raw_text = "".join(s["text"] for s in spans).strip()
            if not raw_text:
                continue
            if WATERMARK_RE.search(raw_text):
                continue
            x0, y0, x1, y1 = line["bbox"]
            if PAGE_NUM_RE.match(raw_text) and (y0 < page_h * 0.13 or y1 > page_h * 0.87):
                continue
            avg_size = sum(s["size"] for s in spans) / len(spans)
            lines_data.append({"x0": x0, "y0": y0, "x1": x1, "y1": y1, "text": raw_text, "size": avg_size})

    if not lines_data:
        return []

    lines_data.sort(key=lambda l: (round(l["y0"], 1), round(l["x0"], 1)))

    paragraphs: list[str] = []
    current_lines: list[str] = []
    prev = None

    def flush_para() -> None:
        if not current_lines:
            return
        joined = ""
        for piece in current_lines:
            if not joined:
                joined = piece
            elif joined.endswith("-") and piece and piece[0].islower():
                joined = joined[:-1] + piece
            else:
                joined += " " + piece
        joined = re.sub(r"\s{2,}", " ", joined).strip()
        if joined:
            paragraphs.append(joined)
        current_lines.clear()

    for ln in lines_data:
        if prev is None:
            current_lines.append(ln["text"])
            prev = ln
            continue

        line_h = max(10.0, prev["y1"] - prev["y0"])
        dy = ln["y0"] - prev["y1"]
        is_indented = ln["x0"] > body_left + 8.0
        is_large_gap = dy > line_h * 0.85
        prev_short_end = (
            prev["x1"] < body_right - 45.0
            and bool(re.search(r'[.!?…"”’\)]$', prev["text"]))
        )
        is_heading_change = abs(ln["size"] - prev["size"]) > 1.5

        if is_large_gap or is_indented or prev_short_end or is_heading_change:
            flush_para()

        current_lines.append(ln["text"])
        prev = ln

    flush_para()
    return paragraphs


def format_chapter_label(raw_title: str, idx: int) -> tuple[str, str]:
    """Split a TOC title like 'Chapter 1: Gia' into (roman/label, title)."""
    clean = re.sub(r"\s+", " ", raw_title).strip()
    m = re.match(r"^(\d+)\.\s*(.+)$", clean)
    if m:
        clean = m.group(2).strip()

    colon_m = re.match(r"^([^.:—-]+)[.:—-]+\s*(.+)$", clean)
    if colon_m and len(colon_m.group(1)) < 24:
        return colon_m.group(1).strip().upper(), colon_m.group(2).strip()

    if len(clean) < 22 and CHAPTER_RE.match(clean):
        return clean.upper(), clean

    return f"CHAPTER {idx}", clean


def extract_chapters_via_toc(
    doc: pymupdf.Document, body_left: float, body_right: float, body_size: float
) -> list[dict] | None:
    """Use the PDF's embedded bookmark TOC to extract exact book chapters."""
    toc = doc.get_toc()
    if not toc:
        return None

    # Filter out front/back matter boilerplate
    filtered: list[tuple[str, int]] = []
    for _level, title, page_1based in toc:
        t = title.strip()
        if not t or SKIP_TOC_RE.match(t):
            continue
        p0 = max(0, min(len(doc) - 1, page_1based - 1))
        # Avoid duplicate page entries for parent/child TOC items pointing to same page
        if filtered and filtered[-1][1] == p0 and len(t) < len(filtered[-1][0]):
            continue
        if filtered and filtered[-1][1] == p0:
            filtered[-1] = (t, p0)
        else:
            filtered.append((t, p0))

    if len(filtered) < 2:
        return None

    chapters: list[dict] = []
    for idx, (raw_title, start_p) in enumerate(filtered):
        end_p = filtered[idx + 1][1] if idx + 1 < len(filtered) else len(doc)
        if end_p <= start_p:
            end_p = start_p + 1

        paras: list[str] = []
        for p_idx in range(start_p, end_p):
            page_paras = extract_page_paragraphs(doc[p_idx], body_left, body_right, body_size)
            # Strip repeated chapter title from top of first page
            if p_idx == start_p and page_paras:
                norm_title = re.sub(r"[^a-z0-9]", "", raw_title.lower())
                while page_paras and len(page_paras[0]) < 90:
                    norm_p = re.sub(r"[^a-z0-9]", "", page_paras[0].lower())
                    if norm_p == norm_title or norm_p in norm_title or CHAPTER_RE.match(page_paras[0]):
                        page_paras.pop(0)
                    else:
                        break
            paras.extend(page_paras)

        if not paras:
            continue

        roman, ch_title = format_chapter_label(raw_title, len(chapters) + 1)
        chapters.append({"roman": roman, "title": ch_title, "paragraphs": paras})

    return chapters if len(chapters) >= 2 else None


def extract_chapters_fallback(
    doc: pymupdf.Document, body_left: float, body_right: float, body_size: float, book_title: str
) -> list[dict]:
    """Fallback chapter splitter when a PDF has no embedded TOC."""
    all_paras: list[str] = []
    for page in doc:
        all_paras.extend(extract_page_paragraphs(page, body_left, body_right, body_size))

    chapters: list[dict] = []
    current = {"roman": "OPENING", "title": book_title, "paragraphs": []}
    chap_num = 0
    seen_real_prose = False

    for p in all_paras:
        is_heading = (len(p) < 85 and CHAPTER_RE.match(p)) or (len(p) < 10 and ROMAN_ONLY_RE.match(p))
        if is_heading and seen_real_prose:
            if len(current["paragraphs"]) >= 2:
                chapters.append(current)
            chap_num += 1
            roman, ch_title = format_chapter_label(p, chap_num)
            current = {"roman": roman, "title": ch_title, "paragraphs": []}
        else:
            if len(p) > 80:
                seen_real_prose = True
            current["paragraphs"].append(p)

    if current["paragraphs"]:
        chapters.append(current)

    if len(chapters) <= 1:
        flat = chapters[0]["paragraphs"] if chapters else all_paras
        chunked: list[dict] = []
        bucket: list[str] = []
        words = 0
        part = 1
        for p in flat:
            bucket.append(p)
            words += len(p.split())
            if words >= 2200:
                chunked.append({"roman": f"PART {part}", "title": f"{book_title} (Part {part})", "paragraphs": bucket})
                bucket = []
                words = 0
                part += 1
        if bucket:
            chunked.append({"roman": f"PART {part}", "title": f"{book_title} (Part {part})", "paragraphs": bucket})
        return chunked or [{"roman": "TEXT", "title": book_title, "paragraphs": ["No readable text found."]}]

    return chapters


def load_existing_novels() -> list[dict]:
    """Parse existing books from novels-data.js using Node or JSON slice."""
    content = NOVELS_JS_PATH.read_text(encoding="utf-8")
    start = content.find("[")
    end = content.rfind("];")
    if start == -1 or end == -1:
        raise RuntimeError("Invalid novels-data.js format")
    # Use a tiny inline Python/regex-safe check? No — original 12 novels use unquoted JS keys,
    # so we preserve the original header slice up to the first `pdf-` book when rebuilding!
    return content


def upsert_books_in_novels_js(new_books: list[dict], rebuild: bool = False) -> int:
    """Add new books (or rebuild all `pdf-` books cleanly while preserving curated 12)."""
    content = NOVELS_JS_PATH.read_text(encoding="utf-8")
    end_idx = content.rfind("];")
    if end_idx == -1:
        raise RuntimeError("Could not find closing '];' in novels-data.js")

    if rebuild:
        # Preserve everything before the first imported `"id": "pdf-` entry
        pdf_marker = content.find('  {\n    "id": "pdf-')
        if pdf_marker != -1:
            # Step back to the comma after the last curated book
            prev_brace = content.rfind("}", 0, pdf_marker)
            content = content[: prev_brace + 1] + "\n];\n"
            end_idx = content.rfind("];")

    added = 0
    before = content[:end_idx].rstrip()
    for book_obj in new_books:
        if f'"id": "{book_obj["id"]}"' in before or f'id: "{book_obj["id"]}"' in before:
            print(f"Skipping '{book_obj['title']}' — already in novels-data.js.")
            continue
        serialized = json.dumps(book_obj, indent=2, ensure_ascii=False)
        indented = "\n".join("  " + line for line in serialized.splitlines())
        if not before.endswith(","):
            before += ","
        before = f"{before}\n{indented}"
        added += 1

    NOVELS_JS_PATH.write_text(f"{before}\n];\n", encoding="utf-8")
    return added


def process_pdf(pdf_path: Path, title: str | None, author: str | None, year: int | None, genre: str) -> dict | None:
    if not pdf_path.exists():
        print(f"File not found: {pdf_path}", file=sys.stderr)
        return None

    doc = pymupdf.open(pdf_path)
    meta = doc.metadata or {}
    fn_title, fn_author = clean_filename_meta(pdf_path)

    resolved_title = title or (meta.get("title") or "").strip() or fn_title
    resolved_author = author or (meta.get("author") or "").strip() or fn_author
    resolved_year = year or 2026

    print(f"Processing '{resolved_title}' ({len(doc)} pages)...")
    COVERS_DIR.mkdir(parents=True, exist_ok=True)
    book_id = f"pdf-{slugify(resolved_title)}"
    cover_rel = ""
    if len(doc) > 0:
        try:
            pix = doc[0].get_pixmap(matrix=pymupdf.Matrix(1.1, 1.1), alpha=False)
            cover_path = COVERS_DIR / f"{book_id}.jpg"
            pix.save(str(cover_path), jpg_quality=82)
            cover_rel = f"covers/{book_id}.jpg"
        except Exception as exc:
            print(f"  -> Cover render skipped: {exc}")

    body_left, body_right, body_size = estimate_book_layout(doc)
    chapters = extract_chapters_via_toc(doc, body_left, body_right, body_size)
    if not chapters:
        chapters = extract_chapters_fallback(doc, body_left, body_right, body_size, resolved_title)
    doc.close()

    all_paras = [p for ch in chapters for p in ch["paragraphs"]]
    if not all_paras:
        print(f"Warning: No extractable text in {pdf_path.name}", file=sys.stderr)
        return None

    EXTRACTED_DIR.mkdir(parents=True, exist_ok=True)
    txt_out = EXTRACTED_DIR / f"{book_id}.txt"
    txt_out.write_text(
        "\n\n".join(f"=== {ch['roman']}: {ch['title']} ===\n\n" + "\n\n".join(ch["paragraphs"]) for ch in chapters),
        encoding="utf-8",
    )

    h = int(hashlib.md5(book_id.encode("utf-8")).hexdigest(), 16)
    palette = PALETTES[h % len(PALETTES)]
    motif = MOTIFS[h % len(MOTIFS)]
    total_words = sum(len(p.split()) for p in all_paras)
    first_quote = next((p for p in all_paras if 45 <= len(p) <= 170 and not WATERMARK_RE.search(p)), all_paras[0][:150])

    print(f"  -> {len(chapters)} chapters, {len(all_paras)} paragraphs, ~{total_words:,} words")
    book_entry = {
        "id": book_id,
        "title": resolved_title,
        "author": resolved_author,
        "year": resolved_year,
        "genre": genre,
        "themes": ["PDF Edition", "Personal Library"],
        "cover": {**palette, "motif": motif},
        "quote": first_quote,
        "synopsis": f"{resolved_title} by {resolved_author} ({len(chapters)} chapters, ~{total_words:,} words).",
        "chapters": chapters,
    }
    if cover_rel:
        book_entry["coverImage"] = cover_rel
    return book_entry


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract PDF novels with PyMuPDF and add them to Vellum.")
    parser.add_argument("pdf", nargs="*", help="Path(s) to PDF file(s)")
    parser.add_argument("--folder", help="Import all .pdf files inside a folder")
    parser.add_argument("--rebuild", action="store_true", help="Re-extract and replace previously imported PDF books")
    parser.add_argument("--title", help="Book title (overrides PDF metadata)")
    parser.add_argument("--author", help="Author name (overrides PDF metadata)")
    parser.add_argument("--year", type=int, help="Publication year")
    parser.add_argument(
        "--genre",
        default="Romance & Society",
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

    books: list[dict] = []
    for pdf_file in targets:
        book_obj = process_pdf(pdf_file, args.title, args.author, args.year, args.genre)
        if book_obj:
            books.append(book_obj)

    if books:
        added = upsert_books_in_novels_js(books, rebuild=args.rebuild)
        print(f"\nDone! Updated {NOVELS_JS_PATH.name} with {added} book(s).")


if __name__ == "__main__":
    main()
