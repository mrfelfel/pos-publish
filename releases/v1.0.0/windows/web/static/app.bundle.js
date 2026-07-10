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
// app/state.js — state پایه، دستگاه، اتصال و راه‌اندازی

window.posState = function () {
  return {
    // --- state ---
    products: [],
    categories: [],
    orders: [],
    invoices: [],
    customers: [],
    activeInvoiceId: null,
    activeCategory: null,
    searchQuery: '',   // عبارت جستجوی کالا (بر اساس نام)؛ خالی = فیلتر دسته
    connected: false,
    mode: matchMedia('(max-width: 768px)').matches ? 'quick' : 'cashier',
    now: new Date(),   // ساعت زنده‌ی هدر (هر ثانیه به‌روز می‌شود)
    busy: false,
    // نکته: stateهای نمایشِ تاریخچه/رسید (showHistory/showReceipt/receiptData/historyDate/...)
    // به ماژول app/history.js منتقل شده‌اند تا کل منطقِ «بر اساس روز» در یک جا باشد.
    showCart: false,
    showCustomerDialog: false,
    customerHint: null,
    toast: '',
    // --- variant sheet ---
    variantSheet: null,
    variantSelection: { variantId: 0, addonIds: [] },
    deviceId: '',
    saveTimer: null,
    syncTimer: null,          // (غیرفعال) — پول دوره‌ای ۱۵ث حذف شد؛ سینک زنده روی وب‌سوکت + fallback است.
    pollTimer: null,          // تایمر polling fallback وقتی وب‌سوکت قطع است.
    pollDelay: 1500,          // تأخیر فعلی polling (با backoff تا ۸ث).
    reconnectTimer: null,     // تایمر تلاش مجدد اتصال وب‌سوکت.
    ws: null,                 // شیء WebSocket فعال.

    // --- init ---
    async init() {
      this.deviceId = this.getDeviceId();
      await this.loadState();
      // هویت و شیفت صندوق (اگر احراز هویت فعال باشد)؛ خطاها بی‌ضرر نادیده گرفته می‌شوند
      // تا در محیط بدون config، POS بدون گارد شیفت کار کند.
      await this.loadMe();
      await this.loadActiveShift();
      this.connectWS();
      // پول دوره‌ایِ همیشگی حذف شد: سینک زنده از طریق وب‌سوکت انجام می‌شود و فقط وقتی
      // وب‌سوکت قطع است، polling fallback (با backoff) روشن می‌شود. این هم پرش/بار اضافی
      // ندارد و هم روی شبکه‌ی کند/ناپایدار مقاوم است.
      this.clockTimer = setInterval(() => { this.now = new Date(); }, 1000);
    },

    getDeviceId() {
      let id = localStorage.getItem('fika_device_id');
      if (!id) {
        id = 'dev-' + Math.random().toString(36).slice(2);
        localStorage.setItem('fika_device_id', id);
      }
      return id;
    },
  };
};
// app/sync.js — بارگذاری، ادغام state و اتصال وب‌سوکت

window.posSync = function () {
  return {
    async loadState() {
      try {
        const response = await fetch('/api/state');
        if (!response.ok) throw new Error('Network response was not ok');
        const data = await response.json();
        this.applyState(data.state || {}, true);
        if (!this.invoices.length) await this.newInvoice();
      } catch (err) {
        console.error('خطا در بارگذاری اولیه:', err);
        this.flash('خطا در دریافت اطلاعات از سرور');
      }
    },

    async fetchStateSilently() {
      try {
        const response = await fetch('/api/state');
        if (response.ok) {
          const data = await response.json();
          this.mergeState(data.state || {});
        }
      } catch (err) {
        // نادیده گرفتن خطای شبکه در پس‌زمینه
      }
    },

    applyState(state, force = false) {
      this.products = state.products || this.products;
      this.categories = state.categories || this.categories;
      this.orders = state.orders || this.orders;
      this.customers = state.customers || this.customers;
      const incomingInvoices = (state.invoices || []).map((invoice) => ({
        ...invoice,
        items: invoice.items || [],
        payment_type: invoice.payment_type || 'card',
      }));
      // همیشه از مسیر نرم mergeInvoices می‌رویم (حتی در force) تا سبد فعال دست‌نخورده
      // بماند و پرشِ رندر نداشته باشیم. force فقط کنترل می‌کند که آیا فاکتورهای محلیِ
      // غایب از state حذف شوند (true) یا نگه‌داری شوند (false).
      this.mergeInvoices(incomingInvoices, { force });
      if (!this.activeCategory && this.categories.length) this.activeCategory = this.categories[0].id;
      if (!this.activeInvoiceId && this.invoices.length) this.activeInvoiceId = this.invoices[0].id;
    },

    mergeState(state) {
      if (state.products && JSON.stringify(state.products) !== JSON.stringify(this.products)) this.products = state.products;
      if (state.categories && JSON.stringify(state.categories) !== JSON.stringify(this.categories)) this.categories = state.categories;
      if (state.orders) this.orders = state.orders;
      if (state.customers) this.customers = state.customers;
      const incomingInvoices = (state.invoices || []).map((invoice) => ({
        ...invoice,
        items: invoice.items || [],
        payment_type: invoice.payment_type || 'card',
      }));
      this.mergeInvoices(incomingInvoices);
      if (!this.activeCategory && this.categories.length) this.activeCategory = this.categories[0].id;
    },

    // سینک زنده‌ی چند‌دستگاهی: وب‌سوکت کانال اصلی است (تأخیر ~صفر). اگر وب‌سوکت قطع
    // شد (شبکه‌ی کند/ناپایدار، فایروال، sleep مرورگر)، polling fallback روشن می‌شود تا
    // تغییرات همچنان با تأخیر propagate شوند. به محض وصل‌شدن دوباره‌ی وب‌سوکت، یک‌بار
    // state را reconcile می‌کنیم و polling را خاموش می‌کنیم. به این ترتیب فقط وب‌سوکت
    // نیست؛ روش‌های دیگری هم برای شبکه‌های مختلف وجود دارد.
    connectWS() {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      let socket;
      try {
        socket = new WebSocket(`${proto}://${location.host}/ws`);
      } catch (err) {
        this.onWSDown();
        return;
      }
      this.ws = socket;

      socket.onopen = () => {
        this.connected = true;
        this.stopFallbackPoll();
        // reconcile: state ممکن است در زمان قطعی تغییر کرده باشد.
        this.fetchStateSilently();
      };

      socket.onclose = () => {
        if (this.ws === socket) this.ws = null;
        this.onWSDown();
      };

      socket.onerror = () => {
        // خطا معمولاً به onclose می‌رسد؛ اینجا کاری نمی‌کنیم تا جلوی reconnect دوگانه نگیرد.
      };

      socket.onmessage = (event) => {
        try {
          const wsEvent = JSON.parse(event.data);
          if (wsEvent.type === 'state') this.mergeState(wsEvent.data.state || {});
          else if (wsEvent.type === 'products_synced') {
            this.products = wsEvent.data.products || [];
            this.categories = wsEvent.data.categories || [];
          }
        } catch (err) {
          console.error('خطا در پردازش دیتای وب‌سوکت:', err);
        }
      };
    },

    // وب‌سوکت قطع شده: polling fallback را روشن کن و بعد از تأخیر دوباره وصل شو.
    onWSDown() {
      this.connected = false;
      this.startFallbackPoll();
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(() => this.connectWS(), 2000);
    },

    // polling fallback: هر pollDelay ثانیه یک /api/state می‌گیرد و نرم merge می‌کند.
    // با هر تلاش ناموفق (وب‌سوکت هنوز وصل نیست) تأخیر را با backoff زیاد می‌کنیم تا
    // روی شبکه‌ی کند فشار نیاید (حداکثر ۸ث). وقتی وب‌سوکت وصل شد stopFallbackPoll آن را خاموش می‌کند.
    startFallbackPoll() {
      if (this.pollTimer) return;
      this.pollDelay = 1500;
      const tick = async () => {
        if (this.connected || !this.pollTimer) { this.pollTimer = null; return; }
        try {
          await this.fetchStateSilently();
        } catch (err) { /* نادیده‌گرفته: تلاش بعدی */ }
        if (this.connected) { this.pollTimer = null; return; }
        this.pollDelay = Math.min(Math.round(this.pollDelay * 1.5), 8000);
        this.pollTimer = setTimeout(tick, this.pollDelay);
      };
      this.pollTimer = setTimeout(tick, this.pollDelay);
    },

    stopFallbackPoll() {
      if (this.pollTimer) {
        clearTimeout(this.pollTimer);
        this.pollTimer = null;
      }
    },
  };
};
// app/invoices.js — مدیریت فاکتورها (open/park/active)، merge و سینک

