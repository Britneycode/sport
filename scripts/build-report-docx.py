# -*- coding: utf-8 -*-
"""Generate the Assignment 2 Word process record from real repo files and verified screenshots."""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Iterable

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SHOTS_CONFIG = Path(__file__).resolve().parent / "report-shots.json"
DEFAULT_OUT = ROOT / "docs" / "第2次作业-运动健身小程序完善-过程记录.docx"

FONT_BODY = "微软雅黑"
FONT_CODE = "Consolas"

COLOR_NAVY = "000000"
COLOR_BLUE = "000000"
COLOR_SLATE = "000000"
COLOR_TEXT = "000000"
COLOR_MUTED = "000000"
COLOR_BORDER = "666666"
COLOR_CODE_BG = "FFFFFF"
COLOR_CODE_ACCENT = "666666"
COLOR_PROMPT_BG = "FFFFFF"
COLOR_PROMPT_ACCENT = "666666"
COLOR_TBL_HEADER = "FFFFFF"
COLOR_TBL_ALT = "FFFFFF"


# ---------- Source extraction helpers ----------

def read_text(rel_path: str) -> str:
    path = ROOT / rel_path
    if not path.is_file():
        raise FileNotFoundError(f"Missing required source file: {path}")
    return path.read_text(encoding="utf-8")


def strip_json_comments(raw: str) -> str:
    no_block = re.sub(r"/\*[\s\S]*?\*/", "", raw)
    return re.sub(r"^\s*//.*$", "", no_block, flags=re.MULTILINE)


def parse_json_file(rel_path: str):
    return json.loads(strip_json_comments(read_text(rel_path)))


def extract_brace_block(src: str, anchor_pattern: str, include_trailing: str = ";,") -> str | None:
    """Extract a balanced `{ ... }` statement/function starting at `anchor_pattern`."""
    match = re.search(anchor_pattern, src, flags=re.MULTILINE)
    if not match:
        return None
    line_start = src.rfind("\n", 0, match.start()) + 1
    idx = src.rfind("{", match.start(), match.end())
    if idx == -1:
        idx = src.find("{", match.start())
    if idx == -1:
        return None

    depth = 0
    i = idx
    n = len(src)
    in_str: str | None = None
    in_line_comment = False
    in_block_comment = False

    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ""

        if in_line_comment:
            if ch == "\n":
                in_line_comment = False
            i += 1
            continue
        if in_block_comment:
            if ch == "*" and nxt == "/":
                in_block_comment = False
                i += 2
                continue
            i += 1
            continue
        if in_str:
            if ch == "\\":
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
            continue

        if ch == "/" and nxt == "/":
            in_line_comment = True
            i += 2
            continue
        if ch == "/" and nxt == "*":
            in_block_comment = True
            i += 2
            continue
        if ch in ("'", '"', "`"):
            in_str = ch
            i += 1
            continue

        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                end = i + 1
                while end < n and src[end] in include_trailing:
                    end += 1
                return _dedent_block(src[line_start:end])
        i += 1
    return None


def extract_paren_block(src: str, anchor_pattern: str, include_trailing: str = ";,") -> str | None:
    """Extract a balanced `( ... )` call like `onLoad(...)` or `onMounted(...)`."""
    match = re.search(anchor_pattern, src, flags=re.MULTILINE)
    if not match:
        return None
    line_start = src.rfind("\n", 0, match.start()) + 1
    idx = src.rfind("(", match.start(), match.end())
    if idx == -1:
        idx = src.find("(", match.start())
    if idx == -1:
        return None

    depth = 0
    i = idx
    n = len(src)
    in_str: str | None = None
    in_line_comment = False
    in_block_comment = False

    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ""

        if in_line_comment:
            if ch == "\n":
                in_line_comment = False
            i += 1
            continue
        if in_block_comment:
            if ch == "*" and nxt == "/":
                in_block_comment = False
                i += 2
                continue
            i += 1
            continue
        if in_str:
            if ch == "\\":
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
            continue

        if ch == "/" and nxt == "/":
            in_line_comment = True
            i += 2
            continue
        if ch == "/" and nxt == "*":
            in_block_comment = True
            i += 2
            continue
        if ch in ("'", '"', "`"):
            in_str = ch
            i += 1
            continue

        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                end = i + 1
                while end < n and src[end] in include_trailing:
                    end += 1
                return _dedent_block(src[line_start:end])
        i += 1
    return None


def extract_tag_block(src: str, start_pattern: str, tag_name: str) -> str | None:
    """Extract an XML/Vue template tag block `<tag_name ...>...</tag_name>`."""
    match = re.search(start_pattern, src)
    if not match:
        return None
    line_start = src.rfind("\n", 0, match.start()) + 1
    open_re = re.compile(rf"<{tag_name}\b[^>]*>|</{tag_name}>")
    depth = 0
    for m in open_re.finditer(src, match.start()):
        token = m.group(0)
        if token.startswith("</"):
            depth -= 1
            if depth == 0:
                return _dedent_block(src[line_start:m.end()])
        elif not token.endswith("/>"):
            depth += 1
    return None


def extract_lines_matching(src: str, pattern: str) -> str | None:
    lines = [line.strip() for line in src.splitlines() if re.search(pattern, line)]
    return "\n".join(lines) if lines else None


def _dedent_block(block: str) -> str:
    lines = block.rstrip().splitlines()
    non_empty = [len(l) - len(l.lstrip(" \t")) for l in lines if l.strip()]
    trim = min(non_empty) if non_empty else 0
    return "\n".join(l[trim:] if len(l) >= trim else l for l in lines)


def extract_const_blocks_containing(src: str, needle: str) -> list[str]:
    """Extract arrow-function `const <name> = (...) => { ... }` blocks whose body contains `needle`."""
    found: list[str] = []
    pattern = r"^\s*const\s+\w+\s*=\s*(?:async\s*)?\([^)]*\)\s*=>\s*\{"
    for match in re.finditer(pattern, src, flags=re.MULTILINE):
        block = extract_brace_block(src[match.start():], r"^[^\n]*=>\s*\{")
        if block and needle in block and not any(block in existing for existing in found):
            found.append(block)
    return found


# ---------- OOXML / python-docx styling helpers ----------

def set_run_font(
    run,
    ascii_font: str = FONT_BODY,
    east_asia_font: str = FONT_BODY,
    size_pt: float | None = None,
    bold: bool | None = None,
    italic: bool | None = None,
    color_hex: str | None = None,
) -> None:
    if size_pt is not None:
        run.font.size = Pt(size_pt)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    if color_hex is not None:
        run.font.color.rgb = RGBColor.from_string(color_hex)
    run.font.name = ascii_font
    rPr = run._r.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    rFonts.set(qn("w:ascii"), ascii_font)
    rFonts.set(qn("w:hAnsi"), ascii_font)
    rFonts.set(qn("w:eastAsia"), east_asia_font)
    rFonts.set(qn("w:cs"), ascii_font)


def set_style_font(style, ascii_font: str, east_asia_font: str, size_pt: float, bold: bool = False, color_hex: str = COLOR_TEXT) -> None:
    style.font.name = ascii_font
    style.font.size = Pt(size_pt)
    style.font.bold = bold
    style.font.color.rgb = RGBColor.from_string(color_hex)
    rPr = style._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    rFonts.set(qn("w:ascii"), ascii_font)
    rFonts.set(qn("w:hAnsi"), ascii_font)
    rFonts.set(qn("w:eastAsia"), east_asia_font)
    rFonts.set(qn("w:cs"), ascii_font)


def set_cell_shading(cell, fill_hex: str) -> None:
    # No background fill per user preference
    return


def set_cell_margins(cell, top: int = 80, bottom: int = 80, left: int = 120, right: int = 120) -> None:
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = tcPr.find(qn("w:tcMar"))
    if tcMar is None:
        tcMar = OxmlElement("w:tcMar")
        tcPr.append(tcMar)
    for side, val in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
        node = tcMar.find(qn(f"w:{side}"))
        if node is None:
            node = OxmlElement(f"w:{side}")
            tcMar.append(node)
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")


