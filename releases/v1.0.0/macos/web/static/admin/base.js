// admin/base.js — state مشترک، راه‌اندازی، اتصال WS و توابع نمایشی مشترک پنل مدیریت.
// الگوی مشابه app/state.js + app/sync.js + app/utils.js صندوق.

// محافظ احراز هویت: هرگاه یک درخواست fetch با 401 برگردد، کاربر را به صفحه‌ی ورود
// هدایت می‌کند (session منقضی شده). /api/login استثناست.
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

window.adminBase = function () {
  return {
    // --- state مشترک ---
    tab: 'dashboard',
    products: [],
    categories: [],
    orders: [],
    invoices: [],
    customers: [],
    activeCategory: null,
    query: '',
    customerQuery: '',
    categoryQuery: '',
    syncing: false,
    connected: false,
    statusText: '',

    // --- راه‌اندازی ---
    async init() { await this.loadState(); this.connectWS(); },

    async loadState() {
      try {
        const r = await fetch('/api/state');
        const d = await r.json();
        this.applyState(d.state || {});
      } catch (e) {
        this.statusText = 'خطا در بارگذاری: ' + e.message;
      }
    },

    applyState(state) {
      this.products = state.products || [];
      this.categories = state.categories || [];
      this.orders = state.orders || [];
      this.invoices = state.invoices || [];
      this.customers = state.customers || [];
      this.statusText = state.last_sync
        ? 'آخرین سینک: ' + new Date(state.last_sync).toLocaleString('fa-IR')
        : 'هنوز سینک نشده';
    },

    // پاسخ هندلرها یا state کامل دارند (product/category) یا فقط نهاد (customer upsert).
    // در صورت نبود state، کل state را دوباره بارگذاری کن.
    applyResponse(d) {
      if (d && d.state) { this.applyState(d.state); return; }
      return this.loadState();
    },

    async syncAll() {
      this.syncing = true;
      this.statusText = 'در حال دریافت منو از API خارجی...';
      try {
        const r = await fetch('/api/sync', { method: 'POST' });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'sync failed');
        this.products = d.products || [];
        this.categories = d.categories || [];
        this.statusText = 'سینک کامل شد: ' + new Date(d.last_sync).toLocaleString('fa-IR');
      } catch (e) {
        this.statusText = 'خطا در سینک: ' + e.message;
      } finally {
        this.syncing = false;
      }
    },

    connectWS() {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${location.host}/ws`);
      ws.onopen = () => this.connected = true;
      ws.onclose = () => { this.connected = false; setTimeout(() => this.connectWS(), 1500); };
      ws.onmessage = e => {
        const ev = JSON.parse(e.data);
        if (ev.type === 'state') this.applyState(ev.data.state || {});
        if (ev.type === 'products_synced') {
          this.products = ev.data.products || [];
          this.categories = ev.data.categories || [];
        }
      };
    },

    // --- درخواست‌های کمکی ---
    async postJSON(url, payload) {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'درخواست با خطا مواجه شد');
      return d;
    },

    async delJSON(url) {
      const r = await fetch(url, { method: 'DELETE' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'درخواست با خطا مواجه شد');
      return d;
    },

    // --- توابع نمایشی مشترک ---
    invoiceTotal(invoice) {
      return (invoice.items || []).reduce((s, i) => s + i.price * i.qty, 0);
    },
    invoiceTitle(invoice) {
      return invoice.label || invoice.customer_name || invoice.phone || ('سفارش ' + invoice.id);
    },
    todaySales() {
      // از localYMD (app/common.js) استفاده می‌کند تا با فیلتر روزِ تب سفارش‌ها یکسان باشد.
      const today = this.localYMD(new Date());
      return this.orders
        .filter(o => this.localYMD(new Date(o.created_at)) === today && o.status !== 'cancelled')
        .reduce((s, o) => s + Number(o.total || 0), 0);
    },
    customerLine(item) {
      return item.customer_name || item.phone || item.membership_code || 'بدون مشتری';
    },
    // نکته: sourceLabel/paymentLabel/formatPrice به app/common.js منتقل شده‌اند (مشترک با POS).
    // statusLabel/customerLine اینجا می‌مانند چون wording اختصاصی admin دارند.
    statusLabel(status) {
      return ({ pending: 'در انتظار', preparing: 'آماده‌سازی', paid: 'پرداخت‌شده', delivered: 'تحویل', cancelled: 'لغو' })[status] || status;
    },
    customerTypeLabel(t) { return t === 'company' ? 'حقوقی' : 'حقیقی'; },
    lastVisit(customer) {
      return customer.last_visit_at ? 'آخرین مراجعه: ' + new Date(customer.last_visit_at).toLocaleString('fa-IR') : '';
    },
  };
};
