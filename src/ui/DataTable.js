import { isGeoTesterLoaded } from '../core/DataManager.js';
import { ACHIEVEMENT_STANDARDS } from '../data/achievementStandards.js';
import { GRADED_SUBJECTS, keyOf } from '../core/questionKey.js';
import { favoriteButtonHtml } from './favoriteButton.js';
import { icon } from './icons.js';

const GEOTESTER_SUBJECTS = new Set(['한국지리', '세계지리', '통합사회']);

// 학년도, 분류, 번호, 배점, 답, 대단원, 성취기준, 발문, 문항내용, 정답률, 난이도, 문제보기
const BASE_COLUMN_COUNT = 12;

export function columnCount(subject) {
  return BASE_COLUMN_COUNT
    + (GRADED_SUBJECTS.has(subject) ? 1 : 0)
    + (GEOTESTER_SUBJECTS.has(subject) ? 1 : 0);
}

export function renderTableShell(subject) {
  const showGeo = GEOTESTER_SUBJECTS.has(subject);
  const showGrade = GRADED_SUBJECTS.has(subject);
  const cols = columnCount(subject);
  return `
    <div class="table-wrapper">
      <table id="dataTable" data-cols="${cols}">
        <thead>
          <tr>
            <th>학년도</th>
            ${showGrade ? `<th class="sortable" data-sort="학년" aria-sort="none"><button type="button" class="th-sort">학년${icon.sort(14)}</button></th>` : ''}
            <th>분류</th>
            <th>번호</th>
            <th>배점</th>
            <th>답</th>
            <th>대단원</th>
            <th>성취기준</th>
            <th>발문</th>
            <th>문항 내용</th>
            <th class="sortable" data-sort="정답률" aria-sort="none"><button type="button" class="th-sort">정답률(%)${icon.sort(14)}</button></th>
            <th>난이도</th>
            <th class="view-col">문제</th>
            ${showGeo ? '<th>GeoTester</th>' : ''}
          </tr>
        </thead>
        <tbody id="tableBody">
          <tr><td colspan="${cols}" class="loading">
            <div class="spinner"></div>
            문항을 불러오고 있어요
          </td></tr>
        </tbody>
      </table>
    </div>
  `;
}

