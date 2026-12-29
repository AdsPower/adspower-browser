"""Summarize exported final outcomes without exposing log text or identifiers."""
import argparse
import csv
import json
from collections import Counter, defaultdict

FIELDS = {
    "run": ("run_id", "task_runtime_id", "执行记录ID"),
    "profile": ("profile_id", "user_id", "环境ID"),
    "status": ("status", "final_status", "最终状态"),
    "step": ("first_failed_step", "首个异常节点"),
    "error": ("error_summary", "错误摘要"),
}
STATES = {
    "failed": {"failed", "failure", "error", "失败", "执行失败"},
    "succeeded": {"success", "succeeded", "成功", "执行成功"},
    "pending": {"queued", "pending", "running", "排队中", "执行中", "运行中"},
    "cancelled": {"canceled", "cancelled", "已取消", "取消"},
    "skipped": {"skipped", "跳过", "已跳过"},
}
HINTS = {
    "timeout": ["timeout", "timed out", "超时"],
    "element": ["selector", "element not found", "元素", "选择器"],
    "permission": ["permission denied", "unauthorized", "权限不足", "未授权"],
    "data": ["missing field", "字段缺失", "缺少字段"],
}


def summarize(path):
    seen = {}
    conflicts = set()
    duplicates = 0
    with open(path, encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, strict=True)
        headers = [v.strip() for v in next(reader, [])]
        cols = {k: next((n for n in names if n in headers), None)
                for k, names in FIELDS.items()}
        if not all(cols[k] for k in ("run", "profile", "status")) or (
                len(set(headers)) != len(headers) or "" in headers):
            raise ValueError("Require unique headers and run, profile and status columns")
        for index, values in enumerate(reader, 1):
            if len(values) != len(headers):
                raise ValueError(f"Wrong column count at record {index}")
            row = dict(zip(headers, values))
            run, profile, state, step, error = (row.get(cols[k], "").strip() for k in FIELDS)
            if not run or not profile:
                raise ValueError(f"Missing run or profile ID at record {index}")
            key = run, profile
            state = state.casefold()
            status = next((k for k, aliases in STATES.items() if state in aliases), "unknown")
            hints = tuple(k for k, words in HINTS.items()
                          if any(word in error.casefold() for word in words))
            outcome = status, step, hints
            if key not in seen:
                seen[key] = (index, outcome)
            elif seen[key][1] != outcome:
                conflicts.add(key)
            else:
                duplicates += 1

    if not seen:
        raise ValueError("No data records")
    counts = Counter()
    affected = set()
    steps = defaultdict(list)
    hints_by_record = {}
    for key, (index, (status, step, hints)) in seen.items():
        if key in conflicts:
            counts["conflicting"] += 1
            continue
        counts[status] += 1
        if status == "failed":
            affected.add(key[1])
            steps[step].append(index)
            hints_by_record[index] = hints or ["unclassified"]
    return {"unique_outcomes": len(seen), "duplicate_reports": duplicates,
            "status_counts": counts, "affected_profiles": len(affected),
            "conflict_first_records": sorted(seen[k][0] for k in conflicts),
            "failed_step_groups": sorted((v for k, v in steps.items() if k), key=len, reverse=True),
            "missing_step": steps.get("", []), "failure_hints": hints_by_record}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv")
    args = parser.parse_args()
    try:
        print(json.dumps(summarize(args.csv), indent=2))
    except (OSError, UnicodeError, csv.Error):
        parser.error("Cannot read CSV. Check local file, UTF-8 encoding and quoting")
    except ValueError as error:
        parser.error(str(error))
