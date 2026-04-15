from __future__ import annotations

import html
import os
import re
import textwrap
from io import BytesIO
from typing import Iterable
from zipfile import ZIP_DEFLATED, ZipFile


def _escape_xml(value: str) -> str:
    return html.escape(value or "", quote=False)


def _normalize_lines(content: str) -> list[str]:
    return str(content or "").replace("\r\n", "\n").split("\n")


def _iter_blocks(content: str) -> Iterable[dict[str, object]]:
    lines = _normalize_lines(content)
    index = 0

    while index < len(lines):
        line = lines[index].rstrip()
        if not line.strip():
            index += 1
            continue

        heading = re.match(r"^(#{1,6})\s+(.*)$", line)
        if heading:
            yield {"type": "heading", "level": len(heading.group(1)), "text": heading.group(2).strip()}
            index += 1
            continue

        list_match = re.match(r"^\s*([-*]|\d+\.)\s+(.*)$", line)
        if list_match:
            ordered = bool(re.match(r"^\d+\.$", list_match.group(1)))
            items: list[str] = []
            while index < len(lines):
                current = lines[index].rstrip()
                item_match = re.match(r"^\s*([-*]|\d+\.)\s+(.*)$", current)
                if not item_match:
                    break
                items.append(item_match.group(2).strip())
                index += 1
            yield {"type": "list", "ordered": ordered, "items": items}
            continue

        paragraph: list[str] = []
        while index < len(lines) and lines[index].strip():
            paragraph.append(lines[index].strip())
            index += 1
        yield {"type": "paragraph", "text": "\n".join(paragraph)}


def _docx_paragraph(text: str, style: str | None = None) -> str:
    paragraphs = []
    for part in str(text or "").split("\n"):
        escaped = _escape_xml(part)
        style_xml = f"<w:pPr><w:pStyle w:val=\"{style}\"/></w:pPr>" if style else ""
        text_xml = f"<w:r><w:t xml:space=\"preserve\">{escaped}</w:t></w:r>" if escaped else "<w:r />"
        paragraphs.append(f"<w:p>{style_xml}{text_xml}</w:p>")
    return "".join(paragraphs)


def _resolve_pdf_font_path() -> str | None:
    candidates = [
        os.getenv("MTS_PDF_FONT_PATH", "").strip(),
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/dejavu/DejaVuSans.ttf",
        "/Library/Fonts/Arial Unicode.ttf",
        "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
        "/System/Library/Fonts/Supplemental/Arial Unicode MS.ttf",
    ]
    for candidate in candidates:
        if candidate and os.path.exists(candidate):
            return candidate
    return None


def build_docx_bytes(title: str, content: str) -> bytes:
    body_parts = []
    for block in _iter_blocks(content):
        block_type = block["type"]
        if block_type == "heading":
            level = min(int(block["level"]), 3)
            body_parts.append(_docx_paragraph(str(block["text"]), f"Heading{level}"))
        elif block_type == "list":
            bullet = "1." if block.get("ordered") else "•"
            for item in block.get("items", []):
                body_parts.append(_docx_paragraph(f"{bullet} {item}"))
        else:
            body_parts.append(_docx_paragraph(str(block["text"])))

    document_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas"
 xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
 xmlns:v="urn:schemas-microsoft-com:vml"
 xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing"
 xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
 xmlns:w10="urn:schemas-microsoft-com:office:word"
 xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
 xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"
 xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup"
 xmlns:wpi="http://schemas.microsoft.com/office/word/2010/wordprocessingInk"
 xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml"
 xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"
 mc:Ignorable="w14 wp14">
  <w:body>
    {''.join(body_parts)}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>"""

    content_types_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>"""
    rels_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>"""
    document_rels_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>"""
    styles_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="34"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>
</w:styles>"""
    core_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
 xmlns:dc="http://purl.org/dc/elements/1.1/"
 xmlns:dcterms="http://purl.org/dc/terms/"
 xmlns:dcmitype="http://purl.org/dc/dcmitype/"
 xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>{_escape_xml(title)}</dc:title>
  <dc:creator>MWS GPT Hub</dc:creator>
</cp:coreProperties>"""
    app_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"
 xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>MWS GPT Hub</Application>
