// admin/categories.js — تب دسته‌بندی‌ها: CRUD محلی (دسته‌های محلی + override روی دسته‌های API).

window.adminCategories = function () {
  return {
    // editingCategory: null=بسته، {}=دسته‌ی جدید، {id,...}=ویرایش/override
    editingCategory: null,
    categoryDraft: { name: '', icon: '' },
    savingCategory: false,

    filteredCategories() {
      const q = this.categoryQuery.trim().toLowerCase();
      return this.categories.filter(c => !q || String(c.name).toLowerCase().includes(q));
    },

    openNewCategory() {
      this.editingCategory = {};
      this.categoryDraft = { name: '', icon: '' };
    },
    openEditCategory(category) {
      this.editingCategory = category;
      this.categoryDraft = { name: category.name || '', icon: category.icon || '' };
    },
    closeCategory() { this.editingCategory = null; },

    async saveCategory() {
      if (!this.categoryDraft.name.trim()) { this.statusText = 'نام دسته الزامی است'; return; }
      this.savingCategory = true;
      try {
        const payload = { name: this.categoryDraft.name.trim(), icon: this.categoryDraft.icon.trim() };
        const id = this.editingCategory && this.editingCategory.id;
        const url = id ? '/api/categories/' + id : '/api/categories';
        const d = await this.postJSON(url, payload);
        await this.applyResponse(d);
        this.editingCategory = null;
        this.statusText = id ? 'دسته به‌روز شد' : 'دسته ساخته شد';
      } catch (e) {
        this.statusText = 'خطا در ذخیره دسته: ' + e.message;
      } finally {
        this.savingCategory = false;
      }
    },

    async deleteCategory(category) {
      if (!confirm('حذف دسته «' + (category.name || '') + '»؟')) return;
      try {
        const d = await this.delJSON('/api/categories/' + category.id);
        await this.applyResponse(d);
        this.statusText = 'دسته حذف شد';
      } catch (e) {
        this.statusText = 'خطا در حذف دسته: ' + e.message;
      }
    },
  };
};
