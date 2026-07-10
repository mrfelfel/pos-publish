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
