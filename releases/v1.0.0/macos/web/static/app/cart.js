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
