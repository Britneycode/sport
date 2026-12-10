# -*- coding: utf-8 -*-
"""生成期中测试过程记录 Word 文档。

内容来源：main 分支真实源码（sport-user / profile.vue / training-plan.vue / schema），
以及对照《期中测试任务说明书》五项要求的完成说明。
运行：python scripts/build-midterm-report.py
输出：docs/期中测试-个人中心与训练计划功能完善-开发过程记录.docx
"""

from __future__ import annotations

import re
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor


ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "期中测试-个人中心与训练计划功能完善-开发过程记录.docx"

FONT_BODY = "微软雅黑"
FONT_CODE = "Consolas"

# 全黑文字 + 细边框表格、浅灰代码块（沿用第 3 次作业定稿的样式）
COLOR_TEXT = "000000"
COLOR_MUTED = "64748B"
COLOR_BORDER = "CBD5E1"
COLOR_CODE_BG = "F8FAFC"
COLOR_HEAD_BG = "EFF6FF"

OBJ = "运动健身/uniCloud-aliyun/cloudfunctions/sport-user/index.obj.js"
PLAN_VUE = "运动健身/pages/training-plan/training-plan.vue"
PROFILE_VUE = "运动健身/pages/profile/profile.vue"
CHECK = "scripts/check-training-plan.mjs"


# ---------- 源码抽取 ----------

def read_text(rel: str) -> str:
    p = ROOT / rel
    if not p.is_file():
        raise FileNotFoundError(p)
    return p.read_text(encoding="utf-8")


def extract_between(rel: str, start_pat: str, end_pat: str) -> str:
    """从匹配 start 的行开始，到匹配 end 的行（含）结束。"""
    lines = read_text(rel).splitlines()
    out, on = [], False
    for ln in lines:
        if not on and re.search(start_pat, ln):
            on = True
        if on:
            out.append(ln.rstrip())
            if re.search(end_pat, ln):
                break
    if not out:
        raise ValueError(f"anchor not found in {rel}: {start_pat}")
    return "\n".join(out)


def extract_block(rel: str, start_pat: str) -> str:
    """从匹配行开始，按大括号配平取整段（够用即可，不追求解析器级精确）。"""
    lines = read_text(rel).splitlines()
    start = None
    for i, ln in enumerate(lines):
        if re.search(start_pat, ln):
            start = i
            break
    if start is None:
        raise ValueError(f"anchor not found in {rel}: {start_pat}")
    depth, begun = 0, False
    for i in range(start, len(lines)):
        depth += lines[i].count("{") - lines[i].count("}")
        if "{" in lines[i]:
            begun = True
        if begun and depth <= 0:
            return "\n".join(l.rstrip() for l in lines[start:i + 1])
    return "\n".join(l.rstrip() for l in lines[start:])


def display_width(text: str) -> int:
    """等宽字体下的显示宽度：中文/全角按 2 个字符宽算。"""
    return sum(2 if ord(ch) > 0x2E80 else 1 for ch in text)


def wrap_code_line(line: str, limit: int = 88) -> list[str]:
    """超长行按显示宽度折行，续行缩进 4 空格。

    优先在空格处断开（不把标识符从中间切断），只有单个超长 token 才硬切。
    只影响呈现，不改变代码内容。
    """
    if display_width(line) <= limit:
        return [line]
    indent = len(line) - len(line.lstrip(" "))
    base = " " * min(indent, 16)
    cont = base + "    "
    tokens = re.split(r"(?<= )", line.lstrip(" "))
    out, cur, cur_w, prefix = [], "", 0, base
    for tk in tokens:
        w = display_width(tk)
        if cur_w and cur_w + w > limit:
            out.append((prefix + cur).rstrip())
            prefix, cur, cur_w = cont, "", 0
        if w > limit - display_width(cont):
            # 单个 token 太长（长字符串/长标识符），按宽度硬切
            for ch in tk:
                cw = display_width(ch)
                if cur_w + cw > limit - display_width(prefix) + display_width(base):
                    out.append((prefix + cur).rstrip())
                    prefix, cur, cur_w = cont, "", 0
                cur += ch
                cur_w += cw
            continue
        cur += tk
        cur_w += w
    if cur.strip():
        out.append((prefix + cur).rstrip())
    return out


# ---------- 样式辅助 ----------

def set_run(run, font=FONT_BODY, east=FONT_BODY, size=None, bold=None,
            italic=None, color=None):
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    if color is not None:
        run.font.color.rgb = RGBColor.from_string(color)
    run.font.name = font
    rPr = run._r.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    rFonts.set(qn("w:ascii"), font)
    rFonts.set(qn("w:hAnsi"), font)
    rFonts.set(qn("w:eastAsia"), east)
    rFonts.set(qn("w:cs"), font)


def shade(cell, fill: str):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tcPr.append(shd)


def cell_margins(cell, top=100, bottom=100, left=140, right=140):
    tcPr = cell._tc.get_or_add_tcPr()
    m = OxmlElement("w:tcMar")
    for side, v in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
        n = OxmlElement(f"w:{side}")
        n.set(qn("w:w"), str(v))
        n.set(qn("w:type"), "dxa")
        m.append(n)
    tcPr.append(m)


def table_borders(table, color=COLOR_BORDER, sz=4):
    tblPr = table._tbl.tblPr
    b = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        n = OxmlElement(f"w:{edge}")
        n.set(qn("w:val"), "single")
        n.set(qn("w:sz"), str(sz))
        n.set(qn("w:space"), "0")
        n.set(qn("w:color"), color)
        b.append(n)
    tblPr.append(b)


