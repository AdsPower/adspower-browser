"""Read local profile snapshots. Output record positions, never raw field values."""
import argparse
import csv
import json
from collections import defaultdict

ALIASES = {
    "id": ("profile_id", "user_id", "环境ID"),
    "name": ("name", "名称"),
    "group": ("group_id", "group_name", "分组"),
    "proxy": ("proxyid", "proxy_id"),
    "mode": ("proxy_type", "代理类型"),
    "scope": ("scope", "范围"),
}


def collisions(rows, key):
    groups = defaultdict(list)
    for i, row in enumerate(rows, 1):
        if row.get(key):
            groups[row[key]].append(i)
    return [items for items in groups.values() if len(items) > 1]


def snapshot(path):
    with open(path, encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, strict=True)
        headers = [s.strip() for s in next(reader, [])]
        fields = {k: next((a for a in options if a in headers), None)
                  for k, options in ALIASES.items()}
        if not fields["id"] or "" in headers or len(set(headers)) != len(headers):
            raise ValueError("Require unique headers including a profile ID")
        rows = []
        for values in reader:
            if len(values) != len(headers):
                raise ValueError(f"Wrong column count at record {len(rows)+1}")
            record = dict(zip(headers, values))
            rows.append({k: record[v].strip() for k, v in fields.items() if v})
    if not rows:
        raise ValueError("Empty snapshot. Check the export and filters")
    report = {
        "records": len(rows),
        "missing_id": [i for i, r in enumerate(rows, 1) if not r["id"]],
        "duplicate_id": collisions(rows, "id"),
        "blank_fields": {k: [i for i, r in enumerate(rows, 1) if not r[k]]
                         for k in ("group", "name", "mode") if fields[k]},
        "shared_proxy_reference": collisions(rows, "proxy") if fields["proxy"] else None,
    }
    return fields, rows, report


def compare(current, baseline):
    fields, rows, report = current
    old_fields, old, old_report = baseline
    if any(r["duplicate_id"] or r["missing_id"] for r in (report, old_report)):
        raise ValueError("Resolve missing or duplicate IDs before comparison")
    scopes = [{r.get("scope") for r in records} for records in (rows, old)]
    if scopes[0] != scopes[1] or len(scopes[0]) != 1:
        raise ValueError("Use snapshots of a single matching scope")
    keys = [k for k in ("name", "group", "proxy", "mode")
            if fields[k] and fields[k] == old_fields[k]]
    before = {r["id"]: (i, r) for i, r in enumerate(old, 1)}
    now = {r["id"]: i for i, r in enumerate(rows, 1)}
    changed = []
    for uid in sorted(now.keys() & before.keys(), key=now.get):
        i, previous = before[uid]
        delta = [k for k in keys if previous[k] != rows[now[uid]-1][k]]
        if delta:
            changed.append({"baseline": i, "current": now[uid], "fields": delta})
    return {"scope_verified": bool(next(iter(scopes[0]))), "compared_fields": keys,
            "current_only": [i for uid, i in now.items() if uid not in before],
            "baseline_only": [i for uid, (i, _) in before.items() if uid not in now],
            "changed": changed}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("current")
    parser.add_argument("--baseline")
    args = parser.parse_args()
    try:
        current = snapshot(args.current)
        result = current[2]
        if args.baseline:
            result["diff"] = compare(current, snapshot(args.baseline))
        print(json.dumps(result, indent=2))
    except (OSError, UnicodeError, csv.Error):
        parser.error("Cannot read CSV. Check local file, UTF-8 encoding and quoting")
    except ValueError as error:
        parser.error(str(error))
