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
