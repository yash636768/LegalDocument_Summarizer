from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Dict, List, Optional, Tuple
import zipfile

import fitz  # PyMuPDF
from docx import Document

from app.models.schemas import ClauseNode


ARTICLE_RE = re.compile(
    r"^(?:ARTICLE\s+[IVXLC\d]+|SCHEDULE\s+[A-Z\d]+|EXHIBIT\s+[A-Z\d]+)\b[:.\-\s]*(.*)$",
    re.IGNORECASE,
)
SECTION_RE = re.compile(
    r"^(\d+(?:\.\d+){0,3})\s+([A-Z][^\n]{1,120})$"
)
INLINE_SECTION_RE = re.compile(
    r"^(\d+(?:\.\d+){1,3})\s+([A-Z][A-Za-z0-9\s,&/\-()]{2,80}?)(?:\.|\:)\s+(.*)$"
)
SUBCLAUSE_RE = re.compile(
    r"^\(([a-z]|[ivxlc]+)\)\s+(.*)$",
    re.IGNORECASE,
)
CROSS_REF_RE = re.compile(
    r"\b(?:Section|Clause|Article|Schedule|Exhibit)\s+\d+(?:\.\d+)*(?:\([a-z0-9]+\))?|\b(?:Schedule|Exhibit)\s+[A-Z]\b",
    re.IGNORECASE,
)
QUOTED_TERM_RE = re.compile(r'["\u201c]([A-Z][A-Za-z0-9\s\-]{1,50})["\u201d]')
CAPITALIZED_TERM_RE = re.compile(r"\b([A-Z][a-zA-Z0-9]+(?:\s+[A-Z][a-zA-Z0-9]+){0,3})\b")


def _slugify_node_id(prefix: str, section_num: str, counter: int) -> str:
    clean = re.sub(r"[^a-zA-Z0-9]+", "_", section_num).strip("_").lower()
    if clean:
        return f"{prefix}_{clean}"
    return f"{prefix}_node_{counter}"


def _extract_cross_references(text: str) -> List[str]:
    refs = CROSS_REF_RE.findall(text)
    seen: List[str] = []
    for r in refs:
        norm = " ".join(r.split())
        if norm not in seen:
            seen.append(norm)
    return seen


def _extract_defined_terms_used(text: str) -> List[str]:
    terms: List[str] = []
    for m in QUOTED_TERM_RE.findall(text):
        t = m.strip()
        if t not in terms:
            terms.append(t)
    # Also capture multi-word capitalized terms likely to be defined terms
    for m in CAPITALIZED_TERM_RE.findall(text):
        t = m.strip()
        if len(t) > 3 and " " in t and t not in terms:
            # Skip common sentence starters/legal boilerplate
            if t.lower() not in {
                "master services",
                "effective date",
                "united states",
                "indian contract",
                "force majeure",
            }:
                terms.append(t)
    return terms[:25]


def _sort_blocks_reading_order(blocks: list, page_width: float) -> list:
    """Sort PDF text blocks in natural reading order, handling 2-column layouts."""
    if not blocks:
        return []
    mid_x = page_width / 2.0
    left_col = []
    right_col = []
    full_width = []

    for b in blocks:
        x0, y0, x1, y1 = b[0], b[1], b[2], b[3]
        width = x1 - x0
        if width > page_width * 0.55 or (x0 < mid_x and x1 > mid_x + 20):
            full_width.append(b)
        elif x1 <= mid_x + 15:
            left_col.append(b)
        else:
            right_col.append(b)

    # Heuristic: if both columns have substantial blocks, read full_width top, then left, then right
    if len(left_col) >= 3 and len(right_col) >= 3:
        full_width.sort(key=lambda b: (round(b[1], 1), b[0]))
        left_col.sort(key=lambda b: (round(b[1], 1), b[0]))
        right_col.sort(key=lambda b: (round(b[1], 1), b[0]))
        return full_width + left_col + right_col

    all_blocks = sorted(blocks, key=lambda b: (round(b[1] / 8.0) * 8.0, b[0]))
    return all_blocks


