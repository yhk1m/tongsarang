// © 2026 김용현
// 문제 창 아래의 해설 칸.
// 학력평가: 교육청 해설지 글을 문항별로 보여 준다 (처음엔 접어 둔다).
// 수능, 모의평가: 해설이 EBS 가 직접 쓴 글이라 싣지 않고 EBSi 해설지로 연결한다.
// 자료: public/data/해설/{과목}.json (scripts/fetch_explanations.py 가 만든다)
import { keyOf } from '../core/questionKey.js';
import { icon } from './icons.js';

const cache = {};
let open = false; // 다음 문제로 넘어가도 펼침 상태를 유지한다

async function load(subject) {
  if (!(subject in cache)) {
    cache[subject] = fetch(`${import.meta.env.BASE_URL}data/해설/${encodeURIComponent(subject)}.json`)
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return cache[subject];
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** 해설 글: 줄마다 문단, [출제의도] 같은 꼬리표는 굵게 */
function renderText(text) {
  const box = el('div', 'explain-text');
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const p = el('p');
    const m = /^\[([^\]]+)\]\s*(.*)$/.exec(line);
    if (m) {
      p.appendChild(el('strong', 'explain-tag', m[1]));
      p.appendChild(document.createTextNode(m[2]));
    } else {
      p.textContent = line;
    }
    box.appendChild(p);
  }
  return box;
}

/** 수능, 모의평가 해설을 싣지 않는 이유 (해설 칸과 모의고사 정답표가 함께 쓴다) */
export function linkReason(kind) {
  return kind === '평가원'
    ? '수능과 모의평가 해설은 EBS가 직접 쓴 글이라 통사랑에 옮겨 싣지 않고, EBSi 해설지로 바로 연결해 드려요.'
    : '이 시험의 해설지는 글을 옮겨 오기 어려운 형식(스캔 그림 등)이라 EBSi 해설지로 연결해 드려요.';
}

/**
 * 문항의 해설 자료. 없으면 null.
 * @returns {Promise<{kind: string, url: string, source?: string, text?: string} | null>}
 *   text 는 학력평가 해설 글이 있을 때만
 */
export async function explanationOf(subject, q) {
  const data = await load(subject);
  if (!data) return null;
  const key = keyOf(q.학년도, q.분류, q.번호, q.학년);
  const exam = data.exams?.[key.slice(0, key.lastIndexOf('_'))];
  if (!exam) return null;
  const text = exam.kind === '학평' ? data.items?.[key] : undefined;
  return { ...exam, ...(text ? { text } : {}) };
}

/**
 * 문항에 맞는 해설 칸을 만든다. 해설 자료가 없으면 null.
 * @param {string} subject 과목
 * @param {{학년도, 분류, 번호, 학년}} q 문항
 */
export async function buildExplanation(subject, q) {
  const exam = await explanationOf(subject, q);
  if (!exam) return null;
  const text = exam.text;

  const wrap = el('section', 'explain');

  if (exam.kind === '학평' && text) {
    const toggle = el('button', 'explain-toggle');
    toggle.type = 'button';
    const body = el('div', 'explain-body');
    body.appendChild(renderText(text));
    const src = el('p', 'explain-source');
    src.append(`출처: ${exam.source || '시도 교육청'} 전국연합학력평가 해설  `);
    const a = el('a', null, 'EBSi 원본');
    a.href = exam.url;
    a.target = '_blank';
    a.rel = 'noopener';
    src.appendChild(a);
    body.appendChild(src);

    const sync = () => {
      toggle.innerHTML = `<span>${open ? '해설 접기' : '해설 보기'}</span>${icon.chevronDown(18)}`;
      toggle.setAttribute('aria-expanded', String(open));
      wrap.classList.toggle('is-open', open);
      body.hidden = !open;
    };
    toggle.addEventListener('click', () => { open = !open; sync(); });
    sync();
    wrap.append(toggle, body);
    return wrap;
  }

  // 수능, 모의평가 (그리고 해설 글을 못 뽑은 학력평가): EBSi 해설지로 연결
  const link = el('a', 'explain-link');
  link.href = exam.url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.innerHTML = `<span>EBSi 해설지에서 ${Number(q.번호)}번 해설 보기</span>${icon.external(16)}`;
  wrap.appendChild(link);
  const why = el('p', 'explain-why', linkReason(exam.kind));
  wrap.appendChild(why);
  return wrap;
}
