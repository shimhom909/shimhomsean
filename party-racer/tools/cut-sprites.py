#!/usr/bin/env python3
"""從角色卡圖（六張卡排一排，2000×857）切出去背的 Q 版角色圖。

用法（在 party-racer 資料夾執行）：
  python3 tools/cut-sprites.py            # 切 tools/sheets/idle.jpg → img/chara/<id>-chibi.webp、<id>-face.webp
                                          #    tools/sheets/hold.jpg → img/chara/<id>-hold.webp（手上拿東西的版本）
  python3 tools/cut-sprites.py --preview  # 另外輸出一張預覽圖到 /tmp/cut-preview.png

做法：每張卡的內框裡，和紙色相近的像素從邊緣灌水（flood fill）當成背景，墨線擋住的地方就留下；
再把小碎塊（速度線、地上的陰影線）清掉，留下角色本體和附近有顏色的小東西（Z、光環、紙張）。
"""
import sys
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance
from scipy import ndimage

IDS = ['cat', 'dog', 'rabbit', 'capybara', 'raccoon', 'alpaca']
# 六張卡的內框（x0, x1），以及角色所在的高度範圍（標題下面到內框底）
PANELS = [(64, 330), (386, 651), (706, 972), (1028, 1294), (1348, 1614), (1669, 1935)]
Y0, Y1 = 244, 770
# 每個角色要另外擦掉的範圍（相對於卡片內框左上角）：地上的煙塵、跑步的速度線等
ERASE = {
    'idle': {},
    'hold': {'alpaca': [(236, 470, 266, 526)]},
}
# 角色碰到卡片邊框的地方（墨線斷在邊框上），在這裡擋住背景，免得灌水灌進去（浣熊的枕頭）
SEAL = {
    'idle': {},
    'hold': {'raccoon': [(0, 180, 3, 400)]},
}


def ERASE_KEEP(kind, idx, shape):
    """SEAL 的範圍：第二次灌水也不能從這裡進去。"""
    m = np.zeros(shape, bool)
    for (sx0, sy0, sx1, sy1) in SEAL[kind].get(IDS[idx], []):
        m[sy0:sy1, sx0:sx1] = True
    return m