def set_cell_borders(cell, top=None, bottom=None, left=None, right=None) -> None:
    tcPr = cell._tc.get_or_add_tcPr()
    tcBorders = tcPr.find(qn("w:tcBorders"))
    if tcBorders is None:
        tcBorders = OxmlElement("w:tcBorders")
        tcPr.append(tcBorders)
    for side, spec in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
        if spec is None:
            continue
        val, sz, color = spec
        node = tcBorders.find(qn(f"w:{side}"))
        if node is None:
            node = OxmlElement(f"w:{side}")
            tcBorders.append(node)
        node.set(qn("w:val"), val)
        node.set(qn("w:sz"), str(sz))
        node.set(qn("w:space"), "0")
        node.set(qn("w:color"), color)


def set_row_cant_split(row) -> None:
    trPr = row._tr.get_or_add_trPr()
    if trPr.find(qn("w:cantSplit")) is None:
        trPr.append(OxmlElement("w:cantSplit"))


def set_row_header(row) -> None:
    trPr = row._tr.get_or_add_trPr()
    if trPr.find(qn("w:tblHeader")) is None:
        trPr.append(OxmlElement("w:tblHeader"))


def set_table_borders(table, color: str = COLOR_BORDER, sz: int = 4) -> None:
    tblPr = table._tbl.tblPr
    tblBorders = tblPr.find(qn("w:tblBorders"))
    if tblBorders is None:
        tblBorders = OxmlElement("w:tblBorders")
        tblPr.append(tblBorders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        node = tblBorders.find(qn(f"w:{edge}"))
        if node is None:
            node = OxmlElement(f"w:{edge}")
            tblBorders.append(node)
        node.set(qn("w:val"), "single")
        node.set(qn("w:sz"), str(sz))
        node.set(qn("w:space"), "0")
        node.set(qn("w:color"), color)


def set_table_width_dxa(table, width_dxa: int) -> None:
    tblPr = table._tbl.tblPr
    tblW = tblPr.find(qn("w:tblW"))
    if tblW is None:
        tblW = OxmlElement("w:tblW")
        tblPr.append(tblW)
    tblW.set(qn("w:w"), str(width_dxa))
    tblW.set(qn("w:type"), "dxa")


def add_heading_bottom_border(paragraph, color: str = "CBD5E1") -> None:
    pPr = paragraph._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "6")
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), color)
    pBdr.append(bottom)
    # Keep OOXML schema order: pBdr goes before spacing/ind
    spacing = pPr.find(qn("w:spacing"))
    if spacing is not None:
        spacing.addprevious(pBdr)
    else:
        pPr.append(pBdr)