export function renderTableRows(data, currentSubject, linkerStore, devMode, editStore, favorites) {
  const tbody = document.getElementById('tableBody');
  const showGeo = GEOTESTER_SUBJECTS.has(currentSubject);
  const showGrade = GRADED_SUBJECTS.has(currentSubject);
  const cols = columnCount(currentSubject);

  if (data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${cols}" class="no-data"><strong>조건에 맞는 문항이 없어요</strong><span>조건을 하나씩 빼 보거나 다른 낱말로 찾아보세요.</span></td></tr>`;
    return;
  }

  tbody.innerHTML = data.map(item => {
    const chapterNum = getChapterNumber(item.대단원);
    const safeYear = escapeHtml(String(item.학년도));
    const safeCat = escapeHtml(item.분류);
    const safeNum = escapeHtml(String(item.번호));
    const safeGrade = escapeHtml(item.학년 || '');
    const editKey = keyOf(safeYear, safeCat, safeNum, safeGrade);
    const rowAttrs = `data-year="${safeYear}" data-cat="${safeCat}" data-num="${safeNum}" data-grade="${safeGrade}"`;

    // use edited values if available (both admin and regular mode)
    const balmValue = editStore ? editStore.getFieldValue(currentSubject, item, '발문') : item.발문;
    const contentValue = editStore ? editStore.getFieldValue(currentSubject, item, '문항내용') : item.문항내용;
    const scoreValue = editStore ? editStore.getFieldValue(currentSubject, item, '배점') : item.배점;
    const answerValue = editStore ? editStore.getFieldValue(currentSubject, item, '답') : item.답;
    const safeBalm = escapeHtml(balmValue);
    const safeContent = escapeHtml(contentValue);

    const balmEdited = devMode && editStore && editStore.hasEdit(currentSubject, item, '발문');
    const contentEdited = devMode && editStore && editStore.hasEdit(currentSubject, item, '문항내용');
    const scoreEdited = devMode && editStore && editStore.hasEdit(currentSubject, item, '배점');
    const answerEdited = devMode && editStore && editStore.hasEdit(currentSubject, item, '답');

    const standardId = (linkerStore ? linkerStore.getMapping(currentSubject, item) : null) || item.성취기준 || null;
    const standardText = standardId ? lookupStandardText(currentSubject, standardId) : '';
    const standardDisplay = standardId || '미연결';

    // dev mode edit buttons
    const balmEditBtn = devMode ? `<button class="btn-edit-field" ${rowAttrs} data-field="발문" title="발문 수정" aria-label="발문 수정">${icon.edit(14)}</button>` : '';
    const contentEditBtn = devMode ? `<button class="btn-edit-field" ${rowAttrs} data-field="문항내용" title="문항내용 수정" aria-label="문항내용 수정">${icon.edit(14)}</button>` : '';
    const scoreEditBtn = devMode ? `<button class="btn-edit-field" ${rowAttrs} data-field="배점" title="배점 수정" aria-label="배점 수정">${icon.edit(14)}</button>` : '';
    const answerEditBtn = devMode ? `<button class="btn-edit-field" ${rowAttrs} data-field="답" title="정답 수정" aria-label="정답 수정">${icon.edit(14)}</button>` : '';
    const stdEditBtn = devMode ? `<button class="btn-edit-std" ${rowAttrs} title="성취기준 수정" aria-label="성취기준 수정">${icon.edit(14)}</button>` : '';
    const balmResetBtn = balmEdited ? `<button class="btn-reset-field" ${rowAttrs} data-field="발문" title="원래대로" aria-label="원래대로">${icon.undo(14)}</button>` : '';
    const contentResetBtn = contentEdited ? `<button class="btn-reset-field" ${rowAttrs} data-field="문항내용" title="원래대로" aria-label="원래대로">${icon.undo(14)}</button>` : '';
    const scoreResetBtn = scoreEdited ? `<button class="btn-reset-field" ${rowAttrs} data-field="배점" title="원래대로" aria-label="원래대로">${icon.undo(14)}</button>` : '';
    const answerResetBtn = answerEdited ? `<button class="btn-reset-field" ${rowAttrs} data-field="답" title="원래대로" aria-label="원래대로">${icon.undo(14)}</button>` : '';

    return `
      <tr class="q-row" ${rowAttrs} data-subject="${escapeHtml(currentSubject)}" data-chapter-num="${chapterNum}">
        <td class="num">${safeYear}</td>
        ${showGrade ? `<td><span class="badge badge-grade">${safeGrade || '-'}</span></td>` : ''}
        <td><span class="badge badge-${safeCat}">${safeCat}</span></td>
        <td class="num">${safeNum}</td>
        <td class="${scoreEdited ? 'cell-edited' : ''}" data-edit-key="${editKey}_배점"><strong class="num">${escapeHtml(String(scoreValue))}</strong>${scoreEditBtn}${scoreResetBtn}</td>
        <td class="${answerEdited ? 'cell-edited' : ''}" data-edit-key="${editKey}_답"><strong class="num">${escapeHtml(String(answerValue))}</strong>${answerEditBtn}${answerResetBtn}</td>
        <td>${escapeHtml(item.대단원)}</td>
        <td class="cell-expandable">${stdEditBtn}${escapeHtml(standardDisplay)}${standardText ? `<div class="std-detail">${escapeHtml(standardText)}</div><button class="btn-expand-std">더보기</button>` : ''}</td>
        <td class="cell-expandable${balmEdited ? ' cell-edited' : ''}" data-edit-key="${editKey}_발문"><div class="cell-text">${safeBalm}</div>${balmEditBtn}${balmResetBtn}<button class="btn-expand">더보기</button></td>
        <td class="cell-expandable${contentEdited ? ' cell-edited' : ''}" data-edit-key="${editKey}_문항내용"><div class="cell-text">${safeContent}</div>${contentEditBtn}${contentResetBtn}<button class="btn-expand">더보기</button></td>
        <td class="num ${getAccuracyClass(item.정답률)}">${escapeHtml(String(item.정답률))}</td>
        <td class="${getDifficultyClass(item.난이도)}">${escapeHtml(item.난이도)}</td>
        <td class="view-cell">${favorites ? favoriteButtonHtml(favorites.keyOf(item), favorites.has(item)) : ''}<button class="btn-view" ${rowAttrs} aria-label="${safeYear} ${safeCat} ${safeNum}번 문제 보기">${icon.image()}보기</button></td>
        ${showGeo ? `<td>${getGeoTesterBadge(item)}</td>` : ''}
      </tr>
    `;
  }).join('');

  initExpandButtons();
}

function initExpandButtons() {
  document.querySelectorAll('#dataTable .cell-expandable').forEach(td => {
    const textDiv = td.querySelector('.cell-text');
    const btn = td.querySelector('.btn-expand');
    if (!textDiv || !btn) return;
    if (textDiv.scrollHeight > textDiv.clientHeight + 1) {
      btn.classList.add('visible');
    }
  });

  document.querySelectorAll('#dataTable .btn-expand-std').forEach(btn => {
    btn.classList.add('visible');
  });
}

export function showLoading() {
  const tbody = document.getElementById('tableBody');
  if (tbody) {
    const cols = document.getElementById('dataTable')?.dataset.cols || 13;
    tbody.innerHTML = `<tr><td colspan="${cols}" class="loading"><div class="spinner"></div>문항을 불러오고 있어요</td></tr>`;
  }
}

