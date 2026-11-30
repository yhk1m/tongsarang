import { icon } from './icons.js';

export class Pagination {
  constructor(defaultSize = 20) {
    this.currentPage = 1;
    this.totalItems = 0;
    this.pageSize = defaultSize;
  }

  get totalPages() {
    return Math.max(1, Math.ceil(this.totalItems / this.pageSize));
  }

  setPageSize(size) {
    this.pageSize = size;
    this.currentPage = 1;
  }

  reset(totalItems) {
    this.totalItems = totalItems;
    this.currentPage = 1;
  }

  getPageData(data) {
    this.totalItems = data.length;
    if (data.length <= this.pageSize) return data;
    const start = (this.currentPage - 1) * this.pageSize;
    return data.slice(start, start + this.pageSize);
  }

  /** 한 쪽에 보일 문항 수 고르기. 표 위(문항 수 옆)에 둔다 (2026-11-30, 아래보다 고르기 편하게) */
  renderSizeSelect() {
    const sizes = [10, 20, 50, 100];
    return `<select class="page-size-select" aria-label="한 쪽에 보일 문항 수">${
      sizes.map(s => `<option value="${s}" ${s === this.pageSize ? 'selected' : ''}>${s}개씩</option>`).join('')
    }</select>`;
  }

  bindSizeSelect(container, onChange) {
    const sel = container.querySelector('.page-size-select');
    if (!sel) return;
    sel.addEventListener('change', () => {
      this.setPageSize(parseInt(sel.value));
      onChange();
    });
  }

  /** 쪽 번호 단추 (한 쪽에 다 들어가면 아무것도 그리지 않는다) */
  render() {
    if (this.totalItems <= this.pageSize) return '';

    const pages = this.totalPages;
    let buttons = '';

    // Previous
    buttons += `<button class="page-btn" data-page="prev" aria-label="이전 쪽" ${this.currentPage === 1 ? 'disabled' : ''}>${icon.chevronLeft()}</button>`;

    // Page numbers (show max 7 around current)
    const start = Math.max(1, this.currentPage - 3);
    const end = Math.min(pages, this.currentPage + 3);

    if (start > 1) {
      buttons += `<button class="page-btn" data-page="1">1</button>`;
      if (start > 2) buttons += `<span class="page-dots">...</span>`;
    }

    for (let i = start; i <= end; i++) {
      const active = i === this.currentPage ? ' active' : '';
      buttons += `<button class="page-btn${active}" data-page="${i}">${i}</button>`;
    }

    if (end < pages) {
      if (end < pages - 1) buttons += `<span class="page-dots">...</span>`;
      buttons += `<button class="page-btn" data-page="${pages}">${pages}</button>`;
    }

    // Next
    buttons += `<button class="page-btn" data-page="next" aria-label="다음 쪽" ${this.currentPage === pages ? 'disabled' : ''}>${icon.chevronRight()}</button>`;

    return `<div class="pagination">${buttons}</div>`;
  }

  bind(container, onPageChange) {
    const pag = container.querySelector('.pagination');
    if (!pag) return;

    pag.addEventListener('click', e => {
      const btn = e.target.closest('.page-btn');
      if (!btn || btn.disabled) return;

      const page = btn.dataset.page;
      if (page === 'prev') {
        this.currentPage = Math.max(1, this.currentPage - 1);
      } else if (page === 'next') {
        this.currentPage = Math.min(this.totalPages, this.currentPage + 1);
      } else {
        this.currentPage = parseInt(page);
      }
      onPageChange();
    });
  }
}
