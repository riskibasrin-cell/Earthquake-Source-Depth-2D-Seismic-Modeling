"""Regenerate JS verification results before running this check.
Run from the repository root: python tests/crosscheck.py
"""
import json, sys
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from seismic_model import run

path=Path("dist/verification.json")
data=json.loads(path.read_text())
expected=np.array([r["peakAbs"] for r in data["defaultComparison"]["depths"]])
actual=np.array([np.max(np.abs(run(d)[1]),axis=0) for d in (5,25)])
error=float(np.max(np.abs((actual-expected)/expected)))
assert error<.001, f"Python/JS peak mismatch: {error}"
data["pythonCrossCheck"]={"maxRelativePeakMismatch":error,"description":"Independent NumPy implementation; default two depths, all 5 receiver peak magnitudes."}
path.write_text(json.dumps(data,indent=2))
print(f"Maximum relative peak mismatch: {error:.3e}")
