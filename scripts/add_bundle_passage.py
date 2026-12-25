"""묶음 문항 그림에 빠진 공통 제시문([14~15] 부분)을 원본 PDF에서 잘라 위에 붙인다.

쓰는 법: python scripts/add_bundle_passage.py <나올 폴더> 과목:그림이름앞부분:첫번호 ...
   예: python scripts/add_bundle_passage.py out 윤리와사상:2020_11_ethth:14
글자가 있는 PDF만 된다. 결과를 눈으로 본 뒤 public/images 로 옮기고 detect_bundles.py --exam 을 돌린다.
"""
import os, re, sys
import fitz
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Z = 6


def ink(im):
    return np.asarray(im.convert('L')) < 150


def lines_of(page):
    out = []
    for b in page.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            t = ''.join(s['text'] for s in l['spans'])
            if t.strip():
                out.append((fitz.Rect(l['bbox']), t))
    return out


def find(doc, pat):
    for p in doc:
        for r, t in lines_of(p):
            if re.match(pat, t.strip()):
                return p, r
    raise SystemExit('못 찾음 ' + pat)


def column(page, r):
    # 단 구분선: 쪽 가운데쯤에서 쪽 높이의 절반 넘게 이어지는 세로줄
    x = page.get_pixmap(matrix=fitz.Matrix(2, 2), colorspace=fitz.csGRAY)
    a = np.frombuffer(x.samples, np.uint8).reshape(x.height, x.stride)[:, :x.width] < 170
    w = page.rect.width
    c = [i / 2 for i in np.where(a.mean(axis=0) > 0.5)[0] if w * 0.4 < i / 2 < w * 0.6]
    lo, hi = (min(c), max(c)) if c else (w / 2, w / 2)
    return (0, lo - 2) if r.x0 < lo else (hi + 2, w)


def render(page, clip):
    x = page.get_pixmap(matrix=fitz.Matrix(Z, Z), clip=clip)
    return Image.frombytes('RGB', (x.width, x.height), x.samples)


def first_line_span(a):
    """맨 위 글줄의 (왼쪽, 오른쪽, 위)"""
    rows = np.where(a.sum(axis=1) > 3)[0]
    top = rows[0]; y = top
    while y < a.shape[0] and a[y:y + 4].sum() > 6:
        y += 1
    c = np.where(a[top:y].any(axis=0))[0]
    return c[0], c[-1], top


def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for spec in sys.argv[2:]:
        subj, base, n = spec.split(':'); n = int(n)
        doc = fitz.open(f'{ROOT}/모의고사/{subj}/작업완료/{base}.pdf')
        hp, hr = find(doc, rf'[\[［]\s*{n}\s*[~∼～]\s*{n + 1}\s*[\]］]')
        num = {k: find(doc, rf'{k}\s*\.(?!\d)') for k in (n, n + 1)}
        qp, qr = num[n]
        cx = column(hp, hr)
        assert qp.number == hp.number and column(qp, qr) == cx and qr.y0 > hr.y0, (spec, '제시문과 문항이 다른 단')
        P = render(hp, fitz.Rect(cx[0], hr.y0 - 3, cx[1], qr.y0 - 2))
        pa = ink(P)
        ys = np.where(pa.sum(axis=1) > 3)[0]; xs = np.where(pa.sum(axis=0) > 3)[0]
        for k in (n, n + 1):
            pg, r = num[k]
            c = column(pg, r)
            L = render(pg, fitz.Rect(c[0], r.y0 - 1, c[1], r.y1 + 1))
            l0, l1, _ = first_line_span(ink(L))
            path = f'{ROOT}/public/images/{subj}/{base}_{k:02d}.jpg'
            Q = Image.open(path).convert('RGB')
            q0, q1, qt = first_line_span(ink(Q))
            s = (q1 - q0) / (l1 - l0)
            # 두 번째 문항이 다른 단이면 단의 왼쪽 차이만큼 옮긴다
            n0 = first_line_span(ink(render(qp, fitz.Rect(cx[0], qr.y0 - 1, cx[1], qr.y1 + 1))))[0]
            crop = P.crop((xs[0], ys[0], xs[-1] + 1, ys[-1] + 1))
            crop = crop.resize((round(crop.width * s), round(crop.height * s)), Image.LANCZOS)
            off = round(q0 + (xs[0] - n0) * s)
            shift = max(0, 2 - off)
            gap = round(20 * s * Z / 3)
            W = max(Q.width + shift, off + shift + crop.width + 4)
            M = Image.new('RGB', (W, 6 + crop.height + gap + Q.height), 'white')
            M.paste(crop, (off + shift, 6)); M.paste(Q, (shift, 6 + crop.height + gap))
            M.save(f'{out}/{base}_{k:02d}.jpg', quality=90)
            print(base, k, '배율', round(s * Z, 2), '크기', Q.size, '→', M.size)


main()
