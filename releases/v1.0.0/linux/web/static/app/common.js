// app/common.js — helper‌های خالص و مشترک بین صندوق (POS) و پنل مدیریت (admin).
// هدف: یک منبع واحد برای قالب‌بندی، تاریخ، فیلتر روز و خلاصه‌ی پرداخت تا تغییرِ آینده
// فقط در همین یک فایل باشد (به‌جای نسخه‌های تکراری در app/utils.js و admin/base.js).
// این ماژول از طریق Object.assign هم در posApp() و هم adminApp() ترکیب می‌شود.
//
// نکته: برچسب‌های wording-sensitive (statusLabel/customerLine) عمدتاً در دو پنل متفاوت‌اند
// و در همین فایل قرار ندارند تا یک app با wording دیگری override نشود؛ فقط helper‌های
// کاملاً مشترک اینجا هستند.

window.posCommon = function () {
  return {
    // --- قالب‌بندی قیمت/روش پرداخت/منبع ---
    formatPrice(value) { return Number(value || 0).toLocaleString('fa-IR') + ' تومان'; },
    paymentLabel(type) {
      if (type === 'cash') return 'نقدی';
      if (type === 'split') return 'ترکیبی';
      return 'کارت‌خوان';
    },
    sourceLabel(source) { return source === 'table' ? 'کافه/میز' : 'صندوق'; },

    // --- تاریخ/زمان ---
    // localYMD تاریخِ روزِ محلی را به‌صورت YYYY-MM-DD برمی‌گرداند (با getter های local).
    // created_at از سرور به‌صورت UTC ISO می‌آید؛ مقایسه‌ی روز باید بر اساس روزِ محلیِ
    // دستگاهِsame باشد (همان رویکرد todaySales). برای ورودی <input type="date"> هم سازگار است.
    localYMD(date) {
      const d = date instanceof Date ? date : new Date(date);
      if (isNaN(d.getTime())) return '';
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    },

    // تاریخ+ساعت کاملِ یک سفارش به‌صورت جلالی برای رسید/کارت‌ها. fallback روی order.time
    // (که فقط ساعت است) اگر created_at نبود. calendar/numberingSystem برای نمایش یکنواخت
    // فارسی-جلالی روی مرورگرهای مختلف.
    orderDate(order) {
      if (!order) return '';
      if (order.created_at) {
        const d = new Date(order.created_at);
        if (!isNaN(d.getTime())) {
          return d.toLocaleString('fa-IR', {
            dateStyle: 'short', timeStyle: 'short',
            calendar: 'persian', numberingSystem: 'arabext',
          });
        }
      }
      return order.time || '';
    },

    orderPhone(order) { return (order && order.phone) || ''; },

    // آدرسِ زنده‌ی مشتریِ سفارش (lookup با customer_id از this.customers). آدرس روی خود
    // سفارش ذخیره نمی‌شود، پس از رکورد مشتری خوانده می‌شود. در نب مشتری/آدرس '' برمی‌گردد
    // تا x-show ردیف را پنهان کند.
    customerAddressFor(order) {
      if (!order || !order.customer_id || !this.customers) return '';
      const c = this.customers.find((x) => Number(x.id) === Number(order.customer_id));
      return (c && c.address) || '';
    },

    // خلاصه‌ی پرداخت به‌صورت آرایه‌ای از {label, amount, cls} تا یک <template x-for> جای
    // بلوکِ تکرارشده‌ی cash/card/split را بگیرد (هم در رسید، هم در کارت‌های لیست).
    paymentBreakdown(order) {
      if (!order) return [];
      const t = Number(order.total || 0);
      switch (order.payment_type) {
        case 'cash':
          return [{ label: 'پرداخت نقدی', amount: t, cls: 'font-bold text-emerald-600' }];
        case 'split':
          return [
            { label: 'پرداخت نقدی', amount: Number(order.cash_amount || 0), cls: 'font-bold text-emerald-600' },
            { label: 'کارت‌خوان', amount: Number(order.pos_amount || 0), cls: 'font-bold text-blue-600' },
          ];
        default: // card
          return [{ label: 'کارت‌خوان', amount: t, cls: 'font-bold text-blue-600' }];
      }
    },

    // --- فیلتر/صفحه‌بندی سفارش‌ها (خالص) ---
    // سفارش‌های یک روزِ مشخص (YYYY-MM-DD)؛ لغو‌شده‌ها حذف می‌شوند (مثل todaySales).
    filterOrdersByDay(orders, ymd) {
      const list = orders || [];
      if (!ymd) return [];
      return list.filter((o) => this.localYMD(new Date(o.created_at)) === ymd && o.status !== 'cancelled');
    },

    // برشِ صفحه با clamp مرزها.
    paginate(list, page, size) {
      const arr = list || [];
      const total = arr.length;
      const pages = Math.max(1, Math.ceil(total / size));
      const p = Math.min(Math.max(1, page), pages);
      const start = (p - 1) * size;
      return arr.slice(start, start + size);
    },

    // --- انتخاب‌گر تاریخ شمسی (popup با گرید ماهانه) ---
    // دقیق و سازگار با برچسب‌ها: همه‌ی تبدیل‌ها از طریق Intl با calendar:'persian'
    // انجام می‌شود (همان موتوری که historyDayLabel/ordersDayLabel استفاده می‌کنند).
    // بنابراین روزِ انتخاب‌شده همیشه با برچسبِ نمایش‌داده‌شده یکسان است. هیچ فرمول
    // دستیِ کبیسه/تبدیل استفاده نمی‌شود تا از خطای یک‌روزه‌ی الگوریتم‌های تقریبی دور بمانیم.
    //
    // نوار تاریخ (POS history / admin orders) روزی‌روز را با ‹/› شیفت می‌دهد؛ این popup
    // برای پرش به ماه/روز دلخواه است. target: 'history' یا 'orders' ( setter مربوطه صدا زده می‌شود).
    datePicker: { open: false, jy: 0, jm: 0, target: '' },
    toFa(n) { return Number(n || 0).toLocaleString('fa-IR', { numberingSystem: 'arabext', useGrouping: false }); },

    // قالب‌بندی یک Date (local) به [jy, jm, jd] جلالی — بدون فرمول دستی، مستقیم از Intl.
    _jalaliYMD(date) {
      const parts = {};
      new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric', month: 'numeric', day: 'numeric' })
        .formatToParts(date).forEach((p) => { parts[p.type] = p.value; });
      return [Number(parts.year), Number(parts.month), Number(parts.day)];
    },

    // تاریخ گریگوریِ روزِ اولِ یک ماه جلالی: تخمین (نوروز ≈ ۲۱ مارس) سپس تصحیح ±۸ روز
    // با قالب‌بندی Intl تا دقیقاً (jy, jm, 1) به‌دست آید. ایران بدون DST است، پس افزودن
    // ۸۶۴۰۰۰۰ms به نیمه‌شبِ محلی همیشه روی نیمه‌شبِ محلیِ روز بعد می‌ماند.
    _jalaliMonthFirstGreg(jy, jm) {
      const dayOfYear = (jm <= 7 ? (jm - 1) * 31 : 6 * 31 + (jm - 7) * 30) + 1;
      const cand = new Date(new Date(jy + 621, 2, 21).getTime() + (dayOfYear - 1) * 86400000);
      for (let delta = -8; delta <= 8; delta++) {
        const c = new Date(cand.getTime() + delta * 86400000);
        const [yj, mj, dj] = this._jalaliYMD(c);
        if (yj === jy && mj === jm && dj === 1) return c;
      }
      return cand;
    },

    // سلول‌های گریدِ ماهِ فعال: روزهای خالیِ ابتدا، سپس هر روز با ymd گریگوری + پرچم‌های
    // selected/today. طول ماه خودبه‌خود از توقف iteration وقتی ماه جلالی عوض شد به‌دست می‌آید
    // (نیازی به فرمول کبیسه نیست). هفته از شنبه شروع می‌شود: (getDay()+1)%7.
    pickerWeeks() {
      const dp = this.datePicker;
      const first = this._jalaliMonthFirstGreg(dp.jy, dp.jm);
      const firstDow = (first.getDay() + 1) % 7;
      const todayYMD = this.localYMD(new Date());
      const selYMD = dp.target === 'orders' ? this.ordersYMD() : this.historyYMD();
      const cells = [];
      for (let i = 0; i < firstDow; i++) cells.push({ day: 0 });
      for (let k = 0; k < 32; k++) {
        const c = new Date(first.getTime() + k * 86400000);
        const [yj, mj, dj] = this._jalaliYMD(c);
        if (yj !== dp.jy || mj !== dp.jm) break;
        const ymd = `${c.getFullYear()}-${this._pad2(c.getMonth() + 1)}-${this._pad2(c.getDate())}`;
        cells.push({ day: dj, ymd, selected: ymd === selYMD, today: ymd === todayYMD });
      }
      while (cells.length % 7 !== 0) cells.push({ day: 0 });
      return cells;
    },
    _pad2(n) { return String(n).padStart(2, '0'); },

    pickerMonthLabel() {
      const names = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
      return `${names[this.datePicker.jm - 1] || ''} ${this.toFa(this.datePicker.jy)}`;
    },

    openDatePicker(target) {
      const ymd = target === 'orders' ? this.ordersYMD() : this.historyYMD();
      const d = ymd ? new Date(ymd + 'T00:00:00') : new Date();
      const [jy, jm] = this._jalaliYMD(d);
      this.datePicker = { open: true, jy, jm, target };
    },
    closeDatePicker() { this.datePicker = { ...this.datePicker, open: false }; },
    pickerPrevMonth() {
      let { jy, jm } = this.datePicker;
      if (--jm < 1) { jm = 12; jy--; }
      this.datePicker = { ...this.datePicker, jy, jm };
    },
    pickerNextMonth() {
      let { jy, jm } = this.datePicker;
      if (++jm > 12) { jm = 1; jy++; }
      this.datePicker = { ...this.datePicker, jy, jm };
    },
    pickerGoToday() {
      const ymd = this.localYMD(new Date());
      const [jy, jm] = this._jalaliYMD(new Date(ymd + 'T00:00:00'));
      this.datePicker = { ...this.datePicker, jy, jm };
      if (this.datePicker.target === 'orders') this.setOrdersDate(ymd); else this.setHistoryDate(ymd);
      this.closeDatePicker();
    },
    pickerSelectDay(cell) {
      if (!cell || !cell.day) return;
      if (this.datePicker.target === 'orders') this.setOrdersDate(cell.ymd); else this.setHistoryDate(cell.ymd);
      this.closeDatePicker();
    },

    // شیفتِ یک روز: ymd را ±1 می‌کند و دوباره YYYY-MM-DD می‌سازد.
    shiftDay(ymd, deltaDays) {
      const d = new Date(ymd + 'T00:00:00');
      if (isNaN(d.getTime())) return this.localYMD(new Date());
      d.setDate(d.getDate() + deltaDays);
      return this.localYMD(d);
    },
  };
};
