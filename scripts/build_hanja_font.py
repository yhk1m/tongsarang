# © 2026 김용현
"""모의고사 정답표 PDF 의 해설에 나오는 한자만 담은 작은 글꼴을 만든다.

PDF 본문 글꼴(나눔고딕)에는 한자가 없다. 그래서 Noto Sans KR(SIL Open Font License 1.1)에서
해설 글(public/data/해설/*.json)에 실제로 나오는 한자만 골라 Regular 굵기 하나로 잘라 낸다.
OFL 은 고친 글꼴에 원래 이름을 쓰지 못하게 하므로 이름을 TongsarangHanja 로 바꾼다.

새 해설을 넣은 뒤에는 다시 돌린다 (빠진 한자는 PDF 에서 빈칸 대신 빠진다).

    python scripts/build_hanja_font.py [원본 글꼴 경로]
    (기본: C:/Windows/Fonts/NotoSansKR-VF.ttf, 가변 글꼴이면 굵기 400 으로 고정)
"""
import glob
import json
import os
import re
import sys

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else 'C:/Windows/Fonts/NotoSansKR-VF.ttf'
OUT = os.path.join(ROOT, 'public', 'fonts', 'TongsarangHanja-Regular.ttf')
NAME = 'TongsarangHanja'
HANJA = re.compile(r'[\u3400-\u9FFF\uF900-\uFAFF]')


def used_hanja():
    chars = set()
    for path in glob.glob(os.path.join(ROOT, 'public', 'data', '해설', '*.json')):
        with open(path, encoding='utf-8') as f:
            for text in json.load(f).get('items', {}).values():
                chars.update(HANJA.findall(text))
    return chars


def main():
    chars = used_hanja()
    font = TTFont(SRC)
    if 'fvar' in font:
        font = instantiateVariableFont(font, {'wght': 400})
    have = font.getBestCmap()
    missing = sorted(c for c in chars if ord(c) not in have)
    keep = sorted(c for c in chars if ord(c) in have)

    opts = Options()
    opts.hinting = False
    opts.layout_features = []
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    opts.notdef_outline = True
    sub = Subsetter(opts)
    sub.populate(unicodes=[ord(c) for c in keep])
    sub.subset(font)

    # OFL: 고친 글꼴은 원래 이름(Noto Sans KR)을 쓰지 않는다
    for rec in font['name'].names:
        if rec.nameID in (1, 16):
            rec.string = NAME
        elif rec.nameID in (4,):
            rec.string = f'{NAME} Regular'
        elif rec.nameID == 6:
            rec.string = f'{NAME}-Regular'
        elif rec.nameID == 3:
            rec.string = f'{NAME}-Regular;subset'
    font.save(OUT)
    # PDF 가 어떤 한자를 이 글꼴로 쓸 수 있는지 알도록 글자 목록도 둔다
    with open(OUT.replace('-Regular.ttf', '.txt'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(''.join(keep))
    print(f'한자 {len(keep)}자 → {OUT} ({os.path.getsize(OUT) // 1024} KB)')
    if missing:
        print(f'원본 글꼴에 없는 한자 {len(missing)}자: {"".join(missing)}')


if __name__ == '__main__':
    main()
