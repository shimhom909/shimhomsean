#!/usr/bin/env python3
"""從四張 GIF（使用者給的走路／被打動畫；每張三格、640×360、30 格畫面）切出六個角色去背的動畫分格圖。

用法（在 party-racer 資料夾執行）：
  python3 tools/cut-anim.py 走路-貓狗兔.gif 走路-水豚浣熊羊駝.gif 被打-貓狗兔.gif 被打-水豚浣熊羊駝.gif [--preview]
  → img/chara/<id>-walk.webp、<id>-hit.webp、<id>-dizzy.webp，和 js/chara-anims.js（每段動畫幾格、多大、播多快）

GIF 的三格由左到右：貓狗兔那張是加班橘貓、帽T柴柴、躺平兔；另一張是佛系水豚、想睡浣熊、崩潰羊駝（和角色卡同一套姿勢）。
被打的 GIF 前 6 格和走路一樣，第 6 格（貓是第 7 格）被打中閃一下，之後眼睛變蚊香、吐舌頭、頭上轉星星、手上的東西被打飛：
  walk   走路（從走路 GIF 找出循環長度，最多 16 格）
  hit    被打中的那一下（4 格，播一次）
  dizzy  被打暈（之後的格子隔一格取一格，來回播）
GIF 很大（各約 5MB）沒有放進專案，要重切時再拿原檔來跑。

做法：每一格畫面先放大到和角色卡差不多的解析度，用 cut-sprites.py 同一套「從邊緣灌水」去背；三段動畫用同一個縮放、
同一個腳底中心（從走路的格子算），換動畫時角色不會跳；依「拿東西的圖」的高度縮放，讓動畫和站著的圖一樣大。
"""
import importlib.util
import json
import math
import sys
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter
from scipy import ndimage

spec = importlib.util.spec_from_file_location('cutsprites', 'tools/cut-sprites.py')
cs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cs)

ORDER = [['cat', 'dog', 'rabbit'], ['capybara', 'raccoon', 'alpaca']]
# 每張 GIF 三格的內框（x0, x1）；上面的標題字不要
PANELS = [[(18, 195), (232, 408), (445, 622)], [(16, 193), (230, 407), (444, 621)]]
Y0, Y1 = 38, 360
UP = 1.45            # 先放大這麼多再去背（接近角色卡的解析度，cut-sprites 的門檻才適用）
MAX_FRAMES = 16
STORE = 0.52         # 存檔時再縮小（遊戲裡畫的時候乘回 1/STORE）；省檔案大小
FPS = 10             # GIF 原本的速度（每格 0.1 秒）
HIT_START = {'cat': 7, 'raccoon': 8, 'alpaca': 8}   # 被打的 GIF 從第幾格開始被打中（其他角色是第 6 格；浣熊前兩格整片閃光，去背會破洞，跳過；羊駝慢兩格才有反應）
HIT_LEN = 4
DIZZY_STEP = 2
# 墨線有缺口、裡面又是米白色的東西（浣熊的枕頭）：背景灌水不能鑽過這麼寬（像素，放大後）以下的縫
GAP = {}
# 角色超出格子邊框的地方（浣熊的枕頭壓在左邊框上）：在裁切框的這一段邊上擋住，背景灌水才不會從這裡灌進枕頭
# （放大後的座標 x0, y0, x1, y1）。和 cut-sprites.py 的 SEAL 一樣
SEAL = {'raccoon': [(0, 180, 4, 460)]}


