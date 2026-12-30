#!/usr/bin/env python3
"""從使用者給的三張機器人立繪＋六段 GIF，切出「研發部機甲格鬥」三台機器人的去背立繪和動畫分格圖。

用法（在 party-racer 資料夾執行；要先 pip install rembg，第一次會下載 isnet 去背模型）：
  python3 tools/cut-mechs.py <資料夾> [--stills]      （--stills：只重切立繪）
  <資料夾> 裡要有：
    still-ninja.jpg  still-volt.jpg  still-tank.jpg      三張立繪（2048×2048）
    atk1.gif   攻擊（三格：敏捷型｜特殊型｜力量型，中間有分隔線）
    atk2.gif   攻擊 2（以下六段都是同一個畫面：力量型、敏捷型、特殊型由左到右站一排，沒有分隔線）
    ranged.gif 遠程攻擊
    hit.gif    被擊中
    walk.gif   移動
    jump.gif   跳躍
    super.gif  絕招
    guard.gif  防禦
    kb.gif     被打飛（往後滑、往後倒）
    down.gif   被擊倒在地（重裝垮成一團、影子趴在地上、雷電斷電落地）
    combo.gif  連擊（拳、腳、重踢接在一起的一整套）
  → img/mech/<id>.webp（立繪）、img/mech/<id>-<動畫>.webp（分格圖）、js/mech-anims.js（每段動畫幾格、多大、腳底在哪、播多快）
  GIF 都是 640×360、30 格、每格 0.1 秒。原檔沒有放進專案，要重切時再拿原檔來跑。

做法：
  1. 每一格放大兩倍，用 rembg（isnet-general-use）算出前景的遮罩（存在暫存資料夾的 mech-alpha 快取；環境變數 MECH_CACHE 可以改）。
  2. 沒有分隔線的 GIF 用「最省力的縫」（動態規劃）把三台分開：縫只能走在遮罩最淡的地方，手臂、刀伸過去也分得開。
  3. 特殊型浮在地磚上：地磚和機器人中間有空隙，空隙以下整片擦掉。
     攻擊 GIF 的敏捷型站在地磚上：地磚在遮罩裡是半透明的、顏色是米色石頭，腳是實心的藍灰色，用這兩點把地磚擦掉。
  4. 半透明的邊緣把紙的米色減掉（不然在暗的場地上會有一圈白邊）。
  5. 離身體太遠的碎塊（飛出去的苦無、拳頭、雷球，遊戲裡另外畫）去掉；
     攻擊 GIF（另外畫的）用它自己待機那一格的身高對齊大小、腳底對齊位置；其他 GIF 和攻擊 2 是同一個畫面，直接共用基準；跳躍那段用身體的樣板比對（NCC）追蹤每一格往上移了多少，
     把移動量扣掉（遊戲裡的高度由程式算）。
"""
import json
import os
import sys
import tempfile
import numpy as np
from PIL import Image
from scipy import ndimage

SRC = sys.argv[1] if len(sys.argv) > 1 else '.'
CACHE = os.environ.get('MECH_CACHE') or os.path.join(tempfile.gettempdir(), 'mech-alpha')
OUT_IMG = 'img/mech'
OUT_JS = 'js/mech-anims.js'
UP = 2                 # GIF 先放大兩倍再去背
STORE = 0.5            # 存檔時的大小（相對於放大兩倍後）；遊戲裡再乘 1 / STORE 的倍率畫
PAPER = np.array([232, 222, 196], float)   # 紙的顏色（減掉邊緣的米色用）
IDS = ['tank', 'ninja', 'volt']
GIFS = ['atk1', 'atk2', 'ranged', 'walk', 'jump', 'super', 'guard', 'hit', 'kb', 'down', 'combo']

# 每段動畫用哪個 GIF 的哪幾格；hit：打出去的那一格（遊戲裡招式的判定對齊這一格）；face：這段動畫裡機器人面向哪邊（1 右、-1 左）
# 招式的動畫隔一格取一格（遊戲裡招式很短，本來就播不完每一格；檔案也小一半）
def every(a, b, step=2):
    return list(range(a, b, step))


