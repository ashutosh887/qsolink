"""Crew cron script: write the hourly net log with node, no model call. Skips when no traffic arrived since the last entry."""
import json
import shutil
import subprocess
from pathlib import Path

from kiro_crew.cron_script import Skip

ROOT = Path(__file__).resolve().parent.parent


def run(ctx):
    node = shutil.which("node")
    if not node:
        raise RuntimeError("node is not on PATH for cron scripts")
    proc = subprocess.run([node, str(ROOT / "src" / "net-log-run.mjs")], cwd=ROOT, capture_output=True, text=True, timeout=60)
    try:
        result = json.loads(proc.stdout.strip().splitlines()[-1])
    except (IndexError, ValueError):
        raise RuntimeError(f"net-log-run.mjs gave no result (exit {proc.returncode}): {proc.stderr.strip()[-300:]}")
    if not result["written"]:
        raise Skip()
    top = result["topFailure"]["reason"] if result.get("topFailure") else "none"
    return f"{result['total']} messages, ghost rate {result['ghostRatePct']}%, {result['cached']} cached, top failure {top}"
