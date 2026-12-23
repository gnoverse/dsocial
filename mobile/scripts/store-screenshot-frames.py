"""Google Play phone screenshots: each raw emulator capture framed at 1080x1920 (9:16) under a caption.

Play refuses a long side more than twice the short side, and the emulator's 1080x2400 is 2.22.
Usage, from mobile/: python3 scripts/store-screenshot-frames.py <raw-dir> [out-dir]   (needs Pillow)
<raw-dir> holds the captures named in SHOTS (`adb exec-out screencap -p`, Medium_Phone emulator). See
docs/store/play.md for how they are taken.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

# raw name, framed name, caption lines, rows cut from the top (status bar 63 px, plus the DEMO band down to 115 px)
SHOTS = [
    ("welcome.png", "phone-1-welcome.png", "A social network", "on gno.land", 63),
    ("feed.png", "phone-2-feed.png", "Your feed,", "stored on chain", 115),
    ("thread.png", "phone-3-thread.png", "Reply and join", "the conversation", 115),
    ("profile.png", "phone-4-profile.png", "Follow the people", "you care about", 115),
    ("compose.png", "phone-5-compose.png", "Post in seconds,", "signed by Gnokey", 115),
]
W, H = 1080, 1920
NAVY = (4, 13, 32)  # colors.tertiary
BLUE = (77, 154, 255)  # theme onBrandAccent, readable on navy
WHITE = (255, 255, 255)
BOLD = ImageFont.truetype("node_modules/@expo-google-fonts/inter/800ExtraBold/Inter_800ExtraBold.ttf", 64)
TOP = 330  # caption band
RADIUS = 36

raw = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else "../docs/store/assets"
for src, dst, line1, line2, cut in SHOTS:
    shot = Image.open(os.path.join(raw, src)).convert("RGB")
    if src == "welcome.png":
        # the debug build's native version (v1.0.0); a store build shows its own, so leave the corner empty
        ImageDraw.Draw(shot).rectangle((900, 2210, 1080, 2290), fill=NAVY)
    shot = shot.crop((0, cut, shot.width, shot.height))
    h = H - TOP - 60
    w = round(shot.width * h / shot.height)
    shot = shot.resize((w, h), Image.LANCZOS)
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), RADIUS, fill=255)

    img = Image.new("RGB", (W, H), NAVY)
    d = ImageDraw.Draw(img)
    x = (W - w) // 2
    d.rounded_rectangle((x - 3, TOP - 3, x + w + 2, TOP + h + 2), RADIUS + 3, outline=(40, 52, 76), width=3)
    img.paste(shot, (x, TOP), mask)
    for i, (text, color) in enumerate([(line1, WHITE), (line2, BLUE)]):
        assert d.textlength(text, font=BOLD) <= W - 80, f"caption too wide: {text}"
        d.text(((W - d.textlength(text, font=BOLD)) / 2, 90 + i * 84), text, font=BOLD, fill=color)
    img.save(os.path.join(out, dst))
    print(dst, img.size, img.mode)