def mask_of(rgb, gap=0, seal=()):
    """和 cut-sprites.cut() 同一套去背，只是沒有每張卡特別擦掉的範圍。回傳 (前景遮罩, 紙色距離)。"""
    h, w, _ = rgb.shape
    paper = np.median(np.concatenate([rgb[:6].reshape(-1, 3), rgb[:, :6].reshape(-1, 3), rgb[:, -6:].reshape(-1, 3)]), 0)
    dist = np.sqrt(((rgb - paper) ** 2).sum(2))
    gray = rgb.mean(2)
    sat = rgb.max(2) - rgb.min(2)
    cand = (dist < 50) | ((gray > 165) & (sat < 64) & (dist < 86) & (gray <= paper.mean() + 6))
    for (sx0, sy0, sx1, sy1) in seal:
        cand[sy0:sy1, sx0:sx1] = False
    # 有 gap 時先把背景候選做開運算：比 gap 窄的縫被關起來，灌水就鑽不進枕頭裡
    seed = ndimage.binary_opening(cand, structure=np.ones((gap * 2 + 1, gap * 2 + 1))) if gap else cand
    lab, n = ndimage.label(seed)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    if gap:
        bg = ndimage.binary_dilation(bg, iterations=gap + 1) & cand   # 吃回原本的邊，但鑽不進窄縫
    fg = ~bg
    fg = ndimage.binary_opening(fg, iterations=1)
    lab, n = ndimage.label(fg)
    if n == 0:
        return fg, dist
    sizes = ndimage.sum(fg, lab, range(1, n + 1))
    main = int(np.argmax(sizes)) + 1
    keep = np.zeros(n + 1, bool)
    keep[main] = True
    near = ndimage.binary_dilation(lab == main, iterations=24)
    for k in range(1, n + 1):
        if k == main:
            continue
        m = lab == k
        colorful = (sat[m] > 45).mean() > 0.35
        # 手上的東西（咖啡、蓮花、扳手）常常跟身體分開一點點：大塊、或有顏色又靠近的留下；飛散的紙張、速度線不要
        if sizes[k - 1] > 1600 and (m & near).any():
            keep[k] = True
        elif sizes[k - 1] > 260 and colorful and (m & near).any():
            keep[k] = True
    fg = keep[lab]
    # 腳下的煙塵和陰影斜線：最下面一段只留實心的部分
    rows = np.where(fg.any(1))[0]
    if len(rows):
        band0 = max(0, rows[-1] - 40)
        loose = fg & ~((dist < 56) & (gray <= paper.mean() + 6))
        opened = ndimage.binary_opening(loose, structure=np.ones((5, 5)))
        opened = ndimage.binary_dilation(opened, iterations=2) & loose
        fg[band0:] = opened[band0:]
        lab2, n2 = ndimage.label(fg)
        if n2 > 1:
            sz = ndimage.sum(fg, lab2, range(1, n2 + 1))
            small = np.zeros(n2 + 1, bool)
            small[1:] = sz < 120
            fg &= ~small[lab2]
    # 補墨線裡的小洞
    holes = ndimage.binary_fill_holes(fg) & ~fg
    hl, hn = ndimage.label(holes)
    if hn:
        hs = ndimage.sum(holes, hl, range(1, hn + 1))
        tiny = np.zeros(hn + 1, bool)
        tiny[1:] = hs < 40
        fg |= tiny[hl]
    for (sx0, sy0, sx1, sy1) in seal:
        fg[sy0:sy1, sx0:sx1] = False          # 擋背景用的那條邊本身不是角色
    return fg, dist


def frames_of(path):
    im = Image.open(path)
    out = []
    for i in range(im.n_frames):
        im.seek(i)
        out.append(im.convert('RGB').copy())
    return out


def loop_len(cut):
    """和第 0 格最像的那一格（8～29 格之間）＝循環長度。只比前景（角色）的部分，紙的雜訊不算。"""
    a0, m0 = cut[0]
    best, bl = 1e9, len(cut)
    for L in range(8, len(cut)):
        a, m = cut[L]
        both = m0 | m
        d = (np.abs(a0 - a).mean(2) * both).sum() / max(1, both.sum()) + (m0 ^ m).mean() * 400
        if d < best:
            best, bl = d, L
    return bl


def cut_frames(frames, g, p, cid, idx):
    x0, x1 = PANELS[g][p]
    out = []
    for i in idx:
        crop = frames[i].crop((x0, Y0, x1, Y1))
        crop = crop.resize((round(crop.width * UP), round(crop.height * UP)), Image.LANCZOS)
        rgb = np.asarray(crop).astype(float)
        fg, _ = mask_of(rgb, GAP.get(cid, 0), SEAL.get(cid, ()))
        out.append((rgb, fg))
    return out