def _extract_pdf_lines(file_path: Path) -> Tuple[int, List[Dict]]:
    """
    Extract lines with normalized bounding boxes [x0, y0, x1, y1] from PDF.
    Uses PyMuPDF (fitz) with table detection and OCR fallback for scanned pages.
    """
    doc = fitz.open(str(file_path))
    page_count = len(doc)
    lines: List[Dict] = []

    for page_idx in range(page_count):
        page = doc[page_idx]
        page_num = page_idx + 1
        pw = max(page.rect.width, 1.0)
        ph = max(page.rect.height, 1.0)

        # Detect tables on the page
        table_bboxes: List[Tuple[float, float, float, float]] = []
        try:
            tables = page.find_tables()
            for tbl in tables.tables:
                table_bboxes.append(tbl.bbox)
                rows = tbl.extract()
                table_text = "\n".join(
                    " | ".join((cell or "").strip() for cell in row)
                    for row in rows
                    if any(cell and cell.strip() for cell in row)
                )
                if table_text.strip():
                    x0, y0, x1, y1 = tbl.bbox
                    lines.append(
                        {
                            "text": table_text.strip(),
                            "page_number": page_num,
                            "bbox": [
                                round(max(0.0, x0 / pw), 4),
                                round(max(0.0, y0 / ph), 4),
                                round(min(1.0, x1 / pw), 4),
                                round(min(1.0, y1 / ph), 4),
                            ],
                            "is_table": True,
                        }
                    )
        except Exception:
            pass

        text_dict = page.get_text("dict")
        raw_blocks = []
        for blk in text_dict.get("blocks", []):
            if blk.get("type", 0) != 0:
                continue
            bx0, by0, bx1, by1 = blk["bbox"]
            # Skip blocks inside already-extracted tables
            in_table = any(
                bx0 >= tx0 - 4 and by0 >= ty0 - 4 and bx1 <= tx1 + 4 and by1 <= ty1 + 4
                for tx0, ty0, tx1, ty1 in table_bboxes
            )
            if in_table:
                continue
            raw_blocks.append((bx0, by0, bx1, by1, blk))

        # Scanned PDF OCR fallback if page has virtually no text
        if not raw_blocks and not table_bboxes:
            try:
                tp = page.get_textpage_ocr(flags=0, language="eng", dpi=200, full=True)
                ocr_text = page.get_text("text", textpage=tp)
                if ocr_text.strip():
                    for idx_line, ln in enumerate(ocr_text.splitlines()):
                        if ln.strip():
                            y0_norm = round(min(0.95, 0.05 + idx_line * 0.02), 4)
                            lines.append(
                                {
                                    "text": ln.strip(),
                                    "page_number": page_num,
                                    "bbox": [0.06, y0_norm, 0.94, round(min(0.99, y0_norm + 0.018), 4)],
                                    "is_table": False,
                                }
                            )
                continue
            except Exception:
                # If Tesseract is not installed on host, extract whatever text exists
                plain = page.get_text("text")
                for idx_line, ln in enumerate(plain.splitlines()):
                    if ln.strip():
                        lines.append(
                            {
                                "text": ln.strip(),
                                "page_number": page_num,
                                "bbox": [0.06, 0.08, 0.94, 0.12],
                                "is_table": False,
                            }
                        )
                continue

        ordered_blocks = _sort_blocks_reading_order(raw_blocks, pw)
        for _, _, _, _, blk in ordered_blocks:
            for line in blk.get("lines", []):
                spans = line.get("spans", [])
                line_text = "".join(s.get("text", "") for s in spans).strip()
                if not line_text:
                    continue
                # Filter repetitive page footers like "Page 1 of 8"
                if re.match(r"^Page\s+\d+\s+of\s+\d+$", line_text, re.IGNORECASE):
                    continue
                lx0, ly0, lx1, ly1 = line["bbox"]
                lines.append(
                    {
                        "text": line_text,
                        "page_number": page_num,
                        "bbox": [
                            round(max(0.0, lx0 / pw), 4),
                            round(max(0.0, ly0 / ph), 4),
                            round(min(1.0, lx1 / pw), 4),
                            round(min(1.0, ly1 / ph), 4),
                        ],
                        "is_table": False,
                    }
                )

    doc.close()
    return page_count, lines


