# © 2026 김용현
"""글자 정보가 없고 OCR 로도 문항 번호가 안 읽히는 스캔 시험지를 지면 배치로 자른다.

crop_scanned_pdf.py 는 Tesseract 로 문항 번호를 읽는다. 2020.05.21 학평처럼 번호가 굵은
기울임꼴이면 거의 못 읽는다. 대신 이런 시험지는 배치가 일정하다.
  - 문항 번호 줄은 단의 가장 왼쪽(기준선)에서 시작한다
  - 발문 둘째 줄, 자료 상자, 선지는 모두 기준선보다 안쪽에서 시작한다
그래서 단마다 글줄을 나누고, 기준선에 붙은 글줄을 문항 시작으로 본다.
번호는 읽기 순서(페이지 → 왼쪽 단 → 오른쪽 단 → 위에서 아래)로 준다.

    python scripts/crop_scanned_layout.py 경제 2020_04_econ
    python scripts/crop_scanned_layout.py 경제 2020_04_econ --dry   # 찾은 자리만 출력
"""
import os
import sys
import argparse

import fitz
import numpy as np
from PIL import Image

sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import crop_scanned_pdf as scan  # noqa: E402

DPI = scan.DPI
INK = 170            # 이보다 어두우면 잉크
LINE_GAP = 6         # px. 이만큼 빈 줄이 있으면 글줄을 나눈다
BASE_TOL = 14        # px. 기준선에서 이만큼 안쪽까지는 번호 줄로 본다
NUM_H = (28, 110)    # px. 번호 줄 높이 범위 (상자, 그림처럼 긴 덩어리는 빠진다)


VLINE = 250          # px. 이보다 긴 세로줄(단 구분선, 상자 옆줄)은 지운다


def drop_vertical_lines(ink):
    """세로로 VLINE 넘게 이어진 잉크를 지운다. 단 구분선과 상자 옆줄이 글줄을 하나로 잇지 않게."""
    h, w = ink.shape
    run = np.zeros(w, dtype=np.int32)
    runs = np.zeros_like(ink, dtype=np.int32)
    for y in range(h):
        run = np.where(ink[y], run + 1, 0)
        runs[y] = run
    # 아래에서 위로 올라가며 각 칸이 속한 세로 줄의 전체 길이를 퍼뜨린다
    full = runs.copy()
    for y in range(h - 2, -1, -1):
        full[y] = np.where(ink[y] & ink[y + 1], full[y + 1], full[y])
    return ink & (full < VLINE)


def header_bottom(ink, w):
    """머리말 아래 굵은 가로줄의 y. 지면 위쪽 25% 안에서 폭 70% 넘게 이어진 첫 줄 묶음."""
    h = ink.shape[0]
    rows = ink[: int(h * 0.25)].sum(axis=1)
    hits = np.where(rows > w * 0.70)[0]
    if not len(hits):
        return int(h * 0.10)
    end = hits[0]
    for y in hits[1:]:
        if y - end > 3:
            break
        end = y
    return int(end) + 4


def footer_top(ink):
    """가운데 아래쪽 쪽 번호 상자의 윗변 y.

    지면 아래 15% 의 가운데 띠에서 잉크 덩어리를 위아래로 나누고, 맨 아래 덩어리의 위를 쓴다.
    (단 구분선은 drop_vertical_lines 로 이미 지워져 있다)
    """
    h, w = ink.shape
    has = ink[:, int(w * 0.44): int(w * 0.56)].any(axis=1)
    clusters = []
    for y in np.where(has)[0]:
        if y < h * 0.85:
            continue
        if clusters and y - clusters[-1][1] <= 10:
            clusters[-1][1] = y
        else:
            clusters.append([y, y])
    return int(clusters[-1][0]) if clusters else int(h * 0.95)


def lines_in(ink, x0, x1, y0, y1):
    """[y0, y1) 구간에서 단 [x0, x1) 의 글줄 (위, 아래, 가장 왼쪽 x) 목록."""
    band = ink[y0:y1, x0:x1]
    has = band.any(axis=1)
    out, start, gap = [], None, 0
    for i, v in enumerate(has):
        if v:
            if start is None:
                start = i
            gap = 0
            end = i
        elif start is not None:
            gap += 1
            if gap >= LINE_GAP:
                out.append((start, end))
                start, gap = None, 0
    if start is not None:
        out.append((start, end))
    res = []
    for a, b in out:
        cols = np.where(band[a:b + 1].any(axis=0))[0]
        res.append((y0 + a, y0 + b, x0 + int(cols[0])))
    return res


def column_split(ink, y0, y1):
    """두 단 사이 세로 빈 띠(또는 세로줄)의 가운데 x."""
    w = ink.shape[1]
    lo, hi = int(w * 0.40), int(w * 0.60)
    dens = ink[y0:y1, lo:hi].mean(axis=0)
    # 빈 띠가 가장 넓은 곳의 가운데. 세로 구분선이 있으면 그 자리도 밀도가 낮지 않으니 빈 띠 쪽을 쓴다
    empty = dens < 0.002
    best, cur, best_c = 0, 0, w // 2
    for i, e in enumerate(empty):
        cur = cur + 1 if e else 0
        if cur > best:
            best, best_c = cur, lo + i - cur // 2
    return best_c


