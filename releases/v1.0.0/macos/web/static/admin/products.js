// admin/products.js — تب کالاها: افزودن/ویرایش کالا (با variants/addons/موجودی/تعداد) و حذف.

window.adminProducts = function () {
  return {
    // واحدهای قابل انتخاب برای کالا. مقدار خالی/«عدد» یعنی رفتار پیش‌فرض (شمارش‌پذیر).
    units: ['عدد', 'گرم', 'کیلوگرم', 'لیتر', 'میلی‌لیتر', 'بسته', 'جعبه', 'شیشه', 'کارتن', 'متر', 'سانتی‌متر'],
    // --- افزودن کالا ---
    showNewProduct: false,
    draft: { name: '', price: 0, category: 0, available: true, stock: 0, unit: 'عدد', variants: [], addons: [] },
    // --- ویرایش کالا ---
    editingProduct: null,
    edit: { name: '', price: 0, category: 0, available: true, stock: 0, unit: 'عدد', variants: [], addons: [] },
    saving: false,

    filteredProducts() {
      const q = this.query.trim().toLowerCase();
      return this.products.filter(p =>
        (this.activeCategory === null || p.category === this.activeCategory) &&
        (!q || String(p.name).toLowerCase().includes(q))
      );
    },

    // یک ردیف variant خالی می‌سازد. هر variant مثل یک کالای مستقل موجودی/موجودبودن/واحد/SKU دارد.
    // stock=0 یعنی نامحدود/ردیابی‌نشده؛ available=true یعنی صریح موجود (nil در سرور از کالا ارث می‌برد).
    blankVariant() { return { id: 0, label: '', price: 0, stock: 0, available: true, unit: 'عدد', sku: '' }; },
    blankAddon() { return { id: 0, label: '', price: 0 }; },

    // === افزودن کالا ===
    openNewProduct() {
      const fallbackCat = (this.categories[0] && this.categories[0].id) || 0;
      this.draft = {
        name: '',
        price: 0,
        category: this.activeCategory !== null ? this.activeCategory : fallbackCat,
        available: true,
        stock: 0,
        unit: 'عدد',
        variants: [this.blankVariant()],
        addons: [],
      };
      this.showNewProduct = true;
    },
    addDraftVariant() { this.draft.variants.push(this.blankVariant()); },
    removeDraftVariant(idx) { this.draft.variants.splice(idx, 1); },
    addDraftAddon() { this.draft.addons.push(this.blankAddon()); },
    removeDraftAddon(idx) { this.draft.addons.splice(idx, 1); },

    async saveNewProduct() {
      if (!this.draft.name.trim()) { this.statusText = 'نام کالا الزامی است'; return; }
      this.saving = true;
      try {
        // فقط variant/addonهای دارای برچسب را بفرست؛ id را خالی بگذار تا سرور id منفی اختصاص دهد.
        const payload = {
          name: this.draft.name.trim(),
          price: Number(this.draft.price) || 0,
          category: Number(this.draft.category) || 0,
          available: !!this.draft.available,
          stock: Number(this.draft.stock) || 0,
          unit: this.draft.unit || 'عدد',
          variants: (this.draft.variants || [])
            .filter(v => String(v.label).trim())
            .map(v => ({
              id: v.id || 0,
              label: String(v.label).trim(),
              price: Number(v.price) || 0,
              stock: Number(v.stock) || 0,
              available: !!v.available,
              unit: v.unit || 'عدد',
              sku: String(v.sku || '').trim(),
            })),
          addons: (this.draft.addons || [])
            .filter(a => String(a.label).trim())
            .map(a => ({ id: a.id || 0, label: String(a.label).trim(), price: Number(a.price) || 0 })),
        };
        const d = await this.postJSON('/api/products', payload);
        await this.applyResponse(d);
        this.showNewProduct = false;
        this.statusText = 'کالای «' + payload.name + '» افزوده شد (ویرایش محلی)';
      } catch (e) {
        this.statusText = 'خطا در افزودن کالا: ' + e.message;
      } finally {
        this.saving = false;
      }
    },

    // === ویرایش کالا ===
    // editProduct یک کپی قابل‌ویرایش از کالا می‌سازد: نام/قیمت/دسته/موجودی/تعداد و کل variants/addons
    // (با افزودن/حذف/تغییر برچسب، مثل مودال افزودن). ردیف‌های idدار حفظ می‌شوند تا سرور آپدیت کند؛
    // ردیف‌های بدون id (جدید) id منفی محلی می‌گیرند.
    editProduct(product) {
      this.editingProduct = product;
      this.edit = {
        name: product.name,
        price: Number(product.price) || 0,
        category: Number(product.category) || 0,
        available: !!product.available,
        stock: Number(product.stock) || 0,
        unit: product.unit || 'عدد',
        variants: (product.variants || []).map(v => ({
          id: v.id || 0,
          label: v.label,
          price: Number(v.price) || 0,
          stock: Number(v.stock) || 0,
          available: v.available == null ? !!product.available : !!v.available,
          unit: v.unit || product.unit || 'عدد',
          sku: v.sku || '',
        })),
        addons: (product.addons || []).map(a => ({ id: a.id || 0, label: a.label, price: Number(a.price) || 0 })),
      };
    },
    addEditVariant() { this.edit.variants.push(this.blankVariant()); },
    removeEditVariant(idx) { this.edit.variants.splice(idx, 1); },
    addEditAddon() { this.edit.addons.push(this.blankAddon()); },
    removeEditAddon(idx) { this.edit.addons.splice(idx, 1); },

    async saveProductEdit() {
      if (!this.editingProduct) return;
      this.saving = true;
      try {
        const payload = {
          id: this.editingProduct.id,
          name: this.edit.name.trim(),
          price: Number(this.edit.price) || 0,
          category: Number(this.edit.category) || 0,
          available: !!this.edit.available,
          stock: Number(this.edit.stock) || 0,
          unit: this.edit.unit || 'عدد',
          variants: (this.edit.variants || [])
            .filter(v => String(v.label).trim())
            .map(v => ({
              id: v.id || 0,
              label: String(v.label).trim(),
              price: Number(v.price) || 0,
              stock: Number(v.stock) || 0,
              available: !!v.available,
              unit: v.unit || 'عدد',
              sku: String(v.sku || '').trim(),
            })),
          addons: (this.edit.addons || [])
            .filter(a => String(a.label).trim())
            .map(a => ({ id: a.id || 0, label: String(a.label).trim(), price: Number(a.price) || 0 })),
        };
        const d = await this.postJSON('/api/products/' + this.editingProduct.id, payload);
        await this.applyResponse(d);
        this.editingProduct = null;
        this.statusText = 'ویرایش کالای ' + payload.id + ' ذخیره شد (ویرایش محلی)';
      } catch (e) {
        this.statusText = 'خطا در ذخیره: ' + e.message;
      } finally {
        this.saving = false;
      }
    },

    async deleteProduct(product) {
      if (!confirm('حذف کالای «' + (product.name || ('#' + product.id)) + '»؟ این عمل قابل بازگشت نیست.')) return;
      this.saving = true;
      try {
        const d = await this.delJSON('/api/products/' + product.id);
        await this.applyResponse(d);
        this.editingProduct = null;
        this.statusText = 'کالای «' + (product.name || ('#' + product.id)) + '» حذف شد';
      } catch (e) {
        this.statusText = 'خطا در حذف کالا: ' + e.message;
      } finally {
        this.saving = false;
      }
    },
  };
};
