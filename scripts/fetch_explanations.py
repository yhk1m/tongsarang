# © 2026 김용현
"""EBSi 해설지를 받아 public/data/해설/{과목}.json 을 만든다.

- 학력평가(교육청): 해설지 PDF 글을 문항별로 나눠 싣는다. 해설 PDF 는 모의고사/{과목}/해설/ 에 둔다.
- 수능, 6월과 9월 모의평가(평가원): 해설은 EBS 가 직접 쓴 글이라 싣지 않고 EBSi 해설지 주소만 적는다.

결과 형식
  {
    "exams": { "2027_수능": {"kind": "평가원", "url": "https://..."},
               "2026_10월": {"kind": "학평", "url": "https://...", "source": "서울특별시교육청"} },
    "items": { "2026_10월_1": "[출제의도] ...", ... }      # 키는 questionKey 와 같다 (고2 만 _고2_)
  }

쓰는 법
  python scripts/fetch_explanations.py                 # 모든 과목, 2016~2026 시행분
  python scripts/fetch_explanations.py --only 한국지리  # 한 과목 (과목 키는 fetch_ebsi_2026.py 와 같다)
  python scripts/fetch_explanations.py --years 2026     # 시행 연도 제한
이미 받은 PDF 는 다시 받지 않는다. 끝에 빠진 시험과 문항 수가 모자란 시험을 알려 준다.
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.request

import fitz

sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_ebsi_2026 as ebsi  # noqa: E402

ROOT = ebsi.PROJECT_DIR
DATA = os.path.join(ROOT, 'public', 'data')
OUT = os.path.join(DATA, '해설')
# 8월(2022.08.31 모평), 12월(2020.12.03 수능)처럼 평소와 다른 달에 본 시험도 있어 모든 달을 본다
MONTHS = [f'{m:02d}' for m in range(1, 13)]
ALL_YEARS = [str(y) for y in range(2016, 2027)]

# 2015 개정 전 '법과정치' (2017~2020학년도 정치와법 자리)는 EBSi 과목 번호가 다르다
EXTRA_SUBJECTS = {'정치와법_법과정치': ('pollaw', 'D300', '5', '66003', '')}

SOURCES = ['서울', '경기', '인천', '부산', '대구', '광주', '대전', '울산', '세종',
           '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주']
SOURCE_NAME = {'서울': '서울특별시교육청', '경기': '경기도교육청', '인천': '인천광역시교육청',
               '부산': '부산광역시교육청', '대구': '대구광역시교육청', '광주': '광주광역시교육청',
               '대전': '대전광역시교육청', '울산': '울산광역시교육청', '세종': '세종특별자치시교육청',
               '강원': '강원특별자치도교육청', '충북': '충청북도교육청', '충남': '충청남도교육청',
               '전북': '전북특별자치도교육청', '전남': '전라남도교육청', '경북': '경상북도교육청',
               '경남': '경상남도교육청', '제주': '제주특별자치도교육청'}


def list_papers(subjects, subj_key, year):
    """그해 시행분 (제목, 시험지 경로, 해설지 경로) 목록"""
    _code, target_cd, ar_ord, subj_id, _grade = subjects[subj_key]
    ebsi.EBS_YEAR = year
    ebsi.MONTHS = MONTHS
    html = ebsi.fetch_list(target_cd, ar_ord, subj_id)
    out = []
    for block in html.split('<div class="qus_box')[1:]:
        m_title = re.search(r'<div class="qus_tit">(.*?)</div>', block, re.DOTALL)
        m_hsj = re.search(r"goDownLoadH\('([^']+\.pdf)'", block)
        if not m_title:
            continue
        title = ' '.join(m_title.group(1).replace('&nbsp;', ' ').split())
        if '짝수' in title:
            continue
        out.append((title, m_hsj.group(1) if m_hsj else None))
    return out


def exam_of(title, year, grade):
    """EBSi 제목 → (학년도, 분류, 종류, 교육청 줄임말)"""
    y = int(year)
    if '대학수학능력시험' in title:
        return str(y + 1), '수능', '평가원', ''
    m = re.search(r'고[123]\s*(\d{1,2})월\s*(모평|학평)?\s*(?:\((\S+?)\))?', title)
    if not m:
        return None
    month, kind, src = int(m.group(1)), m.group(2) or '', m.group(3) or ''
    if kind == '모평':
        return str(y + 1), f'{month}월', '평가원', ''
    if month == 11 and grade not in ('고1', '고2'):
        return str(y + 1), '수능', '평가원', ''
    return str(y), f'{month}월', '학평', src


def exam_key(year, cat, grade):
    return f'{year}_{cat}' + ('_고2' if grade == '고2' else '')


def download(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 5000:
        return True
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        body = r.read()
    if not body.startswith(b'%PDF'):
        return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(body)
    time.sleep(0.2)
    return True


def pdf_lines(path):
    """두 단 해설지를 왼쪽 단 위→아래, 오른쪽 단 위→아래 순서로 줄 목록으로"""
    lines = []
    for page in fitz.open(path):
        raw = []
        for b in page.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                t = ''.join(s['text'] for s in l['spans'])
                if t.strip():
                    raw.append((l['bbox'][0], l['bbox'][1], t))
        # 단의 왼쪽 끝 = 'n. [' 로 시작하는 줄들의 x. 쪽 가운데가 단 경계가 아닌 해설지가 많다.
        edges = []
        for x in sorted(x for x, _, t in raw if QSTART.match(t)):
            if not edges or x - edges[-1] > 15:
                edges.append(x)
        edges = edges or [0]
        # 문항 시작 없이 앞 문항 해설만 이어지는 오른쪽 단 (예: 20번 뒷부분만 있는 셋째 단)
        xs = sorted(x for x, _, _ in raw if x > edges[-1] + 150)
        while xs:
            group = [x for x in xs if x - xs[0] <= 15]
            if len(group) >= 3:
                edges.append(xs[0])
            xs = [x for x in xs if x - xs[0] > 15] if len(group) < 3 else [x for x in xs if x > edges[-1] + 150]

        def col(x):
            c = 0
            for i, e in enumerate(edges):
                if x >= e - 8:
                    c = i
            return c

        rows = sorted((col(x), round(y, 1), x, t) for x, y, t in raw)
        lines += [r[3] for r in rows]
    return lines


QSTART = re.compile(r'^\s*\d{1,2}\s*\.\s*\[')


TAG = re.compile(r'\s*(\[[^\]]{2,8}\])\s*')


def split_items(lines, expected):
    """'n. [출제의도] ...' 로 시작하는 문항 해설을 1번부터 차례로 찾는다."""
    # 쪽 번호처럼 숫자만 있는 줄은 버린다
    def joint(l):
        if '[출제의도]' in l and l.rstrip().endswith(('.', '기', '다')):
            return l.rstrip() + '\n'  # 출제의도는 한 줄 제목이라 본문과 떼어 둔다
        if l.endswith(' '):
            return l
        # 문장이 끝난 줄은 띄우고, 단어 중간에서 끊긴 줄(\x00)은 그냥 붙인다
        return l + (' ' if l.rstrip()[-1:] in '.?!)]' else '\x00')

    text = ''.join(joint(l) for l in lines if not re.fullmatch(r'\s*\d+\s*', l))
    starts = []
    pos = 0
    for n in range(1, expected + 1):
        # 'n. [' 이 보통이고, 가끔 점이 빠진 'n [출제의도]' 도 있다
        m = re.compile(rf'(?<!\d){n}\s*(?:\.\s*\[|\[출제)').search(text, pos)
        if not m:
            continue  # 이 문항은 못 찾았지만 다음 문항은 계속 찾는다
        starts.append((n, m.start(), m.end() - (1 if text[m.end() - 1] == '[' else 3)))
        pos = m.end()
    items = {}
    for i, (n, s, body) in enumerate(starts):
        end = starts[i + 1][1] if i + 1 < len(starts) else len(text)
        items[n] = clean(text[body:end])
    return items


def clean(t):
    # 줄 끝 표시(\x00): 줄이 단어 중간에서 끊긴 것이라 그냥 붙인다
    t = t.replace('\x00', '')
    t = re.sub(r'[ \t]+', ' ', t).strip()
    # [출제의도], [오답풀이], [정답해설] 같은 꼬리표는 새 줄에서 시작
    t = TAG.sub(lambda m: '\n' + m.group(1) + ' ', t).strip()
    # 마지막 문항 뒤에 붙는 안내문 자르기
    t = re.split(r'※|\n\[?\s*(?:정답|해 설)\s*\]?\s*$', t)[0].strip()
    return t


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', help='과목 키 (쉼표 구분)')
    ap.add_argument('--years', default=','.join(ALL_YEARS), help='시행 연도 (쉼표 구분)')
    args = ap.parse_args()
    only = set(args.only.split(',')) if args.only else None
    years = args.years.split(',')

    subjects = {**ebsi.SUBJECTS, **EXTRA_SUBJECTS}
    problems = []

    # 1) EBSi 목록 모으기: 과목 → [(학년도, 분류, 학년, 종류, 교육청, 해설지 주소, 이미지 코드)]
    found = {}
    for subj_key, (code, *_rest) in subjects.items():
        if only and subj_key not in only and ebsi.data_subject(subj_key) not in only:
            continue
        subject = ebsi.data_subject(subj_key)
        grade = subjects[subj_key][4]
        for year in years:
            try:
                papers = list_papers(subjects, subj_key, year)
            except Exception as e:  # noqa: BLE001
                problems.append(f'{subj_key} {year}: 목록 조회 실패 {e}')
                continue
            for title, hsj in papers:
                ex = exam_of(title, year, grade)
                if not ex or not hsj:
                    problems.append(f'{subj_key} {year}: 건너뜀 "{title}" (해설지 {"있음" if hsj else "없음"})')
                    continue
                found.setdefault(subject, []).append((*ex[:2], grade, *ex[2:], ebsi.PDF_BASE + hsj, code))
            print(f'{subj_key} {year}: 시험 {len(papers)}개', flush=True)

    os.makedirs(OUT, exist_ok=True)
    for subject, cands in found.items():
        rows = json.load(open(os.path.join(DATA, f'{subject}.json'), encoding='utf-8'))
        counts = {}
        for r in rows:
            k = exam_key(r['학년도'], r['분류'], r.get('학년', ''))
            counts[k] = counts.get(k, 0) + 1

        # 2) 통사랑 시험과 맞추기. 같은 이름이 먼저, 없으면 같은 해 같은 종류에서 한 달 차이
        #    (EBSi 통합사회 '11월' ↔ 통사랑 '10월', 2022년 8월 31일 모평 ↔ '9월' 같은 경우)
        def month_of(cat):
            return 11 if cat == '수능' else int(re.match(r'\d+', cat).group())

        matched = {}
        rest = []
        for c in cands:
            k = exam_key(c[0], c[1], c[2])
            (matched.__setitem__(k, c) if k in counts and k not in matched else rest.append(c))
        for c in rest:
            y, cat, grade, kind = c[:4]
            for k in counts:
                parts = k.split('_')
                if k in matched or parts[0] != y or (parts[2:] != (['고2'] if grade == '고2' else [])):
                    continue
                if (parts[1] == '수능') != (cat == '수능') or abs(month_of(parts[1]) - month_of(cat)) > 1:
                    continue
                matched[k] = c
                break
            else:
                problems.append(f'{subject}: 통사랑에 없는 EBSi 시험 {y} {cat} {grade}')

        # 3) 학평은 해설 글, 평가원은 주소만
        res = {'exams': {}, 'items': {}}
        for key, (y, cat, grade, kind, src, url, code) in sorted(matched.items()):
            info = {'kind': kind, 'url': url}
            if src:
                info['source'] = SOURCE_NAME.get(src, src)
            res['exams'][key] = info
            if kind != '학평':
                continue
            our_cat = key.split('_')[1]
            pdf = os.path.join(ebsi.MOCK_DIR, subject, '해설', f'{y}_{str(month_of(our_cat)).zfill(2)}_{code}.pdf')
            if not download(url, pdf):
                problems.append(f'{subject} {key}: 해설지 다운로드 실패')
                continue
            expected = counts[key]
            lines = pdf_lines(pdf)
            items = split_items(lines, expected)
            if any(re.search(r'\[\s*\]', l) or l.strip() in ('[', ']') for l in lines):
                items = {n: '[ ]' for n in items}  # '[출제의도]' 괄호가 글과 떨어진 해설지 (2022년 3월 등)
            # 괄호와 문장 부호가 떨어져 나와 글이 뒤섞인 해설지(2022년 3월 등), 반도 못 나눈 해설지는
            # 글을 싣지 않고 EBSi 링크로만 연결한다. 스캔본(글자 없음)도 마찬가지 (OCR 은 품질이 낮아 쓰지 않음)
            mixed = re.compile(r'\d{1,2}\s*\.\s*\n\[출제의도\]|\[ \]')  # 다른 문항 해설이 끼어든 흔적
            if items and (len(items) < expected * 0.8 or any(mixed.search(t) for t in items.values())):
                problems.append(f'{subject} {key}: 해설지 글이 뒤섞여 링크로만 연결 ({len(items)}/{expected}문항 나뉨)')
                continue
            prefix = key + '_'
            for n, t in items.items():
                res['items'][prefix + str(n)] = t
            if len(items) < expected:
                miss = [n for n in range(1, expected + 1) if n not in items]
                problems.append(f'{subject} {key}: 해설 {len(items)}/{expected}문항'
                                + (' (글자 없는 스캔본)' if not items else f' 빠짐 {miss}'))

        missing = sorted(set(counts) - set(res['exams']))
        if missing:
            problems.append(f'{subject}: EBSi 에서 못 찾은 시험 {len(missing)}개 {missing}')

        path = os.path.join(OUT, f'{subject}.json')
        if years != ALL_YEARS and os.path.exists(path):  # 일부 연도만 돌렸으면 기존 결과에 더한다
            old = json.load(open(path, encoding='utf-8'))
            old['exams'].update(res['exams'])
            old['items'].update(res['items'])
            res = old
        with open(path, 'w', encoding='utf-8', newline='\n') as f:
            json.dump({'exams': dict(sorted(res['exams'].items())), 'items': res['items']},
                      f, ensure_ascii=False, indent=0)
        print(f'{subject}: 시험 {len(res["exams"])}개, 해설 {len(res["items"])}문항')

    print('\n=== 확인할 것 ===')
    print('\n'.join(problems) if problems else '없음')


if __name__ == '__main__':
    main()
