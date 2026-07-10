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
