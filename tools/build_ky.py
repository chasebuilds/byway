#!/usr/bin/env python3
"""Build the Kentucky pack: docs/packs/ky-counties.json (see build_state.py)."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_state  # noqa: E402

if __name__ == "__main__":
    build_state.main(["--state", "KY"])
