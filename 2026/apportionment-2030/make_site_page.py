"""Write the article to the website page in the jcervas/maps repo.

Usage: python3 make_site_page.py [MAPS_REPO_DIR]   (default ../../../maps)

Replaces apportionment/vintage-2026-projections/index.md with the article
body from article-draft.md (front matter and HTML comments removed), keeps
the page's <style> block, and copies the figures beside it.
"""
import re, shutil, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
force = "--force" in sys.argv  # dry run: skip the release checks
args = [a for a in sys.argv[1:] if a != "--force"]
maps = Path(args[0]) if args else HERE.parents[2] / "maps"
page_dir = maps / "apportionment" / "vintage-2026-projections"

src = (HERE / "article-draft.md").read_text()
m = re.match(r"---\n(.*?)\n---\n", src, re.S)
title = re.search(r'title:\s*"(.*?)"', m.group(1)).group(1)
body = re.sub(r"<!--.*?-->", "", src[m.end():], flags=re.S).strip() + "\n"
if "[[" in body and not force:
    sys.exit("article still has [[placeholders]]: " + ", ".join(re.findall(r"\[\[.*?\]\]", body)))

# kramdown has no inline ^[...] footnotes: turn each into [^n] plus a definition.
notes = []
while "^[" in body:
    i = body.index("^[")
    depth, j = 0, i + 1
    while True:
        depth += {"[": 1, "]": -1}.get(body[j], 0)
        if depth == 0:
            break
        j += 1
    notes.append(" ".join(body[i + 2:j].split()))
    body = body[:i] + f"[^{len(notes)}]" + body[j + 1:]
if notes:
    body += "\n" + "".join(f"[^{k}]: {t}\n" for k, t in enumerate(notes, 1))

front = f'''---
layout: page
title: "{title}"
description: "A projection of the 2030 House apportionment from the Census Bureau's Vintage 2026 state population estimates, and what it means for the Electoral College."
permalink: /apportionment/vintage-2026-projections/
breadcrumb: "Vintage 2026 projections"
---

<!-- Below 1024px the seat maps switch to their tall east/west versions,
     which are capped at 400px wide. -->
<style>
article.page table {{ border-collapse: collapse; font-variant-numeric: tabular-nums; margin: 1.5em 0 0; }}
article.page th, article.page td {{ padding: 6px 0 6px 1.4em; }}
article.page th:first-child, article.page td:first-child {{ padding-left: 0; }}
article.page th:first-child {{ text-align: left; }}
article.page thead th {{ vertical-align: bottom; line-height: 1.25; border-bottom: 1px solid rgba(128,128,128,.45); }}
article.page p.table-note {{ margin-top: .6em; }}
@media (max-width: 1024px) {{
  img.carto {{ max-width: 400px; display: block; margin: 0 auto; }}
}}
@media (max-width: 600px) {{
  article.page table {{ font-size: 13px; }}
  article.page th, article.page td {{ padding: 5px 3px 5px 8px; }}
  article.page th:first-child, article.page td:first-child {{ padding-left: 0; }}
  article.page th {{ font-size: 12px; white-space: normal; vertical-align: bottom; }}
}}
article.page tr.cut td {{ border-bottom: 2px solid currentColor; }}
</style>
<script>
// Thicker rule under seat 435 in the bubble table.
document.addEventListener("DOMContentLoaded", function () {{
  document.querySelectorAll("article.page td:first-child").forEach(function (td) {{
    if (td.textContent.trim() === "435") td.parentElement.classList.add("cut");
  }});
}});
</script>

'''
page_dir.mkdir(parents=True, exist_ok=True)
(page_dir / "index.md").write_text(front + body)
for f in ["seat-cartogram.svg", "seat-cartogram-split.svg", "seat-cartogram-1960-2030.svg",
          "seat-cartogram-1960-2030-split.svg", "seats-by-region.svg", "vintage-change.svg"]:
    shutil.copy(HERE / f, page_dir / f)
print("wrote", page_dir / "index.md")