ANIMS = {
    'idle':   {'gif': 'atk2', 'frames': {k: [0, 2, 4, 6, 8, 10] for k in IDS}, 'fps': 6},
    'walk':   {'gif': 'walk', 'frames': {k: list(range(8, 16)) for k in IDS}, 'fps': 12, 'feet': True},
    'jump':   {'gif': 'jump', 'frames': {k: [8, 10, 12, 13, 17, 21, 23, 25, 26] for k in IDS}, 'fps': 10, 'track': True},
    'atk1':   {'gif': 'atk1', 'frames': {k: every(8, 26) for k in IDS}, 'fps': 6, 'hit': {'tank': 4, 'ninja': 2, 'volt': 2}},
    'atk2':   {'gif': 'atk2', 'frames': {k: every(12, 30) for k in IDS}, 'fps': 6, 'hit': {'tank': 2, 'ninja': 1, 'volt': 1}},
    'ranged': {'gif': 'ranged', 'frames': {'tank': every(10, 28), 'ninja': every(14, 30), 'volt': every(12, 26)}, 'fps': 6, 'hit': {'tank': 2, 'ninja': 3, 'volt': 4}},
    'super':  {'gif': 'super', 'frames': {'tank': every(2, 30), 'ninja': every(8, 30), 'volt': every(9, 30)}, 'fps': 6,
               'hit': {'tank': 6, 'ninja': 2, 'volt': 2}},
    # 被打中：前半段往後退，後半段跪下（輸了的姿勢）
    'hit':    {'gif': 'hit', 'frames': {'tank': every(6, 30), 'ninja': every(4, 30), 'volt': every(8, 30)}, 'fps': 6, 'feet': True},
    'guard':  {'gif': 'guard', 'frames': {'tank': every(13, 21), 'ninja': every(12, 20), 'volt': every(12, 20)}, 'fps': 6},
    # 被打飛：往後仰著滑出去的那一段（滑動的距離扣掉，遊戲裡由程式移動）
    'kb':     {'gif': 'kb', 'frames': {'tank': every(5, 20), 'ninja': every(5, 22), 'volt': every(5, 20)}, 'fps': 8, 'center': True},
    # 被擊倒在地：land＝摔到地上的那一格（之前是倒下去的過程，倒過來播就是爬起來）
    'down':   {'gif': 'down', 'frames': {'tank': [0, 3, 4, 5, 6, 8, 10, 13, 17, 23, 29], 'ninja': [0, 4, 5, 6, 7, 8, 9, 11, 14, 18, 24, 29],
                                         'volt': [0, 8, 12, 14, 16, 18, 20, 24, 28]}, 'fps': 8, 'feet': True,
               'land': {'tank': 4, 'ninja': 5, 'volt': 2}},
    # 連擊：拳、腳、重踢各用一段（seg：[第一格, 最後一格, 打中的那一格]），連著按看起來就是一整套
    'combo':  {'gif': 'combo', 'frames': {'tank': [2, 3, 4, 6, 10, 12, 13, 15, 21, 23, 26, 27, 28],
                                          'ninja': [7, 9, 11, 12, 13, 14, 15, 17, 19, 20, 21, 23, 26, 27, 28],
                                          'volt': [6, 8, 9, 11, 12, 14, 16, 18, 19, 20, 21, 23]}, 'fps': 10,
               'seg': {'tank': {'jab': [0, 3, 1], 'kick': [4, 7, 6], 'heavy': [8, 12, 11], 'sweep': [10, 12, 11]},
                       'ninja': {'jab': [0, 3, 2], 'kick': [4, 7, 5], 'heavy': [8, 11, 9], 'sweep': [12, 14, 13]},
                       'volt': {'jab': [0, 3, 2], 'kick': [4, 7, 5], 'heavy': [8, 11, 9], 'sweep': [4, 7, 5]}}},
}
# 攻擊 GIF 三格的範圍（放大兩倍後的 x）
A_PANELS = {'ninja': (0, 420), 'volt': (432, 848), 'tank': (860, 1280)}
# 其他 GIF：兩條縫的搜尋範圍
SEAMS = [(380, 560), (720, 900)]
VOLT_CUT = 548         # 特殊型：這條線以下是地磚
NINJA_TILE = 495       # 攻擊 GIF 的敏捷型：這條線以下有地磚


