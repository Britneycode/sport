# -*- coding: utf-8 -*-
"""打包第3次作业提交压缩包并校验内容。

结构：第3次作业_序号_学号_姓名/
        ├── 第3次作业-训练记录页与首页优化-过程记录.docx
        ├── AI运动健身管理后台/   （后台管理项目代码）
        └── 运动健身/             （微信小程序代码）

运行：python scripts/package-assignment3.py [--seq 序号 --student-id 学号 --name 姓名]
缺省三项用占位符，方便后续自行改名重压缩。
"""

from __future__ import annotations

import argparse
import re
import shutil
import sys
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT_DIR = ROOT / "dist"
DEFAULT_DOCX = ROOT / "docs" / "第3次作业-训练记录页与首页优化-过程记录.docx"
DOCX_ARCHIVE_NAME = "第3次作业-训练记录页与首页优化-过程记录.docx"

PROJECT_DIRS = ("AI运动健身管理后台", "运动健身")
EXCLUDE_NAMES = {".git", ".codebuddy", ".hbuilderx", "unpackage", "node_modules", ".DS_Store", "Thumbs.db"}
EXPECTED_TOP_LEVEL = {DOCX_ARCHIVE_NAME, "AI运动健身管理后台/", "运动健身/"}


def validate_segment(value: str, flag: str) -> str:
    v = value.strip()
    if not v:
        raise ValueError(f"{flag} 不能为空")
    if re.search(r'[\\/:*?"<>|]', v) or ".." in v:
        raise ValueError(f"{flag} 含非法路径字符: {value!r}")
    return v


def ignore_junk(_dir: str, names: list[str]) -> set[str]:
    return {n for n in names if n in EXCLUDE_NAMES or n.endswith(".log")}


def stage(bundle: str, out_dir: Path, docx: Path) -> Path:
    stage_dir = out_dir / bundle
    if stage_dir.exists():
        shutil.rmtree(stage_dir)
    stage_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(docx, stage_dir / DOCX_ARCHIVE_NAME)
    for folder in PROJECT_DIRS:
        src = ROOT / folder
        if not src.is_dir():
            raise FileNotFoundError(f"缺少项目目录: {src}")
        shutil.copytree(src, stage_dir / folder, ignore=ignore_junk, symlinks=False)
    return stage_dir


def write_zip(stage_dir: Path, bundle: str, zip_path: Path) -> int:
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = zip_path.with_suffix(".zip.tmp")
    if tmp.exists():
        tmp.unlink()
    files = sorted(p for p in stage_dir.rglob("*") if p.is_file())
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for fp in files:
            rel = fp.relative_to(stage_dir).as_posix()
            zf.write(fp, arcname=f"{bundle}/{rel}")
    tmp.replace(zip_path)
    return len(files)


def verify_zip(zip_path: Path, bundle: str) -> tuple[int, list[str]]:
    prefix = f"{bundle}/"
    top: set[str] = set()
    bad: list[str] = []
    with zipfile.ZipFile(zip_path) as zf:
        if zf.testzip() is not None:
            raise RuntimeError("zip CRC 校验失败")
        names = zf.namelist()
        if not names:
            raise RuntimeError("zip 为空")
        for entry in names:
            if not entry.startswith(prefix):
                raise RuntimeError(f"存在越出 bundle 根的条目: {entry}")
            parts = [p for p in entry[len(prefix):].split("/") if p]
            if not parts:
                continue
            nested = len(parts) > 1 or entry.endswith("/")
            top.add(f"{parts[0]}/" if nested else parts[0])
            for part in parts:
                if part in EXCLUDE_NAMES or part.endswith(".log"):
                    bad.append(entry)
                    break
    if bad:
        raise RuntimeError(f"zip 含应排除路径({len(bad)}): {bad[:3]}")
    if top != EXPECTED_TOP_LEVEL:
        raise RuntimeError(f"顶层条目不符: {sorted(top)} 期望 {sorted(EXPECTED_TOP_LEVEL)}")
    return len(names), sorted(top)


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description="打包第3次作业提交压缩包")
    ap.add_argument("--seq", default="序号")
    ap.add_argument("--student-id", default="学号")
    ap.add_argument("--name", default="姓名")
    ap.add_argument("--out-dir", default=str(DEFAULT_OUT_DIR))
    ap.add_argument("--docx", default=str(DEFAULT_DOCX))
    return ap.parse_args(argv)


def main(argv=None) -> int:
    args = parse_args(argv)
    try:
        seq = validate_segment(args.seq, "--seq")
        sid = validate_segment(args.student_id, "--student-id")
        name = validate_segment(args.name, "--name")
    except ValueError as e:
        print(f"[error] {e}", file=sys.stderr)
        return 1

    docx = Path(args.docx)
    if not docx.is_file():
        print(f"[error] 找不到 Word 文档: {docx}", file=sys.stderr)
        return 1

    bundle = f"第3次作业_{seq}_{sid}_{name}"
    zip_path = Path(args.out_dir) / f"{bundle}.zip"
    stage_dir = stage(bundle, Path(args.out_dir), docx)
    write_zip(stage_dir, bundle, zip_path)
    count, top = verify_zip(zip_path, bundle)
    size_mb = zip_path.stat().st_size / (1024 * 1024)
    print(f"zip_path: {zip_path}")
    print(f"size_mb: {size_mb:.2f} MB")
    print(f"file_count: {count}")
    print(f"top_level: {top}")
    print("testzip: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