class ReportBuilder:
    def __init__(self) -> None:
        self.doc = Document()
        self._configure_page_and_styles()

    def _configure_page_and_styles(self) -> None:
        section = self.doc.sections[0]
        section.page_width = Cm(21.0)
        section.page_height = Cm(29.7)
        section.top_margin = Cm(2.2)
        section.bottom_margin = Cm(2.2)
        section.left_margin = Cm(2.4)
        section.right_margin = Cm(2.4)
        # Usable width: 21.0 - 4.8 = 16.2 cm ≈ 9185 dxa
        self.content_width_cm = 16.2
        self.content_width_dxa = int(round(16.2 * 567))

        styles = self.doc.styles
        normal = styles["Normal"]
        set_style_font(normal, FONT_BODY, FONT_BODY, 10.5, bold=False, color_hex=COLOR_TEXT)
        normal.paragraph_format.line_spacing = 1.35
        normal.paragraph_format.space_before = Pt(0)
        normal.paragraph_format.space_after = Pt(4)

        h1 = styles["Heading 1"]
        set_style_font(h1, FONT_BODY, FONT_BODY, 15.0, bold=True, color_hex=COLOR_NAVY)
        h1.paragraph_format.space_before = Pt(14)
        h1.paragraph_format.space_after = Pt(6)
        h1.paragraph_format.keep_with_next = True

        h2 = styles["Heading 2"]
        set_style_font(h2, FONT_BODY, FONT_BODY, 12.5, bold=True, color_hex=COLOR_BLUE)
        h2.paragraph_format.space_before = Pt(10)
        h2.paragraph_format.space_after = Pt(4)
        h2.paragraph_format.keep_with_next = True

        h3 = styles["Heading 3"]
        set_style_font(h3, FONT_BODY, FONT_BODY, 11.0, bold=True, color_hex=COLOR_SLATE)
        h3.paragraph_format.space_before = Pt(7)
        h3.paragraph_format.space_after = Pt(3)
        h3.paragraph_format.keep_with_next = True

        if "List Bullet" in styles:
            lb = styles["List Bullet"]
            set_style_font(lb, FONT_BODY, FONT_BODY, 10.5, bold=False, color_hex=COLOR_TEXT)
            lb.paragraph_format.line_spacing = 1.3
            lb.paragraph_format.space_after = Pt(3)

    def h1(self, text: str) -> None:
        p = self.doc.add_heading(text, level=1)
        for run in p.runs:
            set_run_font(run, FONT_BODY, FONT_BODY, 15.0, bold=True, color_hex=COLOR_NAVY)

    def h2(self, text: str) -> None:
        p = self.doc.add_heading(text, level=2)
        for run in p.runs:
            set_run_font(run, FONT_BODY, FONT_BODY, 12.5, bold=True, color_hex=COLOR_BLUE)

    def h3(self, text: str) -> None:
        p = self.doc.add_heading(text, level=3)
        for run in p.runs:
            set_run_font(run, FONT_BODY, FONT_BODY, 11.0, bold=True, color_hex=COLOR_SLATE)

    def _add_rich_runs(self, p, text: str, size_pt: float, base_color: str = COLOR_TEXT) -> None:
        """Render inline `code` spans in monospace font without leaving literal backticks."""
        parts = re.split(r"(`[^`]+`)", text)
        for part in parts:
            if not part:
                continue
            if part.startswith("`") and part.endswith("`") and len(part) >= 2:
                r = p.add_run(part[1:-1])
                set_run_font(r, FONT_CODE, FONT_BODY, max(8.5, size_pt - 0.5), bold=False, color_hex=COLOR_NAVY)
            else:
                r = p.add_run(part)
                set_run_font(r, FONT_BODY, FONT_BODY, size_pt, bold=False, color_hex=base_color)

    def para(self, text: str, bold_prefix: str | None = None, space_after: float = 4.0) -> None:
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(space_after)
        p.paragraph_format.line_spacing = 1.35
        if bold_prefix:
            r_pre = p.add_run(bold_prefix)
            set_run_font(r_pre, FONT_BODY, FONT_BODY, 10.5, bold=True, color_hex=COLOR_TEXT)
        self._add_rich_runs(p, text, 10.5, COLOR_TEXT)

    def bullet(self, text: str, bold_prefix: str | None = None) -> None:
        p = self.doc.add_paragraph(style="List Bullet")
        p.paragraph_format.line_spacing = 1.3
        p.paragraph_format.space_after = Pt(2.5)
        if bold_prefix:
            r_pre = p.add_run(bold_prefix)
            set_run_font(r_pre, FONT_BODY, FONT_BODY, 10.5, bold=True, color_hex=COLOR_TEXT)
        self._add_rich_runs(p, text, 10.5, COLOR_TEXT)

    def cover(self, seq: str, student_id: str, name: str) -> None:
        p_title = self.doc.add_paragraph()
        p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_title.paragraph_format.space_before = Pt(6)
        p_title.paragraph_format.space_after = Pt(4)
        r_t = p_title.add_run("运动健身小程序及后台管理页面完善")
        set_run_font(r_t, FONT_BODY, FONT_BODY, 20.0, bold=True, color_hex=COLOR_NAVY)

        p_sub = self.doc.add_paragraph()
        p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_sub.paragraph_format.space_after = Pt(12)
        r_s = p_sub.add_run("第 2 次作业过程记录")
        set_run_font(r_s, FONT_BODY, FONT_BODY, 14.0, bold=True, color_hex=COLOR_BLUE)

        rows = [
            ("课程作业", "第 2 次作业 —— 完善运动健身小程序及后台管理页面"),
            ("涉及项目", "AI运动健身管理后台（uni-admin + Vue3 + uniCloud）、运动健身（uni-app 微信小程序）"),
            ("完成日期", "2026 年 11 月 23 日"),
            ("学生信息", f"序号：{seq}    学号：{student_id}    姓名：{name}"),
        ]
        tbl = self.doc.add_table(rows=len(rows), cols=2)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl.autofit = False
        set_table_width_dxa(tbl, self.content_width_dxa)
        set_table_borders(tbl, COLOR_BORDER, sz=4)
        w_left = int(self.content_width_dxa * 0.22)
        w_right = self.content_width_dxa - w_left
        for idx, (label, val) in enumerate(rows):
            row = tbl.rows[idx]
            set_row_cant_split(row)
            c0, c1 = row.cells[0], row.cells[1]
            c0.width = Cm(self.content_width_cm * 0.22)
            c1.width = Cm(self.content_width_cm * 0.78)
            _set_cell_width_dxa(c0, w_left)
            _set_cell_width_dxa(c1, w_right)
            set_cell_shading(c0, "EEF2FF")
            set_cell_shading(c1, "FFFFFF")
            set_cell_margins(c0, 80, 80, 120, 120)
            set_cell_margins(c1, 80, 80, 120, 120)
            p0 = c0.paragraphs[0]
            p0.paragraph_format.space_after = Pt(0)
            r0 = p0.add_run(label)
            set_run_font(r0, FONT_BODY, FONT_BODY, 10.0, bold=True, color_hex=COLOR_NAVY)
            p1 = c1.paragraphs[0]
            p1.paragraph_format.space_after = Pt(0)
            r1 = p1.add_run(val)
            set_run_font(r1, FONT_BODY, FONT_BODY, 10.0, bold=False, color_hex=COLOR_TEXT)

        sp = self.doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(6)

    def table(self, headers: list[str], rows: Iterable[list[str]], col_ratios: list[float] | None = None) -> None:
        row_list = list(rows)
        tbl = self.doc.add_table(rows=1 + len(row_list), cols=len(headers))
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl.autofit = False
        set_table_width_dxa(tbl, self.content_width_dxa)
        set_table_borders(tbl, COLOR_BORDER, sz=4)

        ratios = col_ratios or [1.0 / len(headers)] * len(headers)
        widths_dxa = [int(self.content_width_dxa * r) for r in ratios]
        widths_dxa[-1] += self.content_width_dxa - sum(widths_dxa)

        hdr_row = tbl.rows[0]
        set_row_header(hdr_row)
        set_row_cant_split(hdr_row)
        for ci, text in enumerate(headers):
            cell = hdr_row.cells[ci]
            cell.width = Cm(self.content_width_cm * ratios[ci])
            _set_cell_width_dxa(cell, widths_dxa[ci])
            set_cell_shading(cell, COLOR_TBL_HEADER)
            set_cell_margins(cell, 90, 90, 110, 110)
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.2
            r = p.add_run(text)
            set_run_font(r, FONT_BODY, FONT_BODY, 9.5, bold=True, color_hex=COLOR_TEXT)

        for ri, row_vals in enumerate(row_list):
            row = tbl.rows[ri + 1]
            set_row_cant_split(row)
            bg = COLOR_TBL_ALT if ri % 2 == 1 else "FFFFFF"
            for ci, text in enumerate(row_vals):
                cell = row.cells[ci]
                cell.width = Cm(self.content_width_cm * ratios[ci])
                _set_cell_width_dxa(cell, widths_dxa[ci])
                set_cell_shading(cell, bg)
                set_cell_margins(cell, 75, 75, 110, 110)
                p = cell.paragraphs[0]
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.25
                self._add_rich_runs(p, text, 9.0, COLOR_TEXT)

        sp = self.doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(4)

    def code_block(self, code: str, title: str | None = None) -> None:
        clean = code.strip("\r\n")
        line_count = clean.count("\n") + 1
        tbl = self.doc.add_table(rows=1, cols=1)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl.autofit = False
        set_table_width_dxa(tbl, self.content_width_dxa)
        row = tbl.rows[0]
        if line_count <= 36:
            set_row_cant_split(row)

        cell = row.cells[0]
        cell.width = Cm(self.content_width_cm)
        _set_cell_width_dxa(cell, self.content_width_dxa)
        set_cell_shading(cell, COLOR_CODE_BG)
        set_cell_margins(cell, 90, 90, 140, 120)
        set_cell_borders(
            cell,
            top=("single", 4, COLOR_BORDER),
            bottom=("single", 4, COLOR_BORDER),
            right=("single", 4, COLOR_BORDER),
            left=("single", 4, COLOR_BORDER),
        )

        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(2 if title else 0)
        p.paragraph_format.line_spacing = 1.15

        if title:
            r_hdr = p.add_run(title)
            set_run_font(r_hdr, FONT_BODY, FONT_BODY, 8.5, bold=True, color_hex=COLOR_MUTED)
            p_code = cell.add_paragraph()
            p_code.paragraph_format.space_before = Pt(0)
            p_code.paragraph_format.space_after = Pt(0)
            p_code.paragraph_format.line_spacing = 1.15
        else:
            p_code = p

        r_code = p_code.add_run(clean)
        set_run_font(r_code, FONT_CODE, FONT_BODY, 8.5, bold=False, color_hex=COLOR_TEXT)

        sp = self.doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(4)

    def prompt_box(self, prompt_text: str) -> None:
        clean = prompt_text.strip()
        tbl = self.doc.add_table(rows=1, cols=1)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl.autofit = False
        set_table_width_dxa(tbl, self.content_width_dxa)
        row = tbl.rows[0]
        set_row_cant_split(row)

        cell = row.cells[0]
        cell.width = Cm(self.content_width_cm)
        _set_cell_width_dxa(cell, self.content_width_dxa)
        set_cell_shading(cell, COLOR_PROMPT_BG)
        set_cell_margins(cell, 90, 90, 150, 130)
        set_cell_borders(
            cell,
            top=("single", 4, COLOR_BORDER),
            bottom=("single", 4, COLOR_BORDER),
            right=("single", 4, COLOR_BORDER),
            left=("single", 4, COLOR_BORDER),
        )

        p_lbl = cell.paragraphs[0]
        p_lbl.paragraph_format.space_before = Pt(0)
        p_lbl.paragraph_format.space_after = Pt(3)
        r_lbl = p_lbl.add_run("【AI 辅助提示词】")
        set_run_font(r_lbl, FONT_BODY, FONT_BODY, 9.5, bold=True, color_hex=COLOR_BLUE)

        p_txt = cell.add_paragraph()
        p_txt.paragraph_format.space_before = Pt(0)
        p_txt.paragraph_format.space_after = Pt(0)
        p_txt.paragraph_format.line_spacing = 1.3
        r_txt = p_txt.add_run(clean)
        set_run_font(r_txt, FONT_BODY, FONT_BODY, 9.5, bold=False, color_hex=COLOR_TEXT)

        sp = self.doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(5)

    def figure(self, image_path: Path, caption: str, width_inches: float = 2.6) -> None:
        p_img = self.doc.add_paragraph()
        p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_img.paragraph_format.space_before = Pt(4)
        p_img.paragraph_format.space_after = Pt(3)
        p_img.paragraph_format.keep_with_next = True
        run = p_img.add_run()
        run.add_picture(str(image_path), width=Inches(width_inches))

        p_cap = self.doc.add_paragraph()
        p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_cap.paragraph_format.space_before = Pt(0)
        p_cap.paragraph_format.space_after = Pt(8)
        r_cap = p_cap.add_run(caption)
        set_run_font(r_cap, FONT_BODY, FONT_BODY, 9.0, bold=False, color_hex=COLOR_MUTED)

    def end_marker(self) -> None:
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(12)
        p.paragraph_format.space_after = Pt(4)
        r = p.add_run("—— 全文完 ——")
        set_run_font(r, FONT_BODY, FONT_BODY, 10.0, bold=False, color_hex=COLOR_MUTED)

    def save(self, out_path: Path) -> None:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        self.doc.save(str(out_path))