/** 버튼의 data-* 에서 문항 참조를 만든다. */
function refOf(el) {
  return {
    year: el.dataset.year,
    cat: el.dataset.cat,
    num: el.dataset.num,
    grade: el.dataset.grade || ''
  };
}

export function bindTableEvents({ onSort, onViewQuestion, onEditField, onEditStandard, onResetField, onToggleFavorite }) {
  document.querySelector('#dataTable thead').addEventListener('click', e => {
    const th = e.target.closest('th.sortable');
    if (th) onSort(th.dataset.sort);
  });

  document.querySelector('#dataTable').addEventListener('click', e => {
    // Dev mode: reset field button
    if (onResetField) {
      const resetBtn = e.target.closest('.btn-reset-field');
      if (resetBtn) {
        onResetField(refOf(resetBtn), resetBtn.dataset.field);
        return;
      }
    }

    // Dev mode: edit field button
    if (onEditField) {
      const editBtn = e.target.closest('.btn-edit-field');
      if (editBtn) {
        onEditField(refOf(editBtn), editBtn.dataset.field);
        return;
      }
    }

    // Dev mode: edit standard button
    if (onEditStandard) {
      const stdEditBtn = e.target.closest('.btn-edit-std');
      if (stdEditBtn) {
        onEditStandard(refOf(stdEditBtn));
        return;
      }
    }

    const favBtn = e.target.closest('.btn-fav');
    if (favBtn) {
      if (onToggleFavorite) onToggleFavorite(favBtn.dataset.favKey);
      return;
    }

    const btn = e.target.closest('.btn-view');
    if (btn) {
      onViewQuestion(refOf(btn));
      return;
    }

    const expandBtn = e.target.closest('.btn-expand');
    if (expandBtn) {
      const td = expandBtn.closest('.cell-expandable');
      const isExpanded = td.classList.toggle('expanded');
      expandBtn.textContent = isExpanded ? '접기' : '더보기';
      return;
    }

    const stdBtn = e.target.closest('.btn-expand-std');
    if (stdBtn) {
      const td = stdBtn.closest('.cell-expandable');
      const isExpanded = td.classList.toggle('expanded');
      stdBtn.textContent = isExpanded ? '접기' : '더보기';
      return;
    }

    // 줄 아무 곳이나 누르면 문제를 연다 (글자를 고르는 중이거나 수정 칸이면 열지 않음)
    if (e.target.closest('button, input, textarea, select, a, .dev-edit-area')) return;
    if (window.getSelection && String(window.getSelection()).length > 0) return;
    const row = e.target.closest('tr.q-row');
    if (row) onViewQuestion(refOf(row));
  });
}

export function updateSortIndicators(column, order) {
  document.querySelectorAll('#dataTable thead th.sortable').forEach(th => {
    th.classList.remove('asc', 'desc');
    th.setAttribute('aria-sort', 'none');
    if (column && order && th.dataset.sort === column) {
      th.classList.add(order);
      th.setAttribute('aria-sort', order === 'asc' ? 'ascending' : 'descending');
    }
  });
}

// Helpers
function lookupStandardText(subject, standardId) {
  const subjectData = ACHIEVEMENT_STANDARDS[subject];
  if (!subjectData || !standardId) return '';
  for (const area of subjectData.areas) {
    for (const s of area.standards) {
      if (s.id === standardId) return s.text;
    }
  }
  return '';
}

function getChapterNumber(chapter) {
  if (!chapter) return '';
  const match = chapter.match(/^(\d+)\./);
  return match ? match[1] : '';
}

function getAccuracyClass(val) {
  const num = parseFloat(val);
  if (isNaN(num)) return '';
  if (num >= 80) return 'accuracy-high';
  if (num >= 50) return 'accuracy-medium';
  return 'accuracy-low';
}

function getDifficultyClass(val) {
  if (!val) return '';
  if (val.includes('상')) return 'difficulty-high';
  if (val.includes('중')) return 'difficulty-medium';
  if (val.includes('하')) return 'difficulty-low';
  return '';
}

const GEOTESTER_URL = 'https://geotester.bgnl.kr/';

function getGeoTesterBadge(item) {
  if (!isGeoTesterLoaded(item.GeoTester)) {
    return '<span class="geotester-badge geotester-no">없음</span>';
  }
  // 문항 id 가 있으면 그 문항이 열린 채로, 없으면 첫 화면으로
  const url = item.GeoTesterID
    ? `${GEOTESTER_URL}?problem=${encodeURIComponent(item.GeoTesterID)}`
    : GEOTESTER_URL;
  return `<a class="geotester-link" href="${escapeHtml(url)}" target="_blank" rel="noopener" aria-label="GeoTester에서 이 문항 열기 (새 탭)">${icon.check(12)}열기${icon.external(12)}</a>`;
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

export { GEOTESTER_SUBJECTS };