def load_gif(path):
    im = Image.open(path)
    out = []
    for i in range(im.n_frames):
        im.seek(i)
        out.append(im.convert('RGB').resize((640 * UP, 360 * UP), Image.LANCZOS))
    return out


_sess = None
def matte(img, key):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, key + '.png')
    if not os.path.exists(p):
        global _sess
        from rembg import remove, new_session
        if _sess is None:
            _sess = new_session('isnet-general-use')
        remove(img, session=_sess, only_mask=True).save(p)
    return np.asarray(Image.open(p).convert('L')).astype(float) / 255


def seam(cost, x0, x1):
    """從上到下、每列最多左右移一格，總成本最小的縫；回傳每一列的 x"""
    c = cost[:, x0:x1] + 1e-3
    H, W = c.shape
    acc = c.copy()
    back = np.zeros((H, W), int)
    for y in range(1, H):
        prev = acc[y - 1]
        cand = np.stack([np.r_[np.inf, prev[:-1]], prev, np.r_[prev[1:], np.inf]])
        k = cand.argmin(0)
        back[y] = k - 1
        acc[y] += cand[k, np.arange(W)]
    xs = np.zeros(H, int)
    xs[-1] = acc[-1].argmin()
    for y in range(H - 1, 0, -1):
        xs[y - 1] = xs[y] + back[y, xs[y]]
    return xs + x0


def regions(alpha, gif):
    """每台機器人的範圍（布林遮罩）"""
    H, W = alpha.shape
    xx = np.arange(W)[None, :]
    if gif == 'atk1':
        return {k: (xx >= a) & (xx < b) & np.ones((H, 1), bool) for k, (a, b) in A_PANELS.items()}
    blur = ndimage.uniform_filter(alpha, 9)
    s1 = seam(blur, *SEAMS[0])[:, None]
    s2 = seam(blur, *SEAMS[1])[:, None]
    return {'tank': xx < s1, 'ninja': (xx >= s1) & (xx < s2), 'volt': xx >= s2}


