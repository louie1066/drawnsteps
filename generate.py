#!/usr/bin/env python3
"""Fixwise site generator.

Reads guides.csv and writes a complete static site to build/:
one page per guide, paginated category pages, the home page,
search-index.json and sitemap.xml.

Run:  python3 generate.py

Only rows with status "published" are built. The build stops with a
list of problems if a published row is incomplete, so nothing broken
or unchecked goes live.
"""

import csv
import html
import json
import math
import re
import shutil
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CSV_FILE = ROOT / "guides.csv"
LAYOUT_FILE = ROOT / "templates" / "layout.html"
OUT_DIR = ROOT / "build"
SITE_URL = "https://fixwise-guides.netlify.app"  # replace with your real domain

PAGE_SIZE = 12                      # guides per category page
LATEST_COUNT = 6                    # guides shown on the home page
SAFETY_CATEGORIES = set()  # add a category key here if its guides need a safety warning and a recorded check

# Category key (used in the CSV) -> (display name, short description)
CATEGORIES = {
    "home-repairs": ("Home Repairs", "Doors, hinges, drains and other small fixes"),
    "garden": ("Garden", "Simple jobs for outdoor spaces"),
    "kitchen": ("Kitchen", "Small fixes and upkeep for the kitchen"),
    "cleaning": ("Cleaning", "Cleaning methods for the home, tools and surfaces"),
    "bikes": ("Bikes", "Basic bicycle care, adjustments and repairs"),
    "phones": ("Phones", "Settings, storage, battery and everyday jobs on your phone"),
    "computers": ("Computers", "Windows and Mac tips for laptops and desktop computers"),
    "online-safety": ("Online Safety", "Passwords, sign-in security, scams and safe updates"),
    "furniture": ("Furniture", "Assembly, repair and care for furniture"),
}

CONTACT_EMAIL = "louie1066@gmail.com"  # replace with your own address, e.g. your Gmail

# Static pages: (file name in pages/ without .html, page title, meta description)
PAGES = [
    ("about", "About us", "About Fixwise and how the guides are written."),
    ("contact", "Contact us", "Send Fixwise a question, correction or guide request."),
    ("privacy", "Privacy policy", "How Fixwise handles personal information."),
    ("terms", "Terms of use", "Terms for using Fixwise guides."),
    ("licence", "Licence", "Creative Commons licence for Fixwise guides and diagrams."),
]

ID_PATTERN = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
VIDEO_URL_PATTERN = re.compile(r"^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$")
REQUIRED_FIELDS = ["id", "category", "title", "summary", "steps"]


# ---------- Helpers ----------

def esc(text):
    """Escape text so it is safe to place inside HTML."""
    return html.escape(text or "", quote=True)


def split_list(value):
    """Split a '|' separated cell into a list, dropping empty items."""
    return [item.strip() for item in (value or "").split("|") if item.strip()]


def split_slots(value):
    """Split a '|' separated cell but keep empty items, so each item lines up with a step."""
    return [item.strip() for item in (value or "").split("|")] if (value or "").strip() else []


