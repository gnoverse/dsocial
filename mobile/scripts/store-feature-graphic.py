"""Google Play listing graphics: the 512x512 icon and the 1024x500 feature graphic (opaque PNG).

Usage, from mobile/: python3 scripts/store-feature-graphic.py [out-dir]   (needs Pillow; default ../docs/store/assets)
Colours and font are the app's (assets/styles/colors.ts, Inter). See docs/store/play.md.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

out = sys.argv[1] if len(sys.argv) > 1 else "../docs/store/assets"
os.makedirs(out, exist_ok=True)

NAVY = (4, 13, 32)  # colors.tertiary, the brand background
BLUE = (0, 110, 255)  # colors.primary
PINK = (255, 15, 99)  # colors.secondary (gnods)
WHITE = (255, 255, 255)
MUTED = (176, 190, 197)  # colors.grey
INTER = "node_modules/@expo-google-fonts/inter/{0}/Inter_{0}.ttf"

icon = Image.open("assets/images/icon.png").convert("RGBA")

# 1. Play icon: the launcher icon resized, 32-bit with alpha.
play_icon = icon.resize((512, 512), Image.LANCZOS)
play_icon.save(os.path.join(out, "play-icon-512.png"))
print("play-icon-512.png", play_icon.size, play_icon.mode)

# 2. Feature graphic. The gnome is white and grey on black: its luminance is the mask, so it sits on the navy.
W, H = 1024, 500
img = Image.new("RGB", (W, H), NAVY)
size = 400
gnome = icon.convert("L").resize((size, size), Image.LANCZOS)
img.paste(Image.new("RGB", (size, size), WHITE), (60, (H - size) // 2), gnome)

d = ImageDraw.Draw(img)
title = ImageFont.truetype(INTER.format("800ExtraBold"), 96)
sub = ImageFont.truetype(INTER.format("600SemiBold"), 32)
x = 470
d.text((x, 130), "dSocial", font=title, fill=WHITE)
d.text((x + 4, 268), "A decentralized social network", font=sub, fill=WHITE)
d.text((x + 4, 312), "on ", font=sub, fill=MUTED)
d.text((x + 4 + d.textlength("on ", font=sub), 312), "gno.land", font=sub, fill=BLUE)
# a gnod-pink rule under the name, the app's accent
d.rounded_rectangle((x + 6, 244, x + 86, 252), 4, fill=PINK)
for text, font in [("dSocial", title), ("A decentralized social network", sub)]:
    assert x + d.textlength(text, font=font) <= W - 30, f"too wide: {text}"

img.save(os.path.join(out, "feature-graphic.png"))
print("feature-graphic.png", img.size, img.mode)