def head_border(paragraph, color="000000", sz=8):
    pPr = paragraph._p.get_or_add_pPr()
    b = OxmlElement("w:pBdr")
    bt = OxmlElement("w:bottom")
    bt.set(qn("w:val"), "single")
    bt.set(qn("w:sz"), str(sz))
    bt.set(qn("w:space"), "4")
    bt.set(qn("w:color"), color)
    b.append(bt)
    pPr.append(b)


def no_split(row):
    trPr = row._tr.get_or_add_trPr()
    trPr.append(OxmlElement("w:cantSplit"))


def keep_next(paragraph):
    pPr = paragraph._p.get_or_add_pPr()
    k = OxmlElement("w:keepNext")
    pPr.append(k)


# ---------- 文档构建 ----------

class Report:
    def __init__(self):
        self.doc = Document()
        self._page()
        self._styles()
        self.fig_no = 0
        self.tbl_no = 0

    def _page(self):
        s = self.doc.sections[0]
        s.page_width, s.page_height = Cm(21.0), Cm(29.7)
        s.top_margin = s.bottom_margin = Cm(2.2)
        s.left_margin = s.right_margin = Cm(2.4)

    def _styles(self):
        st = self.doc.styles["Normal"]
        st.font.name = FONT_BODY
        st.font.size = Pt(10.5)
        st.font.color.rgb = RGBColor.from_string(COLOR_TEXT)
        rpr = st.element.get_or_add_rPr()
        rf = rpr.find(qn("w:rFonts"))
        if rf is None:
            rf = OxmlElement("w:rFonts")
            rpr.insert(0, rf)
        rf.set(qn("w:eastAsia"), FONT_BODY)

    def h1(self, text):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(14)
        p.paragraph_format.space_after = Pt(6)
        keep_next(p)
        set_run(p.add_run(text), size=16, bold=True, color=COLOR_TEXT)
        head_border(p)
        return p

    def h2(self, text):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(10)
        p.paragraph_format.space_after = Pt(4)
        keep_next(p)
        set_run(p.add_run(text), size=13, bold=True, color=COLOR_TEXT)
        return p

    def h3(self, text):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(6)
        p.paragraph_format.space_after = Pt(2)
        keep_next(p)
        set_run(p.add_run(text), size=11, bold=True, color=COLOR_TEXT)
        return p

    def para(self, text, muted=False, size=10.5):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.4
        set_run(p.add_run(text), size=size, color=COLOR_MUTED if muted else COLOR_TEXT)
        return p

    def bullet(self, text, bold_head=None):
        p = self.doc.add_paragraph(style="List Bullet")
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.line_spacing = 1.35
        if bold_head:
            set_run(p.add_run(bold_head), size=10.5, bold=True, color=COLOR_TEXT)
        set_run(p.add_run(text), size=10.5, color=COLOR_TEXT)
        return p

    def code(self, src, caption=None):
        if caption:
            self.h3(caption)
        lines = []
        for line in src.rstrip("\n").splitlines():
            lines.extend(wrap_code_line(line.replace("\t", "    ")))
        t = self.doc.add_table(rows=1, cols=1)
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        cell = t.cell(0, 0)
        shade(cell, COLOR_CODE_BG)
        cell_margins(cell, 120, 120, 140, 140)
        # 短代码块整块不跨页；长块（超过一页）只能允许断开
        if len(lines) <= 22:
            no_split(t.rows[0])
        cell.text = ""
        first = True
        for line in lines:
            p = cell.paragraphs[0] if first else cell.add_paragraph()
            first = False
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.1
            set_run(p.add_run(line if line else " "), font=FONT_CODE, east=FONT_CODE,
                    size=8.2, color=COLOR_TEXT)
        self.doc.add_paragraph().paragraph_format.space_after = Pt(2)

    def table(self, headers, rows, widths=None, caption=None):
        if caption:
            self.tbl_no += 1
            cap = self.doc.add_paragraph()
            cap.paragraph_format.space_after = Pt(2)
            keep_next(cap)
            set_run(cap.add_run(f"表 {self.tbl_no}  {caption}"), size=9.5, bold=True,
                    color=COLOR_MUTED)
        t = self.doc.add_table(rows=1, cols=len(headers))
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        table_borders(t)
        hdr = t.rows[0]
        no_split(hdr)
        for j, h in enumerate(headers):
            c = hdr.cells[j]
            shade(c, COLOR_HEAD_BG)
            cell_margins(c)
            c.text = ""
            p = c.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            set_run(p.add_run(h), size=9.5, bold=True, color=COLOR_TEXT)
        for row in rows:
            tr = t.add_row()
            no_split(tr)
            for j, val in enumerate(row):
                c = tr.cells[j]
                cell_margins(c)
                c.text = ""
                p = c.paragraphs[0]
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.25
                set_run(p.add_run(str(val)), size=9.5, color=COLOR_TEXT)
        if widths:
            for j, w in enumerate(widths):
                for row in t.rows:
                    row.cells[j].width = Cm(w)
        self.doc.add_paragraph().paragraph_format.space_after = Pt(2)
        return t

    def figures(self, shots):
        for path, cap in shots:
            p = ROOT / path
            if not p.exists():
                continue
            self.fig_no += 1
            # 手机竖屏截图按宽高比给宽度：9cm 宽会让 1:2.16 的图变成 19cm 高，一页只放得下一张
            try:
                from PIL import Image
                with Image.open(p) as im:
                    w_px, h_px = im.size
                ratio = h_px / max(1, w_px)
            except Exception:
                ratio = 1.0
            width = Cm(5.3) if ratio >= 1.6 else Cm(9)
            ph = self.doc.add_paragraph()
            ph.alignment = WD_ALIGN_PARAGRAPH.CENTER
            ph.paragraph_format.space_before = Pt(4)
            ph.paragraph_format.space_after = Pt(2)
            keep_next(ph)
            ph.add_run().add_picture(str(p), width=width)
            cp = self.doc.add_paragraph()
            cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
            cp.paragraph_format.space_after = Pt(4)
            set_run(cp.add_run(f"图 {self.fig_no}  {cap}"), size=9, color=COLOR_MUTED)

    def save(self):
        OUT.parent.mkdir(parents=True, exist_ok=True)
        self.doc.save(str(OUT))