def write(path, text):
    """Create the folder if needed, then write the file as UTF-8."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


# ---------- Reading and checking the CSV ----------

def read_guides(include_drafts=False):
    """Return (guides in CSV order, list of problems found).

    By default only published rows are returned. include_drafts=True (used by --preview)
    also returns drafts, so they can be reviewed in a preview build.
    """
    guides, errors = [], []
    seen_ids = set()

    with CSV_FILE.open(encoding="utf-8", newline="") as f:
        for line_no, raw in enumerate(csv.DictReader(f), start=2):
            row = {key: (value or "").strip() for key, value in raw.items()}
            if not include_drafts and row.get("status", "").lower() != "published":
                continue  # drafts are skipped, not checked

            where = f"guides.csv line {line_no} ({row.get('id') or 'no id'})"
            for field in REQUIRED_FIELDS:
                if not row.get(field):
                    errors.append(f"{where}: '{field}' is empty")

            if row.get("id"):
                if not ID_PATTERN.match(row["id"]):
                    errors.append(f"{where}: id must be lowercase words joined by hyphens")
                if row["id"] in seen_ids:
                    errors.append(f"{where}: duplicate id")
                seen_ids.add(row["id"])

            category = row.get("category", "")
            if category and category not in CATEGORIES:
                errors.append(f"{where}: unknown category '{category}'")

            if category in SAFETY_CATEGORIES:
                if not row.get("safety"):
                    errors.append(f"{where}: this category needs a safety warning")
                if not row.get("safety_checked"):
                    errors.append(f"{where}: this category needs safety_checked before publishing")

            if row.get("image"):
                if not row.get("image_alt"):
                    errors.append(f"{where}: image needs image_alt text")
                if not (ROOT / "images" / row["image"]).exists():
                    errors.append(f"{where}: images/{row['image']} not found")

            # Step diagrams: step_images and step_image_alts line up with steps, one slot per step.
            # Leave a slot empty (two "|" in a row) for a step with no diagram.
            step_images = split_slots(row.get("step_images"))
            step_alts = split_slots(row.get("step_image_alts"))
            if step_images or step_alts:
                step_count = len(split_list(row.get("steps")))
                if len(step_images) != step_count:
                    errors.append(f"{where}: step_images needs {step_count} slots (one per step), found {len(step_images)}")
                if len(step_alts) != step_count:
                    errors.append(f"{where}: step_image_alts needs {step_count} slots (one per step), found {len(step_alts)}")
                for number, name in enumerate(step_images, start=1):
                    if not name:
                        continue
                    if not (ROOT / "images" / name).exists():
                        errors.append(f"{where}: step {number} image images/{name} not found")
                    if number > len(step_alts) or not step_alts[number - 1]:
                        errors.append(f"{where}: step {number} image needs alt text in step_image_alts")

            # Optional video: a plain link to a YouTube video, with the title shown as the link text.
            video_url = (row.get("video_url") or "").strip()
            if video_url:
                if not VIDEO_URL_PATTERN.match(video_url):
                    errors.append(f"{where}: video_url must look like https://www.youtube.com/watch?v=VIDEO_ID")
                if not (row.get("video_title") or "").strip():
                    errors.append(f"{where}: video_url needs a video_title")

            guides.append(row)

    return guides, errors


# ---------- Shared parts ----------

def nav_chip(href, label, active):
    current = ' aria-current="page"' if active else ""
    return f'<a class="nav-chip" href="{href}"{current}>{esc(label)}</a>'


def render_page(template, *, root, title, description, nav_active, content, path=None, extra_head=""):
    """Fill the layout template. root is "" on the home page and "../" elsewhere.

    path is the page's address relative to SITE_URL, used for the canonical link.
    extra_head is any additional markup for the <head>, such as structured data."""
    head = extra_head
    if path is not None:
        head = f'<link rel="canonical" href="{SITE_URL}/{path}">\n  ' + head
    nav = [nav_chip(f"{root}index.html", "Home", nav_active == "home")]
    nav += [
        nav_chip(f"{root}{key}/index.html", name, nav_active == key)
        for key, (name, _) in CATEGORIES.items()
    ]
    replacements = {
        "{{root}}": root,
        "{{title}}": esc(title),
        "{{description}}": esc(description),
        "{{head_extra}}": head,
        "{{nav}}": "\n      ".join(nav),
        "{{year}}": str(date.today().year),
        "{{content}}": content,  # last, so nothing inside the content gets replaced
    }
    page = template
    for placeholder, value in replacements.items():
        page = page.replace(placeholder, value)
    return page


def card(guide, root):
    """One guide card. root is the path back to the site root."""
    category_name = CATEGORIES[guide["category"]][0]
    return (
        f'<a class="card card-link guide-card" href="{root}guides/{esc(guide["id"])}.html">'
        f'<p class="card-label">{esc(category_name)}</p>'
        f'<h3 class="card-title">{esc(guide["title"])}</h3>'
        f'<p class="card-text">{esc(guide["summary"])}</p>'
        "</a>"
    )


# ---------- Page builders ----------

def guide_content(guide):
    """Body of one guide page: warning, image, tools, then numbered steps."""
    category_name = CATEGORIES[guide["category"]][0]
    parts = [
        '<article class="guide">',
        f'<p class="breadcrumb"><a href="../index.html">Home</a> / '
        f'<a href="../{guide["category"]}/index.html">{esc(category_name)}</a></p>',
        f'<h1>{esc(guide["title"])}</h1>',
        f'<p class="lead">{esc(guide["summary"])}</p>',
    ]

    safety = split_list(guide["safety"])
    if safety:
        items = "".join(f"<li>{esc(item)}</li>" for item in safety)
        parts.append(f'<section class="warning"><h2>Safety first</h2><ul>{items}</ul></section>')

    if guide.get("image"):
        parts.append(
            f'<figure class="hero-figure"><img src="../images/{esc(guide["image"])}" '
            f'alt="{esc(guide["image_alt"])}" loading="lazy"></figure>'
        )

    tools = split_list(guide["tools"])
    if tools:
        items = "".join(f"<li>{esc(item)}</li>" for item in tools)
        parts.append(f'<h2>What you need</h2><ul class="tools">{items}</ul>')

    step_images = split_slots(guide.get("step_images"))
    step_alts = split_slots(guide.get("step_image_alts"))
    items = []
    for index, step in enumerate(split_list(guide["steps"])):
        figure = ""
        if index < len(step_images) and step_images[index]:
            figure = (
                f'<figure class="step-figure"><img src="../images/{esc(step_images[index])}" '
                f'alt="{esc(step_alts[index])}" loading="lazy"></figure>'
            )
        items.append(f"<li><p>{esc(step)}</p>{figure}</li>")
    parts.append(f'<h2>Steps</h2><ol class="steps">{"".join(items)}</ol>')

    # A link only, not an embedded player, so the page loads nothing from YouTube
    # and sets no cookies until the visitor chooses to follow the link.
    if (guide.get("video_url") or "").strip():
        parts.append(
            '<section class="video"><h2>Watch a video</h2>'
            f'<p><a href="{esc(guide["video_url"].strip())}" target="_blank" rel="noopener noreferrer">'
            f'{esc(guide["video_title"].strip())}</a></p>'
            '<p class="video-note">Opens YouTube in a new tab. This video is made by someone else, '
            'not by Fixwise, and may differ from the steps above.</p></section>'
        )

    if guide.get("safety_checked"):
        parts.append(f'<p class="updated">Safety checked: {esc(guide["safety_checked"])}</p>')

    parts.append("</article>")
    return "".join(parts)


def pager_html(number, total):
    if total <= 1:
        return ""

    def url(n):
        return "index.html" if n == 1 else f"page-{n}.html"

    # Page numbers to show: all of them when there are few, otherwise the first,
    # the last and the pages next to the current one, with "..." for the gaps.
    if total <= 7:
        shown = list(range(1, total + 1))
    else:
        shown = sorted({1, total, number - 1, number, number + 1} & set(range(1, total + 1)))

    links = []
    if number > 1:
        links.append(f'<a class="nav-chip" href="{url(number - 1)}" aria-label="Previous page">Previous</a>')
    previous = 0
    for n in shown:
        if n - previous > 1:
            links.append('<span class="pager-gap" aria-hidden="true">...</span>')
        if n == number:
            links.append(f'<span class="nav-chip" aria-current="page" aria-label="Page {n}, current page">{n}</span>')
        else:
            links.append(f'<a class="nav-chip" href="{url(n)}" aria-label="Page {n}">{n}</a>')
        previous = n
    if number < total:
        links.append(f'<a class="nav-chip" href="{url(number + 1)}" aria-label="Next page">Next</a>')
    return f'<nav class="pager" aria-label="Pages">{"".join(links)}</nav>'


def category_pages(key, guides):
    """Return (filename, content) for each page of one category."""
    name, description = CATEGORIES[key]
    total = max(1, math.ceil(len(guides) / PAGE_SIZE))
    pages = []
    for number in range(1, total + 1):
        chunk = guides[(number - 1) * PAGE_SIZE : number * PAGE_SIZE]
        filename = "index.html" if number == 1 else f"page-{number}.html"
        if chunk:
            body = '<div class="grid">' + "".join(card(g, "../") for g in chunk) + "</div>"
        else:
            body = '<p class="lead">No guides yet. Check back soon.</p>'
        content = (
            f'<section class="intro"><h1>{esc(name)}</h1>'
            f'<p class="lead">{esc(description)}</p></section>'
            f"{body}{pager_html(number, total)}"
        )
        pages.append((filename, content))
    return pages


def home_content(guides):
    category_cards = []
    for key, (name, description) in CATEGORIES.items():
        count = sum(1 for g in guides if g["category"] == key)
        label = f"{count} guide{'' if count == 1 else 's'}"
        category_cards.append(
            f'<a class="card card-link" href="{key}/index.html">'
            f'<p class="card-label">{label}</p>'
            f'<h3 class="card-title">{esc(name)}</h3>'
            f'<p class="card-text">{esc(description)}</p></a>'
        )

    latest = list(reversed(guides))[:LATEST_COUNT]  # newest rows are at the bottom of the CSV
    latest_cards = "".join(card(g, "") for g in latest) or '<p class="lead">No guides yet.</p>'

    return (
        '<section class="intro"><h1>Fix it yourself, step by step</h1>'
        '<p class="lead">Free, practical guides for everyday jobs. Each one lists what you need, '
        "the safety checks, and the steps in order.</p></section>"
        '<h2 class="section-title">Categories</h2>'
        f'<div class="grid">{"".join(category_cards)}</div>'
        '<h2 class="section-title">Latest guides</h2>'
        f'<div class="grid">{latest_cards}</div>'
    )


def static_pages():
    """Yield (slug, title, description, content) for each page listed in PAGES."""
    for slug, title, description in PAGES:
        text = (ROOT / "pages" / f"{slug}.html").read_text(encoding="utf-8")
        yield slug, title, description, text.replace("{{email}}", esc(CONTACT_EMAIL))


def sitemap_content(guides):
    """Visitor-facing site map, built from the same data as the rest of the site."""
    page_links = "".join(
        f'<li><a href="{slug}.html">{esc(title)}</a></li>' for slug, title, _ in PAGES
    )
    sections = []
    for key, (name, _) in CATEGORIES.items():
        items = "".join(
            f'<li><a href="guides/{esc(g["id"])}.html">{esc(g["title"])}</a></li>'
            for g in guides if g["category"] == key
        ) or "<li>No guides yet</li>"
        sections.append(f'<li><a href="{key}/index.html">{esc(name)}</a><ul>{items}</ul></li>')
    return (
        '<h1>Site map</h1><p class="lead">Every page on Fixwise.</p>'
        '<h2 class="section-title">Pages</h2>'
        '<ul class="sitemap"><li><a href="index.html">Home</a></li>'
        f'{page_links}<li><a href="sitemap.html">Site map</a></li></ul>'
        '<h2 class="section-title">Categories and guides</h2>'
        f'<ul class="sitemap">{"".join(sections)}</ul>'
    )


# ---------- Index and sitemap ----------

def search_records(guides):
    return [
        {
            "id": g["id"],
            "title": g["title"],
            "summary": g["summary"],
            "category": CATEGORIES[g["category"]][0],
            "tools": split_list(g["tools"]),
            "href": f"guides/{g['id']}.html",
        }
        for g in guides
    ]


def howto_json_ld(guide):
    """schema.org HowTo markup, so search engines can understand the guide's steps."""
    data = {
        "@context": "https://schema.org",
        "@type": "HowTo",
        "name": guide["title"],
        "description": guide["summary"],
        "step": [
            {"@type": "HowToStep", "position": n, "text": text}
            for n, text in enumerate(split_list(guide["steps"]), 1)
        ],
    }
    tools = split_list(guide["tools"])
    if tools:
        data["tool"] = [{"@type": "HowToTool", "name": name} for name in tools]
    if guide.get("image"):
        data["image"] = f"{SITE_URL}/images/{guide['image']}"
    text = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    return f'<script type="application/ld+json">{text}</script>'


