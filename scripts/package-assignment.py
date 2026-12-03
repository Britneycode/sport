# -*- coding: utf-8 -*-
"""Stage and package the Assignment 2 submission archive and validate its contents."""

from __future__ import annotations

import argparse
import re
import shutil
import sys
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT_DIR = ROOT / "dist"
DEFAULT_DOCX = ROOT / "docs" / "第2次作业-运动健身小程序完善-过程记录.docx"
DOCX_ARCHIVE_NAME = "第2次作业-运动健身小程序完善-过程记录.docx"

PROJECT_DIRS = ("AI运动健身管理后台", "运动健身")
EXCLUDE_NAMES = {".git", ".codebuddy", ".hbuilderx", "unpackage", "node_modules", ".DS_Store", "Thumbs.db"}
EXCLUDE_DIR_NAMES = {".git", ".codebuddy", ".hbuilderx", "unpackage", "node_modules"}
EXPECTED_TOP_LEVEL = {DOCX_ARCHIVE_NAME, "AI运动健身管理后台/", "运动健身/"}


def validate_segment(value: str, flag_name: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{flag_name} must not be empty")
    if re.search(r'[\\/:*?"<>|]', cleaned) or ".." in cleaned:
        raise ValueError(f"{flag_name} contains illegal path characters: {value!r}")
    return cleaned


def ignore_junk(_dirpath: str, names: list[str]) -> set[str]:
    return {n for n in names if n in EXCLUDE_NAMES or n.endswith(".log")}


def stage_submission(bundle_name: str, out_dir: Path, docx_path: Path) -> Path:
    stage_dir = out_dir / bundle_name
    if stage_dir.exists():
        shutil.rmtree(stage_dir)
    stage_dir.mkdir(parents=True, exist_ok=True)

    shutil.copy2(docx_path, stage_dir / DOCX_ARCHIVE_NAME)
    for folder in PROJECT_DIRS:
        src = ROOT / folder
        if not src.is_dir():
            raise FileNotFoundError(f"Missing project directory: {src}")
        shutil.copytree(src, stage_dir / folder, ignore=ignore_junk, symlinks=False)
    return stage_dir


def write_zip(stage_dir: Path, bundle_name: str, zip_path: Path) -> int:
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_zip = zip_path.with_suffix(".zip.tmp")
    if tmp_zip.exists():
        tmp_zip.unlink()

    files = sorted(p for p in stage_dir.rglob("*") if p.is_file())
    with zipfile.ZipFile(tmp_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for file_path in files:
            rel_posix = file_path.relative_to(stage_dir).as_posix()
            zf.write(file_path, arcname=f"{bundle_name}/{rel_posix}")

    tmp_zip.replace(zip_path)
    return len(files)


def verify_zip(zip_path: Path, bundle_name: str) -> tuple[int, list[str]]:
    prefix = f"{bundle_name}/"
    top_level: set[str] = set()
    excluded_hits: list[str] = []

    with zipfile.ZipFile(zip_path, "r") as zf:
        bad = zf.testzip()
        if bad is not None:
            raise RuntimeError(f"Zip CRC check failed at entry: {bad}")

        names = zf.namelist()
        if not names:
            raise RuntimeError("Zip archive is empty")

        for entry in names:
            if not entry.startswith(prefix):
                raise RuntimeError(f"Archive entry outside bundle root {prefix!r}: {entry}")
            rel = entry[len(prefix):]
            parts = [part for part in rel.split("/") if part]
            if not parts:
                continue
            is_dir_or_nested = len(parts) > 1 or entry.endswith("/")
            top_level.add(f"{parts[0]}/" if is_dir_or_nested else parts[0])

            for part in parts:
                if part in EXCLUDE_DIR_NAMES or part in EXCLUDE_NAMES or part.endswith(".log"):
                    excluded_hits.append(entry)
                    break

    if excluded_hits:
        sample = ", ".join(excluded_hits[:5])
        raise RuntimeError(f"Excluded paths found in zip ({len(excluded_hits)}): {sample}")

    if top_level != EXPECTED_TOP_LEVEL:
        raise RuntimeError(
            f"Unexpected top-level entries inside {prefix}: got {sorted(top_level)}, expected {sorted(EXPECTED_TOP_LEVEL)}"
        )

    return len(names), sorted(top_level)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Package Assignment 2 submission folder and zip.")
    parser.add_argument("--seq", default="序号", help="Student roster sequence number")
    parser.add_argument("--student-id", default="学号", help="Student ID")
    parser.add_argument("--name", default="姓名", help="Student name")
    parser.add_argument("--out-dir", default=str(DEFAULT_OUT_DIR), help="Directory for staged folder and zip")
    parser.add_argument("--docx", default=str(DEFAULT_DOCX), help="Path to the generated process record .docx")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        seq = validate_segment(args.seq, "--seq")
        student_id = validate_segment(args.student_id, "--student-id")
        name = validate_segment(args.name, "--name")
    except ValueError as exc:
        print(f"[error] {exc}", file=sys.stderr)
        return 1

    docx_path = Path(args.docx)
    if not docx_path.is_file():
        print(f"[error] Word document not found: {docx_path}", file=sys.stderr)
        return 1

    out_dir = Path(args.out_dir)
    bundle_name = f"第2次作业_{seq}_{student_id}_{name}"
    zip_path = out_dir / f"{bundle_name}.zip"

    stage_dir = stage_submission(bundle_name, out_dir, docx_path)
    write_zip(stage_dir, bundle_name, zip_path)
    file_count, top_level = verify_zip(zip_path, bundle_name)
    size_mb = zip_path.stat().st_size / (1024 * 1024)

    print(f"zip_path: {zip_path}")
    print(f"size_mb: {size_mb:.2f} MB")
    print(f"file_count: {file_count}")
    print(f"top_level: {top_level}")
    print("testzip: OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
