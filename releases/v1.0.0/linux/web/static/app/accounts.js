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