window.posInvoices = function () {
  return {
    blankInvoice() {
      return {
        id: 0,
        label: '',
        items: [],
        phone: '',
        membership_code: '',
        customer_name: '',
        payment_type: 'card',
        source: this.mode === 'quick' ? 'table' : 'counter',
        status: 'open',
        device_id: this.deviceId,
      };
    },

    activeInvoice() {
      if (!this.invoices.length) this.invoices.push(this.blankInvoice());
      const invoice = this.invoices.find((item) => Number(item.id) === Number(this.activeInvoiceId)) || this.invoices[0];
      this.activeInvoiceId = invoice.id;
      if (!invoice.items) invoice.items = [];
      if (!invoice.payment_type) invoice.payment_type = 'card';
      return invoice;
    },

    isBlankInvoice(invoice) {
      if (!invoice) return false;
      const hasItems = (invoice.items || []).length > 0;
      return (
        invoice.status === 'open' &&
        (!invoice.device_id || invoice.device_id === this.deviceId) &&
        !hasItems &&
        !invoice.phone &&
        !invoice.membership_code &&
        !invoice.customer_name &&
        !invoice.label
      );
    },

    async newInvoice() {
      const existingBlanks = this.invoices.filter((inv) => this.isBlankInvoice(inv));
      for (const blank of existingBlanks) {
        try {
          if (blank.id) await fetch(`/api/invoices/${blank.id}`, { method: 'DELETE' });
          this.invoices = this.invoices.filter((i) => i.id !== blank.id);
        } catch (err) {
          console.error('خطا در حذف فاکتور خالی:', err);
        }
      }
      try {
        const invoice = this.blankInvoice();
        const saved = await this.postJSON('/api/invoices', invoice);
        if (saved && saved.state) this.applyState(saved.state, true);
        else this.invoices.push(saved);
        this.activeInvoiceId = saved.id || (saved.invoice && saved.invoice.id);
      } catch (err) {
        console.error('خطا در ساخت فاکتور جدید:', err);
        this.flash('خطا در ایجاد فاکتور جدید');
      }
    },

    async holdAndNewInvoice() {
      if (this.cart().length === 0) return;
      await this.saveActiveInvoiceNow();
      this.flash('سفارش موقت ذخیره شد');
      await this.newInvoice();
    },

    async saveActiveInvoice() {
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(async () => { await this.saveActiveInvoiceNow(); }, 250);
    },

    async saveActiveInvoiceNow() {
      clearTimeout(this.saveTimer);
      const invoice = this.activeInvoice();
      if (!invoice.id && !invoice.items.length && !invoice.phone && !invoice.membership_code && !invoice.customer_name && !invoice.label) return null;
      try {
        const saved = await this.postJSON(invoice.id ? `/api/invoices/${invoice.id}` : '/api/invoices', invoice);
        if (saved && saved.invoice) {
          const newId = saved.invoice.id;
          // اگر فاکتور جدید بود و id واقعی گرفت، همان شیءِ محلی را in-place ارتقا می‌دهیم
          // تا ارجاع و محتوای سبد دست‌نخورده بماند و merge بعدی آن را با id درست بشناسد
          // (در غیر این صورت یک کپی تکراری از سرور ساخته می‌شد و فعال می‌توانست جابجا شود).
          if (newId != null && Number(invoice.id) !== Number(newId)) {
            invoice.id = newId;
          }
          this.activeInvoiceId = newId;
          this.applyState(saved.state, true);
        }
        return saved;
      } catch (err) {
        console.error('خطا در ذخیره فاکتور:', err);
      }
    },

    async deleteActiveInvoice() {
      const invoice = this.activeInvoice();
      if (invoice.id) {
        try {
          const response = await fetch(`/api/invoices/${invoice.id}`, { method: 'DELETE' });
          if (response.ok) {
            const data = await response.json();
            this.applyState(data.state || {}, true);
          }
        } catch (err) {
          console.error('خطا در حذف فاکتور:', err);
        }
      } else {
        this.invoices = this.invoices.filter((i) => i.id !== invoice.id);
      }
      if (!this.invoices.length) await this.newInvoice();
      else this.activeInvoiceId = this.invoices[0]?.id || null;
    },

    // --- merge سرور/لوکال ---
    //
    // اصول ادغام (هیچ‌وقت سبد فعال را خراب نکن + پرش نده):
    //   • سبدِ فعال «محلی-مبنا» است: آیتم‌ها و تعدادشان دست‌نخورده می‌مانند و فقط
    //     افزودنی‌های جدید از سرور (دستگاه دیگر) به آن اضافه می‌شوند. این یعنی وقتی
    //     یک نفر روی موبایل چیزی اضافه می‌کند، با همان کلید روی دسکتاپ هم ظاهر می‌شود،
    //     ولی تعدادهایی که اپراتور دسکتاپ دستی زده حفظ می‌شوند.
    //   • فاکتورهای غیرفعال «سرور-مبنا»اند ولی به‌صورت نرم (in-place) به‌روز می‌شوند تا
    //     Alpine فقط خط تغییرکرده را رندر کند، نه کل لیست.
    //   • تطبیق خطوط همیشه با «کلید» است (key || id)، نه با product id، تا خطوط variant
    //     مختلفِ یک محصول («قهوه − کوچک» و «قهوه − بزرگ») روی هم جمع نشوند.
    itemKeyOf(item) {
      if (!item) return '';
      return item.key ? item.key : ('id:' + item.id);
    },

    // مقایسه‌ی مقاوم در برابر خطای اعشاری برای تعدادها (گرم/کیلو می‌توانند اعشاری باشند).
    sameQty(a, b) {
      const x = Number(a) || 0;
      const y = Number(b) || 0;
      return Math.abs(x - y) < 1e-9;
    },

    mergeInvoices(incoming, opts = {}) {
      const force = !!opts.force;
      const incomingList = incoming || [];
      const localById = new Map();
      for (const inv of this.invoices) localById.set(Number(inv.id), inv);

      // فاکتور فعال را با «ارجاع شیء» شناسایی می‌کنیم (نه فقط مقایسه‌ی id). این مهم‌ترین
      // نکته‌ی جلوگیری از پرشِ سبد است: اگر activeInvoiceId لحظه‌ای کهنه/صفر باشد (مثلاً
      // در newInvoice قبل از ست‌شدن id جدید، یا هنگام ارتقای blank صفر → id واقعی)،
      // مقایسه‌ی id اشتباه می‌شد و فاکتور فعال به مسیر server-authoritative می‌رفت که
      // می‌توانست آیتم حذف کند (۴→۳). با ارجاع، همیشه همان شیءِ فعال درست تشخیص داده می‌شود.
      const activeId = Number(this.activeInvoiceId);
      const activeLocal = localById.get(activeId) || (this.invoices.length ? this.invoices[0] : null);

      const result = [];
      const seen = new Set();
      for (const serverInv of incomingList) {
        const id = Number(serverInv.id);
        seen.add(id);
        const local = localById.get(id);
        if (!local) {
          // فاکتور جدید از سرور (مثلاً ساخته‌شده روی دستگاه دیگر).
          result.push({ ...serverInv, items: (serverInv.items || []).slice() });
          continue;
        }
        // سبد فعال همیشه محلی-مبنا است (هیچ‌وقت کاهش نمی‌یابد)؛ بقیه سرور-مبنا.
        if (local === activeLocal) {
          this.mergeActiveInvoice(local, serverInv);
        } else {
          this.applyInvoiceFields(local, serverInv);
        }
        result.push(local);
      }

      // فاکتور فعال را تحت هیچ شرایطی از لیست حذف نکنیم: حتی در حالت force و حتی اگر
      // در state نبود (state قدیمی/ناقص). این جلوی پریدنِ فعال به فاکتور دیگری با
      // آیتم کمتر را می‌گیرد.
      if (activeLocal) {
        const aid = Number(activeLocal.id);
        if (!seen.has(aid)) {
          result.push(activeLocal);
          seen.add(aid);
        }
      }

      if (!force) {
        // در حالت ادغام نرم/جزئی، فاکتورهای محلی که در state نبودند را نگه می‌داریم
        // تا state قدیمی/ناقص نتواند چیزی را پاک کند.
        for (const inv of this.invoices) {
          const id = Number(inv.id);
          if (!seen.has(id)) result.push(inv);
        }
      }

      this.invoices = result;
      // اطمینان از اینکه activeInvoiceId به یک فاکتور موجود اشاره می‌کند (نباید رخ دهد،
      // چون فعال را همیشه نگه می‌داریم؛ این فقط حصار آخر است).
      if (result.length && !result.find((inv) => Number(inv.id) === Number(this.activeInvoiceId))) {
        this.activeInvoiceId = result[0].id;
      }
    },

    // فاکتور فعال: محلی پایه است؛ فقط افزودنی‌های سرور (کلید جدید) merge می‌شوند و
    // فیلدهای خالی محلی از سرور پر می‌شوند. تعداد/محتوای محلی دست‌نخورده می‌ماند.
    mergeActiveInvoice(local, server) {
      if (!local.items) local.items = [];
      if (!server) server = {};
      if (!local.label) local.label = server.label;
      if (!local.phone) local.phone = server.phone;
      if (!local.membership_code) local.membership_code = server.membership_code;
      if (!local.customer_name) local.customer_name = server.customer_name;
      if (!local.customer_id) local.customer_id = server.customer_id;
      if (!local.payment_type) local.payment_type = server.payment_type || 'card';
      // merge آیتم‌ها با محافظت از تغییراتِ دستیِ اپراتور (_pending) و خطوط حذف‌شده
      // (_removed). بقیه‌ی جزئیات در mergeItems آمده است.
      local.items = this.mergeItems(local.items, server.items || [], {
        localAuthoritative: true,
        removed: local._removed || {},
      });
      // tombstoneهایی که سرور دیگر آن کلید را ندارد پاک می‌شوند (حذف توسط سرور تأیید شد).
      if (local._removed) {
        const serverKeys = new Set((server.items || []).map((i) => this.itemKeyOf(i)));
        for (const k of Object.keys(local._removed)) {
          if (!serverKeys.has(k)) delete local._removed[k];
        }
        if (!Object.keys(local._removed).length) delete local._removed;
      }
    },

    // فاکتور غیرفعال: سرور مبناست، ولی روی همان شیء محلی (in-place) اعمال می‌شود تا
    // رندر نرم بماند. فقط تعداد خطوط موجود از سرور خوانده می‌شود.
    applyInvoiceFields(local, server) {
      if (!local.items) local.items = [];
      if (!server) server = {};
      local.label = server.label;
      local.phone = server.phone;
      local.membership_code = server.membership_code;
      local.customer_name = server.customer_name;
      local.customer_id = server.customer_id;
      local.payment_type = server.payment_type || 'card';
      if (server.status) local.status = server.status;
      if (server.source) local.source = server.source;
      local.items = this.mergeItems(local.items, server.items || [], { localAuthoritative: false });
    },

    // ادغام خطوط سبد بر اساس کلید (key || id).
    //   localAuthoritative=true  → سبد فعال: خطوط محلی پایه‌اند؛ خطوط جدید سرور
    //                              (کلید ناموجود در محلی) اضافه می‌شوند و برای خطوط
    //                              مشترک، تعداد سرور پذیرفته می‌شود — مگر اینکه اپراتور
    //                              به‌تازگی آن تعداد را دستی تغییر داده باشد (item._pending)
    //                              یا خط را حذف کرده باشد (opts.removed). در این دو حالت
    //                              تغییر محلی تا تأییدِ سرور محافظت می‌شود (جلوی پرش).
    //   localAuthoritative=false → سرور مبنا؛ برای هر کلید، شیء محلی in-place به‌روز
    //                              می‌شود (تعداد از سرور) و خطوط جدید سرور اضافه می‌شوند. (غیرفعال)
    // این تابع idempotent است: اجرای دوباره روی همان داده تغییری ایجاد نمی‌کند.
    mergeItems(localItems = [], serverItems = [], opts = {}) {
      const local = localItems || [];
      const server = serverItems || [];

      if (opts.localAuthoritative) {
        const removed = opts.removed || {};
        const localByKey = new Map();
        for (const l of local) localByKey.set(this.itemKeyOf(l), l);
        const merged = local.slice();
        for (const s of server) {
          const k = this.itemKeyOf(s);
          // اپراتور این خط را حذف کرده: نسخه‌ی کهنه‌ی سرور را دوباره اضافه نکن تا حذف
          // propagate شود.
          if (removed[k]) continue;
          const l = localByKey.get(k);
          if (!l) {
            // خط جدید از سرور (افزودنیِ دستگاه دیگر).
            merged.push(s);
            continue;
          }
          // خط مشترک: تغییر دستی اپراتور (_pending) تا تأییدِ سرور حفظ می‌شود؛ در غیر
          // این صورت تعداد سرور پذیرفته می‌شود تا تغییر دستگاه دیگر propagate شود.
          if (l._pending) {
            if (this.sameQty(s.qty, l.qty)) {
              // سرور مقدار محلی را تأیید کرد → pending پاک شود و از این پس سرور-مبنا.
              delete l._pending;
            }
            // وگرنه مقدار/تعداد محلی دست‌نخورده می‌ماند.
          } else if (s.qty !== undefined && !this.sameQty(s.qty, l.qty)) {
            l.qty = s.qty;
          }
        }
        return merged;
      }

      const result = [];
      const used = new Set();
      for (const s of server) {
        const k = this.itemKeyOf(s);
        const l = local.find((i) => this.itemKeyOf(i) === k && !used.has(k));
        if (l) {
          used.add(k);
          // درجا به‌روز کن ولی کلید محلی را حفظ کن (سرور ممکن است key نفرستد).
          l.name = s.name;
          l.price = s.price;
          l.qty = s.qty;
          if (s.unit) l.unit = s.unit;
          if (s.variant_id !== undefined) l.variant_id = s.variant_id;
          if (s.variant_label !== undefined) l.variant_label = s.variant_label;
          if (s.addons !== undefined) l.addons = s.addons;
          if (!l.key && s.key) l.key = s.key;
          result.push(l);
        } else {
          result.push(s);
        }
      }
      return result;
    },
  };
};
// app/cart.js — سبد خرید، انتخاب واریانت/افزودنی و دستکاری آیتم‌ها