def find_starts(img):
    a = np.array(img.convert('L'))
    ink = drop_vertical_lines(a < INK)
    h, w = ink.shape
    top, foot = header_bottom(ink, w), footer_top(ink)
    split = column_split(ink, top, foot)
    starts, bases, col_foot = [], {}, {}
    for col, (x0, x1) in (('L', (int(w * 0.03), split)), ('R', (split, int(w * 0.97)))):
        # 단의 마지막 문항은 단 글이 끝나는 곳까지. 쪽 번호 상자 윗변(foot) 아래의 쪽 번호, 저작권 줄은 뺀다.
        cols = [x for x in range(x0 + 20, x1 - 20) if not w * 0.44 <= x <= w * 0.56]
        rows = np.where(ink[top: foot - 5, cols].any(axis=1))[0]  # 쪽 번호 상자와 저작권 줄 위까지
        # build_crops 가 foot 에서 25px 를 빼므로 그만큼 더해 둔다
        col_foot[col] = top + int(rows[-1]) + 40 if len(rows) else foot
        lines = lines_in(ink, x0, x1, top, foot - 10)
        text_lines = [ln for ln in lines if NUM_H[0] <= ln[1] - ln[0] <= NUM_H[1]]
        if not text_lines:
            continue
        base = min(ln[2] for ln in text_lines)
        bases[col] = base
        for y_a, y_b, lx in text_lines:
            if lx <= base + BASE_TOL:
                starts.append((col, lx, y_a))
    return starts, bases, col_foot


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('subject')
    ap.add_argument('stem')
    ap.add_argument('--expected', type=int, default=20)
    ap.add_argument('--dry', action='store_true')
    ap.add_argument('--drop', default='',
                    help='읽기 순서로 n번째 시작 자리를 뺀다 (쉼표 구분). 묶음 문항 머리글 [6~7] 이 '
                         '따로 잡혔을 때, 머리글 바로 다음 자리(진짜 6번)를 빼면 6번 그림이 머리글부터 시작한다')
    args = ap.parse_args()

    pdf_path = os.path.join(scan.MOCK_DIR, args.subject, '작업완료', args.stem + '.pdf')
    doc = fitz.open(pdf_path)
    pages, slots = [], []
    for pi, page in enumerate(doc):
        pix = page.get_pixmap(dpi=DPI)
        img = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
        pages.append(img)
        starts, bases, foot = find_starts(img)
        for col in ('L', 'R'):
            for c, x0, y0 in sorted([s for s in starts if s[0] == col], key=lambda s: s[2]):
                slots.append([pi, col, x0, y0, bases, foot[col], None])
        print(f'  page{pi + 1}: 문항 시작 {len(starts)}곳 ' +
              ' '.join(f'{c}{y}' for c, _x, y in sorted(starts, key=lambda s: (s[0], s[2]))))
    doc.close()

    drop = {int(x) for x in args.drop.split(',') if x}
    slots = [s for i, s in enumerate(slots, 1) if i not in drop]
    if len(slots) != args.expected:
        print(f'{args.stem}: 문항 시작 {len(slots)}곳 (기대 {args.expected}) → 저장하지 않음')
        return 1
    # 마지막 쪽 오른쪽 단 아래의 '확인 사항' 상자는 OCR 로 찾아 뺀다
    last = slots[-1]
    img = pages[last[0]]
    iw, ih = img.size
    x_from = iw // 2
    y_from = int(ih * 0.55)
    words = [(t, x0 + x_from, y0 + y_from, x1 + x_from, y1 + y_from, c)
             for t, x0, y0, x1, y1, c in scan._ocr_image(img.crop((x_from, y_from, iw, ih)))]
    confirm = scan.confirm_section_y(words, ih, iw).get('R')
    if confirm:
        last[6] = confirm
        print(f'  확인 사항 상자 y={confirm}')
    found = {i + 1: (pi, col, x0, y0, bases, foot, conf)
             for i, (pi, col, x0, y0, bases, foot, conf) in enumerate(slots)}
    if args.dry:
        return 0

    crops = scan.build_crops(found, pages, args.expected)
    out_dir = os.path.join(scan.MOCK_DIR, args.subject, args.stem)
    os.makedirs(out_dir, exist_ok=True)
    public_dir = os.path.join(scan.IMG_DIR, args.subject)
    for n, (pi, box) in sorted(crops.items()):
        tile = pages[pi].crop(box)
        tile = scan.trim_page_number_box(tile)
        tile = scan.cropper.trim_bottom_whitespace(scan.cropper.trim_horizontal(tile))
        name = f'{args.stem}_{n:02d}'
        tile.save(os.path.join(out_dir, name + '.png'), 'PNG')
        tile.convert('RGB').save(os.path.join(public_dir, name + '.jpg'), 'JPEG', quality=80)
    print(f'{args.stem}: {len(crops)}문항 저장')
    return 0


if __name__ == '__main__':
    sys.exit(main())
