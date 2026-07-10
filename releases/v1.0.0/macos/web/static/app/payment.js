// app/payment.js — نحوه پرداخت، checkout، رسید و پرداخت ترکیبی (split)

window.posPayment = function () {
  return {
    // --- انتخاب روش پرداخت روی فاکتور ---
    setPayment(type) {
      this.activeInvoice().payment_type = type;
      this.saveActiveInvoice();
    },

    // مقدار نقدی برای حالت split (پیش‌فرض: کل مبلغ نقدی)
    splitCash() { return this._splitCash; },

    initSplit() {
      // مقدار اولیه نقدی برای split = کل فاکتور
      this._splitCash = this.total();
      this._splitPos = 0;
    },

    // تغییر مبلغ نقدی؛ مبلغ کارت‌خوان خودکار محاسبه می‌شه
    setSplitCash(amount) {
      const total = this.total();
      let cash = Number(amount) || 0;
      if (cash < 0) cash = 0;
      if (cash > total) cash = total;
      this._splitCash = cash;
      this._splitPos = total - cash;
    },

    splitPos() { return this._splitPos; },

    async checkout() {
      const invoice = this.activeInvoice();
      if (this.cart().length === 0) return;
      // گارد شیفت: اگر کاربر لاگین‌شده (احراز هویت فعال) ولی شیفتِ بازی ندارد،
      // مودال بازکردن شیفت را نشان بده. بک‌اند هم shift_id را از کوکی می‌گیرد، ولی این
      // گارد یک‌خطی تجربه‌ی بهتری می‌دهد. وقتی احراز هویت فعال نباشد this.me نال است.
      if (this.me && !this.activeShift) {
        this.showShiftModal = true;
        return;
      }
      this.busy = true;
      try {
        const payload = { payment_type: invoice.payment_type };
        if (invoice.payment_type === 'split') {
          payload.cash_amount = this.splitCash();
          payload.pos_amount = this.splitPos();
        }
        const data = await this.postJSON(`/api/invoices/${invoice.id}/checkout`, payload);
        this.applyState(data.state, true);
        // نمایش رسید با جزئیات سفارش و پرداخت
        this.receiptData = data.order || null;
        this.showReceipt = !!this.receiptData;
        this.showCustomerDialog = false;
        this.flash('پرداخت ثبت شد');
        await this.newInvoice();
      } catch (error) {
        console.error('Checkout error:', error);
        this.flash('خطا در ثبت پرداخت: ' + error.message);
      } finally {
        this.busy = false;
      }
    },

    async updateOrderStatus(id, status) {
      try {
        await this.postJSON(`/api/orders/${id}/status`, { status });
        this.flash('وضعیت سفارش تغییر کرد');
      } catch (err) {
        console.error('خطا در آپدیت وضعیت:', err);
        this.flash('خطا در تغییر وضعیت');
      }
    },

    printReceipt() {
      window.print();
    },
  };
};