def cut(sheet, idx, kind):
    x0, x1 = PANELS[idx]
    rgb = np.asarray(sheet.crop((x0, Y0, x1, Y1)).convert('RGB')).astype(float)
    h, w, _ = rgb.shape
    paper = np.median(np.concatenate([rgb[:6].reshape(-1, 3), rgb[:, :6].reshape(-1, 3), rgb[:, -6:].reshape(-1, 3)]), 0)
    dist = np.sqrt(((rgb - paper) ** 2).sum(2))
    gray = rgb.mean(2)
    sat = rgb.max(2) - rgb.min(2)
    # 背景候選：接近紙色，或是比紙暗一點的淺色、低彩度（紙的網點與髒污）。
    # 比紙還白的（白襯衫、枕頭、羊毛）不算，免得被當成背景挖掉
    cand = (dist < 46) | ((gray > 170) & (sat < 60) & (dist < 80) & (gray <= paper.mean() + 6))
    for (sx0, sy0, sx1, sy1) in SEAL[kind].get(IDS[idx], []):
        cand[sy0:sy1, sx0:sx1] = False
    lab, n = ndimage.label(cand)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    # 背景再往內吃 1px，去掉墨線外圈的紙色毛邊
    fg = ~bg
    fg = ndimage.binary_opening(fg, iterations=1)
    for (ex0, ey0, ex1, ey1) in ERASE[kind].get(IDS[idx], []):
        fg[ey0:ey1, ex0:ex1] = False
    # 連通塊：留下最大塊（角色本體）＋離本體不遠、夠大或有顏色的小塊
    lab, n = ndimage.label(fg)
    if n == 0:
        return None
    sizes = ndimage.sum(fg, lab, range(1, n + 1))
    main = int(np.argmax(sizes)) + 1
    keep = np.zeros(n + 1, bool)
    keep[main] = True
    body = lab == main
    near = ndimage.binary_dilation(body, iterations=40)
    for k in range(1, n + 1):
        if k == main:
            continue
        m = lab == k
        colorful = (sat[m] > 45).mean() > 0.35
        if sizes[k - 1] > 900 and (m & near).any():
            keep[k] = True
        elif sizes[k - 1] > 120 and colorful and (m & near).any():
            keep[k] = True
    fg = keep[lab]
    # 腳下的陰影斜線：在最下面一段把細線去掉（腳是實心的，開運算後還在）
    rows = np.where(fg.any(1))[0]
    if len(rows):
        band0 = max(0, rows[-1] - 46)
        # 這一段裡紙色的地方一律當背景（斜線之間夾著的紙），剩下的細線再用開運算去掉
        loose = fg & ~((dist < 52) & (gray <= paper.mean() + 6))
        opened = ndimage.binary_opening(loose, structure=np.ones((5, 5)))
        opened = ndimage.binary_dilation(opened, iterations=2) & loose
        # 只補很小的洞（墨線裡的小白點），兩腳中間的空隙不要補回來
        holes = ndimage.binary_fill_holes(opened) & ~opened
        hl, hn = ndimage.label(holes)
        if hn:
            hs = ndimage.sum(holes, hl, range(1, hn + 1))
            tiny = np.zeros(hn + 1, bool)
            tiny[1:] = hs < 30
            opened |= tiny[hl]
        fg[band0:] = opened[band0:]
        # 開運算後剩下的小碎塊也去掉
        lab2, n2 = ndimage.label(fg)
        if n2 > 1:
            sz = ndimage.sum(fg, lab2, range(1, n2 + 1))
            small = np.zeros(n2 + 1, bool)
            small[1:] = sz < 60
            fg &= ~small[lab2]
    # 去掉地上斜線後，兩腳中間原本被斜線圍住的紙色空隙就通到外面了：再從邊緣灌一次水
    cand2 = (cand & ~ERASE_KEEP(kind, idx, cand.shape)) | ~fg
    lab3, _ = ndimage.label(cand2)
    edge3 = set(np.unique(np.concatenate([lab3[0], lab3[-1], lab3[:, 0], lab3[:, -1]]))) - {0}
    fg &= ~np.isin(lab3, list(edge3))
    # 擋背景用的那條邊本身不是角色
    for (sx0, sy0, sx1, sy1) in SEAL[kind].get(IDS[idx], []):
        fg[sy0:sy1, sx0:sx1] = False
    alpha = Image.fromarray((fg * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
    # 顏色：稍微拉高對比和飽和度，放在遊戲場上比較跳（還是保留復古印刷的感覺）
    col = Image.fromarray(rgb.astype(np.uint8))
    col = ImageEnhance.Contrast(col).enhance(1.12)
    col = ImageEnhance.Color(col).enhance(1.12)
    out = col.convert('RGBA')
    out.putalpha(alpha)
    bbox = out.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    out = out.crop(bbox)
    # 讓腳（最下面那段的中心）對齊圖片正中間，拿東西的版本換圖時角色才不會左右跳
    a = np.asarray(out.getchannel('A')) > 60
    hh = a.shape[0]
    low = a[int(hh * 0.72):]
    xs = np.where(low)[1]
    cx = xs.mean() if len(xs) else out.width / 2
    half = int(np.ceil(max(cx, out.width - cx)))
    padded = Image.new('RGBA', (half * 2, out.height), (0, 0, 0, 0))
    padded.paste(out, (int(round(half - cx)), 0), out)
    return padded


# 頭像從多高開始切（整張圖高度的比例）：兔子跳過長耳朵、水豚跳過光環、浣熊跳過 Z
FACE_TOP = {'rabbit': 0.2, 'capybara': 0.095, 'raccoon': 0.07}
HOLD_FACE = {'rabbit': 0.2, 'capybara': 0.08, 'raccoon': 0.14, 'alpaca': 0.03}


def face_of(sprite, cid, tops=FACE_TOP, tight=True):
    """頭像：取角色頭部的正方形，縮成 160×160。
    tight：只框頭（排名、駕駛座的小圓圈裡頭才夠大）；False 時框寬一點，連手上的東西一起入鏡。"""
    w, h = sprite.size
    a = np.asarray(sprite.getchannel('A')) > 40
    rows = np.where(a.any(1))[0]
    top = max(rows[0], int(h * tops.get(cid, 0)))
    if tight:
        # 頭的寬度：從頭頂往下 30% 的範圍裡，每一列最左到最右的中位數再放大一點
        band = a[top:top + int(h * 0.3)]
        spans = [(np.where(r)[0][0], np.where(r)[0][-1]) for r in band if r.any()]
        widths = sorted(r - l for l, r in spans)
        side = int(min(w, h * 0.62, widths[int(len(widths) * 0.8)] * 1.28))
        cx = int(np.median([(l + r) / 2 for l, r in spans]))
    else:
        side = int(min(w, h * 0.62))
        cols = np.where(a[top:top + side].any(0))[0]
        cx = (cols[0] + cols[-1]) // 2
    x0 = max(0, min(w - side, cx - side // 2))
    head = sprite.crop((x0, top, x0 + side, top + side))
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.paste(head, (0, 0), head)
    return canvas.resize((160, 160), Image.LANCZOS)


# 遊戲裡的 Q 版圖縮到這個比例（卡圖上的角色比原本的 Q 版圖大一點；兩張卡圖用同一個比例，換圖時大小不變）
GAME_SCALE = 0.84
# 立繪（手機選角色、等待畫面）放大到這個高度
ART_H = 900


def main():
    preview = '--preview' in sys.argv
    tiles = []
    for kind, path, suffix in [('idle', 'tools/sheets/idle.jpg', 'chibi'), ('hold', 'tools/sheets/hold.jpg', 'hold')]:
        sheet = Image.open(path)
        for i, cid in enumerate(IDS):
            full = cut(sheet, i, kind)
            sp = full.resize((round(full.width * GAME_SCALE), round(full.height * GAME_SCALE)), Image.LANCZOS)
            sp.save(f'img/chara/{cid}-{suffix}.webp', quality=90, method=6)
            if kind == 'idle':
                face_of(full, cid).save(f'img/chara/{cid}-face.webp', quality=90, method=6)
                k = ART_H / full.height
                art = full.resize((round(full.width * k), ART_H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.6, percent=60, threshold=2))
                art.save(f'img/chara/{cid}.webp', quality=88, method=6)
            else:
                # 拿東西時的頭像（表情不一樣：手機上拿到球／道具時換這張）
                face_of(full, cid, HOLD_FACE, tight=False).save(f'img/chara/{cid}-hold-face.webp', quality=90, method=6)
            tiles.append(sp)
            print(f'{cid}-{suffix}: {sp.size}')
    if preview:
        W = sum(t.width for t in tiles[:6]) + 80
        H = max(t.height for t in tiles) * 2 + 20
        sheet = Image.new('RGBA', (max(W, sum(t.width for t in tiles[6:]) + 80), H), (200, 80, 80, 255))
        x = 0
        for t in tiles[:6]:
            sheet.paste(t, (x, 0), t); x += t.width + 14
        x = 0
        for t in tiles[6:]:
            sheet.paste(t, (x, H // 2 + 10), t); x += t.width + 14
        sheet.save('/tmp/cut-preview.png')


if __name__ == '__main__':
    main()
