import subprocess
import sys
from pathlib import Path


def test_worker_entry_reports_ready():
    entry = Path(__file__).resolve().parents[1] / "main.py"
    run = subprocess.run([sys.executable, str(entry)], check=True, text=True, capture_output=True)
    assert run.stdout.splitlines() == ["worker ready"]
