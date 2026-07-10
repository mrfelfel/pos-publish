// admin/logs.js — گزارش رویدادها (transactional audit log). فقط خواندنی و فقط مدیر.
// فیلتر تاریخ با input بومیِ date (Gregorian YYYY-MM-DD که همان فرمت预期的ِ سرور است) +
// صفحه‌بندی سمت سرور. نگاشت اکشن→برچسب فارسی اینجا است تا UI ساده بماند.

window.adminLogs = function () {
  return {
    // --- state ---
    logs: [],
    logsDate: '',        // '' = همه‌ی روزها، یا YYYY-MM-DD
    logsPage: 1,
    logsPageSize: 20,
    logsTotal: 0,
    logsPages: 0,

    // initLogsTab وقتی تب رویدادها باز می‌شود صدا زده می‌شود. اگر تاریخ ست نشده، امروز
    // پیش‌فرض می‌شود تا مدیر بدون تنظیم دستی، رویدادهای همان روز را ببیند.
    initLogsTab() {
      if (!this.logsDate) this.logsDate = this.localYMD(new Date());
      this.loadLogs(true);
    },

    async loadLogs(resetPage) {
      if (resetPage) this.logsPage = 1;
      try {
        const params = new URLSearchParams({
          page: String(this.logsPage),
          size: String(this.logsPageSize),
        });
        if (this.logsDate) params.set('date', this.logsDate);
        const r = await fetch('/api/logs?' + params.toString());
        if (!r.ok) { this.statusText = 'خطا در بارگذاری رویدادها'; return; }
        const d = await r.json();
        this.logs = d.logs || [];
        this.logsTotal = d.total || 0;
        this.logsPages = d.pages || 0;
      } catch (e) {
        this.statusText = 'خطا در بارگذاری رویدادها: ' + e.message;
      }
    },

    onLogsDateChange() { this.loadLogs(true); },
    clearLogsDate() { this.logsDate = ''; this.loadLogs(true); },
    logsPrevPage() { if (this.logsPage > 1) { this.logsPage--; this.loadLogs(false); } },
    logsNextPage() { if (this.logsPage < this.logsPages) { this.logsPage++; this.loadLogs(false); } },

    // --- نمایشی ---
    logTime(entry) {
      try { return new Date(entry.created_at).toLocaleString('fa-IR'); }
      catch (e) { return ''; }
    },

    actionLabel(action) {
      return ({
        'user.login': 'ورود',
        'user.logout': 'خروج',
        'user.create': 'ساخت کاربر',
        'user.delete': 'حذف کاربر',
        'sale.checkout': 'ثبت فروش',
        'product.price_change': 'تغییر قیمت',
        'shift.open': 'باز شدن شیفت',
        'shift.close': 'بسته شدن شیفت',
      })[action] || action;
    },

    actionBadgeClass(action) {
      if (action.indexOf('sale.') === 0) return 'bg-teal-100 text-teal-700';
      if (action.indexOf('shift.') === 0) return 'bg-amber-100 text-amber-700';
      if (action.indexOf('user.') === 0) return 'bg-violet-100 text-violet-700';
      if (action.indexOf('product.') === 0) return 'bg-blue-100 text-blue-700';
      return 'bg-slate-100 text-slate-600';
    },
  };
};