def _set_cell_width_dxa(cell, width_dxa: int) -> None:
    tcPr = cell._tc.get_or_add_tcPr()
    tcW = tcPr.find(qn("w:tcW"))
    if tcW is None:
        tcW = OxmlElement("w:tcW")
        tcPr.insert(0, tcW)
    tcW.set(qn("w:w"), str(width_dxa))
    tcW.set(qn("w:type"), "dxa")


# ---------- Shots loading ----------

def load_verified_shots(config_path: Path) -> list[tuple[Path, str, float]]:
    if not config_path.is_file():
        return []
    raw = json.loads(config_path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        raise ValueError(f"Shots config must be a JSON array: {config_path}")

    shots: list[tuple[Path, str, float]] = []
    for item in raw:
        if not isinstance(item, dict) or "path" not in item:
            continue
        p = Path(str(item["path"]))
        candidates = [p] if p.is_absolute() else [config_path.parent / p, ROOT / p]
        resolved = next((c.resolve() for c in candidates if c.is_file()), None)
        if resolved is None:
            print(f"[warn] shot file missing, skipped: {item['path']}", file=sys.stderr)
            continue
        caption = str(item.get("caption") or resolved.name)
        width_inches = float(item.get("widthInches", 2.6))
        shots.append((resolved, caption, width_inches))
    return shots


# ---------- Document content builder ----------

def collect_source_excerpts() -> dict[str, str]:
    menus_raw = parse_json_file("AI运动健身管理后台/uniCloud-aliyun/database/opendb-admin-menus.init_data.json")
    menu_entries = [m for m in menus_raw if m.get("menu_id") in {"course_management", "course_list", "course_category"}]

    admin_list_src = read_text("AI运动健身管理后台/pages/sport-course/list.vue")
    course_form_src = read_text("AI运动健身管理后台/pages/sport-course/course-form.vue")
    validator_src = read_text("AI运动健身管理后台/js_sdk/validator/sport-course.js")
    profile_src = read_text("运动健身/pages/profile/profile.vue")
    display_name_src = read_text("运动健身/common/display-name.js")
    course_detail_src = read_text("运动健身/pages/course-detail/course-detail.vue")
    course_obj_src = read_text("运动健身/uniCloud-aliyun/cloudfunctions/sport-course/index.obj.js")
    courses_src = read_text("运动健身/pages/courses/courses.vue")
    category_list_src = read_text("AI运动健身管理后台/pages/sport-category/list.vue")

    admin_course_schema = parse_json_file("AI运动健身管理后台/uniCloud-aliyun/database/sport-course.schema.json")
    mini_course_schema = parse_json_file("运动健身/uniCloud-aliyun/database/sport-course.schema.json")
    if set(admin_course_schema["properties"]) != set(mini_course_schema["properties"]):
        raise ValueError("sport-course.schema.json differs between admin and miniapp")
    if admin_course_schema["permission"] != mini_course_schema["permission"]:
        raise ValueError("sport-course.schema.json permissions differ between admin and miniapp")

    admin_cat_schema = parse_json_file("AI运动健身管理后台/uniCloud-aliyun/database/sport-category.schema.json")
    cat_init_raw = read_text("AI运动健身管理后台/uniCloud-aliyun/database/sport-category.init_data.json")
    admin_pages = parse_json_file("AI运动健身管理后台/pages.json")
    cat_page_entry = [p for p in admin_pages.get("pages", []) if p.get("path") == "pages/sport-category/list"]

    # Profile top & settings/logout excerpts (handles pre- and post-fix files cleanly)
    profile_banner_line = extract_lines_matching(profile_src, r'class="profile-banner"') or ""
    profile_top_refs = extract_lines_matching(profile_src, r"const\s+(headerTop|statusBarHeight)\s*=") or ""
    profile_mounted = extract_paren_block(profile_src, r"onMounted\s*\(") or ""
    profile_empty_summary = extract_paren_block(profile_src, r"const\s+createEmptySummary\s*=[^\n]*=>\s*\(") or extract_brace_block(profile_src, r"(const|function)\s+createEmptySummary\b")
    profile_settings = extract_brace_block(profile_src, r"const\s+onSettings\s*=") or ""
    profile_set_nick = extract_brace_block(profile_src, r"const\s+onSetNickname\s*=") or ""
    profile_logout = extract_brace_block(profile_src, r"const\s+onLogout\s*=") or ""
    profile_name_tpl = extract_tag_block(profile_src, r'<view class="profile-name-wrap">', "view") or ""

    # Course detail excerpts
    detail_actions_line = extract_lines_matching(course_detail_src, r'class="detail-actions"') or ""
    detail_top_refs = extract_lines_matching(course_detail_src, r"const\s+(headerTop|statusBarHeight)\s*=") or ""
    detail_mounted = extract_paren_block(course_detail_src, r"onMounted\s*\(") or ""
    detail_onload = extract_paren_block(course_detail_src, r"onLoad\s*\(") or ""
    detail_phases = extract_paren_block(course_detail_src, r"const\s+phases\s*=\s*computed\s*\(") or ""
    detail_lesson_img = extract_brace_block(course_detail_src, r"const\s+lessonImageUrl\s*=") or ""
    detail_temp_urls = extract_const_blocks_containing(course_detail_src, "getTempFileURL")
    detail_section_title = extract_lines_matching(course_detail_src, r"共\s*\{\{.*phases\.length") or ""
    detail_has_lessons = extract_lines_matching(course_detail_src, r"const\s+(hasLessons|hasCustomLessons|phasesLabel)\s*=") or ""

    course_schema_excerpt = {
        "permission": admin_course_schema["permission"],
        "category": admin_course_schema["properties"]["category"],
        "lessons": admin_course_schema["properties"]["lessons"],
    }

    profile_nav_parts = [p for p in (profile_empty_summary, profile_settings, profile_set_nick, profile_logout) if p]
    profile_capsule_parts = [p for p in (profile_banner_line, profile_top_refs, profile_mounted) if p]
    detail_capsule_parts = [p for p in (detail_actions_line, detail_top_refs, detail_mounted) if p]
    detail_phases_parts = [
        p for p in [detail_section_title, detail_has_lessons, detail_phases, detail_lesson_img, *detail_temp_urls] if p
    ]

    return {
        "menus_json": json.dumps(menu_entries, ensure_ascii=False, indent=2),
        "admin_list_category_col": extract_lines_matching(admin_list_src, r"item\.category") or "",
        "admin_list_load_cat": extract_brace_block(admin_list_src, r"^\s*loadCategoryFilter\s*\(\s*\)\s*\{") or "",
        "admin_list_resolve_cover": extract_brace_block(admin_list_src, r"^\s*resolveCoverUrls\s*\([^)]*\)\s*\{") or "",
        "form_load_categories": extract_brace_block(course_form_src, r"const\s+loadCategories\s*=") or "",
        "form_build_draft": extract_brace_block(course_form_src, r"const\s+buildDraftData\s*=") or "",
        "form_build_lessons": extract_brace_block(course_form_src, r"const\s+buildLessons\s*=") or "",
        "form_normalize_lesson": extract_brace_block(course_form_src, r"const\s+normalizeLessonImage\s*=") or "",
        "form_set_data": extract_brace_block(course_form_src, r"const\s+setFormData\s*=[^\n]*=>\s*\{") or "",
        "form_lessons_card": extract_tag_block(course_form_src, r'<uni-card title="训练动作"', "uni-card") or "",
        "validator_category": extract_brace_block(validator_src, r'"category"\s*:') or "",
        "validator_fields": extract_lines_matching(validator_src, r"^const COURSE_(DETAIL|LIST)_FIELDS") or "",
        "profile_nav_code": "\n\n".join(profile_nav_parts),
        "profile_capsule_code": "\n\n".join(profile_capsule_parts),
        "profile_name_tpl": profile_name_tpl,
        "display_name_fn": extract_brace_block(display_name_src, r"export\s+function\s+displayNameOf") or display_name_src,
        "course_schema_excerpt": json.dumps(course_schema_excerpt, ensure_ascii=False, indent=2),
        "course_obj_whitelist": extract_brace_block(course_obj_src, r"const\s+COURSE_FIELDS\s*=") or "",
        "course_obj_detail": extract_brace_block(course_obj_src, r"async\s+getDetail\s*\(") or "",
        "detail_capsule_code": "\n\n".join(detail_capsule_parts),
        "detail_onload": detail_onload,
        "detail_phases_code": "\n\n".join(detail_phases_parts),
        "category_schema_json": json.dumps(admin_cat_schema, ensure_ascii=False, indent=2),
        "category_init_json": cat_init_raw.strip(),
        "category_counts": extract_brace_block(category_list_src, r"const\s+loadCourseCounts\s*=") or "",
        "category_submit": extract_brace_block(category_list_src, r"const\s+submitForm\s*=") or "",
        "category_delete": extract_brace_block(category_list_src, r"const\s+confirmDelete\s*=") or "",
        "admin_pages_category": json.dumps(cat_page_entry, ensure_ascii=False, indent=2),
        "courses_load_filters": extract_brace_block(courses_src, r"const\s+loadFilters\s*=") or "",
    }


def build_document(seq: str, student_id: str, name: str, shots_config: Path, out_path: Path) -> None:
    ex = collect_source_excerpts()
    shots = load_verified_shots(shots_config)

    rb = ReportBuilder()
    rb.cover(seq=seq, student_id=student_id, name=name)

    # 一、任务概述
    rb.h1("一、任务概述")
    rb.para(
        "本次作业依据《第2次作业任务说明书.docx》以及课程课件《10-完善登录和个人信息编辑.pdf》"
        "《11-新增数据库字段-训练动作.pdf》，围绕运动健身微信小程序（`运动健身/`）与管理后台"
        "（`AI运动健身管理后台/`）开展三项完善工作："
    )
    rb.bullet("任务 1：优化运动健身小程序后台课程管理菜单及页面（新增菜单、列表封面与动态分类筛选、表单同步）。")
    rb.bullet("任务 2：完善小程序端登录和个人信息编辑页面（跳转与退出清理、微信空昵称区分、自定义导航栏胶囊避让）。")
    rb.bullet("任务 3：为后台管理添加课程分类菜单与页面（新建 `sport-category` 表、分类增删改查、全链路 4 处动态联动），并完成前置的 `lessons` 训练动作字段全链路贯通。")
    rb.para(
        "开发过程中沿用课件示范的「AI 辅助开发」模式：定位并关联目标页面与 schema 文件，通过明确边界的提示词描述改造需求，再结合静态检查与真实运行现象迭代排障。"
    )

    # 二、准备工作：项目现状检查
    rb.h1("二、准备工作：项目现状检查")
    rb.para("开始编码前先核查两个项目目录、数据表 schema 及页面链路，明确各模块现状与待改造点：")
    rb.table(
        headers=["检查项", "现状与待改造点"],
        rows=[
            ["后台课程页面", "已有 `pages/sport-course/list.vue`、`add.vue`、`edit.vue`、`course-form.vue`，但分类选项与列表筛选写死，缺少 `lessons` 训练动作编辑卡片，列表封面图需将云存储 `fileID` 换取临时 URL。"],
            ["后台课程菜单", "`opendb-admin-menus.init_data.json` 中尚未配置课程管理菜单，需新增「课程管理」分组及「课程列表」「课程分类」子菜单。"],
            ["小程序登录与个人中心", "`profile.vue` 存在三处体验缺陷：未登录点击设置仅弹窗提示未跳转登录页、退出登录后未重置 `summary` 统计状态、微信小程序新用户 `nickname` 为空被误显示为「未登录」；此外 `profile.vue` 与 `course-detail.vue` 自定义导航栏右上角按钮可能与微信胶囊重叠。"],
            ["训练动作与详情接口", "`sport-course` 表缺少 `lessons` 字段；`course-detail.vue` 的「训练流程」硬编码三阶段；云对象 `sport-course` 原仅提供 `getList()`，详情页需拉整表再匹配。"],
            ["课程分类与双端 schema", "`sport-course.schema.json` 中 `category` 写死 5 个 `enum`，后台缺少独立分类管理页；且双端共用同一个 uniCloud 服务空间，云端每个集合只有一份 schema，两端文件与写权限必须严格一致。"],
        ],
        col_ratios=[0.24, 0.76],
    )

    # 三、任务 1：优化后台课程管理菜单及页面
    rb.h1("三、任务 1：优化后台课程管理菜单及页面")

    rb.h2("3.1 新增「课程管理」菜单")
    rb.para(
        "后台左侧菜单由 `opendb-admin-menus` 集合驱动，种子数据位于 `AI运动健身管理后台/uniCloud-aliyun/database/opendb-admin-menus.init_data.json`。"
        "在数组末尾追加一级分组菜单「课程管理」（`url` 留空，`sort: 150`），以及两个子菜单「课程列表」「课程分类」（`parent_id` 设为 `course_management`）。"
        "后台 `components/uni-data-menu/uni-data-menu.vue` 对 `admin` 角色跳过权限过滤，管理员登录后可直接看到这三条菜单。"
    )
    rb.code_block(ex["menus_json"], title="AI运动健身管理后台/uniCloud-aliyun/database/opendb-admin-menus.init_data.json（新增条目）")
    rb.prompt_box(
        "在 AI运动健身管理后台 的 uniCloud-aliyun/database/opendb-admin-menus.init_data.json 中新增菜单："
        "一级分组「课程管理」（menu_id=course_management，icon=admin-icons-doc，sort=150，url 为空），"
        "下挂子菜单「课程列表」（url=/pages/sport-course/list，sort=1）与「课程分类」（url=/pages/sport-category/list，sort=2）。"
    )

    rb.h2("3.2 课程列表页优化")
    rb.para(
        "修改 `AI运动健身管理后台/pages/sport-course/list.vue`：移除写死的分类筛选项与 `category_valuetotext` 映射，"
        "改为在 `onLoad` 时调用 `loadCategoryFilter()` 动态查询 `sport-category` 表；分类列直接展示 `item.category || '-'`；"
        "同时增加 `resolveCoverUrls(data)` 在列表加载后批量调用 `uniCloud.getTempFileURL` 将云存储 `fileID` 换取临时 HTTPS 链接，保证封面缩略图与预览正常显示。"
    )
    rb.code_block(
        "\n\n".join(filter(None, [ex["admin_list_category_col"], ex["admin_list_load_cat"], ex["admin_list_resolve_cover"]])),
        title="AI运动健身管理后台/pages/sport-course/list.vue",
    )
    rb.prompt_box(
        "优化 AI运动健身管理后台/pages/sport-course/list.vue：课程分类列改为直接显示 item.category || '-'，"
        "在 onLoad 中调用 loadCategoryFilter() 从 sport-category 表按 sort 升序动态加载筛选项；"
        "并在 onqueryload 中通过 uniCloud.getTempFileURL 解析 cover_images 的 fileID 为临时链接以渲染封面缩略图。"
    )

    rb.h2("3.3 课程表单优化与校验同步")
    rb.para(
        "`AI运动健身管理后台/pages/sport-course/course-form.vue` 被 `add.vue` 和 `edit.vue` 共用。本次完成三项改进："
        "第一，`onMounted` 调用 `loadCategories()` 从 `sport-category` 表加载分类选项（建表前异常退回空数组，不阻塞编辑）；"
        "第二，加入「训练动作」卡片，`buildLessons()` 校验时长为正整数、拦截未上传完成的动作图片、在填了时长或图片却漏填动作名称时给出错误提示，并在未传图片时省略 `image` 键（避免写入 `null` 触发 schema `bsonType: \"object\"` 校验失败）；"
        "第三，`buildDraftData()` 保存本地新增草稿时一并过滤 `lessons` 中仍在上传的图片对象。"
    )
    rb.para(
        "同步修改 `AI运动健身管理后台/js_sdk/validator/sport-course.js`：移除 `category` 的固定 `range` 校验规则及 `enumConverter.category_valuetotext`，并在 `COURSE_DETAIL_FIELDS` 中补充 `lessons`，确保编辑页与复制页回显完整。"
    )
    rb.code_block(
        "\n\n".join(filter(None, [ex["form_load_categories"], ex["form_build_draft"], ex["form_build_lessons"]])),
        title="AI运动健身管理后台/pages/sport-course/course-form.vue",
    )
    rb.code_block(
        "\n\n".join(filter(None, [ex["validator_category"], ex["validator_fields"]])),
        title="AI运动健身管理后台/js_sdk/validator/sport-course.js",
    )
    rb.prompt_box(
        "更新 course-form.vue 与 js_sdk/validator/sport-course.js：表单分类改为 onMounted 动态读取 sport-category 表；"
        "buildLessons() 校验时长与图片上传状态，动作未配图片时不写入 image: null，填了时长或图片但漏填名称时给出提示；"
        "buildDraftData() 过滤 lessons 里仍在上传的图片；validator 去掉 category 固定 range 并在 COURSE_DETAIL_FIELDS 中加入 lessons。"
    )

    # 四、任务 2：完善登录和个人信息编辑页面
    rb.h1("四、任务 2：完善登录和个人信息编辑页面")

    rb.h2("4.1 核对与完善跳转和退出状态")
    rb.para(
        "对照课件《10-完善登录和个人信息编辑.pdf》逐项核对 `运动健身/pages/profile/profile.vue` 与 `uni_modules/uni-id-pages` 的链路："
        "个人资料编辑复用 `uni_modules/uni-id-pages/pages/userinfo/userinfo.vue`（经 `mutations.updateUserInfo` 修改昵称及 `uni-id-pages-avatar` 更新头像）。"
    )
    rb.para(
        "针对 `profile.vue` 原有不足进行完善：`onSettings()` 在未登录时直接跳转 `/uni_modules/uni-id-pages/pages/login/login-withoutpwd`，已登录时跳转 `userinfo`；"
        "`onLogout()` 在调用 `await mutations.logout()` 后，立即清空 `userInfo.value = {}`、`avatarUrl.value = FALLBACK_AVATAR` 并通过 `createEmptySummary()` 重置 `summary`，防止退出后再切回页面时短暂残留旧用户的训练统计与收藏数据。"
    )
    rb.code_block(ex["profile_nav_code"], title="运动健身/pages/profile/profile.vue（跳转、空摘要重置与退出登录）")
    rb.prompt_box(
        "完善运动健身/pages/profile/profile.vue：点击右上角设置按钮 onSettings() 时，若未登录则直接跳转至 "
        "/uni_modules/uni-id-pages/pages/login/login-withoutpwd，已登录则跳转 userinfo.vue；"
        "点击退出登录确认并执行 await mutations.logout() 后，立即重置 userInfo、avatarUrl 以及通过 createEmptySummary() 生成的 summary。"
    )

    rb.h2("4.2 修复「昵称为空显示未登录」缺陷")
    rb.para(
        "排查发现微信小程序端新用户登录成功后，个人中心顶部却显示「未登录」，与下方已渲染的等级进度条自相矛盾。"
        "查阅 `uni-id-co/module/login/login-by-weixin.js` 确认：仅当 `type === 'register' && weixinPlatform !== 'mp'` 时才拉取微信昵称；"
        "微信小程序端 `code2Session` 仅返回 `openid`，注册时 `nickname` 默认为空。"
    )
    rb.para(
        "为此新增纯函数模块 `运动健身/common/display-name.js`（`displayNameOf(userInfo)`）严格区分三种状态："
        "无 `_id` 显示「未登录」；有 `_id` 且有昵称显示昵称；有 `_id` 但昵称为空显示「微信用户」，并返回 `canSetNickname: true` 在页面渲染「点此设置昵称」引导跳转 `userinfo`。"
    )
    rb.code_block(ex["display_name_fn"], title="运动健身/common/display-name.js")
    if ex["profile_name_tpl"]:
        rb.code_block(ex["profile_name_tpl"], title="运动健身/pages/profile/profile.vue（昵称展示与引导绑定）")
    rb.prompt_box(
        "修复个人中心在微信小程序新用户 nickname 为空时误显示「未登录」的问题：新增 common/display-name.js 的纯函数 displayNameOf(userInfo)，"
        "按无 _id（未登录）、有昵称（显示昵称）、已登录无昵称（显示「微信用户」并展示「点此设置昵称」引导去 userinfo）三态区分，并在 profile.vue 接入。"
    )

    rb.h2("4.3 修复自定义导航栏胶囊遮挡")
    rb.para(
        "`运动健身/pages.json` 中 `profile` 与 `course-detail` 均采用 `navigationStyle: \"custom\"`。"
        "原代码仅使用 `statusBarHeight + 12` 或 `statusBarHeight + 16` 作为顶部偏移，在微信小程序真机或模拟器上，右上角设置图标（`.profile-settings`）与收藏按钮（`.detail-actions`）容易与右上角微信胶囊重叠。"
    )
    rb.para(
        "在两个页面的 `onMounted` 中调用 `uni.getMenuButtonBoundingClientRect()` 读取胶囊底部位置（`menuRect.bottom + 8`），"
        "计算安全的 `headerTop`（非小程序环境或获取失败时退回 `statusBarHeight` 计算值），并动态绑定到 `profile.vue` 的 `.profile-banner` `paddingTop` 与 `course-detail.vue` 的 `.detail-actions` `top`。"
    )
    rb.code_block(ex["profile_capsule_code"], title="运动健身/pages/profile/profile.vue（顶部安全距离计算）")
    rb.code_block(ex["detail_capsule_code"], title="运动健身/pages/course-detail/course-detail.vue（顶部按钮安全距离计算）")
    rb.prompt_box(
        "修复 profile.vue 与 course-detail.vue 自定义导航栏右上角按钮被微信胶囊遮挡的问题："
        "通过 uni.getMenuButtonBoundingClientRect() 计算 headerTop（取胶囊 bottom + 8 与状态栏兜底值），"
        "分别绑定到 profile.vue 的 .profile-banner paddingTop 与 course-detail.vue 的 .detail-actions top。"
    )

    # 五、任务 3（前置）：为课程新增训练动作数据库字段
    rb.h1("五、任务 3（前置）：为课程新增训练动作数据库字段")

    rb.h2("5.1 两端 schema 同步与共用服务空间约定")
    rb.para(
        "依据课件《11-新增数据库字段-训练动作.pdf》，AI 提供了「在 `sport-course` 表内嵌 `lessons` 数组」与「新建独立集合关联 `courseId`」两种方案。"
        "考虑到训练动作与课程强绑定且每门课动作数量较少，采用内嵌 `lessons` 数组方案（每项含 `name`、`duration`（秒）、`image` 对象），详情页一次查询即可完整读取（见 ADR 0001）。"
        "同时移除 `sport-course.schema.json` 中 `category` 的硬编码 `enum`，仅保留 `bsonType: \"string\"`。"
    )
    rb.para(
        "关键工程约定（ADR 0004）：`运动健身/` 与 `AI运动健身管理后台/` 绑定同一个 uniCloud 服务空间，云端每个集合只存在一份 schema。"
        "此前曾在后台端误用「下载所有 DB Schema」，将小程序端只读版（`create/update/delete: false`）拉回本地覆盖，导致后台全部写操作被云端拒绝。"
        "因此两端 `sport-course.schema.json` 必须保持完全一致，写权限统一为 `'admin' in auth.role || '...' in auth.permission`，后续仅在一端执行「上传 DB Schema」，禁止使用「下载所有 DB Schema」覆盖本地。"
    )
    rb.code_block(ex["course_schema_excerpt"], title="sport-course.schema.json（双端同步的 permission / category / lessons 定义）")

    rb.h2("5.2 后台课程表单训练动作卡片")
    rb.para(
        "在 `AI运动健身管理后台/pages/sport-course/course-form.vue` 的「数据概览」卡片之前增加「训练动作」编辑卡片，"
        "支持动态增删动作行，每行包含动作名称（最长 30 字）、时长（秒）、动作图片（`uni-file-picker` 单图上传）。"
        "回显阶段通过 `setFormData()` 与 `normalizeLessonImage()` 同时兼容历史纯 URL 字符串和云存储 `{url, fileID}` 对象；"
        "提交阶段由 `buildLessons()` 做完整性校验，并避免为无图动作写入 `image: null`。"
    )
    rb.code_block(
        "\n\n".join(filter(None, [ex["form_lessons_card"], ex["form_normalize_lesson"], ex["form_set_data"]])),
        title="AI运动健身管理后台/pages/sport-course/course-form.vue（训练动作卡片、图片规范化与编辑回显）",
    )
    rb.prompt_box(
        "在 sport-course.schema.json 新增 lessons 数组字段（每项包含 name、duration 秒、image 对象），并在后台 course-form.vue 中"
        "增加「训练动作」编辑卡片支持增删与单图上传，编辑回显时兼容 url 字符串与 {url, fileID} 对象，提交时过滤未完成上传并避免空图写入 image: null。"
    )

    rb.h2("5.3 小程序端云对象与课程详情页")
    rb.para(
        "修改 `运动健身/uniCloud-aliyun/cloudfunctions/sport-course/index.obj.js`："
        "在字段白名单 `COURSE_FIELDS` 中加入 `lessons: true`，并新增 `getDetail(courseId)` 方法按 `_id` 精确查询单门课程（传入空或非字符串直接返回 `{ course: null }` 不查库），"
        "替代详情页原来拉取全表再在前端 `find` 的写法。"
    )
    rb.para(
        "修改 `运动健身/pages/course-detail/course-detail.vue`：有 `id` 参数时调用 `getDetail(courseId)`，无参数时保留 `getList()[0]` 兜底；"
        "`phases` 计算属性优先读取 `course.lessons` 逐条渲染（补零序号、秒级时长、左侧缩略图），无动作配置时退回按总时长比例生成的三阶段（动态热身/主训练/放松拉伸）；"
        "标题右侧统计文案同步区分为「共 N 个动作」与「共 N 个阶段」；并通过 `uniCloud.getTempFileURL` 解析动作图片 `fileID`（兼容已有直链 `url`/`path`）。"
    )
    rb.code_block(
        "\n\n".join(filter(None, [ex["course_obj_whitelist"], ex["course_obj_detail"]])),
        title="运动健身/uniCloud-aliyun/cloudfunctions/sport-course/index.obj.js",
    )
    rb.code_block(
        "\n\n".join(filter(None, [ex["detail_onload"], ex["detail_phases_code"]])),
        title="运动健身/pages/course-detail/course-detail.vue",
    )
    rb.prompt_box(
        "在云对象 sport-course/index.obj.js 的 COURSE_FIELDS 白名单中添加 lessons 并新增 getDetail(courseId) 方法；"
        "在 course-detail.vue 中优先使用 getDetail 获取详情，训练流程区优先展示 lessons 数组并通过 uniCloud.getTempFileURL 解析动作图片 fileID，"
        "标题统计区分「个动作」与「个阶段」，未配置动作的课程保留三阶段兜底。"
    )

    # 六、任务 3：后台课程分类菜单及页面
    rb.h1("六、任务 3：后台课程分类菜单及页面")

    rb.h2("6.1 新建 sport-category 表")
    rb.para(
        "在两端 `uniCloud-aliyun/database/` 下同时新建完全一致的 `sport-category.schema.json`，包含 `name`（必填，1–20 字）、`sort`（排序权重，非负整数）、`description`（选填，不超过 100 字）和 `created_at`。"
        "权限设置 `read: true` 供小程序课程库免登录读取筛选条；`create`、`update`、`delete` 均配置 `'admin' in auth.role || '..._SPORT_CATEGORY' in auth.permission`，以支持管理后台客户端 `<unicloud-db>` / `uniCloud.database()` 直连写库。"
        "同时提供 `sport-category.init_data.json` 种子数据预置 5 个基础分类（燃脂、塑形、增肌、瑜伽、拉伸）。"
    )
    rb.code_block(ex["category_schema_json"], title="uniCloud-aliyun/database/sport-category.schema.json（双端一致）")
    rb.code_block(ex["category_init_json"], title="AI运动健身管理后台/uniCloud-aliyun/database/sport-category.init_data.json")

    rb.h2("6.2 pages/sport-category/list.vue 课程分类管理页")
    rb.para(
        "新建 `AI运动健身管理后台/pages/sport-category/list.vue` 并在 `AI运动健身管理后台/pages.json` 注册路由。"
        "页面使用 `<unicloud-db>` 按 `sort asc, created_at asc` 加载分类列表并支持按分类名称搜索；"
        "`loadCourseCounts()` 通过 `db.collection('sport-course').where({ category: _.in(names) }).field({ category: true }).limit(500).get()` 统计每个分类下的关联课程数；"
        "弹窗新增/修改时在 `submitForm()` 中执行同名查重（排除当前编辑记录 `_id`）；删除前 `confirmDelete()` 在确认弹窗中明确提示该分类下现存课程数量。"
    )
    rb.code_block(ex["admin_pages_category"], title="AI运动健身管理后台/pages.json（路由注册条目）")
    rb.code_block(
        "\n\n".join(filter(None, [ex["category_counts"], ex["category_submit"], ex["category_delete"]])),
        title="AI运动健身管理后台/pages/sport-category/list.vue",
    )
    rb.prompt_box(
        "在 AI运动健身管理后台 新建 pages/sport-category/list.vue 并注册到 pages.json：使用 unicloud-db 展示分类列表并支持名称搜索，"
        "统计每个分类关联的课程数，通过 uni-popup 弹窗完成新增与修改（提交前按名称查重），删除前弹窗提示关联课程数量。"
    )

    rb.h2("6.3 全链路 4 处动态联动")
    rb.para("分类数据化后，围绕 `sport-category` 的全链路共 4 处实现动态联动，彻底消除分类硬编码：")
    rb.table(
        headers=["环节 / 文件", "动态联动实现"],
        rows=[
            ["1. 双端数据表 schema\n`sport-course.schema.json`", "移除 `category` 字段的固定 `enum` 列表，仅保留 `bsonType: \"string\"`；修改或新增分类无需再改 schema。"],
            ["2. 后台表单与校验\n`course-form.vue` & `validator/sport-course.js`", "表单 `onMounted` 执行 `loadCategories()` 从 `sport-category` 加载复选框选项；校验文件移除 `category` 固定 `range` 与 `category_valuetotext`。"],
            ["3. 后台课程列表\n`pages/sport-course/list.vue`", "`onLoad` 执行 `loadCategoryFilter()` 动态填充列筛选下拉选项；表格列直接渲染 `{{item.category || '-'}}`。"],
            ["4. 小程序课程库\n`运动健身/pages/courses/courses.vue`", "`loadFilters()` 动态读取 `sport-category` 表生成筛选 chips（首项固定保留「全部」，不硬编码兜底分类名）。"],
        ],
        col_ratios=[0.34, 0.66],
    )
    rb.code_block(ex["courses_load_filters"], title="运动健身/pages/courses/courses.vue（动态加载分类筛选条）")

    # 七、测试与验证
    rb.h1("七、测试与验证")

    rb.h2("7.1 静态自动化检查")
    rb.para(
        "项目根目录下提供一键检查脚本 `node scripts/check-all.mjs`，改完代码后直接运行可覆盖 5 项静态与逻辑验证："
    )
    rb.table(
        headers=["检查脚本", "验证范围与通过标准"],
        rows=[
            ["`scripts/check-schema-sync.mjs`", "校验双端 8 个 `sport-*` schema 字段集完全一致、两端 `create/update/delete` 写权限均非 `false`、云对象 `COURSE_FIELDS` 无未知字段、后台 `COURSE_DETAIL_FIELDS` 覆盖全部 schema 字段、缩进全为 tab。"],
            ["`scripts/check-hardcode.mjs`", "扫描两端业务页面、云对象、validator 与 schema，确认不存在写死分类名数组、`category` `enum` 或残留 `category_valuetotext`。"],
            ["`scripts/check-cloud-object.mjs`", "以 mock db 驱动 `sport-course/index.obj.js`，验证 6 项断言：`getList`/`getDetail` 导出、`getDetail` 命中与空值返回 `null`、非法 id 不查库、`COURSE_FIELDS` 含 `lessons`、`getList` 升序及 `limit(100)`。"],
            ["`scripts/check-display-name.mjs`", "验证 `displayNameOf` 的 8 条状态断言及 `profile.vue` 页面真实接线断言（防止退回 `nickname || '未登录'`）。"],
            ["`scripts/check-vue.mjs`", "提取所有业务 `.vue` 文件的 `<script>` 段并用 `node --check` 完成语法检查。"],
        ],
        col_ratios=[0.34, 0.66],
    )

    rb.h2("7.2 HBuilderX 云端部署与手工验证步骤")
    rb.para("静态检查通过后，在 HBuilderX 中按以下顺序完成云端部署与端到端手工验证：")
    rb.bullet("① 上传 DB Schema：仅在一端右键 `sport-course.schema.json` 与 `sport-category.schema.json` 选择「上传 DB Schema」（切勿执行「下载所有 DB Schema」）。")
    rb.bullet("② 初始化种子数据：右键 `sport-category.init_data.json` 与 `opendb-admin-menus.init_data.json` 选择「初始化云数据库」（或于后台菜单管理核对三条课程菜单）。")
    rb.bullet("③ 上传部署云对象：在小程序端右键 `uniCloud-aliyun/cloudfunctions/sport-course` 执行「上传部署」；如遇微信登录异常，同步重新上传部署 `uni-config-center` 与 `uni-id-co`。")
    rb.bullet("④ 管理后台验证（运行到 Chrome）：检查左侧「课程管理」下「课程列表 / 课程分类」菜单；在分类页测试新增、同名查重拦截、修改及带课程数提示的删除；在课程表单添加含图片的训练动作并保存，回列表刷新后验证封面图、分类筛选与动作回显。")
    rb.bullet("⑤ 微信小程序验证（运行到微信开发者工具）：检查课程库动态分类筛选；打开课程详情核对 `lessons` 逐条展示、缩略图加载及「共 N 个动作」标题；检查个人中心无昵称显示「微信用户」与设置引导、编辑资料保存、退出登录后状态清空，以及胶囊与右上角按钮无重叠。")

    rb.h2("7.3 运行效果截图")
    if shots:
        rb.para(f"以下共嵌入 {len(shots)} 张实际运行验证截图（依据截图配置文件 `{shots_config.name}` 加载）：")
        for img_path, caption, width_in in shots:
            rb.figure(img_path, caption, width_inches=width_in)
    else:
        rb.para(
            "说明：本次构建未提供有效运行截图文件（`report-shots.json` 不存在或有效条目为空），"
            "此处未嵌入未验证的截图。完成实机或模拟器截图并配置 `scripts/report-shots.json` 后，重新运行 `scripts/build-report-docx.py` 即可自动插入对应图注与截图。"
        )

    rb.h2("7.4 排障与注意事项")
    rb.bullet("微信登录提示「获取线上账号失败」：按课件《10-完善登录和个人信息编辑.pdf》在 HBuilderX 中重新上传部署 `uni-config-center` 与 `uni-id-co`。", bold_prefix="微信登录异常：")
    rb.bullet("云存储图片加载失败或过期：后台 `list.vue` 通过 `resolveCoverUrls()`、小程序 `course-detail.vue` 通过 `uniCloud.getTempFileURL` 将 `fileID` 换取临时 HTTPS 链接；旧的纯 URL 字符串记录由兼容分支直接读取。", bold_prefix="图片临时链接：")
    rb.bullet("后台写操作报权限不足或字段丢失：检查是否误用「下载所有 DB Schema」覆写了本地 schema，可运行 `node scripts/sync-schema-permission.mjs` 对齐两端并重新上传。", bold_prefix="Schema 权限与同步：")
    rb.bullet("小程序读取不到新字段：确认 `sport-course/index.obj.js` 的 `COURSE_FIELDS` 白名单已包含该字段，且云对象已重新上传部署。", bold_prefix="云对象白名单：")

    # 八、改动文件清单
    rb.h1("八、改动文件清单")
    rb.para("本次作业涉及后台管理端、微信小程序端及过程文档共 17 个文件：")
    rb.table(
        headers=["端 / 所属位置", "文件路径", "主要改动说明"],
        rows=[
            ["管理后台", "`AI运动健身管理后台/uniCloud-aliyun/database/sport-course.schema.json`", "新增 `lessons` 字段；移除 `category` 固定 `enum`；保持 admin 可写与两端同步"],
            ["管理后台", "`AI运动健身管理后台/uniCloud-aliyun/database/sport-category.schema.json`", "新建：课程分类表 schema（`read: true`，`admin` 可写）"],
            ["管理后台", "`AI运动健身管理后台/uniCloud-aliyun/database/sport-category.init_data.json`", "新建：5 条默认分类种子数据（燃脂/塑形/增肌/瑜伽/拉伸）"],
            ["管理后台", "`AI运动健身管理后台/uniCloud-aliyun/database/opendb-admin-menus.init_data.json`", "追加 `course_management`、`course_list`、`course_category` 三条菜单"],
            ["管理后台", "`AI运动健身管理后台/pages.json`", "注册 `pages/sport-category/list` 页面路由"],
            ["管理后台", "`AI运动健身管理后台/pages/sport-category/list.vue`", "新建：课程分类增删改查、同名查重与关联课程数统计提示"],
            ["管理后台", "`AI运动健身管理后台/pages/sport-course/course-form.vue`", "分类选项动态加载；新增训练动作卡片；`buildLessons` 校验与草稿过滤上传中图片"],
            ["管理后台", "`AI运动健身管理后台/pages/sport-course/list.vue`", "`loadCategoryFilter` 动态筛选、列直接展示 `category`、`resolveCoverUrls` 换取临时链接"],
            ["管理后台", "`AI运动健身管理后台/js_sdk/validator/sport-course.js`", "移除 `category` 固定 `range` 与 `category_valuetotext`；`COURSE_DETAIL_FIELDS` 补 `lessons`"],
            ["微信小程序", "`运动健身/uniCloud-aliyun/database/sport-course.schema.json`", "与后台保持完全一致（含 `lessons`、去掉 `category` `enum`、统一写权限）"],
            ["微信小程序", "`运动健身/uniCloud-aliyun/database/sport-category.schema.json`", "与后台保持完全一致（开放 `read: true` 供课程库直连查询）"],
            ["微信小程序", "`运动健身/uniCloud-aliyun/cloudfunctions/sport-course/index.obj.js`", "`COURSE_FIELDS` 白名单加入 `lessons`；新增 `getDetail(courseId)` 精确查询"],
            ["微信小程序", "`运动健身/pages/course-detail/course-detail.vue`", "优先 `getDetail`；`lessons` 逐条展示及 `getTempFileURL` 解析、区分「个动作/个阶段」、胶囊避让"],
            ["微信小程序", "`运动健身/pages/courses/courses.vue`", "`loadFilters()` 动态读取 `sport-category` 生成筛选条"],
            ["微信小程序", "`运动健身/pages/profile/profile.vue`", "完善 `onSettings`/`onLogout` 状态清理、接入 `displayNameOf`、计算 `headerTop` 避让胶囊"],
            ["微信小程序", "`运动健身/common/display-name.js`", "新建：三态区分未登录 / 已设昵称 / 微信空昵称的纯函数"],
            ["过程文档", "`docs/第2次作业-运动健身小程序完善-过程记录.docx`", "本次作业过程记录 Word 文档"],
        ],
        col_ratios=[0.14, 0.46, 0.40],
    )

    rb.end_marker()
    rb.save(out_path)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build Assignment 2 process record Word document.")
    parser.add_argument("--seq", default="[待填写]", help="Student sequence number in class roster")
    parser.add_argument("--student-id", default="[待填写]", help="Student ID")
    parser.add_argument("--name", default="[待填写]", help="Student name")
    parser.add_argument("--shots-config", default=str(DEFAULT_SHOTS_CONFIG), help="Optional JSON file listing verified screenshots")
    parser.add_argument("--out", default=str(DEFAULT_OUT), help="Output .docx path")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    out_path = Path(args.out)
    shots_config = Path(args.shots_config)
    build_document(
        seq=args.seq,
        student_id=args.student_id,
        name=args.name,
        shots_config=shots_config,
        out_path=out_path,
    )
    print(f"Generated: {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