# ---------- 内容 ----------

def build():
    r = Report()

    # ===== 封面 =====
    for _ in range(3):
        r.doc.add_paragraph()
    p = r.doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run(p.add_run("期中测试"), size=30, bold=True, color=COLOR_TEXT)
    p2 = r.doc.add_paragraph()
    p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run(p2.add_run("运动健身小程序功能完善"), size=20, bold=True, color=COLOR_TEXT)
    p3 = r.doc.add_paragraph()
    p3.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run(p3.add_run("个人中心信息 · 训练计划管理 · 训练目标成就判断 · 过程记录"),
            size=13, color=COLOR_MUTED)
    for _ in range(2):
        r.doc.add_paragraph()
    p4 = r.doc.add_paragraph()
    p4.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run(p4.add_run("序号：31    学号：202431990434    姓名：魏康康"),
            size=12, color=COLOR_TEXT)
    p5 = r.doc.add_paragraph()
    p5.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run(p5.add_run("2026 年 12 月"), size=11, color=COLOR_MUTED)
    r.doc.add_page_break()

    # ===== 一、任务概述 =====
    r.h1("一、任务概述")
    r.para("本次期中测试在已有的运动健身小程序（uni-app + uniCloud）基础上，"
           "按《期中测试任务说明书》的五项要求继续完善个人中心与训练计划功能。"
           "说明书的五项要求与本次实现对应关系如下。")

    r.table(
        ["说明书要求", "本次实现"],
        [
            ["完善个人中心页面个人信息，添加用户身高和体重信息",
             "个人中心顶部新增「身高 / 体重 / BMI」信息条；身体数据面板增加身高输入项；"
             "体重沿用原有记录，历史中没有身高的记录用最近一条有身高的记录兜底计算 BMI"],
            ["优化个人中心页面上训练计划（目标）功能，点击我的训练计划会显示独立的训练计划页面",
             "「我的训练计划」卡片与菜单项改为跳转新页面 pages/training-plan；"
             "首页 hero 计划卡、训练记录页计划入口同样跳转该页"],
            ["优化训练计划页面，在该页面内可以对训练计划进行新增、编辑和删除操作",
             "新页面支持新增、编辑、删除，并额外提供暂停/恢复；列表支持按"
             "全部/进行中/已达成/已暂停筛选"],
            ["与训练计划目标相关其它页面功能实现",
             "首页 hero 卡显示当前计划名与进度；训练记录页增加计划入口卡；"
             "结训战报弹窗显示本次解锁的成就；打卡后弹窗提示成就"],
            ["完成用户训练目标成就判断功能",
             "四类目标（每周次数 / 每周时长 / 每周消耗 / 连续打卡天数）自动判定达成，"
             "写入 achieved_at 并发站内消息，同一周期只发一次"],
        ],
        widths=[7.2, 9.0],
        caption="说明书要求与实现对照",
    )

    r.para("本次改动共涉及 1 张新表（sport-training-plans）、1 张表的字段扩展"
           "（sport-body-metrics 增加 height）、1 个云对象新增 4 个方法、"
           "1 个新页面、4 个已有页面的接线改动，以及配套自检脚本。")

    r.table(
        ["改动对象", "类型", "主要内容"],
        [
            ["sport-training-plans 表", "新增",
             "多个训练计划：title / goal_type / target_value / status / note / achieved_at / achieved_period_key"],
            ["sport-training-plans.index.json", "新增", "user_id + created_at 复合索引，按用户取列表"],
            ["sport-body-metrics 表", "扩展", "新增 height 字段（80~250 cm）"],
            ["sport-user 云对象", "扩展",
             "computeBmi / validatePlanPayload / evaluatePlanProgress / resyncWeeklyGoal / "
             "safeEvaluatePlans / evaluateAndPersistPlanAchievements + 4 个计划 CRUD 方法"],
            ["pages/training-plan", "新增", "独立训练计划页：列表、筛选、成就墙、新增/编辑/删除/暂停"],
            ["pages/profile", "优化", "身高体重信息条、身体数据面板加身高、计划卡跳独立页"],
            ["pages/home", "优化", "hero 计划卡显示当前计划与进度，可点击进入计划页"],
            ["pages/records", "优化", "新增计划入口卡；打卡后提示本次解锁成就"],
            ["course-detail + 战报弹窗", "优化", "结训后把本次新达成的成就传给战报弹窗展示"],
            ["scripts/check-training-plan.mjs", "新增", "期中测试专项自检（10 组用例）"],
        ],
        widths=[4.4, 1.6, 10.2],
        caption="本次期中测试改动清单",
    )

    # ===== 二、个人中心身高体重 =====
    r.h1("二、任务一：个人中心个人信息（身高 / 体重 / BMI）")
    r.para("身高是「档案型」数据，但也要能看出变化趋势，所以不单独建表，而是在已有的身体数据表 "
           "sport-body-metrics 上增加 height 字段，跟体重、体脂率一起按时间留痕。"
           "这样一张表就能同时支撑「当前身高体重」和「历史变化」两个用途。")

    r.h2("2.1 数据结构：sport-body-metrics 增加 height")
    r.para("schema 中新增 height 字段，类型 double，范围 80~250 cm，与其他身体指标保持一致的写法。"
           "两端（小程序端与管理后台）的 schema 文件必须完全一致，改完用 check-schema-sync 校验：")
    r.code(extract_between("运动健身/uniCloud-aliyun/database/sport-body-metrics.schema.json",
                           r'"height": \{', r'^\t\t\},'),
           caption="sport-body-metrics.schema.json · 新增 height 字段")

    r.h2("2.2 云端校验与 BMI 计算")
    r.para("保存接口沿用既有的 numberOrNull 校验器，没填就存 null，超出范围直接抛 SPORT_BODY_INVALID。"
           "BMI 不入库，读的时候用「身高 + 体重」现场算，避免身高改了而历史 BMI 变成陈旧数据：")
    r.code(extract_block(OBJ, r"^function computeBmi"),
           caption="sport-user · BMI 计算与中国成人分级标准")
    r.para("BMI 分级按国内常用标准（<18.5 偏瘦、18.5~23.9 正常、24~27.9 偏重、≥28 肥胖），"
           "而不是 WHO 的 25/30 分界，更贴合本项目的用户群体。身高或体重任一项缺失时返回 null，"
           "前端显示「点击录入」而不是显示一个错误的数字。")

    r.h2("2.3 历史记录的身高兜底")
    r.para("用户往往先记体重、后补身高。如果只看最新一条记录，补身高之前的历史行会全部没有 BMI。"
           "所以 getProfile 取最近 10 条，从中找最近一条有身高的记录作为兜底值：")
    r.code(extract_between(OBJ,
                           r"const bodyResult = await db\.collection\(COLLECTIONS\.bodyMetrics\)",
                           r"const latestBody = bodyRows\[0\]"),
           caption="sport-user · 身高兜底取值")

    r.h2("2.4 个人中心展示与录入")
    r.para("个人中心顶部新增一条「身高 / 体重 / BMI」信息条，点击直接打开身体数据面板，"
           "三项任一为空时显示「待完善」，引导用户补录：")
    r.code(extract_between(PROFILE_VUE, r'<view v-if="isLoggedIn" class="body-strip"',
                           r'^\s*</view>\s*$'),
           caption="profile.vue · 身高体重信息条")
    r.para("面板里新增身高输入项，保存前先在前端做一次范围校验，避免把 17 打成 170 这种笔误直接提交：")
    r.code(extract_between(PROFILE_VUE, r"const saveBodyData = async \(\) => \{",
                           r"if \(!Number\.isFinite\(weight\)"),
           caption="profile.vue · 保存前校验身高")

    r.h2("2.5 相同数值不追加重复快照")
    r.para("身体数据面板会把最近一次的数值预填进输入框。用户只想补身高时，体重是预填值，"
           "保存后会多出一条一模一样的记录，历史里看着像「今天又量了一次」。"
           "因此在写入前先比对最近一条，四项都相同就直接返回已有记录，不再插入：")
    r.code(extract_between(OBJ, r"// 相同数值不重复记一条",
                           r"const \{ bmi, bmiLabel \} = computeBmi"),
           caption="sport-user · 相同数值去重")

    # ===== 三、独立训练计划页 =====
    r.h1("三、任务二：独立训练计划页面与增删改")
    r.para("原来的「训练目标」是个人中心弹出的一个小面板，只能改一个数字（每周 N 次）。"
           "说明书要求能做新增、编辑、删除，说明目标是「多条、多类型」的，面板撑不住，"
           "因此拆成独立页面 + 独立数据表。")

    r.h2("3.1 新建 sport-training-plans 表")
    r.para("一个用户可以有多条计划，每条计划包含名称、目标类型、目标值、状态与备注。"
           "achieved_at 记录最近一次达成时间，achieved_period_key 记录「哪个周期已经发过成就」，"
           "两者配合实现幂等：")
    r.code(extract_between("运动健身/uniCloud-aliyun/database/sport-training-plans.schema.json",
                           r'"goal_type": \{', r'"achieved_period_key": \{'),
           caption="sport-training-plans.schema.json · 核心字段")
    r.para("配套索引按 user_id + created_at 建复合索引，列表查询走「按用户取、按创建时间倒序」，"
           "与页面的取数方式一致。")

    r.h2("3.2 页面注册与三处入口")
    r.para("新页面注册到 pages.json，同时列入 uniIdRouter.needLogin（计划是用户私有数据，必须登录）：")
    r.code(extract_between("运动健身/pages.json", r'"path": "pages/training-plan/training-plan"',
                           r'^\t\t\},'),
           caption="pages.json · 注册训练计划页")
    r.para("入口共三处：个人中心的「我的训练计划」卡片与菜单项、首页 hero 计划卡、训练记录页的计划入口卡。"
           "个人中心里用 onMenuClick 拦截 plan 键，避免再走旧的面板分支：")
    r.code(extract_between(PROFILE_VUE, r"const onMenuClick = \(item\) => \{",
                           r"openPanel\(item\.key\)"),
           caption="profile.vue · 菜单点击拦截到独立页")

    r.h2("3.3 列表与筛选")
    r.para("页面顶部是总览卡（计划总数 / 进行中 / 已达成 / 达成率），下面是成就墙，"
           "再往下是可筛选的计划列表。四个筛选页签的计数由 computed 实时算出，"
           "「进行中」与「已达成」都排除已暂停的计划：")
    r.code(extract_between(PLAN_VUE, r"const filterTabs = computed",
                           r"^\]\)"),
           caption="training-plan.vue · 筛选页签与计数")

    r.h2("3.4 新增与编辑")
    r.para("新增与编辑共用一个表单弹窗，靠 editingId 区分。切换目标类型时自动把目标值重置成该类型的"
           "推荐值，避免出现「每周 5000 分钟」这种明显不合理的组合：")
    r.code(extract_between(PLAN_VUE, r"const onSelectGoalType = \(type\) => \{",
                           r"^\}"),
           caption="training-plan.vue · 切换类型时重置目标值")
    r.para("提交前做前端校验，云端再用 validatePlanPayload 做一次服务端校验 —— "
           "前端校验只负责体验，服务端才是真正的边界：")
    r.code(extract_block(OBJ, r"^function validatePlanPayload"),
           caption="sport-user · 计划参数服务端校验")

    r.h2("3.5 删除与暂停")
    r.para("删除用系统弹窗二次确认，确认后调 deleteTrainingPlan；暂停则复用 updateTrainingPlan "
           "只改 status。暂停的计划不参与成就判定，页面文案也明说「暂停期间不触发成就判定」：")
    r.code(extract_between(PLAN_VUE, r"const confirmDelete = \(plan\) => \{",
                           r"^\}\)"),
           caption="training-plan.vue · 删除二次确认")
    r.code(extract_block(OBJ, r"	async deleteTrainingPlan\(planId\) \{"),
           caption="sport-user · deleteTrainingPlan（含归属校验）")
    r.para("删除和编辑前都先按 _id 取一次记录并比对 user_id，非本人一律返回 SPORT_PLAN_NOT_FOUND。"
           "不能只依赖 schema 的权限表达式，因为云对象用的是管理端连接，绕过了客户端权限。")

    r.h2("3.6 计划数量上限")
    r.para("列表接口按 limit(50) 取。如果允许无限创建，第 51 条之后会从列表里消失，"
           "数据还在库里但用户再也编辑/删除不到 —— 这是最坏的一种「静默丢数据」。"
           "所以在创建入口直接设上限，上限必须小于列表 limit：")
    r.code(extract_between(OBJ, r"	async createTrainingPlan\(payload = \{\}\) \{",
                           r"		const now = new Date\(\)"),
           caption="sport-user · 创建上限拦截")

    # ===== 四、成就判断 =====
    r.h1("四、任务三：训练目标成就判断")
    r.para("成就是「目标 + 当期进度」的比较结果。难点不在比较本身，而在三件事："
           "指标怎么取、什么时候判定、判定结果怎么记才不重复也不丢。")

    r.h2("4.1 四类目标与进度计算")
    r.para("四类目标共用一套指标快照（本周次数 / 本周时长 / 本周消耗 / 连续打卡天数），"
           "由 evaluatePlanProgress 按 goal_type 取对应值并算进度与差额：")
    r.code(extract_block(OBJ, r"^function evaluatePlanProgress"),
           caption="sport-user · 单条计划的进度计算")
    r.para("指标快照只在一次评估里算一次（evaluateAndPersistPlanAchievements 开头），"
           "多条计划共享，避免每条计划各查一次数据库：")
    r.code(extract_between(OBJ, r"	const weeklyRecords = context\.weeklyRecords",
                           r"		continuousDays: streak\.current"),
           caption="sport-user · 指标快照（多条计划共享）")

    r.h2("4.2 达成判定与幂等")
    r.para("判定条件是「当期指标 ≥ 目标」且「本周期还没发过」。周期标识按目标类型区分："
           "周频/周时长/周消耗用当周周一的日期（yyyy-MM-dd），连续打卡用 streak-目标值，"
           "这样同一周内重复判定不会重复发消息，跨周后又能重新判定：")
    r.code(extract_between(OBJ, r"	for \(const plan of rawPlans\) \{",
                           r"			\}\)$"),
           caption="sport-user · 达成判定、写状态、发消息（含去重）")

    r.h2("4.3 成就口径：累计达成 vs 当期达标")
    r.para("这里有一个容易做错的地方。第一版把成就墙写成「当前活跃计划里当期达标的那些」，"
           "结果是：周频类成就在跨周之后整墙清零，而消息中心里「目标成就达成」的通知还在，"
           "两处口径互相打脸。正确做法是分成两个量：achieved_at 一旦写入就永久保留，"
           "成就墙按它算（累计）；当期是否达标单独给 plan.achieved 与 summary.periodAchievedCount：")
    r.code(extract_between(OBJ, r"	const activePlans = list\.filter",
                           r"		: 0"),
           caption="sport-user · 累计成就与当期达标分开计算")

    r.h2("4.4 触发点与读路径降级")
    r.para("成就判定会写库（achieved_at + 站内消息），所以放在「用户真的做了事」的路径上："
           "完成训练、每日打卡，以及三个统计读接口（首页 / 记录 / 个人中心）—— "
           "后者的作用是让用户切回页面时看到最新进度。")
    r.para("但读接口里做写操作有风险：计划表还没部署（schema 没上传）、或任意一次写失败，"
           "异常会顺着 getProfile 整条抛穿，用户连个人中心都打不开。"
           "所以读路径统一走一个降级包装，失败就返回空 summary 并留一行 warn：")
    r.code(extract_block(OBJ, r"^async function safeEvaluatePlans"),
           caption="sport-user · 读路径降级包装 safeEvaluatePlans")
    r.para("写路径（createTrainingPlan / finishTraining 等）不套这个包装 —— "
           "那里失败了本来就该报错让用户知道。")

    r.h2("4.5 首页周目标的兼容口径")
    r.para("首页 hero 卡的「本周计划」一直读 sport-training-goals.weekly_target，"
           "这是历史字段，不能直接删。但多计划并存时，如果每次保存都直接覆盖它，"
           "最后保存的那个计划会盖掉别的；暂停或删除之后也不会回落到别的计划。"
           "改成由 resyncWeeklyGoal 统一重算：取「最早创建的活跃 weekly_count 计划」，"
           "没有这样的计划就回落默认值：")
    r.code(extract_block(OBJ, r"^async function resyncWeeklyGoal"),
           caption="sport-user · weekly_target 统一重算")
    r.para("取「最早创建的」而不是「最新的」：新增第二个周计划不应该悄悄改掉首页一直显示的那个目标，"
           "这符合用户的心理预期 —— 首页口径要稳定。")

    r.h2("4.6 前端成就反馈")
    r.para("判定结果通过 newlyAchieved 一次性返回，三个入口各自给反馈：计划页弹窗、"
           "打卡后弹窗、结训战报弹窗里的成就条。战报弹窗组件新增 achievements 属性：")
    r.code(extract_between("运动健身/components/workout-report-modal.vue",
                           r'<view v-if="achievements && achievements.length" class="achieve-box">',
                           r'^\s*</view>\s*$'),
           caption="workout-report-modal.vue · 战报里的成就条")
    r.para("课程详情页把 finishTraining 返回的 newlyAchieved 透传进战报数据，"
           "并把 aiComment / aiLoading 也一起接回去（此前这两个属性没接，AI 复盘条不会显示）：")
    r.code(extract_between("运动健身/pages/course-detail/course-detail.vue",
                           r"const \{ record, newlyAchieved \} = await userApi\.finishTraining",
                           r"reportVisible\.value = true"),
           caption="course-detail.vue · 结训后透传成就")

    # ===== 五、数据表 =====
    r.h1("五、数据表设计")
    r.para("本次新增一张表 sport-training-plans，并为 sport-body-metrics 增加 height 字段。"
           "两端 schema 保持逐字一致（仓库 AGENTS.md 的约定：两端共用一个服务空间，"
           "云端每个集合只有一份 schema）。")
    r.table(
        ["字段", "类型", "说明"],
        [
            ["_id", "string", "系统自动生成"],
            ["user_id", "string", "用户 ID，与 uni-id-users 对应"],
            ["title", "string", "计划名称，最长 60 字"],
            ["goal_type", "string", "weekly_count / weekly_minutes / weekly_calories / streak_days"],
            ["target_value", "int", "目标数值，各类目有独立的上下限"],
            ["status", "string", "active（进行中）/ paused（已暂停）"],
            ["note", "string", "备注，最长 200 字"],
            ["achieved_at", "timestamp", "最近一次达成时间（永久保留）"],
            ["achieved_period_key", "string", "已发过成就的周期标识，用于幂等去重"],
            ["created_at", "timestamp", "创建时间"],
            ["updated_at", "timestamp", "更新时间"],
        ],
        widths=[3.6, 2.0, 10.6],
        caption="sport-training-plans 表结构",
    )
    r.para("sport-body-metrics 新增一个字段：height（double，80~250 cm）。"
           "其余字段（weight / body_fat / waist / recorded_at）保持原样，历史数据不受影响 —— "
           "老记录的 height 是 undefined，读取时走「最近一条有身高的记录」兜底。")

    r.table(
        ["操作", "权限表达式", "说明"],
        [
            ["read", "'admin' in auth.role || doc.user_id == auth.uid", "仅本人或管理员可读"],
            ["create", "'admin' in auth.role || 'CREATE_SPORT_TRAINING_PLANS' in auth.permission",
             "客户端默认不可写，云对象持 permission"],
            ["update", "'admin' in auth.role || 'UPDATE_SPORT_TRAINING_PLANS' in auth.permission",
             "同上"],
            ["delete", "'admin' in auth.role || 'DELETE_SPORT_TRAINING_PLANS' in auth.permission",
             "同上"],
        ],
        widths=[1.8, 8.4, 6.0],
        caption="sport-training-plans 权限设计",
    )
    r.para("写权限不放开给客户端，计划的增删改一律经云对象：云对象里还能做归属校验"
           "（非本人返回 NOT_FOUND）、参数范围校验、创建数量上限，这些是 schema 权限表达式做不到的。",
           muted=True)

    # ===== 六、测试与验证 =====
    r.h1("六、测试与验证")
    r.para("本项目没有 npm 构建链，验证分两层：本地自动化检查（可脚本化、可回归）"
           "与 HBuilderX 真机运行（界面效果只能人工确认）。本次新增一个专项自检脚本 "
           "scripts/check-training-plan.mjs，并挂进 check-all.mjs 一起跑。")

    r.h2("6.1 自动化检查")
    r.para("专项自检不是「grep 源码里有没有这个词」，而是在 vm 沙箱里加载真实的 sport-user "
           "云对象源码，配一套内存版 uniCloud DB 模拟，直接调用真实方法断言行为。"
           "模拟器支持「集合不存在」开关，用来复现计划表未部署的场景：")
    r.code(extract_between(CHECK, r"function createMockEnv\(seed = \{\}, options = \{\}\) \{",
                           r"  const missingError = \(name\) => \{"),
           caption="check-training-plan.mjs · 内存 DB 模拟与缺表开关")
    r.para("共 10 组用例，覆盖身高体重 BMI、计划 CRUD 与越权、成就判定与幂等、"
           "读路径降级、跨周期成就保留、创建上限、weekly_target 口径、重复快照、接线完整性：")
    r.code("""\
期中测试（个人中心 + 训练计划 + 成就判断）自检：
  ✓ 身高/体重保存与 BMI 计算及历史身高兜底正确
  ✓ 训练计划 CRUD、权限隔离与 weekly_target 向下同步
  ✓ 目标成就判断引擎：达成判定、幂等防重与暂停不触发
  ✓ 打卡与完成训练实时触发训练目标成就解锁
  ✓ 计划表未部署时，首页/记录/个人中心降级不报错
  ✓ 成就跨周期保留：achieved_at 写过后不再随当期达标消失
  ✓ 计划数量上限：超过 MAX_PLANS 时明确拒绝，而不是静默从列表消失
  ✓ weekly_target 稳定跟随「最早创建的活跃周计划」，暂停/删除后回落
  ✓ 身体数据重复保存不追加重复快照
  ✓ 两端 schema 同步、pages.json 路由与跨页联动接线完整

全部 10/10 项通过""",
           caption="check-training-plan.mjs 运行结果")
    r.para("全量检查（node scripts/check-all.mjs）共 18 项，全部通过，输出节选如下：")
    r.code("""\
▸ 两端 schema 一致 + 写权限 + 云对象白名单 ... 通过
▸ schema 同步不冲掉未提交字段 ... 通过
▸ 课程分类不写死 ... 通过
▸ sport-course 云对象行为 ... 通过
▸ sport-user token 续期 ... 通过
▸ 训练时长/消耗边界 ... 通过
▸ 周目标达成消息触发 ... 通过
▸ 个人中心显示名判断 + 页面接线 ... 通过
▸ 训练动作视频链路 ... 通过
▸ 动作消耗按 PDF 口径折算 ... 通过
▸ 统计首帧缓存（切页不闪 0） ... 通过
▸ 课程后台增强（记录页/重排/下拉） ... 通过
▸ 后台搜索/筛选条件安全 ... 通过
▸ Vue script 段语法 ... 通过
▸ 第 3 次作业专项优化 ... 通过
▸ sport-ai 云对象与接线 ... 通过
▸ onShow 拉取节流（配额保护） ... 通过
▸ 期中测试（身高BMI/训练计划CRUD/成就判断） ... 通过
   全部 10/10 项通过

全部检查通过""",
           caption="check-all.mjs 运行结果（18 项全绿）")

    r.h2("6.2 红验证：确认测试真的能抓到问题")
    r.para("测试全绿不等于测试有效。逐个把修复撤回，确认对应用例会精确变红，再还原：")
    r.table(
        ["撤回的修复", "变红的用例"],
        [
            ["去掉 safeEvaluatePlans 的 catch", "计划表未部署时，首页/记录/个人中心降级不报错"],
            ["成就墙改回「当期达标」判据", "成就跨周期保留：achieved_at 写过后不再随当期达标消失"],
            ["去掉计划数量 count 拦截", "计划数量上限：超过 MAX_PLANS 时明确拒绝"],
            ["去掉 weekly_target 默认值回落", "weekly_target 稳定跟随「最早创建的活跃周计划」，暂停/删除后回落"],
            ["去掉身体数据 sameAsLatest 短路", "身体数据重复保存不追加重复快照"],
            ["删掉首页 hero 卡的 @click 绑定", "两端 schema 同步、pages.json 路由与跨页联动接线完整"],
        ],
        widths=[7.0, 9.2],
        caption="红验证结果（6/6 全部在正确的断言上变红，还原后全绿）",
    )
    r.para("其中最后一条值得单独说明：接线断言最初写成「文件里有没有出现 openTrainingPlan 这个词」，"
           "把 @click 删掉、只留函数定义，测试照样绿 —— 这是无效守卫。"
           "现在改成匹配模板上的真实绑定（如 class=\"hero-plan\" @click.stop=\"openTrainingPlan\"），"
           "删掉绑定就会红。", muted=True)

    r.h2("6.3 说明书五项要求逐点核对")
    r.table(
        ["说明书要求", "实现位置", "状态"],
        [
            ["个人中心添加身高", "profile.vue 信息条 + 身体数据面板；sport-body-metrics.height",
             "已实现"],
            ["个人中心添加体重", "沿用原有 saveBodyMetric，展示并入同一信息条", "已实现"],
            ["点击我的训练计划进入独立页面", "profile.vue 计划卡 / 菜单项 → pages/training-plan",
             "已实现"],
            ["训练计划页新增", "training-plan.vue 新建弹窗 → createTrainingPlan", "已实现"],
            ["训练计划页编辑", "training-plan.vue 编辑弹窗 → updateTrainingPlan", "已实现"],
            ["训练计划页删除", "二次确认 → deleteTrainingPlan", "已实现"],
            ["计划相关其它页面联动", "首页 hero 卡、记录页入口卡、结训战报成就条、打卡成就弹窗",
             "已实现"],
            ["训练目标成就判断", "evaluateAndPersistPlanAchievements + 四类目标 + 幂等去重",
             "已实现"],
        ],
        widths=[6.4, 8.4, 1.6],
        caption="与说明书要求逐点对照",
    )

    r.figures([
        (".tmp-automator/midterm-shots/01-profile.png",
         "个人中心：身高 / 体重 / BMI 信息条与「我的训练计划」卡片"),
        (".tmp-automator/midterm-shots/02-body-panel.png",
         "身高与身体数据面板：身高与体重录入、历史记录含 BMI"),
        (".tmp-automator/midterm-shots/03-plan-list.png",
         "训练计划独立页：目标总览、筛选页签与计划卡片（含编辑/暂停/删除）"),
        (".tmp-automator/midterm-shots/04-plan-create.png",
         "新增训练计划：名称、四类目标类型、目标数值与推荐值、计划状态"),
        (".tmp-automator/midterm-shots/05-report.png",
         "结训战报：训练时长、消耗千卡、完成动作数与 AI 教练复盘（达成目标时此处追加成就条）"),
    ])

    r.h2("6.4 云端部署步骤（HBuilderX 手动）")
    r.para("代码改动不会自动生效，以下步骤必须在 HBuilderX 中完成；顺序不能颠倒 —— "
           "先传 schema 再传云对象，否则云对象第一次调用新集合会失败。")
    r.bullet("上传 DB Schema：右键 运动健身/uniCloud-aliyun/database/sport-training-plans.schema.json "
             "与 sport-body-metrics.schema.json →「上传 DB Schema」。两端文件逐字一致，传任一端即可。",
             bold_head="第 1 步　")
    r.bullet("初始化索引：右键 sport-training-plans.index.json →「上传 DB Schema」时一并生效，"
             "或在云控制台确认 user_id + created_at 复合索引已建立。", bold_head="第 2 步　")
    r.bullet("部署云对象：右键 运动健身/uniCloud-aliyun/cloudfunctions/sport-user →「上传部署」。"
             "不部署的话小程序调用 getTrainingPlans 会报 Method not found。", bold_head="第 3 步　")
    r.bullet("运行小程序并在真机核对：个人中心填身高体重看 BMI、进入计划页增删改、"
             "完成一次训练或打卡观察成就提示。", bold_head="第 4 步　")

    # ===== 七、开发过程中发现并修复的问题 =====
    r.h1("七、开发过程中发现并修复的问题")
    r.para("功能写完之后做了一轮独立审查（换视角按 PR head 重新读代码、跑真实数据），"
           "发现并修掉下面几处问题。这部分单独成章，是因为它们都不是编译错误，"
           "而是「代码能跑、但行为不对」的问题。")

    r.table(
        ["问题", "后果", "修复"],
        [
            ["读接口里内联写库",
             "计划表未部署或任一次写失败，getHome / getRecords / getProfile 整条抛穿，"
             "用户打不开首页和个人中心",
             "三个读接口改走 safeEvaluatePlans，失败降级为空 summary 并留 warn"],
            ["成就墙按当期达标计算",
             "周频类成就在跨周后整墙清零，而消息中心的通知还在，两处口径矛盾",
             "成就墙改按 achieved_at 计（累计），当期达标单独给 periodAchievedCount"],
            ["计划列表 limit(50) 无创建上限",
             "第 51 条之后数据还在库里，但用户再也编辑/删除不到",
             "创建入口加 MAX_PLANS = 20 拦截，返回 SPORT_PLAN_LIMIT"],
            ["weekly_target 被最后保存的计划覆盖",
             "多计划并存时首页口径漂移；暂停/删除后不回落",
             "改由 resyncWeeklyGoal 取最早创建的活跃周计划，无则回落默认值"],
            ["unreadCount 取在成就判定之前",
             "刚解锁成就时消息角标少 1 条，要等下次刷新才补上",
             "三处把 countUnread 移到成就判定之后"],
            ["身高体重面板预填导致重复快照",
             "只想补身高时连点两次保存，历史里多出一模一样的一行",
             "写入前比对最近一条，四项都相同则返回已有记录"],
            ["profile.vue 残留旧目标的死代码",
             "onGoalClick / plan 面板分支已不可达，留着两套「改周目标」入口容易误改",
             "删掉死代码，openPanel 加空内容护栏"],
            ["接线断言是 grep 源码",
             "删掉 @click 只留函数定义，测试照样绿（无效守卫）",
             "改成匹配模板真实绑定的正则，并补一条删绑定即红的验证"],
        ],
        widths=[5.0, 6.0, 5.4],
        caption="开发过程中发现并修复的问题",
    )

    # ===== 八、总结 =====
    r.h1("八、总结")
    r.bullet("个人中心补齐了身高 / 体重 / BMI 的展示与录入；身高存在身体数据表而不是用户表，"
             "既能看到历史变化，也不必改 uni-id 官方表（升级插件不会被覆盖）。")
    r.bullet("训练计划从「一个数字」扩展成「多条多类型计划」，独立成页，支持新增、编辑、删除与暂停；"
             "首页、记录页、个人中心三处入口都指向同一个页面，口径统一。")
    r.bullet("成就判断覆盖四类目标，用周期标识 + 消息去重实现幂等；"
             "「累计达成」与「当期达标」分成两个量，避免跨周清零与消息中心矛盾。")
    r.bullet("把「读接口里的写操作」当成必须降级的能力来处理，"
             "新表没部署时首页和个人中心依然可用 —— 这是我这次最看重的一处设计取舍。")
    r.bullet("新增 10 组专项自检用例并挂进 check-all，全部用例做过红验证："
             "逐个撤回修复，确认对应用例精确变红，再还原。")

    return r


def main():
    report = build()
    report.save()
    print(f"已生成: {OUT}")
    print(f"大小: {OUT.stat().st_size / 1024:.1f} KB")
    print(f"表格数: {report.tbl_no}  插图数: {report.fig_no}")


if __name__ == "__main__":
    main()