def clean(alpha, rgb, robot, gif):
    a = alpha.copy()
    a[a < 0.08] = 0
    H = a.shape[0]
    if robot == 'volt':
        a[VOLT_CUT:] = 0
    if robot == 'ninja' and gif == 'atk1':
        y0 = NINJA_TILE
        sub = a[y0:]
        c = rgb[y0:].astype(float)
        r, g, b = c[..., 0], c[..., 1], c[..., 2]
        v = c.max(-1)
        sat = (c.max(-1) - c.min(-1)) / (v + 1e-6)
        stone = ((r - b > 22) & (v > 110) & (sat < 0.42)) | ((np.abs(r - b) < 18) & (v > 135))   # 米色石頭（紅色護膝飽和度高，不算）
        keep = (sub > 0.9) & ~stone
        keep = ndimage.binary_opening(keep, iterations=3)
        # 只留下和上面身體連在一起的
        full = np.zeros_like(a, bool)
        full[:y0] = a[:y0] > 0.5
        full[y0:] = keep
        lab, n = ndimage.label(full)
        top = set(np.unique(lab[y0 - 1][full[y0 - 1]])) - {0}
        ok = np.isin(lab[y0:], list(top))
        ok = ndimage.binary_dilation(ok, iterations=1) & (sub > 0.5)
        sub[~ok] = 0
        a[y0:] = sub
    if robot == 'ninja' and gif != 'atk1':
        # 重裝的紅色拳頭會伸進影子的左邊（擊飛、倒地、連擊）：靠左邊那一段的紅色塊連同周圍一起擦掉
        c = rgb.astype(float)
        xx = np.arange(a.shape[1])[None, :]
        left = xx < 490
        # 只抓重裝裝甲那種暗紅（色相 20 度以內、不發亮）；影子自己的橘色刀光、火花不算
        r_, g_, b_ = c[..., 0], c[..., 1], c[..., 2]
        hue_ok = (g_ - b_) < 0.33 * (r_ - np.minimum(g_, b_) + 1e-6)
        red = ((r_ - np.maximum(g_, b_)) > 30) & hue_ok & (r_ < 215) & (a > 0.3) & left
        red = ndimage.binary_opening(red, iterations=1)
        if red.sum() > 400:
            lab, n = ndimage.label(ndimage.binary_dilation(red, iterations=6))
            sizes = ndimage.sum(red, lab, range(1, n + 1))
            blob = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 300])
            if blob.any():
                # 拳頭的灰色指節也要去掉：紅色塊外框（左到接縫、上下各多一點）整塊擦掉
                ys, xs = np.nonzero(blob & red)
                M = np.ones_like(a)
                M[max(0, ys.min() - 24):ys.max() + 30, :xs.max() + 10] = 0
                a *= np.clip((ndimage.gaussian_filter(M, 6) - 0.5) * 2, 0, 1)   # 切口往外淡出，不會有一條直線
                # 擦完剩下、和身體沒連在一起的碎片
                lab, n = ndimage.label(a > 0.25)
                if n > 1:
                    sizes = ndimage.sum(np.ones_like(a), lab, range(1, n + 1))
                    big = int(np.argmax(sizes)) + 1
                    for i in range(1, n + 1):
                        if i != big and np.nonzero(lab == i)[1].max() < xs.max() + 50:
                            a[lab == i] = 0
    # 去掉小碎塊
    lab, n = ndimage.label(a > 0.25)
    if n:
        sizes = ndimage.sum(np.ones_like(a), lab, range(1, n + 1))
        small = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s < 220])
        a[small] = 0
        weak = ndimage.binary_dilation(a > 0.25, iterations=2)
        a[~weak] = 0
    return a


def decontaminate(rgb, a):
    c = rgb.astype(float)
    m = (a > 0.05) & (a < 0.97)
    al = np.clip(a, 0.05, 1)[..., None]
    fixed = (c - (1 - al) * PAPER) / al
    c[m] = np.clip(fixed[m], 0, 255)
    return np.dstack([c, a * 255]).astype(np.uint8)


def body_box(a):
    """機器人本體的範圍：最大的那一塊（不含特效碎片）"""
    lab, n = ndimage.label(a > 0.5)
    if not n:
        return None
    sizes = ndimage.sum(np.ones_like(a), lab, range(1, n + 1))
    big = lab == (int(np.argmax(sizes)) + 1)
    ys, xs = np.nonzero(big)
    y0, y1 = ys.min(), ys.max()
    band = (ys > y0 + (y1 - y0) * 0.3) & (ys < y0 + (y1 - y0) * 0.7)
    cx = float(np.median(xs[band])) if band.any() else float(xs.mean())
    return {'x0': xs.min(), 'x1': xs.max(), 'y0': y0, 'y1': y1, 'cx': cx, 'h': y1 - y0}


def near_body(a, reach=60):
    """只留下和身體連在一起、或離身體不遠的部分：飛出去的苦無、拳頭、雷球（遊戲裡另外畫），還有隔壁機器人飄過來的特效都去掉"""
    lab, n = ndimage.label(a > 0.25)
    if n <= 1:
        return a
    sizes = ndimage.sum(np.ones_like(a), lab, range(1, n + 1))
    body = lab == (int(np.argmax(sizes)) + 1)
    zone = ndimage.binary_dilation(body, iterations=reach)
    keep_ids = np.unique(lab[zone & (lab > 0)])
    keep = np.isin(lab, keep_ids)
    keep = ndimage.binary_dilation(keep, iterations=2)
    out = a.copy()
    out[~keep] = 0
    return out


