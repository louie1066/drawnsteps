# GetStepSure logo: handover (21 Nov 2026)

## Status
- Name: getstepsure.com is chosen but NOT confirmed as bought. Check the .com is owned, the social handles, and trademark before using the logo on the live site.
- Logo is NOT added to the site yet (no header or share-image changes made).
- Source: a Gemini-generated image uploaded by Mark. The final artwork is a traced and recoloured version of Mark's chosen S-only logo, not a design drawn from scratch.

## Files
- logo-dark-mode.png: for the dark header. Bright teal (#2dd4bf) top-left S, amber (#fbbf24) larger S, wordmark #3b82f6. Transparent background, 1080 x 856.
- logo-light-mode.png: for the light header. Deeper teal (#0f766e) and burnt orange (#c2410c), wordmark #3b82f6. Transparent background.
- logo-split-solid.png and logo-split-gradient.png: the same split with white text, for comparison only.
- build_logos.py and lab.npy: regenerate both logo PNGs. Change the colours at the bottom of the script.

## Colour and contrast
- Wordmark #3b82f6 is about 3.8:1 on white and on the dark teal-to-indigo header. That passes WCAG AA for large text only. Keep the wordmark large.
- The bright dark-mode S colours show on the dark header but not on white. Do not use them on a light background.

## Known limits
- The PNGs are raster traces, not clean vectors. For a sharp SVG, redraw the two S's in a vector editor (Inkscape or Figma) using the PNG as a guide.
- The split between the two S's comes from a watershed on the shape. Check the crossings at full size.
- The uploaded source screenshot is not in this package. build_logos.py only needs lab.npy, which is included.

## Next steps
1. Mark confirms getstepsure.com is bought and the logo is cleared for use.
2. Add logo-dark-mode.png for the dark theme and logo-light-mode.png for the light theme in the header template (templates/layout.html), switched with the theme CSS.
3. Update the site name and SITE_URL (https://getstepsure.com) in generate.py, and regenerate share images with scripts/make_share_images.py.
4. Build and test: python3 generate.py --preview, then check the header at phone and desktop widths in both modes.