window.posCart = function () {
  return {
    cart() { return this.activeInvoice().items || []; },

    // مجموع تعداد همه‌ی خطوط مربوط به یک محصول (برای badge کارت‌ها در mob).
    getItemQty(productId) {
      return this.cart()
        .filter((cartItem) => cartItem.id === productId)
        .reduce((sum, item) => sum + item.qty, 0);
    },

    cartCount() {
      return this.cart().reduce((sum, item) => sum + item.qty, 0);
    },

    // کلید یکتای یک خط سبد: productId-variantId-addonIdsSorted
    itemKey(product, variantId, addonIds) {
      const ids = (addonIds || []).slice().sort().join(',');
      return product.id + '-' + (variantId || 0) + '-' + ids;
    },

    // آیا این محصول نیاز به انتخاب واریانت/افزودنی دارد؟
    needsVariantSheet(product) {
      return (product.variants && product.variants.length > 1) || (product.addons && product.addons.length > 0);
    },

    addToInvoice(product) {
      if (this.needsVariantSheet(product)) {
        const variants = (product.variants && product.variants.length) ? product.variants : [];
        // اولین variant موجود به‌عنوان پیش‌فرض (نه یک variant ناموجود).
        const firstAvailable = variants.find((v) => this.variantAvailable(product, v)) || variants[0] || null;
        this.variantSheet = product;
        this.variantSelection = { variantId: firstAvailable ? firstAvailable.id : 0, addonIds: [] };
        return;
      }
      // محصول ساده (یک قیمت): رفتار فعلی با key = id.
      const invoice = this.activeInvoice();
      const key = String(product.id);
      const item = invoice.items.find((cartItem) => (cartItem.key || String(cartItem.id)) === key);
      if (item) { item.qty++; item._pending = true; }
      else invoice.items.push({ id: product.id, name: product.name, price: product.price, qty: 1, unit: product.unit || 'عدد', key });
      this.saveActiveInvoice();
    },

    toggleAddon(id) {
      const ids = this.variantSelection.addonIds;
      const idx = ids.indexOf(id);
      if (idx >= 0) ids.splice(idx, 1);
      else ids.push(id);
    },

    isAddonSelected(id) {
      return this.variantSelection.addonIds.indexOf(id) >= 0;
    },

    // قیمت محاسبه‌شده‌ی انتخاب فعلی در sheet.
    variantSheetPrice() {
      if (!this.variantSheet) return 0;
      const p = this.variantSheet;
      let price = p.price;
      if (p.variants && p.variants.length) {
        const v = p.variants.find((vv) => vv.id === this.variantSelection.variantId) || p.variants[0];
        if (v) price = v.price;
      }
      if (p.addons) {
        for (const a of p.addons) {
          if (this.isAddonSelected(a.id)) price += a.price;
        }
      }
      return price;
    },

    confirmVariant() {
      const p = this.variantSheet;
      if (!p) return;
      const variant = (p.variants && p.variants.length)
        ? (p.variants.find((vv) => vv.id === this.variantSelection.variantId) || p.variants[0])
        : null;
      // امنیت: اجازه‌ی افزودن variant ناموجود را نده (دست اپراتور از admin).
      if (variant && !this.variantAvailable(p, variant)) {
        this.flash('این نوع ناموجود است');
        return;
      }
      const variantId = variant ? variant.id : 0;
      const variantLabel = variant ? variant.label : '';

      const selectedAddons = (p.addons || [])
        .filter((a) => this.isAddonSelected(a.id))
        .map((a) => ({ id: a.id, label: a.label, price: a.price }));

      const unitPrice = (variant ? variant.price : p.price)
        + selectedAddons.reduce((sum, a) => sum + a.price, 0);

      const name = p.name + (variantLabel ? ' − ' + variantLabel : '');
      const key = this.itemKey(p, variantId, this.variantSelection.addonIds);

      const invoice = this.activeInvoice();
      const existing = invoice.items.find((cartItem) => (cartItem.key || String(cartItem.id)) === key);
      if (existing) {
        existing.qty++;
        existing._pending = true;
      } else {
        invoice.items.push({
          id: p.id,
          name,
          price: unitPrice,
          qty: 1,
          unit: p.unit || 'عدد',
          key,
          variant_id: variantId,
          variant_label: variantLabel,
          addons: selectedAddons,
        });
      }
      this.variantSheet = null;
      this.variantSelection = { variantId: 0, addonIds: [] };
      this.saveActiveInvoice();
    },

    cancelVariant() {
      this.variantSheet = null;
      this.variantSelection = { variantId: 0, addonIds: [] };
    },

    // تغییر تعداد یک خط با کلید (key)؛ برای backward-compat اگر key نبود، با id.
    changeQty(key, delta) {
      const invoice = this.activeInvoice();
      const item = invoice.items.find((cartItem) => (cartItem.key || String(cartItem.id)) === String(key));
      if (!item) return;
      item.qty += delta;
      if (item.qty <= 0) {
        invoice.items = invoice.items.filter((cartItem) => (cartItem.key || String(cartItem.id)) !== String(key));
        // tombstone: تا وقتی سرور حذف را تأیید نکرده، نسخه‌ی کهنه‌ی سرور این خط را
        // دوباره اضافه نمی‌کند (جلوی پرشِ بازگشت آیتم حذف‌شده).
        this.markRemoved(invoice, key);
      } else {
        item._pending = true;
      }
      this.saveActiveInvoice();
    },

    // تنظیم مستقیم مقدار یک خط از روی ورودی کاربر (تایپ عدد اعشاری مثل ۱۰۰۰ گرم).
    // مقدار نامعتبر یا صفر/منفی خط را حذف می‌کند. روی change (بلر) صدا زده می‌شود تا
    // در حین پاک کردنِ موقتِ فیلد، خط ناپدید نشود.
    setItemQty(key, value) {
      const invoice = this.activeInvoice();
      const item = invoice.items.find((cartItem) => (cartItem.key || String(cartItem.id)) === String(key));
      if (!item) return;
      const n = parseFloat(String(value).replace(/,/g, ''));
      if (isNaN(n) || n <= 0) {
        invoice.items = invoice.items.filter((cartItem) => (cartItem.key || String(cartItem.id)) !== String(key));
        this.markRemoved(invoice, key);
      } else {
        item.qty = n;
        item._pending = true;
      }
      this.saveActiveInvoice();
    },

    // ثبت کلیدِ خطِ حذف‌شده به‌عنوان tombstone روی فاکتور (محلی، هرگز به سرور نمی‌رود —
    // سرور فیلدهای ناشناخته را هنگام unmarshal_drop می‌کند). merge فعال این کلیدها را
    // تا تأییدِ حذف توسط سرور نادیده می‌گیرد.
    markRemoved(invoice, key) {
      if (!invoice._removed) invoice._removed = {};
      invoice._removed[String(key)] = true;
    },

    // برچسب واحدِ یک خط سبد (با پیش‌فرض «عدد») برای نمایش کنار ورودی تعداد.
    unitLabel(item) {
      return (item && item.unit) || 'عدد';
    },

    // کم کردن از آخرین خط مربوط به یک محصول (دکمه − کارت در mob وقتی variant دارد).
    decProduct(product) {
      const invoice = this.activeInvoice();
      const lines = invoice.items.filter((cartItem) => cartItem.id === product.id);
      if (!lines.length) return;
      const last = lines[lines.length - 1];
      this.changeQty(last.key || String(last.id), -1);
    },
  };
};
// app/products.js — فیلتر محصولات بر اساس دسته‌بندی فعال یا جستجوی نام

