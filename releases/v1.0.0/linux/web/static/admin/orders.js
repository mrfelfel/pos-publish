// admin/orders.js — تب «سفارش‌ها» در پنل مدیریت: فیلتر بر اساس روز + صفحه‌بندی + جزئیات.
// الگوی مشابه app/history.js صندوق؛ از همان helper‌های مشترک در app/common.js استفاده می‌کند
// (filterOrdersByDay/paginate/localYMD/shiftDay) تا منطقِ فیلتر/صفحه‌بندی فقط یک جا باشد.

window.adminOrders = function () {
  return {
    // --- state ---
    ordersDate: null,        // YYYY-MM-DD؛ null → امروز
    ordersPage: 1,
    ordersPageSize: 20,
    showOrderDetail: false,
    orderDetail: null,

    ordersYMD() {
      return this.ordersDate || this.localYMD(new Date());
    },

    ordersDayLabel() {
      const ymd = this.ordersYMD();
      const d = new Date(ymd + 'T00:00:00');
      if (isNaN(d.getTime())) return '';
      const today = this.localYMD(new Date());
      const base = d.toLocaleDateString('fa-IR', {
        weekday: 'long', day: 'numeric', month: 'long',
        calendar: 'persian', numberingSystem: 'arabext',
      });
      return ymd === today ? `امروز — ${base}` : base;
    },

    // لیستِ فیلترشده‌ی روزِ فعال (مرتب نزولی)، سپس صفحه‌بندی با clamp صفحه.
    ordersFiltered() {
      const all = this.filterOrdersByDay(this.orders, this.ordersYMD())
        .slice()
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      const pages = Math.max(1, Math.ceil(all.length / this.ordersPageSize));
      if (this.ordersPage > pages) this.ordersPage = pages;
      return this.paginate(all, this.ordersPage, this.ordersPageSize);
    },

    ordersDayCount() {
      return this.filterOrdersByDay(this.orders, this.ordersYMD()).length;
    },
    ordersDayTotal() {
      return this.filterOrdersByDay(this.orders, this.ordersYMD())
        .reduce((sum, o) => sum + Number(o.total || 0), 0);
    },
    ordersPageCount() {
      return Math.max(1, Math.ceil(this.ordersDayCount() / this.ordersPageSize));
    },

    ordersPrevPage() { if (this.ordersPage > 1) this.ordersPage--; },
    ordersNextPage() { if (this.ordersPage < this.ordersPageCount()) this.ordersPage++; },

    ordersPrevDay() { this.ordersDate = this.shiftDay(this.ordersYMD(), -1); this.ordersPage = 1; },
    ordersNextDay() { this.ordersDate = this.shiftDay(this.ordersYMD(), +1); this.ordersPage = 1; },
    setOrdersDate(ymd) { if (!ymd) return; this.ordersDate = ymd; this.ordersPage = 1; },
    ordersGoToday() { this.ordersDate = this.localYMD(new Date()); this.ordersPage = 1; },

    openOrderDetail(order) { this.orderDetail = order; this.showOrderDetail = true; },
    closeOrderDetail() { this.showOrderDetail = false; },
  };
};