</Properties>"""

    buffer = BytesIO()
    with ZipFile(buffer, "w", compression=ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", content_types_xml)
        archive.writestr("_rels/.rels", rels_xml)
        archive.writestr("word/document.xml", document_xml)
        archive.writestr("word/_rels/document.xml.rels", document_rels_xml)
        archive.writestr("word/styles.xml", styles_xml)
        archive.writestr("docProps/core.xml", core_xml)
        archive.writestr("docProps/app.xml", app_xml)
    return buffer.getvalue()


def build_pdf_bytes(title: str, content: str) -> bytes:
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.utils import simpleSplit
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont
        from reportlab.pdfgen import canvas
    except ImportError:
        lines = [
            line
            for block in _iter_blocks(content)
            for line in (
                [str(block.get("text", "")).upper()] if block["type"] == "heading"
                else [f"{'1.' if block.get('ordered') else '-'} {item}" for item in block.get("items", [])]
                if block["type"] == "list"
                else str(block.get("text", "")).split("\n")
            )
        ]
        wrapped: list[str] = []
        for line in lines:
            if not line:
                wrapped.append("")
                continue
            wrapped.extend(textwrap.wrap(line, width=92) or [""])

        content_stream = ["BT", "/F1 12 Tf", "50 792 Td", "16 TL"]
        first_line = True
        for line in wrapped[:180]:
            escaped = str(line).replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
            if first_line:
                content_stream.append(f"({escaped}) Tj")
                first_line = False
            else:
                content_stream.append(f"T* ({escaped}) Tj")
        content_stream.append("ET")
        stream_text = "\n".join(content_stream).encode("latin-1", errors="replace")

        objects = [
            b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
            b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
            b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj",
            b"4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
            b"5 0 obj << /Length %d >> stream\n%s\nendstream endobj" % (len(stream_text), stream_text),
        ]

        buffer = BytesIO()
        buffer.write(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        offsets = [0]
        for obj in objects:
            offsets.append(buffer.tell())
            buffer.write(obj + b"\n")
        xref_start = buffer.tell()
        buffer.write(f"xref\n0 {len(offsets)}\n".encode("ascii"))
        buffer.write(b"0000000000 65535 f \n")
        for offset in offsets[1:]:
            buffer.write(f"{offset:010d} 00000 n \n".encode("ascii"))
        buffer.write(
            f"trailer << /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_start}\n%%EOF".encode("ascii")
        )
        return buffer.getvalue()

    font_name = "Helvetica"
    font_path = _resolve_pdf_font_path()
    if font_path:
        font_name = "MTSPdfUnicode"
        try:
            pdfmetrics.getFont(font_name)
        except KeyError:
            pdfmetrics.registerFont(TTFont(font_name, font_path))

    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4
    left = 56
    top = height - 64
    current_y = top

    def ensure_space(lines_needed: int = 1, font_size: int = 12, leading: int = 18) -> None:
        nonlocal current_y
        needed = lines_needed * leading + font_size
        if current_y - needed < 56:
            pdf.showPage()
            current_y = top

    def draw_wrapped(text: str, *, font_size: int = 12, leading: int = 18) -> None:
        nonlocal current_y
        chunks = simpleSplit(str(text or ""), font_name, font_size, width - (left * 2)) or [""]
        ensure_space(len(chunks), font_size=font_size, leading=leading)
        pdf.setFont(font_name, font_size)
        for chunk in chunks:
            pdf.drawString(left, current_y, chunk)
            current_y -= leading

    pdf.setTitle(title)
    for block in _iter_blocks(content):
        block_type = block["type"]
        if block_type == "heading":
            current_y -= 8
            draw_wrapped(str(block.get("text", "")), font_size=15, leading=20)
            current_y -= 2
            continue
        if block_type == "list":
            for item in block.get("items", []):
                marker = "1." if block.get("ordered") else "•"
                draw_wrapped(f"{marker} {item}", font_size=12, leading=18)
            current_y -= 4
            continue
        for paragraph_line in str(block.get("text", "")).split("\n"):
            draw_wrapped(paragraph_line, font_size=12, leading=18)
        current_y -= 4

    pdf.save()
    return buffer.getvalue()


def export_document(title: str, content: str, fmt: str) -> tuple[bytes, str, str]:
    normalized = str(fmt or "docx").strip().lower()
    if normalized == "docx":
        return (
            build_docx_bytes(title, content),
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "docx",
        )
    if normalized == "pdf":
        return build_pdf_bytes(title, content), "application/pdf", "pdf"
    if normalized == "md":
        return str(content or "").encode("utf-8"), "text/markdown; charset=utf-8", "md"
    raise ValueError(f"Unsupported export format: {fmt}")