def strip_of(cut, cx, bot, k):
    """同一個框（cx 為中心、bot 為底）裁所有格子，縮放 k×STORE，排成一條。回傳 (圖, 每格寬, 高)。"""
    union = np.zeros_like(cut[0][1])
    for _, m in cut:
        union |= m
    ys, xs = np.where(union)
    top = ys.min()
    half = int(math.ceil(max(cx - xs.min(), xs.max() - cx))) + 2
    fw = round(half * 2 * k * STORE)
    fh = round((bot - top + 1) * k * STORE)
    strip = Image.new('RGBA', (fw * len(cut), fh), (0, 0, 0, 0))
    tiles = []
    for j, (rgb, m) in enumerate(cut):
        m = m.copy()
        m[bot + 1:] = False
        alpha = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
        col = Image.fromarray(rgb.astype(np.uint8))
        col = ImageEnhance.Contrast(col).enhance(1.12)
        col = ImageEnhance.Color(col).enhance(1.12)
        rgba = col.convert('RGBA')
        rgba.putalpha(alpha)
        box = (int(round(cx - half)), int(top), int(round(cx + half)), int(bot + 1))
        tile = Image.new('RGBA', (box[2] - box[0], box[3] - box[1]), (0, 0, 0, 0))
        src = rgba.crop((max(0, box[0]), box[1], min(rgba.width, box[2]), box[3]))
        tile.paste(src, (max(0, -box[0]), 0))
        tile = tile.resize((fw, fh), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.2, percent=50, threshold=2))
        strip.paste(tile, (j * fw, 0), tile)
        tiles.append(tile)
    return strip, fw, fh, tiles


def main():
    paths = [a for a in sys.argv[1:] if not a.startswith('--')]
    preview = '--preview' in sys.argv
    if len(paths) != 4:
        sys.exit(__doc__)
    meta = {}
    shown = []
    for g in range(2):
        walk_frames = frames_of(paths[g])
        hit_frames = frames_of(paths[g + 2])
        for p, cid in enumerate(ORDER[g]):
            # ── 走路：找循環長度 ──
            allw = cut_frames(walk_frames, g, p, cid, range(len(walk_frames)))
            L = loop_len(allw)
            step = math.ceil(L / MAX_FRAMES)
            walk = [allw[i] for i in range(0, L, step)]
            # 縮放、腳底中心、地面：都從走路的格子算，三段動畫共用
            heights, feet, bots = [], [], []
            for _, m in walk:
                r = np.where(m.any(1))[0]
                heights.append(r[-1] - r[0])
                bots.append(r[-1])
                low = m[int(r[-1] - (r[-1] - r[0]) * 0.25):r[-1] + 1]
                feet.append(np.where(low)[1].mean())
            cx = float(np.median(feet))
            bot = int(max(bots))
            hold = Image.open(f'img/chara/{cid}-hold.webp')
            k = hold.height / float(np.median(heights))
            # ── 被打：打中的那幾格、之後暈的格子 ──
            h0 = HIT_START.get(cid, 6)
            hit = cut_frames(hit_frames, g, p, cid, range(h0, h0 + HIT_LEN))
            dizzy = cut_frames(hit_frames, g, p, cid, range(h0 + HIT_LEN, len(hit_frames), DIZZY_STEP))
            meta[cid] = {}
            for name, cut, fps in [('walk', walk, FPS / step), ('hit', hit, FPS * 1.2), ('dizzy', dizzy, FPS / DIZZY_STEP)]:
                strip, fw, fh, tiles = strip_of(cut, cx, bot, k)
                strip.save(f'img/chara/{cid}-{name}.webp', quality=80, method=6)
                meta[cid][name] = {'n': len(cut), 'w': fw, 'h': fh, 's': round(1 / STORE, 4), 'fps': round(fps, 2)}
                shown += tiles[::max(1, len(tiles) // 3)][:3]
                print(f'{cid} {name}: {len(cut)} 格，每格 {fw}×{fh}' + (f'（循環 {L} 格，每 {step} 格取 1）' if name == 'walk' else ''))
    with open('js/chara-anims.js', 'w') as f:
        f.write('// 角色動畫的分格資料（tools/cut-anim.py 產生，不要手改）\n')
        f.write('// walk 走路、hit 被打中那一下、dizzy 被打暈；n 幾格、w／h 每格大小（像素）、s 畫的時候要放大幾倍（存檔時縮小過）、fps 原本的播放速度\n')
        f.write('export const CHARA_ANIMS = ' + json.dumps(meta, ensure_ascii=False) + ';\n')
    if preview and shown:
        W = sum(t.width for t in shown) + 6 * len(shown)
        H = max(t.height for t in shown)
        sheet = Image.new('RGBA', (W, H), (90, 140, 90, 255))
        x = 0
        for t in shown:
            sheet.paste(t, (x, H - t.height), t)
            x += t.width + 6
        sheet.save('/tmp/anim-preview.png')


if __name__ == '__main__':
    main()
