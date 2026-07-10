// admin/customers.js — تب مشتریان: CRUD با فیلدهای غنی (حقیقی/حقوقی، کدملی/شناسه، کد اقتصادی، آدرس).
// کد اشتراک به‌صورت متمرکز در سرور صادر می‌شود.

window.adminCustomers = function () {
  return {
    // editingCustomer: null=بسته، 'new'=جدید، {object}=ویرایش
    editingCustomer: null,
    customerDraft: {},
    savingCustomer: false,

    filteredCustomers() {
      const q = this.customerQuery.trim().toLowerCase();
      return this.customers.filter(c =>
        !q ||
        String(c.phone || '').includes(q) ||
        String(c.membership_code || '').includes(q) ||
        String(c.name || '').toLowerCase().includes(q)
      );
    },

    openNewCustomer() {
      this.editingCustomer = 'new';
      this.customerDraft = {
        type: 'individual', name: '', phone: '', national_id: '',
        economic_code: '', address: '', notes: '', membership_code: '',
      };
    },
    openEditCustomer(customer) {
      this.editingCustomer = customer;
      this.customerDraft = {
        type: customer.type || 'individual',
        name: customer.name || '',
        phone: customer.phone || '',
        national_id: customer.national_id || '',
        economic_code: customer.economic_code || '',
        address: customer.address || '',
        notes: customer.notes || '',
        membership_code: customer.membership_code || '',
      };
    },
    closeCustomer() { this.editingCustomer = null; },
    isCompany() { return this.customerDraft.type === 'company'; },
    setCustomerType(t) { this.customerDraft.type = t; },

    async saveCustomer() {
      // برای مشتری جدید، موبایل (یا کد اشتراک دستی) کلید یکتاست و الزامی است.
      const isNew = this.editingCustomer === 'new';
      if (isNew && !this.customerDraft.phone.trim() && !this.customerDraft.membership_code.trim()) {
        this.statusText = 'موبایل (یا کد اشتراک) برای مشتری جدید الزامی است';
        return;
      }
      this.savingCustomer = true;
      try {
        const d = this.customerDraft;
        const payload = {
          name: d.name.trim(),
          phone: d.phone.trim(),
          type: d.type,
          national_id: d.national_id.trim(),
          // کد اقتصادی فقط برای حقوقی معنا دارد.
          economic_code: this.isCompany() ? d.economic_code.trim() : '',
          address: d.address.trim(),
          notes: d.notes.trim(),
        };
        if (isNew) {
          // ساخت: سرور کد اشتراک صادر می‌کند (مگر اینکه کاربر دستی وارد کرده باشد).
          if (d.membership_code.trim()) payload.membership_code = d.membership_code.trim();
          const res = await this.postJSON('/api/customers', payload);
          await this.applyResponse(res);
          const code = res.customer && res.customer.membership_code;
          this.statusText = 'مشتری ساخته شد' + (code ? ' — کد اشتراک: ' + code : '');
        } else {
          payload.id = this.editingCustomer.id;
          const res = await this.postJSON('/api/customers/' + this.editingCustomer.id, payload);
          await this.applyResponse(res);
          this.statusText = 'مشتری به‌روز شد';
        }
        this.editingCustomer = null;
      } catch (e) {
        this.statusText = 'خطا در ذخیره مشتری: ' + e.message;
      } finally {
        this.savingCustomer = false;
      }
    },

    async deleteCustomer(customer) {
      if (!confirm('حذف مشتری «' + (customer.name || customer.phone || customer.id) + '»؟')) return;
      try {
        const d = await this.delJSON('/api/customers/' + customer.id);
        await this.applyResponse(d);
        this.statusText = 'مشتری حذف شد';
      } catch (e) {
        this.statusText = 'خطا در حذف مشتری: ' + e.message;
      }
    },
  };
};
