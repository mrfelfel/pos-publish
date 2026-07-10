// app/shift.js — شیفت صندوق (صندوق‌دار)
//
// صندوق‌دار شیفت را با موجودی اولیه (float) باز می‌کند و با شمارش نقدی می‌بندد.
// هویت از GET /api/auth خوانده می‌شود (کوکی HttpOnly است). فروش نقدیِ شیفت در سمت
// کلاینت از this.orders محاسبه می‌شود (مجموع cash_amount سفارش‌های هم‌شیفت غیرلغو‌شده).

window.posShift = function () {
  return {
    // --- state ---
    me: null,                  // {username, role, uid} — از GET /api/auth
    activeShift: null,         // شیفتِ باز یا null
    showShiftModal: false,     // مودال بازکردن شیفت (ورودی موجودی اولیه)
    showCloseShiftModal: false,// مودال بستن شیفت (ورودی counted + نمایش expected/diff)
    shiftOpeningCash: '',      // ورودی موجودی اولیه‌ی بازکردن
    shiftClosingCash: '',      // ورودی نقدیِ شمارش‌شده هنگام بستن

    // --- هویت و شیفت فعال ---

    // loadMe هویت کاربرِ فعلی را از سرور می‌خواند. اگر احراز هویت غیرفعال باشد (محیط
    // تست/بدون config) me نال می‌ماند و POS بدون گارد شیفت کار می‌کند.
    async loadMe() {
      try {
        const r = await fetch('/api/auth');
        if (!r.ok) { this.me = null; return; }
        const d = await r.json();
        if (d.enabled && d.authenticated) {
          this.me = { username: d.username, role: d.role, uid: d.uid };
        } else {
          this.me = null;
        }
      } catch (e) {
        this.me = null;
      }
    },

    // loadActiveShift شیفتِ بازِ کاربر را برمی‌دارد. خطا/قطعی → null.
    async loadActiveShift() {
      try {
        const r = await fetch('/api/shifts/active');
        if (!r.ok) { this.activeShift = null; return; }
        const d = await r.json();
        this.activeShift = d.active ? d.shift : null;
      } catch (e) {
        this.activeShift = null;
      }
    },

    // --- باز/بستن ---

    async openShift() {
      const opening = Number(this.shiftOpeningCash) || 0;
      try {
        const d = await this.postJSON('/api/shifts/open', { opening_cash: opening });
        this.activeShift = d.shift;
        this.showShiftModal = false;
        this.shiftOpeningCash = '';
        this.flash('شیفت باز شد');
      } catch (e) {
        this.flash('خطا در باز کردن شیفت: ' + e.message);
      }
    },

    async closeShift() {
      const counted = Number(this.shiftClosingCash) || 0;
      try {
        const d = await this.postJSON('/api/shifts/close', { closing_cash: counted });
        this.activeShift = null;
        this.showCloseShiftModal = false;
        this.shiftClosingCash = '';
        this.flash('شیفت بسته شد');
      } catch (e) {
        this.flash('خطا در بستن شیفت: ' + e.message);
      }
    },

    // --- محاسبه‌ی تسویه در سمت کلاینت (برای نمایش زنده‌ی expected/diff) ---

    // فروش نقدیِ شیفتِ فعال = مجموع cash_amount سفارش‌های همین شیفت که لغو نشده‌اند.
    shiftCashSales() {
      if (!this.activeShift) return 0;
      const id = this.activeShift.id;
      let sum = 0;
      for (const o of this.orders || []) {
        if (o.shift_id === id && o.status !== 'cancelled') {
          sum += (o.cash_amount || 0);
        }
      }
      return sum;
    },

    // پیش‌بینی صندوق = موجودی اولیه + فروش نقدیِ شیفت.
    shiftExpected() {
      if (!this.activeShift) return 0;
      return (this.activeShift.opening_cash || 0) + this.shiftCashSales();
    },

    // اختلاف = شمارش − پیش‌بینی (مثبت = مازاد، منفی = کسری).
    shiftDiff() {
      const counted = Number(this.shiftClosingCash) || 0;
      return counted - this.shiftExpected();
    },
  };
};
