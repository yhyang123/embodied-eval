"""Bundle patterns + ui into one offline HTML file.

The result is a single ``.html`` with no build step, no CDN and no server:
open it from disk and the workbench runs. That matters for the people this
tool is for -- evaluation designers who want to hand a plan to a colleague
without asking them to install Python.

The bundler is deliberately dumb. It concatenates the browser modules
in dependency order, drops ``import``/``export`` keywords, and inlines the
stylesheet. If the UI ever needs a real bundler, the file to replace is this
one, not the UI.
"""
from __future__ import annotations

import json
import os
from typing import Any

from . import patterns as patterns_mod

__all__ = ["build"]

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
UI = os.path.join(ROOT, "ui")

MODULES = ("expr.js", "hash.js", "compute.js", "report.js", "sop.js", "assist.js", "app.js")


def _strip_module(src: str) -> str:
    """Turn an ES module into a plain script body.

    Only the forms this project actually uses are handled: named imports from
    sibling files, and ``export`` on a declaration. Anything else is left
    alone so a future mistake surfaces loudly instead of silently.
    """
    out: list[str] = []
    for line in src.splitlines():
        stripped = line.strip()
        if stripped.startswith("import ") and "./" in stripped:
            continue
        if stripped.startswith("export default"):
            out.append(line.replace("export default", "const __default__ =", 1))
            continue
        if stripped.startswith("export "):
            out.append(line.replace("export ", "", 1))
            continue
        out.append(line)
    return "\n".join(out)


def _patterns_payload(directory: str) -> str:
    loaded = patterns_mod.load_all(directory)
    ordered: list[dict[str, Any]] = [loaded[k] for k in sorted(loaded)]
    text = json.dumps(ordered, ensure_ascii=False, indent=2)
    # A pattern title containing "</script>" must not close the tag early.
    return text.replace("</", "<\\/")


def build(patterns_dir: str, out_path: str) -> str:
    html_path = os.path.join(UI, "index.html")
    with open(html_path, encoding="utf-8") as fh:
        html = fh.read()

    with open(os.path.join(UI, "styles.css"), encoding="utf-8") as fh:
        css = fh.read()

    bodies = []
    for name in MODULES:
        path = os.path.join(UI, name)
        if not os.path.exists(path):
            raise FileNotFoundError(f"missing ui module {name}")
        with open(path, encoding="utf-8") as fh:
            bodies.append(f"// ---- {name} ----\n" + _strip_module(fh.read()))
    script = "\n\n".join(bodies)

    html = html.replace(
        '<link rel="stylesheet" href="./styles.css">',
        "<style>\n" + css + "\n</style>",
    )
    html = html.replace(
        '<script id="patterns-data" type="application/json">__PATTERNS__</script>',
        '<script id="patterns-data" type="application/json">'
        + _patterns_payload(patterns_dir)
        + "</script>",
    )
    html = html.replace(
        '<script type="module" src="./app.js"></script>',
        '<script type="module">\n' + script + "\n</script>",
    )
    if "__PATTERNS__" in html or './app.js' in html:
        raise RuntimeError("index.html does not match the bundler's expectations")

    out_path = os.path.abspath(out_path)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        fh.write(html)
    return out_path
