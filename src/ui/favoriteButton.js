// © 2026 김용현
import { icon } from './icons.js';

export const FAVORITE_NOTE = '즐겨찾기는 이 브라우저에만 저장돼요. 인터넷 사용 기록이나 쿠키, 사이트 데이터를 지우면 사라지고, 다른 기기나 다른 브라우저, 시크릿 창에서는 보이지 않아요.';

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 별 단추. 눌린 상태는 aria-pressed 로 나타내고, 채운 별로 보인다. */
export function favoriteButtonHtml(key, on, extraClass = '') {
  const label = on ? '즐겨찾기에서 빼기' : '즐겨찾기에 넣기';
  return `<button type="button" class="btn-fav${extraClass ? ' ' + extraClass : ''}" data-fav-key="${esc(key)}" aria-pressed="${on}" aria-label="${label}" title="${label}">${icon.star(18)}</button>`;
}

/** 화면에 있는 같은 문항의 별 단추를 모두 맞춘다. */
export function syncFavoriteButtons(key, on) {
  document.querySelectorAll('.btn-fav').forEach(btn => {
    if (btn.dataset.favKey !== key) return;
    const label = on ? '즐겨찾기에서 빼기' : '즐겨찾기에 넣기';
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', label);
    btn.title = label;
  });
}
