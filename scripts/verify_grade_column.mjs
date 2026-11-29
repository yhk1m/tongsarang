// 학년 구분(통합사회 고1/고2)과 2026 시행분 추가에 대한 회귀 검증
// 실행: node scripts/verify_grade_column.mjs  (프로젝트 루트에서)
import { keyOf, questionKey, imageFileNameOf, findQuestion, GRADED_SUBJECTS, migrateKorgeoKeys } from '../src/core/questionKey.js';
import { FilterManager } from '../src/core/FilterManager.js';
import { DataManager } from '../src/core/DataManager.js';
import fs from 'fs';

let pass = 0, fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`}`);
};

const g1 = { 학년도: '2026', 학년: '고1', 분류: '3월', 번호: '1' };
const g2 = { 학년도: '2026', 학년: '고2', 분류: '3월', 번호: '1' };
const plain = { 학년도: '2027', 학년: '', 분류: '6월', 번호: '1' };

// 1. 키: 고1/기존 데이터는 예전 형식 그대로, 고2만 세그먼트 추가
eq('고1 키는 기존 형식 유지', questionKey(g1), '2026_3월_1');
eq('고2 키는 학년 세그먼트 포함', questionKey(g2), '2026_3월_고2_1');
eq('학년 없는 과목도 기존 형식', questionKey(plain), '2027_6월_1');
eq('고1/고2 키 충돌 없음', questionKey(g1) !== questionKey(g2), true);
eq('keyOf 와 questionKey 일치', keyOf('2026', '3월', '1', '고2'), questionKey(g2));

// 2. 이미지 파일명: 고2만 iss2
eq('고1 이미지 코드는 iss', imageFileNameOf('통합사회', g1), '2026_03_iss_01');
eq('고2 이미지 코드는 iss2', imageFileNameOf('통합사회', g2), '2026_03_iss2_01');
eq('2027 6월 이미지', imageFileNameOf('한국지리', plain), '2027_06_korgeo_01');

// 3. findQuestion 이 학년으로 구분하는지
const data = [g1, g2];
eq('findQuestion 고1', findQuestion(data, '2026', '3월', '1', '고1'), g1);
eq('findQuestion 고2', findQuestion(data, '2026', '3월', '1', '고2'), g2);

// 4. 실제 데이터로 필터 검증
const iss = JSON.parse(fs.readFileSync('./public/data/통합사회.json', 'utf8'));
const fm = new FilterManager();
const only2 = fm.applyFilters(iss, { 학년: '고2' }, null, '통합사회');
const only1 = fm.applyFilters(iss, { 학년: '고1' }, null, '통합사회');
eq('학년 필터 고2 = 100문항 (3·6·9·10월)', only2.length, 100);
eq('학년 필터 고1 = 755문항 (2026 3·6·9·10월 포함)', only1.length, 755);
eq('학년 + 분류 조합', fm.applyFilters(iss, { 학년: '고2', 분류: '3월' }, null, '통합사회').length, 25);
eq('고2 9월 학평 25문항', fm.applyFilters(iss, { 학년: '고2', 분류: '9월' }, null, '통합사회').length, 25);
eq('고1 9월 학평 25문항', fm.applyFilters(iss, { 학년: '고1', 분류: '9월', 학년도: '2026' }, null, '통합사회').length, 25);
eq('고1 9월 이미지 코드는 iss', imageFileNameOf('통합사회', { 학년도: '2026', 학년: '고1', 분류: '9월', 번호: '1' }), '2026_09_iss_01');
eq('학년 미지정이면 전체', fm.applyFilters(iss, {}, null, '통합사회').length, iss.length);

// 5. 정렬: 학년(문자) / 정답률(숫자)
fm.toggleSort('학년');
const sortedAsc = fm.applySorting(iss);
eq('학년 오름차순 첫 행', sortedAsc[0].학년, '고1');
eq('학년 오름차순 끝 행', sortedAsc[sortedAsc.length - 1].학년, '고2');
fm.toggleSort('학년');
eq('학년 내림차순 첫 행', fm.applySorting(iss)[0].학년, '고2');

fm.resetSort();
fm.toggleSort('정답률');
// 정답률이 빈 행(기존 15건)은 기존 동작대로 -1로 취급된다
const rateAsc = fm.applySorting(iss).map(r => (isNaN(parseFloat(r.정답률)) ? -1 : parseFloat(r.정답률)));
eq('정답률 오름차순 유지', rateAsc.every((v, i) => i === 0 || rateAsc[i - 1] <= v), true);
eq('정답률 빈 행이 맨 앞', rateAsc.slice(0, 15).every(v => v === -1), true);
fm.toggleSort('정답률');
const rateDesc = fm.applySorting(iss).map(r => (isNaN(parseFloat(r.정답률)) ? -1 : parseFloat(r.정답률)));
eq('정답률 내림차순 유지', rateDesc.every((v, i) => i === 0 || rateDesc[i - 1] >= v), true);

// 6. 필터 옵션에 학년이 포함되는지
const dm = new DataManager();
eq('필터 옵션 학년', dm.getFilterOptions(iss, null, '통합사회').학년, ['고1', '고2']);
eq('학년 구분 과목은 통합사회뿐', [...GRADED_SUBJECTS], ['통합사회']);

// 7. 신규 학년도 라벨이 필터 옵션에 뜨는지
const kor = JSON.parse(fs.readFileSync('./public/data/한국지리.json', 'utf8'));
const opts = dm.getFilterOptions(kor, null, '한국지리');
eq('한국지리 학년도에 2027 포함', opts.학년도.slice(0, 2), ['2027', '2026']);
eq('한국지리 분류는 다른 과목과 같은 형식', ['3월', '5월', '7월', '10월', '6월', '9월', '수능'].every(c => opts.분류.includes(c)), true);
eq('한국지리 2027 9월 20문항', fm.applyFilters(kor, { 학년도: '2027', 분류: '9월' }, null, '한국지리').length, 20);
eq('2027 9월 이미지 파일명', imageFileNameOf('한국지리', { 학년도: '2027', 학년: '', 분류: '9월', 번호: '20' }), '2027_09_korgeo_20');

// 8. 한국지리 옛 표기와 정렬
eq('한국지리 옛 표기(모, 학평) 없음', kor.some(r => /모$|학평$/.test(r.분류)), false);
for (const s of ['한국지리', '세계지리', '경제', '한국사']) {
  const rows = JSON.parse(fs.readFileSync(`./public/data/${s}.json`, 'utf8'));
  eq(`${s} 맨 위는 2027 수능 1번`, `${rows[0].학년도} ${rows[0].분류} ${rows[0].번호}`, '2027 수능 1');
  eq(`${s} 그다음 시험은 2026 10월`, `${rows[20].학년도} ${rows[20].분류}`, '2026 10월');
}
const store = { 한국지리: { '2027_9모_3': 'a', '2026_10월학평_1': 'b', '2026_수능_2': 'c' }, 세계지리: { '2027_9월_1': 'd' } };
migrateKorgeoKeys(store);
eq('브라우저에 저장된 옛 키 옮기기', store, { 한국지리: { '2026_수능_2': 'c', '2027_9월_3': 'a', '2026_10월_1': 'b' }, 세계지리: { '2027_9월_1': 'd' } });

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
