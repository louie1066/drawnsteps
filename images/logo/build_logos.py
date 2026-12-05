"""Rebuild the GetStepSure logo PNGs from the split mask (lab.npy).

lab.npy: 2D int array, 1 = top-left S (teal), 2 = larger S (amber), 0 = background.
It came from a watershed split of the blue mark in the uploaded screenshot.
Needs: numpy, Pillow, and LiberationSans-Bold.ttf (path below).
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
TEXT = (59, 130, 246)  # #3b82f6, the wordmark colour in both modes

lab = np.load("lab.npy")
h, w = lab.shape
font = ImageFont.truetype(FONT, 118)


def build(name, colour_a, colour_b):
    W, H = 1080, h + 200
    rgba = np.zeros((h, w, 4), np.uint8)
    rgba[lab == 1, :3] = colour_a; rgba[lab == 1, 3] = 255
    rgba[lab == 2, :3] = colour_b; rgba[lab == 2, 3] = 255
    mark = Image.fromarray(rgba, "RGBA")
    base = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    base.paste(mark, ((W - w) // 2, 20), mark)
    d = ImageDraw.Draw(base)
    bb = d.textbbox((0, 0), "GetStepSure", font=font)
    ty = 20 + h + 10
    d.text(((W - (bb[2] - bb[0])) // 2 - bb[0], ty), "GetStepSure", font=font, fill=TEXT + (255,))
    base.crop((0, 0, W, ty + (bb[3] - bb[1]) + 30)).save(name)


build("logo-dark-mode.png", (45, 212, 191), (251, 191, 36))   # bright teal and amber
build("logo-light-mode.png", (15, 118, 110), (194, 65, 12))   # deeper teal and burnt orange
