// components/datepicker.js — کامپوننت انتخابگر تاریخ شمسی <fika-datepicker>
// استفاده:
//   <fika-datepicker id="myPicker"></fika-datepicker>
//   <script>
//     const picker = document.getElementById('myPicker');
//     picker.open();                          // باز کردن
//     picker.open('2025-07-10');              // باز با تاریخ اولیه
//     picker.close();                         // بستن
//     picker.addEventListener('fika-date-selected', (e) => {
//       console.log(e.detail.ymd);            // "2025-07-10"
//       console.log(e.detail.jalali);         // { jy: 1404, jm: 4, jd: 20 }
//     });
//   </script>

class FikaDatepicker extends HTMLElement {
  constructor() {
    super();
    this._open = false;
    this._jy = 0;
    this._jm = 0;
    this._initialYmd = '';
  }

  connectedCallback() {
    this.render();
    this._bind();
  }

  open(initialYmd) {
    this._initialYmd = initialYmd || '';
    const d = initialYmd ? new Date(initialYmd + 'T00:00:00') : new Date();
    const [jy, jm] = this._jalaliYMD(d);
    this._jy = jy;
    this._jm = jm;
    this._open = true;
    this._update();
  }

  close() {
    this._open = false;
    this._update();
  }

  _bind() {
    this.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dp]');
      if (!btn) return;
      const action = btn.dataset.dp;
      if (action === 'close') this.close();
      else if (action === 'prev') { this._jm--; if (this._jm < 1) { this._jm = 12; this._jy--; } this._update(); }
      else if (action === 'next') { this._jm++; if (this._jm > 12) { this._jm = 1; this._jy++; } this._update(); }
      else if (action === 'today') {
        const today = this._localYMD(new Date());
        const [y, m] = this._jalaliYMD(new Date(today + 'T00:00:00'));
        this._jy = y; this._jm = m;
        this._emit(today);
        this.close();
      }
      else if (action === 'day') {
        const ymd = btn.dataset.ymd;
        if (ymd) { this._emit(ymd); this.close(); }
      }
    });
  }

  _emit(ymd) {
    const d = new Date(ymd + 'T00:00:00');
    const [jy, jm, jd] = this._jalaliYMD(d);
    this.dispatchEvent(new CustomEvent('fika-date-selected', {
      detail: { ymd, jalali: { jy, jm, jd } },
      bubbles: true,
    }));
  }

  _update() {
    const panel = this.querySelector('[data-dp-panel]');
    const overlay = this.querySelector('[data-dp-overlay]');
    if (this._open) {
      panel.classList.remove('hidden');
      overlay.classList.remove('hidden');
      this._renderGrid();
    } else {
      panel.classList.add('hidden');
      overlay.classList.add('hidden');
    }
  }

  _renderGrid() {
    const label = this.querySelector('[data-dp-label]');
    const grid = this.querySelector('[data-dp-grid]');
    const names = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
    label.textContent = `${names[this._jm - 1] || ''} ${this._toFa(this._jy)}`;

    const first = this._jalaliMonthFirstGreg(this._jy, this._jm);
    const firstDow = (first.getDay() + 1) % 7;
    const todayYMD = this._localYMD(new Date());

    let html = '';
    for (let i = 0; i < firstDow; i++) html += '<div class="h-9"></div>';

    for (let k = 0; k < 32; k++) {
      const c = new Date(first.getTime() + k * 86400000);
      const [yj, mj, dj] = this._jalaliYMD(c);
      if (yj !== this._jy || mj !== this._jm) break;
      const ymd = `${c.getFullYear()}-${this._pad2(c.getMonth() + 1)}-${this._pad2(c.getDate())}`;
      const isToday = ymd === todayYMD;
      const cls = isToday ? 'ring-2 ring-emerald-400 text-slate-900 font-bold' : 'text-slate-700 hover:bg-slate-100';
      html += `<button data-dp="day" data-ymd="${ymd}" class="tap h-9 rounded-lg ${cls}">${this._toFa(dj)}</button>`;
    }
    grid.innerHTML = html;
  }

  // --- تاریخ جلالی ---
  _jalaliYMD(date) {
    const parts = {};
    new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric', month: 'numeric', day: 'numeric' })
      .formatToParts(date).forEach((p) => { parts[p.type] = p.value; });
    return [Number(parts.year), Number(parts.month), Number(parts.day)];
  }

  _jalaliMonthFirstGreg(jy, jm) {
    const dayOfYear = (jm <= 7 ? (jm - 1) * 31 : 6 * 31 + (jm - 7) * 30) + 1;
    const cand = new Date(new Date(jy + 621, 2, 21).getTime() + (dayOfYear - 1) * 86400000);
    for (let delta = -8; delta <= 8; delta++) {
      const c = new Date(cand.getTime() + delta * 86400000);
      const [yj, mj, dj] = this._jalaliYMD(c);
      if (yj === jy && mj === jm && dj === 1) return c;
    }
    return cand;
  }

  _localYMD(date) {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${this._pad2(d.getMonth() + 1)}-${this._pad2(d.getDate())}`;
  }

  _pad2(n) { return String(n).padStart(2, '0'); }
  _toFa(n) { return Number(n || 0).toLocaleString('fa-IR', { numberingSystem: 'arabext', useGrouping: false }); }

  render() {
    this.innerHTML = `
      <div data-dp-overlay class="hidden fixed inset-0 z-[60] bg-black/40" data-dp="close"></div>
      <div data-dp-panel class="hidden fixed top-24 left-1/2 -translate-x-1/2 z-[61] bg-white rounded-3xl p-4 shadow-2xl w-72 space-y-3">
        <div class="flex items-center justify-between">
          <button data-dp="prev" class="tap w-8 h-8 rounded-lg bg-slate-100 font-black text-slate-600">›</button>
          <span data-dp-label class="font-bold text-sm"></span>
          <button data-dp="next" class="tap w-8 h-8 rounded-lg bg-slate-100 font-black text-slate-600">‹</button>
        </div>
        <div class="grid grid-cols-7 gap-1 text-center text-[10px] text-slate-400 font-bold">
          <span>ش</span><span>ی</span><span>د</span><span>س</span><span>چ</span><span>پ</span><span>ج</span>
        </div>
        <div data-dp-grid class="grid grid-cols-7 gap-1 text-center text-sm"></div>
        <div class="flex gap-2 pt-1">
          <button data-dp="today" class="tap flex-1 bg-slate-900 text-white rounded-xl py-2 text-sm font-bold">امروز</button>
          <button data-dp="close" class="tap flex-1 bg-slate-100 rounded-xl py-2 text-sm font-bold">بستن</button>
        </div>
      </div>
    `;
  }
}

customElements.define('fika-datepicker', FikaDatepicker);
