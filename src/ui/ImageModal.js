import { imageFileName, keyOf } from '../core/questionKey.js';
import { favoriteButtonHtml } from './favoriteButton.js';
import { icon } from './icons.js';
import { buildExplanation } from './Explanation.js';

let _showToken = 0;
let _favorites = null; // { keyFor(subject, key), hasKey(key), toggle(key) }

export function setFavoriteContext(fav) {
  _favorites = fav;
}

// 탐색 상태
let _navSubject = '';
let _navList = [];
let _navIndex = -1;

export function renderModal() {
  return `
    <div id="imageModal" class="modal" role="dialog" aria-modal="true" aria-label="문제 보기">
      <button class="modal-close" id="modalClose" aria-label="닫기">${icon.close(24)}</button>
      <button class="modal-nav modal-nav-prev" id="modalPrev" aria-label="이전 문제">${icon.chevronLeft(28)}</button>
      <button class="modal-nav modal-nav-next" id="modalNext" aria-label="다음 문제">${icon.chevronRight(28)}</button>
      <div class="modal-content" id="modalContent">
        <div id="modalBody"></div>
      </div>
    </div>
  `;
}

export function bindModalEvents() {
  const modal = document.getElementById('imageModal');
  const closeBtn = document.getElementById('modalClose');

  closeBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', e => {
    if (e.target === modal) closeModal();
  });

  document.getElementById('modalPrev').addEventListener('click', () => navigate(-1));
  document.getElementById('modalNext').addEventListener('click', () => navigate(1));

  document.addEventListener('keydown', e => {
    if (modal.style.display !== 'block') return;
    if (e.key === 'Escape') closeModal();
    if (e.key === 'ArrowLeft') navigate(-1);
    if (e.key === 'ArrowRight') navigate(1);
  });

  document.getElementById('modalContent').addEventListener('click', e => e.stopPropagation());
}

/** 탐색 가능한 목록 설정 */
export function setNavList(subject, list) {
  _navSubject = subject;
  _navList = list;
}

export function showImage(currentSubject, year, category, number, grade) {
  // 목록에서 현재 인덱스 찾기
  _navIndex = _navList.findIndex(item =>
    String(item.학년도) === String(year) &&
    String(item.분류) === String(category) &&
    String(item.번호) === String(number) &&
    (item.학년 || '') === (grade || '')
  );

  _showCurrent(currentSubject, year, category, number, grade);
}

function _showCurrent(subject, year, category, number, grade) {
  const modal = document.getElementById('imageModal');
  const body = document.getElementById('modalBody');

  modal.style.display = 'block';
  document.body.style.overflow = 'hidden';
  body.innerHTML = '<div class="modal-loading"><div class="spinner"></div>문제를 불러오고 있어요</div>';

  // 네비게이션 버튼 표시/숨김
  document.getElementById('modalPrev').style.display = _navIndex > 0 ? '' : 'none';
  document.getElementById('modalNext').style.display = _navIndex < _navList.length - 1 ? '' : 'none';

  const basePath = `${import.meta.env.BASE_URL}images/${encodeURIComponent(subject)}`;
  const fileName = imageFileName(subject, year, category, number, grade);
  const gradeLabel = grade ? `${grade} ` : '';
  const label = `${subject}  ${year}학년도 ${gradeLabel}${category} ${number}번`;
  const counter = _navList.length > 0 ? `  ${_navIndex + 1} / ${_navList.length}` : '';

  const token = ++_showToken;
  const shown = imgEl => {
    body.innerHTML = '';
    body.appendChild(imgEl);
    const info = document.createElement('div');
    info.className = 'modal-info';
    const text = document.createElement('span');
    text.textContent = label + counter;
    info.appendChild(text);
    if (_favorites) {
      const favKey = _favorites.keyFor(subject, keyOf(year, category, number, grade));
      info.insertAdjacentHTML('afterbegin', favoriteButtonHtml(favKey, _favorites.hasKey(favKey), 'btn-fav-modal'));
      info.querySelector('.btn-fav').addEventListener('click', e => _favorites.toggle(e.currentTarget.dataset.favKey));
    }
    body.appendChild(info);
    document.getElementById('modalContent').scrollTop = 0;
    // 해설 칸 (자료가 늦게 와도 그사이 다른 문제로 넘어갔으면 붙이지 않는다)
    buildExplanation(subject, { 학년도: year, 분류: category, 번호: number, 학년: grade }).then(node => {
      if (node && token === _showToken) body.appendChild(node);
    });
  };

  const img = new Image();
  img.className = 'modal-image';
  img.alt = '문제 이미지';

  img.onload = () => shown(img);

  img.onerror = () => {
    const pngImg = new Image();
    pngImg.className = 'modal-image';
    pngImg.alt = '문제 이미지';
    pngImg.onload = () => shown(pngImg);
    pngImg.onerror = () => {
      body.innerHTML = `
        <div class="modal-error">
          <strong>이 문제의 그림이 아직 없어요</strong>
          <span>오류 제보로 알려 주시면 채워 넣을게요.</span>
          <small>images/${subject}/${fileName}.jpg</small>
        </div>
      `;
    };
    pngImg.src = `${basePath}/${encodeURIComponent(fileName)}.png`;
  };

  img.src = `${basePath}/${encodeURIComponent(fileName)}.jpg`;
}

function navigate(dir) {
  const newIndex = _navIndex + dir;
  if (newIndex < 0 || newIndex >= _navList.length) return;
  _navIndex = newIndex;
  const item = _navList[_navIndex];
  _showCurrent(_navSubject, item.학년도, item.분류, item.번호, item.학년);
}

function closeModal() {
  document.getElementById('imageModal').style.display = 'none';
  document.body.style.overflow = '';
}
