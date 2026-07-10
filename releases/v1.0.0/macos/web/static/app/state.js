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