def _extract_docx_lines(file_path: Path) -> Tuple[int, List[Dict]]:
    """
    Extract paragraphs, tables, and XML <w:ins> / <w:del> Track Changes from DOCX.
    Synthesizes normalized bounding boxes so the UI viewer can still highlight clauses.
    """
    doc = Document(str(file_path))
    lines: List[Dict] = []

    # Parse raw XML for Track Changes (<w:ins> / <w:del>)
    track_notes: Dict[int, str] = {}
    try:
        with zipfile.ZipFile(str(file_path), "r") as zf:
            xml_bytes = zf.read("word/document.xml")
            root = ET.fromstring(xml_bytes)
            ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
            for p_idx, p_el in enumerate(root.findall(".//w:body/w:p", ns)):
                ins_texts = [
                    "".join(t.text or "" for t in ins.findall(".//w:t", ns))
                    for ins in p_el.findall(".//w:ins", ns)
                ]
                del_texts = [
                    "".join(t.text or "" for t in d.findall(".//w:delText", ns))
                    for d in p_el.findall(".//w:del", ns)
                ]
                parts = []
                if any(ins_texts):
                    parts.append(f"[INSERTED: {' '.join(t for t in ins_texts if t)}]")
                if any(del_texts):
                    parts.append(f"[DELETED: {' '.join(t for t in del_texts if t)}]")
                if parts:
                    track_notes[p_idx] = " ".join(parts)
    except Exception:
        pass

    approx_lines_per_page = 36
    line_counter = 0

    for p_idx, para in enumerate(doc.paragraphs):
        txt = para.text.strip()
        if p_idx in track_notes:
            txt = f"{txt} {track_notes[p_idx]}".strip()
        if not txt:
            continue
        page_num = (line_counter // approx_lines_per_page) + 1
        pos_in_page = line_counter % approx_lines_per_page
        y0 = round(0.06 + (pos_in_page / approx_lines_per_page) * 0.86, 4)
        y1 = round(min(0.96, y0 + 0.022), 4)
        lines.append(
            {
                "text": txt,
                "page_number": page_num,
                "bbox": [0.08, y0, 0.92, y1],
                "is_table": False,
            }
        )
        line_counter += 1

    for tbl in doc.tables:
        rows = []
        for row in tbl.rows:
            cells = [c.text.strip().replace("\n", " ") for c in row.cells]
            if any(cells):
                rows.append(" | ".join(cells))
        if rows:
            page_num = (line_counter // approx_lines_per_page) + 1
            pos_in_page = line_counter % approx_lines_per_page
            y0 = round(0.06 + (pos_in_page / approx_lines_per_page) * 0.86, 4)
            y1 = round(min(0.96, y0 + 0.08), 4)
            lines.append(
                {
                    "text": "\n".join(rows),
                    "page_number": page_num,
                    "bbox": [0.08, y0, 0.92, y1],
                    "is_table": True,
                }
            )
            line_counter += 3

    page_count = max(1, (line_counter // approx_lines_per_page) + 1)
    return page_count, lines


def _build_ast_from_lines(lines: List[Dict]) -> Tuple[List[ClauseNode], List[ClauseNode]]:
    """
    Reconstruct legal hierarchy (Article -> Section -> Sub-clause) using a numbering state machine.
    Returns (hierarchical_tree, flat_nodes).
    """
    roots: List[ClauseNode] = []
    flat_nodes: List[ClauseNode] = []

    current_article: Optional[ClauseNode] = None
    current_section: Optional[ClauseNode] = None
    current_subclause: Optional[ClauseNode] = None
    preamble_node: Optional[ClauseNode] = None

    counter = 0

    def _register_node(node: ClauseNode, parent: Optional[ClauseNode]) -> None:
        flat_nodes.append(node)
        if parent is not None:
            parent.children.append(node)
        else:
            roots.append(node)

    def _append_line(target: ClauseNode, line: Dict) -> None:
        if target.full_text:
            target.full_text = f"{target.full_text}\n{line['text']}"
        else:
            target.full_text = line["text"]
        if line["bbox"]:
            # Merge consecutive bboxes on the same page if vertically adjacent, else append
            if (
                target.bboxes
                and target.page_number == line["page_number"]
                and abs(target.bboxes[-1][3] - line["bbox"][1]) < 0.025
                and abs(target.bboxes[-1][0] - line["bbox"][0]) < 0.08
            ):
                prev = target.bboxes[-1]
                target.bboxes[-1] = [
                    min(prev[0], line["bbox"][0]),
                    min(prev[1], line["bbox"][1]),
                    max(prev[2], line["bbox"][2]),
                    max(prev[3], line["bbox"][3]),
                ]
            else:
                target.bboxes.append(line["bbox"])

    for line in lines:
        txt = line["text"].strip()
        if not txt:
            continue

        art_m = ARTICLE_RE.match(txt)
        sec_m = SECTION_RE.match(txt)
        inline_sec_m = INLINE_SECTION_RE.match(txt)
        sub_m = SUBCLAUSE_RE.match(txt)

        if art_m and len(txt) < 130:
            counter += 1
            node = ClauseNode(
                node_id=_slugify_node_id("art", txt[:30], counter),
                parent_id=None,
                article_title=txt,
                section_number=txt.split(":")[0].strip(),
                heading=art_m.group(1).strip() or txt,
                full_text=txt,
                page_number=line["page_number"],
                bboxes=[line["bbox"]],
                is_table=line["is_table"],
            )
            _register_node(node, None)
            current_article = node
            current_section = None
            current_subclause = None
            continue

        if inline_sec_m:
            sec_num = inline_sec_m.group(1).strip()
            heading = inline_sec_m.group(2).strip()
            counter += 1
            parent = current_article
            if "." in sec_num and current_section and sec_num.startswith(current_section.section_number + "."):
                parent = current_section
            node = ClauseNode(
                node_id=_slugify_node_id("sec", sec_num, counter),
                parent_id=parent.node_id if parent else None,
                article_title=current_article.article_title if current_article else "General",
                section_number=sec_num,
                heading=heading,
                full_text=txt,
                page_number=line["page_number"],
                bboxes=[line["bbox"]],
                is_table=line["is_table"],
            )
            _register_node(node, parent)
            if parent == current_article or parent is None:
                current_section = node
                current_subclause = None
            else:
                current_subclause = node
            continue

        if sec_m and len(txt) < 130:
            sec_num = sec_m.group(1).strip()
            heading = sec_m.group(2).strip()
            counter += 1
            parent = current_article
            if "." in sec_num and current_section and sec_num.startswith(current_section.section_number + "."):
                parent = current_section
            node = ClauseNode(
                node_id=_slugify_node_id("sec", sec_num, counter),
                parent_id=parent.node_id if parent else None,
                article_title=current_article.article_title if current_article else "General",
                section_number=sec_num,
                heading=heading,
                full_text=txt,
                page_number=line["page_number"],
                bboxes=[line["bbox"]],
                is_table=line["is_table"],
            )
            _register_node(node, parent)
            if parent == current_article or parent is None:
                current_section = node
                current_subclause = None
            else:
                current_subclause = node
            continue

        if sub_m and (current_section or current_article):
            sub_label = f"({sub_m.group(1)})"
            parent = current_section or current_article
            sec_num = f"{parent.section_number}{sub_label}" if parent else sub_label
            counter += 1
            node = ClauseNode(
                node_id=_slugify_node_id("sub", sec_num, counter),
                parent_id=parent.node_id if parent else None,
                article_title=current_article.article_title if current_article else "General",
                section_number=sec_num,
                heading=f"Sub-clause {sub_label}",
                full_text=txt,
                page_number=line["page_number"],
                bboxes=[line["bbox"]],
                is_table=line["is_table"],
            )
            _register_node(node, parent)
            current_subclause = node
            continue

        # Continuation line: attach to most specific active node
        target = current_subclause or current_section or current_article
        if target is None:
            if preamble_node is None:
                counter += 1
                preamble_node = ClauseNode(
                    node_id="preamble_0",
                    parent_id=None,
                    article_title="Preamble & Recitals",
                    section_number="Preamble",
                    heading="Agreement Header & Recitals",
                    full_text="",
                    page_number=line["page_number"],
                    bboxes=[],
                )
                _register_node(preamble_node, None)
            target = preamble_node

        _append_line(target, line)

    # Enrich all nodes with defined_terms_used & cross_references
    for node in flat_nodes:
        node.defined_terms_used = _extract_defined_terms_used(node.full_text)
        node.cross_references = _extract_cross_references(node.full_text)

    return roots, flat_nodes


def parse_contract_file(file_path: Path) -> Tuple[int, List[ClauseNode], List[ClauseNode]]:
    """
    Parse a PDF or DOCX contract into (page_count, ast_tree, flat_clauses).
    """
    ext = file_path.suffix.lower()
    if ext == ".docx":
        page_count, lines = _extract_docx_lines(file_path)
    else:
        page_count, lines = _extract_pdf_lines(file_path)

    ast_tree, flat_clauses = _build_ast_from_lines(lines)
    return page_count, ast_tree, flat_clauses
