from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np

W, H = 1200, 630
FONT = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.otf"

def f(size):
    return ImageFont.truetype(FONT, size)

# ---- background: diagonal gradient navy ----
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
t = np.clip((xx / W) * 0.55 + (yy / H) * 0.45, 0, 1)
c1 = np.array([8, 22, 39], dtype=np.float32)     # #081627
c2 = np.array([20, 52, 92], dtype=np.float32)    # #14345c
arr = c1[None, None, :] + (c2 - c1)[None, None, :] * t[:, :, None]
img = Image.fromarray(arr.astype(np.uint8), "RGB").convert("RGBA")

# ---- mint glow (blurred circle) ----
glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse([W - 460, -330, W + 240, 370], fill=(52, 211, 153, 70))
glow = glow.filter(ImageFilter.GaussianBlur(110))
img = Image.alpha_composite(img, glow)

# ---- faint grid ----
grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gr = ImageDraw.Draw(grid)
for x in range(0, W, 60):
    gr.line([(x, 0), (x, H)], fill=(255, 255, 255, 12), width=1)
for y in range(0, H, 60):
    gr.line([(0, y), (W, y)], fill=(255, 255, 255, 12), width=1)
# fade the grid out toward bottom-right
mask = np.clip(1 - (((xx / W) * 0.75 + (yy / H) * 0.55) - 0.15), 0, 1) * 255
mask = mask.astype(np.uint8)
grid.putalpha(Image.fromarray(mask, "L").point(lambda v: int(v * 0.55)))
img = Image.alpha_composite(img, grid)

d = ImageDraw.Draw(img)
MINT = (52, 211, 153)
WHITE = (238, 244, 251)
MUTED = (185, 206, 228)
SOFT = (127, 157, 190)

def text(x, y, s, font, fill, bold=0):
    # fake weight by drawing with a thin stroke
    d.text((x, y), s, font=font, fill=fill, stroke_width=bold, stroke_fill=fill)

# ---- brand ----
bx, by, bs = 72, 54, 58
d.rounded_rectangle([bx, by, bx + bs, by + bs], radius=17, fill=MINT)
d.line([(bx + 15, by + 38), (bx + 25, by + 26), (bx + 32, by + 32), (bx + 44, by + 17)],
       fill=(11, 31, 58), width=5, joint="curve")
text(bx + 76, by + 1, "재테크 계산기", f(27), (205, 223, 242), bold=1)
text(bx + 77, by + 36, "돈 계산, 30초면 끝", f(18), SOFT)

# ---- headline ----
fx = 72
title_f = f(70)
text(fx, 196, "물타기부터 대출 이자까지", title_f, WHITE, bold=1)
text(fx, 286, "한 화면에서 ", title_f, MINT, bold=1)
w = d.textlength("한 화면에서 ", font=title_f)
text(fx + w, 286, "바로 계산", title_f, WHITE, bold=1)

# ---- subtitle ----
sub_f = f(29)
text(fx, 400, "물타기 · 수익률·세금 · 복리 적립식 · 대출 이자", sub_f, MUTED)

# ---- pills ----
pill_f = f(21)
pills = [("무료", True), ("설치·회원가입 없이", False), ("모바일 최적화", False)]
overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
od = ImageDraw.Draw(overlay)
px = fx
py = 460
boxes = []
for label, solid in pills:
    tw = d.textlength(label, font=pill_f)
    pw = tw + 44
    boxes.append((px, py, px + pw, label, solid))
    if solid:
        od.rounded_rectangle([px, py, px + pw, py + 46], radius=23, fill=(126, 240, 192, 255))
    else:
        od.rounded_rectangle([px, py, px + pw, py + 46], radius=23,
                             fill=(255, 255, 255, 26), outline=(255, 255, 255, 80), width=1)
    px += pw + 14
img = Image.alpha_composite(img, overlay)
d = ImageDraw.Draw(img)
for x0, y0, x1, label, solid in boxes:
    if solid:
        text(x0 + 22, y0 + 10, label, pill_f, (11, 31, 58), bold=1)
    else:
        text(x0 + 22, y0 + 10, label, pill_f, (214, 232, 248))

# ---- chart bars (right bottom) ----
bars = [0.22, 0.31, 0.27, 0.40, 0.48, 0.57, 0.66, 0.78, 0.92, 1.0]
bw, gap, base, maxh = 18, 12, 596, 104
sx = W - 72 - (len(bars) * bw + (len(bars) - 1) * gap)
bar_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
bd = ImageDraw.Draw(bar_layer)
for i, hgt in enumerate(bars):
    h = int(maxh * hgt)
    x0 = sx + i * (bw + gap)
    bd.rounded_rectangle([x0, base - h, x0 + bw, base], radius=5,
                         fill=(52, 211, 153, 110 + int(140 * hgt)))
img = Image.alpha_composite(img, bar_layer)
d = ImageDraw.Draw(img)

# ---- url ----
text(fx, 556, "kidrain-hash.github.io/finance-calc", f(22), (143, 176, 207))

img.convert("RGB").save("assets/og-image.png", optimize=True)
print("saved", img.size)
