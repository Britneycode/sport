# -*- coding: utf-8 -*-
"""Append runtime-verification section with screenshots to the process record docx."""
from docx import Document
from docx.shared import Inches, Pt
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOC = os.path.join(ROOT, 'docs', '第2次作业-运动健身小程序完善-过程记录.docx')
SHOTS = os.path.join(ROOT, '.tmp-automator', 'shots')

def find_heading(doc, text):
    for i, p in enumerate(doc.paragraphs):
        if p.style.name.startswith('Heading') and text in p.text:
            return i
    return -1

def insert_paragraph_after(paragraph, text='', style=None):
    new_p = paragraph._p.addnext(paragraph._p.__class__())
    p = paragraph.insert_paragraph_before(text, style=style)
    return p

def add_para_after(doc, para, text, style=None):
    """Insert a new paragraph right after `para` and return it."""
    new = para.insert_paragraph_before(text)
    if style:
        new.style = doc.styles[style]
    para._p.addnext(new._p)
    return new

doc = Document(DOC)

# locate the ending marker and the 7.3 subsection
end_idx = find_heading(doc, '—— 全文完 ——')
idx73 = find_heading(doc, '7.3')
print('end_idx', end_idx, 'idx73', idx73)

# --- append a new subsection 7.4 with screenshots before the ending marker ---
# We append at the end (before 全文完 paragraph) for simplicity and robustness.

# remove trailing "—— 全文完 ——" paragraph, we will re-add it
full_end_para = None
for p in doc.paragraphs:
    if '全文完' in p.text:
        full_end_para = p
        break

h = doc.add_heading('7.4 运行效果截图（HBuilderX 云端模式）', level=2)
h_para = h

def after(paragraph):
    return paragraph

shots = [
    ('01-login.png',      '图 7-1  微信登录页（uni-id-pages 一键登录）'),
    ('03-home.png',       '图 7-2  首页（uniCloud 云端数据：精选课程卡片）'),
    ('04-courses.png',    '图 7-3  课程库（分类筛选条动态读取 sport-category 表）'),
    ('05-course-detail.png', '图 7-4  课程详情（训练流程按 lessons 数组逐条展示）'),
    ('08-records.png',    '图 7-5  训练记录页（打卡日历）'),
]
for fname, caption in shots:
    path = os.path.join(SHOTS, fname)
    p_img = doc.add_paragraph()
    p_img.alignment = 1  # center
    run = p_img.add_run()
    run.add_picture(path, width=Inches(2.6))
    p_cap = doc.add_paragraph(caption)
    p_cap.alignment = 1
    for r in p_cap.runs:
        r.font.size = Pt(9)

p_note = doc.add_paragraph(
    '运行方式：HBuilderX「运行 → 运行到小程序模拟器 → 微信开发者工具」，'
    'uniCloud 连接云端云函数环境（服务空间 mp-e1f02a05-b0f2-4f37-b16d-2644531f2e0e）。'
    '截图由 miniprogram-automator 在模拟器中逐页截取。'
)

# re-add ending
if full_end_para is not None:
    full_end_para._p.getparent().remove(full_end_para._p)
end = doc.add_paragraph('—— 全文完 ——')
end.alignment = 1

doc.save(DOC)
print('saved', DOC)
print('paragraphs now:', len(doc.paragraphs))
