"""Crew cron script: run one mailbox poll with node, no model call. Notifies when the gateway first goes down and when it recovers."""
import json
import shutil
import subprocess
from pathlib import Path

from kiro_crew.cron_script import Skip

ROOT = Path(__file__).resolve().parent.parent
POLL_TIMEOUT = 165  # the manifest timeout is 170; this one fires first so the failure is reported


def run(ctx):
    node = shutil.which("node")
    if not node:
        raise RuntimeError("node is not on PATH for cron scripts")
    try:
        proc = subprocess.run([node, str(ROOT / "src" / "poll.mjs")], cwd=ROOT, capture_output=True, text=True, timeout=POLL_TIMEOUT)
    except subprocess.TimeoutExpired:
        ctx.notify(f"QSOLink poll did not finish in {POLL_TIMEOUT} s. Lines stay in data/inbox/ and the next run retries them.")
        raise RuntimeError(f"poll timed out after {POLL_TIMEOUT} s")
    try:
        result = json.loads(proc.stdout.strip().splitlines()[-1])
    except (IndexError, ValueError):
        detail = f"poll.mjs gave no result (exit {proc.returncode}): {proc.stderr.strip()[-300:]}"
        ctx.notify(f"QSOLink poll crashed: {detail}")
        raise RuntimeError(detail)
    if result["error"]:
        # One notice when the gateway first goes down. Skip, not an error, so Crew does not auto-pause the cron after 5 failures.
        if result.get("notice") == "down":
            ctx.notify(f"QSOLink gateway is not answering: {result['error']}. {result['pending']} line(s) wait in data/inbox/. Start it with `npm start` in the qsolink repo. You get no more notices until it recovers.")
        raise Skip()
    if result.get("notice") == "recovered":
        ctx.notify(f"QSOLink gateway is answering again. {result['processed']} line(s) answered, {result['pending']} pending.")
    if result.get("deferred") and result["processed"] == 0:
        return f"{result['pending']} pending: no time left for another request"
    if result["processed"] == 0:
        if result.get("notice") == "recovered":
            return "gateway recovered, inbox empty"
        raise Skip()
    return f"{result['processed']} answered, {result['ghosts']} ghost, {result['pending']} pending"
