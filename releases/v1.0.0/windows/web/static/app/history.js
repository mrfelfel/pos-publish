// app/history.js — نمای «رسیدها و سفارش‌های قبلی» در صندوق، فیلترشده بر اساس روز.
// این ماژول state نمایشِ تاریخچه/رسید (که قبلاً در app/state.js بود) را در خود جمع می‌کند
// تا کل منطقِ «بر اساس روز + صفحه‌بندی + رسید» در یک جا باشد و تغییرات آینده متمرکز بماند.
//
// اصول:
//   • فقط سفارش‌های روزِ انتخاب‌شده (historyDate، پیش‌فرض امروز) نمایش داده می‌شوند.
//   • تاریخ به‌صورت YYYY-MM-DD نگه‌داری می‌شود (سازگار با <input type="date>)؛ برچسب جلالی
//     فقط هنگام نمایش ساخته می‌شود.
//   • صفحه‌بندی روی مجموعه‌ی فیلترشده‌ی همان روز اعمال می‌شود.
//   • هنگام تغییر تاریخ، صفحه به ۱ برمی‌گردد؛ هنگام کوچک‌شدن لیست (applyState)، صفحه clamp می‌شود.
//   • stateها در همین شیء تعریف می‌شوند؛ payment.js همچنان receiptData/showReceipt را set می‌کند.

window.posHistory = function () {
  return {
    // --- state ---
    showHistory: false,
    showReceipt: false,
    receiptData: null,
    historyDate: null,      // YYYY-MM-DD؛ null → روز جاری (هنگام خواندن resolve می‌شود)
    historyPage: 1,
    historyPageSize: 15,

    // تاریخِ فعال به‌صورت YYYY-MM-DD (با resolve مقدار پیش‌فرض).
    historyYMD() {
      return this.historyDate || this.localYMD(new Date());
    },

    // برچسب جلالیِ تاریخِ فعال برای نوار تاریخ.
    historyDayLabel() {
      const ymd = this.historyYMD();
      const d = new Date(ymd + 'T00:00:00');
      if (isNaN(d.getTime())) return '';
      const today = this.localYMD(new Date());
      const base = d.toLocaleDateString('fa-IR', {
        weekday: 'long', day: 'numeric', month: 'long',
        calendar: 'persian', numberingSystem: 'arabext',
      });
      return ymd === today ? `امروز — ${base}` : base;
    },

    // لیستِ فیلترشده‌ی روزِ فعال، مرتب نزولی بر اساس created_at، سپس صفحه‌بندی‌شده.
    // هنگام reassign شدن this.orders (توسط applyState) ممکن است صفحه از محدوده خارج شود؛
    // آن را اینجا clamp می‌کنیم.
    historyOrders() {
      const all = this.filterOrdersByDay(this.orders, this.historyYMD())
        .slice()
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      const pages = Math.max(1, Math.ceil(all.length / this.historyPageSize));
      if (this.historyPage > pages) this.historyPage = pages;
      return this.paginate(all, this.historyPage, this.historyPageSize);
    },

    // تعداد کل سفارش‌های روز (برای شمارش/صفحه‌بندی) — قبل از صفحه‌بندی.
    historyDayCount() {
      return this.filterOrdersByDay(this.orders, this.historyYMD()).length;
    },

    // جمعِ کل فروشِ همان روز (کل روز، نه فقط صفحه‌ی فعلی).
    historyDayTotal() {
      return this.filterOrdersByDay(this.orders, this.historyYMD())
        .reduce((sum, o) => sum + Number(o.total || 0), 0);
    },

    historyPageCount() {
      return Math.max(1, Math.ceil(this.historyDayCount() / this.historyPageSize));
    },

    historyPrevPage() { if (this.historyPage > 1) this.historyPage--; },
    historyNextPage() { if (this.historyPage < this.historyPageCount()) this.historyPage++; },

    // --- نوار تاریخ ---
    historyPrevDay() { this.historyDate = this.shiftDay(this.historyYMD(), -1); this.historyPage = 1; },
    historyNextDay() { this.historyDate = this.shiftDay(this.historyYMD(), +1); this.historyPage = 1; },
    setHistoryDate(ymd) {
      if (!ymd) return;
      this.historyDate = ymd;
      this.historyPage = 1;
    },
    historyGoToday() { this.historyDate = this.localYMD(new Date()); this.historyPage = 1; },

    // --- رسید ---
    openReceipt(order) { this.receiptData = order; this.showReceipt = true; },
    closeReceipt() { this.showReceipt = false; },
  };
};