window.posProducts = function () {
  return {
    // نرمال‌سازی نام برای جستجوی فارسی: یکسان‌سازی ی/ک عربی↔فارسی، کوچک‌بزرگ و فاصله‌ها
    // تا تایپ با کیبوردهای مختلف هم نتیجه بدهد.
    normalizeName(s) {
      return String(s || '')
        .toLowerCase()
        .replace(/ي/g, 'ی')
        .replace(/ك/g, 'ک')
        .replace(/‌/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    },

    // محصولات نمایش‌داده‌شده: اگر عبارت جستجو پر باشد، در همه‌ی دسته‌ها بر اساس نام جستجو
    // می‌کند (سراسری)؛ در غیر این صورت فقط محصولات دسته‌ی فعال را نشان می‌دهد.
    productsForActiveCategory() {
      const q = this.normalizeName(this.searchQuery);
      if (q) {
        return this.products.filter((p) => this.normalizeName(p.name).includes(q));
      }
      return this.products.filter((product) => product.category === this.activeCategory);
    },

    clearSearch() { this.searchQuery = ''; },
  };
};
// app/customer.js — جریان جستجوی مشتری هنگام پرداخت: جستجو ← ساخت (در صورت نبود) ← صدور کد.
// کد اشتراک به‌صورت متمرکز در سرور صادر می‌شود (دیگر با localStorage تولید نمی‌شود).

window.posCustomer = function () {
  return {
    // --- state جریان مشتری هنگام پرداخت/انتخاب ---
    customerDialogMode: 'pay',   // 'pay' (دکمه‌ی پرداخت) | 'attach' (انتخاب در حالت کافه)
    customerStep: 'search',      // 'search' | 'results' | 'create' | 'created' | 'confirm'
    customerSearchQuery: '',
    customerResults: [],
    customerSearching: false,
    draftCustomer: { name: '', phone: '' },
    issuedCustomer: null,        // مشتری تازه‌ساخته با کد صادرشده
    pendingCustomer: null,       // مشتریِ در انتظار تأیید (مرحله‌ی confirm)

    // باز کردن دیالوگ مشتری: حالت «pay» (پیش‌فرض، از دکمه‌ی پرداخت) یا «attach» (انتخاب در حالت کافه/میز).
    // در حالت pay، اگر از قبل مشتری‌ای روی سفارش هست، مستقیم به مرحله‌ی تأیید همان مشتری می‌رود
    // تا انتخابِ انجام‌شده در حالت کافه، هنگام پرداخت هم منعکس باشد.
    openCustomerDialog(mode = 'pay') {
      this.customerDialogMode = mode;
      this.customerStep = 'search';
      this.customerSearchQuery = '';
      this.customerResults = [];
      this.issuedCustomer = null;
      this.draftCustomer = { name: '', phone: '' };
      this.pendingCustomer = null;
      if (mode === 'pay') {
        const existing = this.invoiceToCustomer();
        if (existing) { this.pendingCustomer = existing; this.customerStep = 'confirm'; }
      }
      this.showCustomerDialog = true;
    },

    // انتخاب مشتری در حالت کافه/میز (فقط چسباندن به سفارش، بدون پرداخت).
    openAttachCustomer() { this.openCustomerDialog('attach'); },

    // تبدیل فیلدهای مشتریِ روی فاکتور فعال به یک شیء مشتری (برای نمایش «انتخاب‌شده» در پرداخت).
    invoiceToCustomer(invoice) {
      const inv = invoice || this.activeInvoice();
      if (!inv || !inv.customer_id) return null;
      return { id: inv.customer_id, name: inv.customer_name || '', phone: inv.phone || '', membership_code: inv.membership_code || '' };
    },

    // عنوان دیالوگ بر اساس مرحله و حالت.
    customerDialogTitle() {
      const s = this.customerStep;
      if (s === 'created') return 'کد اشتراک صادر شد';
      if (s === 'create') return 'ایجاد مشتری جدید';
      if (s === 'confirm') return this.customerDialogMode === 'attach' ? 'تأیید انتخاب مشتری' : 'تأیید پرداخت';
      return this.customerDialogMode === 'attach' ? 'انتخاب مشتری' : 'جستجوی مشتری';
    },

    // کلیک روی یک مشتری از نتایج: به‌جای رفتن مستقیم به پرداخت، ابتدا تأیید می‌گیرد.
    selectCustomer(customer) {
      this.pendingCustomer = customer;
      this.customerStep = 'confirm';
    },

    // تأیید نهایی مشتریِ انتخاب‌شده: حالت attach فقط می‌چسبد؛ حالت pay پرداخت می‌کند.
    async confirmSelectedCustomer() {
      if (!this.pendingCustomer) return;
      if (this.customerDialogMode === 'attach') {
        this.applyCustomer(this.pendingCustomer, true);
        this.showCustomerDialog = false;
        this.flash('مشتری به سفارش اضافه شد');
        return;
      }
      this.applyCustomer(this.pendingCustomer, false);
      await this.saveActiveInvoiceNow();
      this.showCustomerDialog = false;
      this.checkout();
    },

    // لغو تأیید و بازگشت به جستجو/نتایج.
    cancelConfirmCustomer() {
      this.pendingCustomer = null;
      this.customerStep = this.customerResults.length ? 'results' : 'search';
    },

    // ادامه پس از صدور کد: حالت attach می‌چسبد؛ حالت pay پرداخت می‌کند.
    async proceedWithIssuedCustomer() {
      if (this.issuedCustomer) this.applyCustomer(this.issuedCustomer, false);
      await this.saveActiveInvoiceNow();
      this.showCustomerDialog = false;
      if (this.customerDialogMode === 'attach') { this.flash('مشتری ساخته و به سفارش اضافه شد'); return; }
      this.checkout();
    },

    // حذف مشتریِ چسبیده به سفارش فعال.
    clearCustomer() {
      const invoice = this.activeInvoice();
      invoice.phone = '';
      invoice.membership_code = '';
      invoice.customer_name = '';
      invoice.customer_id = null;
      this.customerHint = null;
      this.saveActiveInvoice();
    },

    // موبایل + کد مشتری فعال (نمایش فشرده).
    customerContact(invoice) {
      const inv = invoice || this.activeInvoice();
      if (!inv) return '';
      const parts = [];
      if (inv.phone) parts.push(inv.phone);
      if (inv.membership_code) parts.push('کد ' + inv.membership_code);
      return parts.join(' • ');
    },

    // === مرحله‌ی جستجو ===
    async searchCustomers() {
      const q = this.customerSearchQuery.trim();
      if (q.length < 2) { this.customerResults = []; this.customerStep = 'search'; return; }
      this.customerSearching = true;
      try {
        const r = await fetch('/api/customers?q=' + encodeURIComponent(q));
        const d = await r.json();
        this.customerResults = d.customers || [];
        this.customerStep = 'results';
      } catch (e) {
        this.flash('خطا در جستجوی مشتری');
        this.customerResults = [];
        this.customerStep = 'results';
      } finally {
        this.customerSearching = false;
      }
    },

    // شروع ساخت مشتری جدید؛ موبایل جست‌شده را پیش‌فرض موبایل می‌گذاریم.
    startCreateCustomer() {
      this.draftCustomer = { name: '', phone: this.customerSearchQuery.trim() };
      this.customerStep = 'create';
    },

    // === مرحله‌ی ساخت ===
    // با حداقل اطلاعات (نام + موبایل) مشتری را می‌سازد؛ سرور کد اشتراک صادر می‌کند.
    async createMinimalCustomer() {
      if (!this.draftCustomer.name.trim() || !this.draftCustomer.phone.trim()) {
        this.flash('نام و موبایل الزامی است');
        return;
      }
      try {
        const d = await this.postJSON('/api/customers', {
          name: this.draftCustomer.name.trim(),
          phone: this.draftCustomer.phone.trim(),
        });
        this.issuedCustomer = d.customer;
        this.customerStep = 'created';
      } catch (e) {
        this.flash('خطا در ساخت مشتری: ' + e.message);
      }
    },

    // === ادامه به پرداخت ===
    // انتخاب مشتری از نتایج جستجو → ذخیره‌ی فاکتور ← پرداخت.
    async payWithCustomer(customer) {
      this.applyCustomer(customer, false);
      await this.saveActiveInvoiceNow();
      this.showCustomerDialog = false;
      this.checkout();
    },

    // پس از صدور کد، با همان مشتری تازه‌ساخته به پرداخت می‌رود.
    async payWithIssuedCustomer() {
      if (this.issuedCustomer) this.applyCustomer(this.issuedCustomer, false);
      await this.saveActiveInvoiceNow();
      this.showCustomerDialog = false;
      this.checkout();
    },

    // فرار: پرداخت بدون اطلاعات مشتری.
    async payWithoutCustomer() {
      const invoice = this.activeInvoice();
      invoice.phone = '';
      invoice.membership_code = '';
      invoice.customer_name = '';
      invoice.customer_id = null;
      await this.saveActiveInvoiceNow();
      this.showCustomerDialog = false;
      this.checkout();
    },

    // اتصال فیلدهای مشتری به فاکتور فعال (با ذخیره‌ی اختیاری).
    applyCustomer(customer, save = true) {
      const invoice = this.activeInvoice();
      invoice.phone = customer.phone || '';
      invoice.membership_code = customer.membership_code || '';
      invoice.customer_name = customer.name || '';
      invoice.customer_id = customer.id;
      this.customerHint = null;
      if (save) this.saveActiveInvoiceNow();
    },

    // جستجوی لحظه‌ای پنل حالت سریع (پیشنهاد «همین مشتری؟») — حفظ می‌شود.
    async lookupCustomer() {
      const invoice = this.activeInvoice();
      const query = (invoice.phone || '') + (invoice.membership_code || '');
      this.customerHint = null;
      if (query.trim() === '') { invoice.customer_id = null; return; }
      if (query.length < 3) return;
      try {
        const response = await fetch('/api/customers?q=' + encodeURIComponent(invoice.phone || invoice.membership_code));
        if (response.ok) {
          const data = await response.json();
          const matchedCustomer = (data.customers || [])[0] || null;
          if (matchedCustomer && matchedCustomer.id !== invoice.customer_id) this.customerHint = matchedCustomer;
        }
      } catch (err) {
        console.error('خطا در جستجوی مشتری:', err);
      }
    },
  };
};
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
// app/payment.js — نحوه پرداخت، checkout، رسید و پرداخت ترکیبی (split)

window.posPayment = function () {
  return {
    // --- انتخاب روش پرداخت روی فاکتور ---
    setPayment(type) {
      this.activeInvoice().payment_type = type;
      this.saveActiveInvoice();
    },

    // مقدار نقدی برای حالت split (پیش‌فرض: کل مبلغ نقدی)
    splitCash() { return this._splitCash; },

    initSplit() {
      // مقدار اولیه نقدی برای split = کل فاکتور
      this._splitCash = this.total();
      this._splitPos = 0;
    },

    // تغییر مبلغ نقدی؛ مبلغ کارت‌خوان خودکار محاسبه می‌شه
    setSplitCash(amount) {
      const total = this.total();
      let cash = Number(amount) || 0;
      if (cash < 0) cash = 0;
      if (cash > total) cash = total;
      this._splitCash = cash;
      this._splitPos = total - cash;
    },

    splitPos() { return this._splitPos; },

    async checkout() {
      const invoice = this.activeInvoice();
      if (this.cart().length === 0) return;
      // گارد شیفت: اگر کاربر لاگین‌شده (احراز هویت فعال) ولی شیفتِ بازی ندارد،
      // مودال بازکردن شیفت را نشان بده. بک‌اند هم shift_id را از کوکی می‌گیرد، ولی این
      // گارد یک‌خطی تجربه‌ی بهتری می‌دهد. وقتی احراز هویت فعال نباشد this.me نال است.
      if (this.me && !this.activeShift) {
        this.showShiftModal = true;
        return;
      }
      this.busy = true;
      try {
        const payload = { payment_type: invoice.payment_type };
        if (invoice.payment_type === 'split') {
          payload.cash_amount = this.splitCash();
          payload.pos_amount = this.splitPos();
        }
        const data = await this.postJSON(`/api/invoices/${invoice.id}/checkout`, payload);
        this.applyState(data.state, true);
        // نمایش رسید با جزئیات سفارش و پرداخت
        this.receiptData = data.order || null;
        this.showReceipt = !!this.receiptData;
        this.showCustomerDialog = false;
        this.flash('پرداخت ثبت شد');
        await this.newInvoice();
      } catch (error) {
        console.error('Checkout error:', error);
        this.flash('خطا در ثبت پرداخت: ' + error.message);
      } finally {
        this.busy = false;
      }
    },

    async updateOrderStatus(id, status) {
      try {
        await this.postJSON(`/api/orders/${id}/status`, { status });
        this.flash('وضعیت سفارش تغییر کرد');
      } catch (err) {
        console.error('خطا در آپدیت وضعیت:', err);
        this.flash('خطا در تغییر وضعیت');
      }
    },

    printReceipt() {
      window.print();
    },
  };
};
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
// app/utils.js — توابع کمکی: قالب‌بندی، برچسب‌ها، نوتیف و میانبرها

// محافظ احراز هویت: هرگاه یک درخواست fetch با 401 برگردد (session منقضی/نبوده)،
// کاربر را به صفحه‌ی ورود هدایت می‌کند. /api/login استثناست تا لوپ نشود.
(function () {
  const _fetch = window.fetch;
  window.fetch = function (input, init) {
    return _fetch.apply(this, arguments).then((r) => {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (r.status === 401 && !url.includes('/api/login')) {
        const next = encodeURIComponent(location.pathname + location.search);
        location.href = '/login.html?next=' + next;
      }
      return r;
    });
  };
})();

window.posUtils = function () {
  return {
    // --- محاسبات مالی ---
    invoiceTotal(invoice) {
      return (invoice.items || []).reduce((sum, item) => sum + item.price * item.qty, 0);
    },
    total() { return this.invoiceTotal(this.activeInvoice()); },

    // --- عنوان/متادیتای فاکتور ---
    invoiceTitle(invoice) {
      const base = invoice.source === 'table' ? 'سفارش کافه' : 'سفارش صندوق';
      const name = invoice.label || invoice.customer_name || invoice.phone || invoice.membership_code || base;
      return `${name}`.trim();
    },
    invoiceDate(invoice) {
      const value = invoice.updated_at || invoice.created_at;
      return value ? new Date(value).toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'short' }) : 'تازه';
    },
    invoiceMeta(invoice) {
      return `${this.customerLine(invoice)} • ${this.sourceLabel(invoice.source)} • ${this.invoiceDate(invoice)}`;
    },

    // --- مشخصات مشتری فعال (برای نوار اطلاعات سبد) ---
    customerSpec(invoice) {
      const inv = invoice || this.activeInvoice();
      if (!inv) return '';
      const parts = [];
      if (inv.customer_name) parts.push(inv.customer_name);
      if (inv.phone) parts.push(inv.phone);
      if (inv.membership_code) parts.push('کد ' + inv.membership_code);
      return parts.join(' • ');
    },

    // --- ساعت/تاریخ زنده‌ی هدر ---
    clockTime() {
      return (this.now || new Date()).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    },
    clockDate() {
      return (this.now || new Date()).toLocaleDateString('fa-IR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    },

    // --- خط مشتری/سفارش ---
    customerLine(invoice) {
      return invoice.customer_name || invoice.phone || invoice.membership_code || 'مشتری آزاد';
    },
    orderCustomerLine(order) {
      return order.customer_name || order.phone || order.membership_code || 'مشتری آزاد';
    },

    // --- برچسب‌ها ---
    // نکته: sourceLabel/paymentLabel/formatPrice به app/common.js منتقل شده‌اند (مشترک با admin).
    // statusLabel اینجا می‌ماند چون wording اختصاصی صندوق دارد (با admin متفاوت است).
    statusLabel(status) {
      const map = {
        pending: 'در انتظار',
        preparing: 'در حال آماده‌سازی',
        paid: 'پرداخت‌شده',
        delivered: 'تحویل شده',
        cancelled: 'لغو شده',
      };
      return map[status] || status;
    },

    // --- توابع نمایشی ---
    // formatPrice به app/common.js منتقل شد.

    // موجودبودن یک variant: اگر صریح تنظیم نشده (nil/null) از فلگ available کالا ارث می‌برد.
    // gating دکمه‌ی variant در POS/mob بر اساس این مقدار است (دستی، از admin).
    variantAvailable(product, v) {
      if (!v) return !!(product && product.available);
      return v.available == null ? !!(product && product.available) : !!v.available;
    },

    // --- نوتیفیکیشن ---
    flash(message) {
      this.toast = message;
      setTimeout(() => { if (this.toast === message) this.toast = ''; }, 3000);
    },

    // --- میانبرهای صفحه‌کلید ---
    handleKeydown(event) {
      if (event.key === 'Escape') {
        this.showHistory = false;
        this.showCart = false;
        this.showCustomerDialog = false;
        this.showReceipt = false;
        this.variantSheet = null;
      }
    },

    // --- درخواست POST ---
    async postJSON(url, payload) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'درخواست با خطا مواجه شد');
      return data;
    },
  };
};
// app/accounts.js — نقطه‌ی ورودِ صفحه‌ی حسابداری (accounts.html). فقط مدیر.
//
// برخلاف admin که چندماژولی است، حسابداری یک صفحه‌ی مستقل و یکپارچه است؛ پس یک ماژولِ
// واحد داریم که با Object.assign روی posCommon (formatPrice/localYMD) و adminBase
// (postJSON/delJSON/connectWS/connected/statusText و interceptor 401→login) ترکیب می‌شود.
// init از نو نوشته شده تا به‌جای loadStateِ بی‌ربطِ پنل مدیریت، داده‌های حسابداری را
// بارگذاری کند؛ connectWS برای نمایش وضعیتِ زنده می‌ماند.

