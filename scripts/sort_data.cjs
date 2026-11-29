/**
 * public/data/{과목}.json 을 시행일 최신순으로 정렬하고 순번을 다시 매긴다.
 * 사이트는 파일 순서 그대로 보여 주므로, 이 순서가 곧 첫 화면 순서다.
 *
 * 표기는 학년도(수능, 6월과 9월 모평)와 시행 연도(학평)가 섞여 있어 학년도만으로 정렬하면
 * 2026년 11월 수능(2027학년도)과 2026년 10월 학평(2026)이 뒤바뀐다. 그래서 시행 연도로 바꿔 비교한다.
 *
 *   node scripts/sort_data.cjs          # 모든 과목
 *   node scripts/sort_data.cjs 한국지리  # 한 과목
 *
 * crawl_megastudy_2026.cjs 가 저장할 때도 sortRows 를 쓴다.
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'public', 'data');
const SKIP = new Set(['bundles', 'common_passages', 'default_mappings']);

const MONTH = { 수능: 11, '11월': 11, '10월': 10, '9월': 9, '7월': 7, '6월': 6, '5월': 5, '4월': 4, '3월': 3 };
// 학년도로 적는 시험 (시행 연도 = 학년도 - 1). 통합사회의 6월, 9월은 학평이라 빼고 본다.
const BY_SCHOOL_YEAR = new Set(['수능', '6월', '9월']);

function examDate(subject, row) {
  const cat = String(row['분류']);
  const month = MONTH[cat] ?? 0;
  let year = Number(row['학년도']);
  if (subject !== '통합사회' && BY_SCHOOL_YEAR.has(cat)) year -= 1;
  return year * 100 + month;
}

const GRADE_ORDER = { 고1: 1, 고2: 2 };

function sortRows(subject, rows) {
  return [...rows].sort((a, b) =>
    examDate(subject, b) - examDate(subject, a) ||
    (GRADE_ORDER[a['학년']] ?? 0) - (GRADE_ORDER[b['학년']] ?? 0) ||
    Number(a['번호']) - Number(b['번호']));
}

function sortFile(subject) {
  const file = path.join(DATA_DIR, `${subject}.json`);
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  const sorted = sortRows(subject, rows);
  const moved = sorted.filter((r, i) => r !== rows[i]).length;
  sorted.forEach((r, i) => { r['순번'] = i + 1; });
  fs.writeFileSync(file, JSON.stringify(sorted, null, 2), 'utf8');
  return moved;
}

module.exports = { examDate, sortRows };

if (require.main === module) {
  const subjects = process.argv.slice(2).length
    ? process.argv.slice(2)
    : fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).filter(s => !SKIP.has(s));
  for (const s of subjects) console.log(`${s}: 자리 바뀐 행 ${sortFile(s)}`);
}
