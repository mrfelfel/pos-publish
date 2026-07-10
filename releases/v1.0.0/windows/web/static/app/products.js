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