window.accountsApp = function () {
  return Object.assign({}, window.posCommon(), window.adminBase(), {
    // tab پیش‌فرض این صفحه (نه dashboardِ adminBase).
    tab: 'journal',

    // --- داده‌های پایه (lookup) ---
    txnTypes: [],
    txnCategories: [],     // دسته‌ها وابسته به نوعِ انتخاب‌شده در فرم ردیف
    paymentMethods: [],

    // --- دفتر روزنامه (journal) ---
    ledger: [],
    ledgerTotal: 0,
    ledgerPage: 1,
    ledgerPageSize: 20,
    ledgerPages: 0,
    ledgerTotals: { in: 0, out: 0, net: 0, count: 0 },
    // فیلترها
    fFrom: '',
    fTo: '',
    fType: 0,
    fMethod: 0,
    fDirection: '',   // '' | 'IN' | 'OUT'
    fIncludeVoid: false,

    // --- فرم ردیف جدید ---
    showEntryModal: false,
    savingEntry: false,
    entryDraft: emptyEntryDraft(),

    // --- گزارش ---
    reportGroup: 'type',   // type | category | direction | method
    reportFrom: '',
    reportTo: '',
    reportGroups: [],
    reportTotals: { in: 0, out: 0, net: 0, count: 0 },

    // --- مدیریت انواع تراکنش ---
    showTypeModal: false,
    savingType: false,
    typeDraft: emptyTypeDraft(),

    // --- مدیریت دسته‌ها ---
    showCategoryModal: false,
    savingCategory: false,
    categoryDraft: emptyCategoryDraft(),

    // --- مدیریت روش‌های پرداخت ---
    showMethodModal: false,
    savingMethod: false,
    methodDraft: emptyMethodDraft(),

    // ================================================================
    // راه‌اندازی
    // ================================================================
    async init() {
      // interceptor 401→login هنگام بارگذاریِ admin/base.js فعال شده است.
      this.connectWS();
      // امروز پیش‌فرضِ فیلتر و تاریخِ ردیف.
      const today = this.localYMD(new Date());
      this.fFrom = today;
      this.fTo = today;
      this.entryDraft.occurred_at = today;
      await Promise.all([this.loadTxnTypes(), this.loadPaymentMethods()]);
      await this.loadLedger(true);
    },

    // ================================================================
    // داده‌های پایه
    // ================================================================
    async loadTxnTypes() {
      try {
        const r = await fetch('/api/txn-types');
        if (!r.ok) return;
        const d = await r.json();
        this.txnTypes = d.types || [];
      } catch (e) { this.statusText = 'خطا در بارگذاری انواع تراکنش: ' + e.message; }
    },

    async loadPaymentMethods() {
      try {
        const r = await fetch('/api/payment-methods');
        if (!r.ok) return;
        const d = await r.json();
        this.paymentMethods = d.methods || [];
      } catch (e) { this.statusText = 'خطا در بارگذاری روش‌های پرداخت: ' + e.message; }
    },

    // دسته‌ها بر اساس نوعِ انتخاب‌شده در فرم ردیف (type_id=0 یعنی جهانی).
    async loadTxnCategoriesFor(typeID) {
      try {
        const r = await fetch('/api/txn-categories?type_id=' + typeID);
        if (!r.ok) { this.txnCategories = []; return; }
        const d = await r.json();
        this.txnCategories = d.categories || [];
      } catch (e) { this.txnCategories = []; }
    },

    // ================================================================
    // دفتر روزنامه
    // ================================================================
    async loadLedger(resetPage) {
      if (resetPage) this.ledgerPage = 1;
      const p = new URLSearchParams({
        page: String(this.ledgerPage),
        size: String(this.ledgerPageSize),
      });
      if (this.fFrom) p.set('from', this.fFrom);
      if (this.fTo) p.set('to', this.fTo);
      if (this.fType) p.set('type_id', String(this.fType));
      if (this.fMethod) p.set('payment_method_id', String(this.fMethod));
      if (this.fDirection) p.set('direction', this.fDirection);
      if (this.fIncludeVoid) p.set('include_void', '1');
      try {
        const r = await fetch('/api/ledger?' + p.toString());
        if (!r.ok) { this.statusText = 'خطا در بارگذاری دفتر'; return; }
        const d = await r.json();
        this.ledger = d.entries || [];
        this.ledgerTotal = d.total || 0;
        this.ledgerPages = d.pages || 0;
        this.ledgerTotals = d.totals || { in: 0, out: 0, net: 0, count: 0 };
      } catch (e) { this.statusText = 'خطا در بارگذاری دفتر: ' + e.message; }
    },

    applyLedgerFilters() { this.loadLedger(true); },
    resetLedgerFilters() {
      const today = this.localYMD(new Date());
      this.fFrom = today; this.fTo = today;
      this.fType = 0; this.fMethod = 0; this.fDirection = ''; this.fIncludeVoid = false;
      this.loadLedger(true);
    },
    ledgerPrevPage() { if (this.ledgerPage > 1) { this.ledgerPage--; this.loadLedger(false); } },
    ledgerNextPage() { if (this.ledgerPage < this.ledgerPages) { this.ledgerPage++; this.loadLedger(false); } },

    // --- فرم ردیف جدید ---
    openNewEntry() {
      this.entryDraft = emptyEntryDraft();
      this.entryDraft.occurred_at = this.localYMD(new Date());
      this.txnCategories = [];
      this.showEntryModal = true;
    },
    closeEntry() { this.showEntryModal = false; },
    // هنگام تغییر نوع، دسته‌های آن نوع را بارگذاری کن و انتخابِ قبلی را پاک کن.
    async onEntryTypeChange() {
      this.entryDraft.category_id = 0;
      if (this.entryDraft.transaction_type_id) {
        await this.loadTxnCategoriesFor(this.entryDraft.transaction_type_id);
      } else {
        this.txnCategories = [];
      }
    },
    async saveEntry() {
      const d = this.entryDraft;
      if (!d.transaction_type_id) { this.statusText = 'نوع تراکنش الزامی است'; return; }
      if (!(Number(d.amount) > 0)) { this.statusText = 'مبلغ باید مثبت باشد'; return; }
      this.savingEntry = true;
      try {
        await this.postJSON('/api/ledger', {
          transaction_type_id: Number(d.transaction_type_id),
          category_id: Number(d.category_id) || 0,
          payment_method_id: Number(d.payment_method_id) || 0,
          amount: Number(d.amount),
          description: d.description,
          reference_no: d.reference_no,
          occurred_at: d.occurred_at || this.localYMD(new Date()),
        });
        this.showEntryModal = false;
        this.statusText = 'ردیف ثبت شد';
        await this.loadLedger(false);
        if (this.tab === 'report') this.loadReport();
      } catch (e) {
        this.statusText = 'خطا در ثبت ردیف: ' + e.message;
      } finally {
        this.savingEntry = false;
      }
    },

    async voidEntry(entry) {
      if (!confirm('ابطال ردیف #' + entry.id + '؟ این ردیف از مجموع‌ها حذف می‌شود ولی به‌صورت نرم باقی می‌ماند.')) return;
      try {
        await this.delJSON('/api/ledger/' + entry.id);
        this.statusText = 'ردیف #' + entry.id + ' ابطال شد';
        await this.loadLedger(false);
      } catch (e) { this.statusText = 'خطا در ابطال: ' + e.message; }
    },

    // ================================================================
    // گزارش
    // ================================================================
    async loadReport() {
      const p = new URLSearchParams({ group: this.reportGroup });
      if (this.reportFrom) p.set('from', this.reportFrom);
      if (this.reportTo) p.set('to', this.reportTo);
      try {
        const r = await fetch('/api/ledger/report?' + p.toString());
        if (!r.ok) { this.statusText = 'خطا در بارگذاری گزارش'; return; }
        const d = await r.json();
        this.reportGroups = d.groups || [];
        this.reportTotals = d.totals || { in: 0, out: 0, net: 0, count: 0 };
      } catch (e) { this.statusText = 'خطا در بارگذاری گزارش: ' + e.message; }
    },
    setReportGroup(g) { this.reportGroup = g; this.loadReport(); },
    applyReportFilters() { this.loadReport(); },
    // بزرگترین مجموع برای مقیاس‌بندیِ نوارهای افقی.
    reportMaxSum() {
      let m = 0;
      for (const g of this.reportGroups) { if (g.sum > m) m = g.sum; }
      return m || 1;
    },

    // ================================================================
    // مدیریت انواع تراکنش
    // ================================================================
    openNewType() { this.typeDraft = emptyTypeDraft(); this.showTypeModal = true; },
    closeType() { this.showTypeModal = false; },
    async saveType() {
      const t = this.typeDraft;
      if (!t.name || !t.name.trim()) { this.statusText = 'نام نوع الزامی است'; return; }
      this.savingType = true;
      try {
        const d = await this.postJSON('/api/txn-types', {
          name: t.name.trim(),
          direction: t.direction,
          kind: t.kind.trim(),
          active: true,
        });
        this.txnTypes = d.types || this.txnTypes;
        this.showTypeModal = false;
        this.statusText = 'نوع «' + t.name + '» ساخته شد';
      } catch (e) { this.statusText = 'خطا در ساخت نوع: ' + e.message; }
      finally { this.savingType = false; }
    },
    async deleteType(t) {
      if (!confirm('حذف نوع «' + t.name + '»؟ انواع سیستمی (built-in) قابل حذف نیستند.')) return;
      try {
        const d = await this.delJSON('/api/txn-types/' + t.id);
        this.txnTypes = d.types || this.txnTypes;
        this.statusText = 'نوع حذف شد';
      } catch (e) { this.statusText = 'خطا در حذف نوع: ' + e.message; }
    },

    // ================================================================
    // مدیریت دسته‌ها
    // ================================================================
    openNewCategory() { this.categoryDraft = emptyCategoryDraft(); this.showCategoryModal = true; },
    closeCategory() { this.showCategoryModal = false; },
    async saveCategory() {
      const c = this.categoryDraft;
      if (!c.name || !c.name.trim()) { this.statusText = 'نام دسته الزامی است'; return; }
      this.savingCategory = true;
      try {
        await this.postJSON('/api/txn-categories', {
          name: c.name.trim(),
          type_id: Number(c.type_id) || 0,
          active: true,
        });
        this.showCategoryModal = false;
        this.statusText = 'دسته ساخته شد';
        await this.loadTxnCategoriesFor(Number(this.entryDraft.transaction_type_id) || 0);
      } catch (e) { this.statusText = 'خطا در ساخت دسته: ' + e.message; }
      finally { this.savingCategory = false; }
    },

    // ================================================================
    // مدیریت روش‌های پرداخت
    // ================================================================
    openNewMethod() { this.methodDraft = emptyMethodDraft(); this.showMethodModal = true; },
    closeMethod() { this.showMethodModal = false; },
    async saveMethod() {
      const m = this.methodDraft;
      if (!m.name || !m.name.trim()) { this.statusText = 'نام روش الزامی است'; return; }
      this.savingMethod = true;
      try {
        const d = await this.postJSON('/api/payment-methods', {
          name: m.name.trim(),
          key: (m.key || '').trim() || m.name.trim(),
          active: true,
        });
        this.paymentMethods = d.methods || this.paymentMethods;
        this.showMethodModal = false;
        this.statusText = 'روش پرداخت ساخته شد';
      } catch (e) { this.statusText = 'خطا در ساخت روش: ' + e.message; }
      finally { this.savingMethod = false; }
    },
    async deleteMethod(m) {
      if (!confirm('حذف روش «' + m.name + '»؟ روش‌های سیستمی قابل حذف نیستند.')) return;
      try {
        const d = await this.delJSON('/api/payment-methods/' + m.id);
        this.paymentMethods = d.methods || this.paymentMethods;
        this.statusText = 'روش حذف شد';
      } catch (e) { this.statusText = 'خطا در حذف روش: ' + e.message; }
    },

    // ================================================================
    // نمایشی
    // ================================================================
    dirLabel(d) { return d === 'IN' ? 'ورودی' : 'خروجی'; },
    dirClass(d) { return d === 'IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'; },
    typeDirection(id) {
      const t = this.txnTypes.find((x) => Number(x.id) === Number(id));
      return t ? t.direction : '';
    },
    typeName(id) {
      const t = this.txnTypes.find((x) => Number(x.id) === Number(id));
      return t ? t.name : '';
    },
    methodName(id) {
      const m = this.paymentMethods.find((x) => Number(x.id) === Number(id));
      return m ? m.name : '';
    },
    // تاریخِ وقوعِ یک ردیف به‌صورت جلالی کوتاه.
    entryDate(e) {
      if (!e || !e.occurred_at) return '';
      try {
        return new Date(e.occurred_at).toLocaleString('fa-IR', {
          dateStyle: 'short', timeStyle: 'short', calendar: 'persian', numberingSystem: 'arabext',
        });
      } catch (err) { return ''; }
    },
    // عنوانِ نمایشیِ یک گروه در گزارش.
    reportGroupLabel(g) {
      // برای direction، key خود IN/OUT است؛ وگرنه key یک id است که به نام نگاشت می‌شود.
      if (this.reportGroup === 'direction') return this.dirLabel(g.key);
      if (this.reportGroup === 'type') return this.typeName(g.key) || g.label || '—';
      if (this.reportGroup === 'method') return this.methodName(g.key) || g.label || '—';
      return g.label || g.key || '—';
    },
    // درصدِ نوارِ افقیِ یک گروه نسبت به بزرگترین.
    reportBarPct(g) {
      const max = this.reportMaxSum();
      return Math.max(2, Math.round((Number(g.sum) / max) * 100));
    },
    netClass(n) { return Number(n) >= 0 ? 'text-emerald-600' : 'text-rose-600'; },
    roleBadge(role) { return role === 'manager' ? 'مدیر' : 'صندوق‌دار'; },

    // خروج: پاک‌کردن session cookie و بازگشت به صفحه‌ی ورود (آینه‌ی admin/settings.js).
    async logout() {
      try { await fetch('/api/logout', { method: 'POST' }); } catch (e) { /* بی‌اهمیت */ }
      location.href = '/login.html';
    },
  });
};

// ----- کارخانه‌های draft (خارج از متد تا هربار تازه ساخته شوند) -----
function emptyEntryDraft() {
  return { transaction_type_id: 0, category_id: 0, payment_method_id: 0, amount: '', description: '', reference_no: '', occurred_at: '' };
}
function emptyTypeDraft() { return { name: '', direction: 'OUT', kind: '' }; }
function emptyCategoryDraft() { return { name: '', type_id: 0 }; }
function emptyMethodDraft() { return { name: '', key: '' }; }