def track(gray, ref, box):
    """樣板比對：身體中間那一塊在這一格往哪移了（dx, dy）"""
    cx, cy = int(box['cx']), int(box['y0'] + box['h'] * 0.42)
    hw, hh = 46, 60
    T = ref[cy - hh:cy + hh, cx - hw:cx + hw]
    T = (T - T.mean()) / (T.std() + 1e-6)
    best, arg = -9, (0, 0)
    for dy in range(-330, 81, 3):
        for dx in range(-60, 61, 3):
            y, x = cy + dy, cx + dx
            if y - hh < 0 or x - hw < 0 or y + hh > gray.shape[0] or x + hw > gray.shape[1]:
                continue
            P = gray[y - hh:y + hh, x - hw:x + hw]
            P = (P - P.mean()) / (P.std() + 1e-6)
            v = float((P * T).mean())
            if v > best:
                best, arg = v, (dx, dy)
    return arg


def cut_stills():
    for rid in IDS:
        im = Image.open(os.path.join(SRC, f'still-{rid}.jpg')).convert('RGB')
        im = im.resize((1024, 1024), Image.LANCZOS)
        a = matte(im, 'still-' + rid)
        rgb = np.asarray(im)
        if rid == 'volt':
            # 地磚在下面，中間是半透明的推進光：從電環下面開始，第一列「實心的像素很少」的地方以下都擦掉
            rows = (a > 0.9).sum(1)
            gap = [y for y in range(620, 1000) if rows[y] < 80]
            if gap:
                a[gap[0]:] = 0
        elif rid == 'ninja':
            a = clean_still_tile(a, rgb)
        a[a < 0.08] = 0
        out = Image.fromarray(decontaminate(rgb, a), 'RGBA')
        out = out.crop(out.getbbox())
        out.thumbnail((720, 760), Image.LANCZOS)
        out.save(os.path.join(OUT_IMG, f'{rid}.webp'), quality=86, method=6)
        print('still', rid, out.size)


def clean_still_tile(a, rgb):
    # 立繪的敏捷型也站在地磚上（地磚上緣大約在 y=650）
    y0 = 650
    sub = a[y0:]
    c = rgb[y0:].astype(float)
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    v = c.max(-1)
    sat = (c.max(-1) - c.min(-1)) / (v + 1e-6)
    stone = ((r - b > 22) & (v > 110) & (sat < 0.42)) | ((np.abs(r - b) < 18) & (v > 135))   # 米色石頭（紅色護膝飽和度高，不算）
    keep = (sub > 0.9) & ~stone
    keep = ndimage.binary_opening(keep, iterations=3)
    full = np.zeros_like(a, bool)
    full[:y0] = a[:y0] > 0.5
    full[y0:] = keep
    lab, n = ndimage.label(full)
    top = set(np.unique(lab[y0 - 1][full[y0 - 1]])) - {0}
    ok = np.isin(lab[y0:], list(top))
    ok = ndimage.binary_dilation(ok, iterations=1) & (sub > 0.5)
    sub[~ok] = 0
    a[y0:] = sub
    return a


