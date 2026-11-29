"""Crew cron script: run one mailbox poll with node, no model call, and notify only when the gateway is down."""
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
    proc = subprocess.run([node, str(ROOT / "src" / "poll.mjs")], cwd=ROOT, capture_output=True, text=True, timeout=170)
    try:
        result = json.loads(proc.stdout.strip().splitlines()[-1])
    except (IndexError, ValueError):
        raise RuntimeError(f"poll.mjs gave no result (exit {proc.returncode}): {proc.stderr.strip()[-300:]}")
    if result["error"]:
        ctx.notify(f"QSOLink gateway is not answering: {result['error']}. {result['pending']} line(s) wait in data/inbox/. Start it with `npm start` in the qsolink repo.")
        raise RuntimeError(result["error"])
    if result.get("deferred") and result["processed"] == 0:
        return f"{result['pending']} pending: no time left for another request"
    if result["processed"] == 0:
        raise Skip()
    return f"{result['processed']} answered, {result['ghosts']} ghost, {result['pending']} pending"
