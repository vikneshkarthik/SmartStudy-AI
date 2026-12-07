"""Document text extraction for PDF, PPTX and legacy PPT files."""
from __future__ import annotations

import pathlib
import re
from typing import Any

MAX_CHARS = 2_000_000


class ExtractionError(RuntimeError):
    pass


def clean_text(text: str) -> str:
    text = text.replace("\x00", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_pdf(path: pathlib.Path) -> dict[str, Any]:
    from pypdf import PdfReader

    reader = PdfReader(str(path))
    if reader.is_encrypted:
        try:
            reader.decrypt("")
        except Exception as exc:  # noqa: BLE001
            raise ExtractionError("This PDF is password protected and cannot be read.") from exc
    pages: list[str] = []
    for index, page in enumerate(reader.pages, start=1):
        try:
            content = page.extract_text() or ""
        except Exception:  # noqa: BLE001 - a single bad page should not fail the upload
            content = ""
        if content.strip():
            pages.append(f"[Page {index}]\n{content.strip()}")
    text = clean_text("\n\n".join(pages))[:MAX_CHARS]
    warning = ""
    if len(text) < 200:
        warning = (
            "Very little text could be read. This PDF is probably a scan of handwritten or image pages. "
            "Upload a text-based PDF or the original slides for reliable analysis."
        )
    return {"text": text, "pages": len(reader.pages), "warning": warning}


def extract_pptx(path: pathlib.Path) -> dict[str, Any]:
    from pptx import Presentation

    presentation = Presentation(str(path))
    slides: list[str] = []
    for index, slide in enumerate(presentation.slides, start=1):
        parts: list[str] = []
        for shape in slide.shapes:
            if getattr(shape, "has_text_frame", False) and shape.text_frame is not None:
                value = shape.text_frame.text.strip()
                if value:
                    parts.append(value)
            if getattr(shape, "has_table", False):
                try:
                    for row in shape.table.rows:
                        cells = [cell.text.strip() for cell in row.cells]
                        if any(cells):
                            parts.append(" | ".join(cells))
                except Exception:  # noqa: BLE001
                    continue
        try:
            if slide.has_notes_slide and slide.notes_slide.notes_text_frame is not None:
                notes = slide.notes_slide.notes_text_frame.text.strip()
                if notes:
                    parts.append(f"Speaker notes: {notes}")
        except Exception:  # noqa: BLE001
            pass
        if parts:
            slides.append(f"[Slide {index}]\n" + "\n".join(parts))
    text = clean_text("\n\n".join(slides))[:MAX_CHARS]
    warning = "" if len(text) > 200 else "The slides contained mostly images, so little text was extracted."
    return {"text": text, "pages": len(presentation.slides), "warning": warning}


def extract_legacy_ppt(path: pathlib.Path) -> dict[str, Any]:
    """Best-effort text recovery from a legacy binary .ppt (OLE) container.

    Legacy PowerPoint stores slide text inside the "PowerPoint Document" stream.
    We read that stream and recover printable text runs. Conversion to .pptx in
    PowerPoint gives much better fidelity, which we tell the student.
    """
    try:
        import olefile
    except ImportError as exc:  # pragma: no cover
        raise ExtractionError("Legacy .ppt support is unavailable on this server.") from exc

    if not olefile.isOleFile(str(path)):
        raise ExtractionError("This file is not a readable PowerPoint document.")
    with olefile.OleFileIO(str(path)) as ole:
        if not ole.exists("PowerPoint Document"):
            raise ExtractionError("No slide text stream was found in this .ppt file.")
        data = ole.openstream("PowerPoint Document").read()

    runs: list[str] = []
    for match in re.finditer(rb"(?:[\x20-\x7e]\x00){4,}", data):
        try:
            value = match.group().decode("utf-16-le", errors="ignore").strip()
        except Exception:  # noqa: BLE001
            continue
        if value:
            runs.append(value)
    for match in re.finditer(rb"[\x20-\x7e]{6,}", data):
        value = match.group().decode("latin-1", errors="ignore").strip()
        if value:
            runs.append(value)

    filtered: list[str] = []
    for run in runs:
        letters = sum(ch.isalpha() for ch in run)
        if letters < 3 or len(run) > 400:
            continue
        if run.lower().startswith(("microsoft", "arial", "calibri", "times new roman", "wingdings")):
            continue
        filtered.append(run)
    text = clean_text("\n".join(filtered))[:MAX_CHARS]
    warning = (
        "Legacy .ppt text recovery is approximate. For the best analysis, save the file as .pptx "
        "and upload it again."
    )
    return {"text": text, "pages": 0, "warning": warning}


def extract_text(path: pathlib.Path) -> dict[str, Any]:
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        return extract_pdf(path)
    if suffix == ".pptx":
        return extract_pptx(path)
    if suffix == ".ppt":
        return extract_legacy_ppt(path)
    if suffix in {".txt", ".md"}:
        return {"text": clean_text(path.read_text(encoding="utf-8", errors="ignore"))[:MAX_CHARS], "pages": 1, "warning": ""}
    raise ExtractionError("Only PDF, PPT and PPTX files are supported.")


def split_chunks(text: str, size: int = 1200) -> list[str]:
    paragraphs = [p.strip() for p in re.split(r"\n{2,}|\n(?=\[Page )|\n(?=\[Slide )", text) if p.strip()]
    chunks: list[str] = []
    current = ""
    for paragraph in paragraphs:
        if len(current) + len(paragraph) > size and current:
            chunks.append(current.strip())
            current = paragraph
        else:
            current += "\n" + paragraph
    if current.strip():
        chunks.append(current.strip())
    return chunks
