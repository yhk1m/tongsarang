// © 2026 김용현
// 즐겨찾기: 문항 키 목록을 이 브라우저의 localStorage 에 둔다.
// 서버에 보내지 않으므로 방문 기록, 쿠키, 사이트 데이터를 지우거나 다른 기기, 시크릿 창에서는 보이지 않는다.

export class FavoriteStore {
  constructor(storageKey) {
    this.storageKey = storageKey;
    this.keys = new Set();
    this.listeners = [];
    this.available = true;
    try {
      const raw = localStorage.getItem(storageKey);
      const list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) list.forEach(k => this.keys.add(String(k)));
    } catch {
      this.available = false;
    }
  }

  has(key) {
    return this.keys.has(key);
  }

  get size() {
    return this.keys.size;
  }

  toggle(key) {
    if (this.keys.has(key)) this.keys.delete(key);
    else this.keys.add(key);
    this._save();
    const on = this.keys.has(key);
    this.listeners.forEach(fn => fn(key, on));
    return on;
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  _save() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify([...this.keys]));
      this.available = true;
    } catch {
      this.available = false;
    }
  }
}