def sitemap_xml(paths):
    rows = "".join(f"  <url><loc>{SITE_URL}/{path}</loc></url>\n" for path in paths)
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{rows}</urlset>\n"
    )


# ---------- Build ----------

def main():
    # "python3 generate.py --preview" builds drafts too, into build-preview/ (never published as the live site).
    global OUT_DIR
    preview = "--preview" in sys.argv
    if preview:
        OUT_DIR = ROOT / "build-preview"

    guides, errors = read_guides(include_drafts=preview)
    if errors:
        print("Build stopped. Fix these rows in guides.csv:")
        for error in errors:
            print(f"  - {error}")
        sys.exit(1)

    template = LAYOUT_FILE.read_text(encoding="utf-8")

    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir()
    for folder in ("css", "js", "images"):  # copy static files if the folder exists
        if (ROOT / folder).exists():
            shutil.copytree(ROOT / folder, OUT_DIR / folder)

    paths = [""]  # sitemap entries, relative to SITE_URL

    write(OUT_DIR / "index.html", render_page(
        template, root="", title="Fixwise",
        description="Free step-by-step how-to guides for everyday jobs.",
        nav_active="home", content=home_content(guides), path="",
    ))

    page_count = 1
    for key, (name, description) in CATEGORIES.items():
        in_category = [g for g in guides if g["category"] == key]
        for filename, content in category_pages(key, in_category):
            write(OUT_DIR / key / filename, render_page(
                template, root="../", title=f"{name} | Fixwise",
                description=description, nav_active=key, content=content,
                path=f"{key}/" if filename == "index.html" else f"{key}/{filename}",
            ))
            paths.append(f"{key}/" if filename == "index.html" else f"{key}/{filename}")
            page_count += 1

    for guide in guides:
        write(OUT_DIR / "guides" / f"{guide['id']}.html", render_page(
            template, root="../", title=f"{guide['title']} | Fixwise",
            description=guide["summary"], nav_active=guide["category"],
            content=guide_content(guide), path=f"guides/{guide['id']}.html",
            extra_head=howto_json_ld(guide),
        ))
        paths.append(f"guides/{guide['id']}.html")
        page_count += 1

    # Static pages from pages/, plus the visitor-facing site map.
    for slug, title, description, content in static_pages():
        write(OUT_DIR / f"{slug}.html", render_page(
            template, root="", title=f"{title} | Fixwise",
            description=description, nav_active="", content=content, path=f"{slug}.html",
        ))
        paths.append(f"{slug}.html")
        page_count += 1

    write(OUT_DIR / "sitemap.html", render_page(
        template, root="", title="Site map | Fixwise",
        description="Every page on Fixwise.", nav_active="",
        content=sitemap_content(guides), path="sitemap.html",
    ))
    paths.append("sitemap.html")
    page_count += 1

    # Search index, loaded by js/search.js. Written as a script file so it also works when opened from disk.
    write(OUT_DIR / "js" / "search-index.js",
          "window.FIXWISE_SEARCH = " + json.dumps(search_records(guides), ensure_ascii=False) + ";\n")
    write(OUT_DIR / "sitemap.xml", sitemap_xml(paths))
    # Tells search engines they may crawl everything, and where the sitemap is.
    write(OUT_DIR / "robots.txt", f"User-agent: *\nAllow: /\n\nSitemap: {SITE_URL}/sitemap.xml\n")

    print(f"Built {len(guides)} guide(s) and {page_count} page(s) plus search index and sitemap in build/")


if __name__ == "__main__":
    main()