def main():
    os.makedirs(OUT_IMG, exist_ok=True)
    if '--stills' in sys.argv:
        return cut_stills()
    gifs = {g: load_gif(os.path.join(SRC, g + '.gif')) for g in GIFS}
    alphas = {g: [matte(f, f'{g}{i:02d}') for i, f in enumerate(fr)] for g, fr in gifs.items()}
    # 每個 GIF、每台機器人：第 0 格（待機）的身體範圍，用來對齊大小和腳底
    ref = {}
    cache = {}
    for g in GIFS:
        for i in range(30):
            rg = regions(alphas[g][i], g)
            for rid in IDS:
                a = alphas[g][i] * rg[rid]
                cache[(g, i, rid)] = clean(a, np.asarray(gifs[g][i]), rid, g)
        for rid in IDS:
            ref[(g, rid)] = body_box(cache[(g, 0, rid)])
    manifest = {}
    for rid in IDS:
        base = ref[('atk2', rid)]
        manifest[rid] = {}
        for name, A in ANIMS.items():
            g = A['gif']
            # 攻擊 GIF 是另外畫的三格，大小、位置都不一樣：用它自己的待機格對齊。其他 GIF 是同一個畫面（鏡頭沒動），直接用同一個基準
            r0 = ref[(g, rid)] if g == 'atk1' else base
            k = base['h'] / r0['h']          # 這段 GIF 要縮放多少才和待機一樣高
            frames = A['frames'][rid]
            shifts = []
            if A.get('track'):
                gray0 = np.asarray(gifs[g][0].convert('L')).astype(float)
                for i in frames:
                    shifts.append(track(np.asarray(gifs[g][i].convert('L')).astype(float), gray0, r0))
            elif A.get('center'):
                # 被打飛會整個滑出去：每一格用身體中線和腳底對齊（滑動的量扣掉）
                for i in frames:
                    bb = body_box(cache[(g, i, rid)])
                    shifts.append(((bb['cx'] - r0['cx']) if bb else 0, (bb['y1'] - r0['y1']) if bb else 0))
            elif A.get('feet'):
                # 走路會往鏡頭走過來：每一格用自己的腳底對齊地面（左右不動，才不會抖）
                for i in frames:
                    bb = body_box(cache[(g, i, rid)])
                    shifts.append((0, (bb['y1'] - r0['y1']) if bb else 0))
            else:
                shifts = [(0, 0)] * len(frames)
            # 每一格：放大縮小後，以腳底（待機那一格的腳底＋追蹤到的移動量）為原點
            imgs = []
            for (dx, dy), i in zip(shifts, frames):
                rgba = decontaminate(np.asarray(gifs[g][i]), near_body(cache[(g, i, rid)]))
                im = Image.fromarray(rgba, 'RGBA')
                ax, ay = r0['cx'] + dx, r0['y1'] + dy
                bb = im.getbbox() or (0, 0, 1, 1)
                imgs.append((im.crop(bb), bb[0] - ax, bb[1] - ay))
            s = k * STORE
            L = min(o[1] for o in imgs); T = min(o[2] for o in imgs)
            R = max(o[1] + o[0].width for o in imgs); B = max(o[2] + o[0].height for o in imgs)
            cw, ch = int(np.ceil((R - L) * s)) + 2, int(np.ceil((B - T) * s)) + 2
            cols = min(len(imgs), max(1, 16000 // cw), 8)
            rows = (len(imgs) + cols - 1) // cols
            sheet = Image.new('RGBA', (cw * cols, ch * rows), (0, 0, 0, 0))
            for j, (im, ox, oy) in enumerate(imgs):
                im2 = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
                sheet.alpha_composite(im2, ((j % cols) * cw + round((ox - L) * s) + 1, (j // cols) * ch + round((oy - T) * s) + 1))
            sheet.save(os.path.join(OUT_IMG, f'{rid}-{name}.webp'), quality=72, method=6)
            manifest[rid][name] = {
                'n': len(imgs), 'w': cw, 'h': ch, 'cols': cols, 'ax': round(-L * s + 1, 1), 'ay': round(-T * s + 1, 1),
                'fps': A['fps'], **({'hit': A['hit'][rid]} if 'hit' in A else {}),
                **({'land': A['land'][rid]} if 'land' in A else {}), **({'seg': A['seg'][rid]} if 'seg' in A else {}),
            }
            print(rid, name, len(imgs), cw, ch, f'scale {k:.3f}', os.path.getsize(os.path.join(OUT_IMG, f'{rid}-{name}.webp')) // 1024, 'KB', flush=True)
        manifest[rid]['bodyH'] = round(base['h'] * STORE, 1)
    cut_stills()
    with open(OUT_JS, 'w') as f:
        f.write('// 由 tools/cut-mechs.py 產生：三台機器人每段動畫的分格圖資訊（不要手改）\n')
        f.write('//   n 幾格、w／h 每格多大、cols 一列幾格、ax／ay 腳底在格子裡的位置、fps 原本的速度、hit 打出去的那一格、bodyH 待機時的身高（像素）\n')
        f.write('export const MECH_ANIMS = ' + json.dumps(manifest, ensure_ascii=False, indent=1) + ';\n')


if __name__ == '__main__':
    main()
