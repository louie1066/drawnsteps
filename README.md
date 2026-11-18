# Fixwise

Free, step-by-step how-to guides for everyday jobs. The site is built as static HTML from a single CSV file and is licensed under Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0).

## Files
- `guides.csv` is the only place guides are written. One row per guide.
- `pages/` holds the text of the About, Contact, Privacy, Terms and Licence pages.
- `templates/layout.html` is the shared page layout (header, footer, search, placeholders).
- `generate.py` reads the CSV and writes the whole site to `build/`.
- `css/`, `js/` and `images/` are copied into `build/` if they exist here.

## Run
    python3 generate.py

To check drafts before publishing, build a preview that includes them:
    python3 generate.py --preview

The preview goes into `build-preview/`, which is never the live site. Add `build/` and `build-preview/` to `.gitignore`, so generated files are not committed.

## Publishing rules
- Only rows with `status` = `published` are built. Use `draft` while writing.
- Guides in a category listed in `SAFETY_CATEGORIES` must have a `safety` warning and a `safety_checked` entry (who checked it, against which standard, and when). The build stops if either is missing. The site currently has no such categories, since electrics has been removed.
- Images must be listed in `image_alt` and must exist in `images/`.
- Steps and tools are separated by `|`. Do not use `|` inside any text.

## Adding a category
Add one line to `CATEGORIES` in `generate.py`, then use that key in the CSV `category` column.

## Before launch
- Set `SITE_URL` in `generate.py` to your real domain.
- Set `CONTACT_EMAIL` in `generate.py` to your own address.
- If you turn on AdSense, update the privacy page in `pages/privacy.html`, since it currently says the site uses no advertising cookies.
- Check that `css/`, `js/` and `images/` are present, or the pages will be unstyled.

## Licence
The guides, text and diagrams are licensed under CC BY-SA 4.0. See the Licence page on the site for details.
