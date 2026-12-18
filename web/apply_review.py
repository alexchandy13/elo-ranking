#!/usr/bin/env python3
"""Apply fixes from the web game's "Fixes" dialog to players.csv, then rebuild players.js.

Usage: python3 web/apply_review.py review.json [--dry-run]

review.json is the text copied from the Fixes dialog: {player_id: {field: value, ..., "note": "..."}}.
Notes are printed, not applied, since they need a person (or Claude) to act on them.
"""
import csv
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
CSV = HERE.parent / "players.csv"
COLUMN = {"skin": "skin", "hair": "hair", "style": "hair_style", "beard": "beard", "headband": "headband",
          "height": "height_in", "team": "team", "num": "number", "start": "start", "score": "score",
          "finish": "finish", "defense": "defense"}


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    dry = "--dry-run" in sys.argv
    if len(args) != 1:
        sys.exit(__doc__)
    fixes = json.loads(Path(args[0]).read_text(encoding="utf-8"))
    if "changes" in fixes and isinstance(fixes.get("changes"), dict):  # a raw saved review document
        notes = fixes.get("notes", {})
        fixes = {i: {**c, **({"note": notes[i]} if i in notes else {})} for i, c in fixes["changes"].items()}
        for i, n in notes.items():
            fixes.setdefault(i, {"note": n})

    with open(CSV, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        fields, rows = reader.fieldnames, list(reader)
    by_id = {r["id"]: r for r in rows}

    changed, notes = 0, []
    for pid, fix in fixes.items():
        row = by_id.get(pid)
        if not row:
            print(f"! unknown player id {pid}, skipped")
            continue
        for key, value in fix.items():
            if key == "name":
                continue
            if key == "note":
                notes.append(f"{row['name']}: {value}")
                continue
            if key not in COLUMN:
                print(f"! {row['name']}: unknown field {key}, skipped")
                continue
            text = "|".join(value) if isinstance(value, list) else str(value)
            col = COLUMN[key]
            if row[col] != text:
                print(f"{row['name']}: {col} {row[col]} -> {text}")
                row[col] = text
                changed += 1

    if notes:
        print("\nNotes to handle by hand:")
        for n in notes:
            print("  " + n)
    if dry or not changed:
        print(f"\n{changed} value(s) would change." if dry else "\nNothing to change.")
        return
    with open(CSV, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\r\n")
        w.writeheader()
        w.writerows(rows)
    print(f"\nUpdated {changed} value(s) in players.csv.")
    subprocess.run([sys.executable, str(HERE / "build_data.py")], check=True)


if __name__ == "__main__":
    main()
