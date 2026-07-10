// app/sync.js — بارگذاری، ادغام state و اتصال وب‌سوکت

window.posSync = function () {
  return {
    async loadState() {
      try {
        const response = await fetch('/api/state');
        if (!response.ok) throw new Error('Network response was not ok');
        const data = await response.json();
        this.applyState(data.state || {}, true);
        if (!this.invoices.length) await this.newInvoice();
      } catch (err) {
        console.error('خطا در بارگذاری اولیه:', err);
        this.flash('خطا در دریافت اطلاعات از سرور');
      }
    },

    async fetchStateSilently() {
      try {
        const response = await fetch('/api/state');
        if (response.ok) {
          const data = await response.json();
          this.mergeState(data.state || {});
        }
      } catch (err) {
        // نادیده گرفتن خطای شبکه در پس‌زمینه
      }
    },

    applyState(state, force = false) {
      this.products = state.products || this.products;
      this.categories = state.categories || this.categories;
      this.orders = state.orders || this.orders;
      this.customers = state.customers || this.customers;
      const incomingInvoices = (state.invoices || []).map((invoice) => ({
        ...invoice,
        items: invoice.items || [],
        payment_type: invoice.payment_type || 'card',
      }));
      // همیشه از مسیر نرم mergeInvoices می‌رویم (حتی در force) تا سبد فعال دست‌نخورده
      // بماند و پرشِ رندر نداشته باشیم. force فقط کنترل می‌کند که آیا فاکتورهای محلیِ
      // غایب از state حذف شوند (true) یا نگه‌داری شوند (false).
      this.mergeInvoices(incomingInvoices, { force });
      if (!this.activeCategory && this.categories.length) this.activeCategory = this.categories[0].id;
      if (!this.activeInvoiceId && this.invoices.length) this.activeInvoiceId = this.invoices[0].id;
    },

    mergeState(state) {
      if (state.products && JSON.stringify(state.products) !== JSON.stringify(this.products)) this.products = state.products;
      if (state.categories && JSON.stringify(state.categories) !== JSON.stringify(this.categories)) this.categories = state.categories;
      if (state.orders) this.orders = state.orders;
      if (state.customers) this.customers = state.customers;
      const incomingInvoices = (state.invoices || []).map((invoice) => ({
        ...invoice,
        items: invoice.items || [],
        payment_type: invoice.payment_type || 'card',
      }));
      this.mergeInvoices(incomingInvoices);
      if (!this.activeCategory && this.categories.length) this.activeCategory = this.categories[0].id;
    },

    // سینک زنده‌ی چند‌دستگاهی: وب‌سوکت کانال اصلی است (تأخیر ~صفر). اگر وب‌سوکت قطع
    // شد (شبکه‌ی کند/ناپایدار، فایروال، sleep مرورگر)، polling fallback روشن می‌شود تا
    // تغییرات همچنان با تأخیر propagate شوند. به محض وصل‌شدن دوباره‌ی وب‌سوکت، یک‌بار
    // state را reconcile می‌کنیم و polling را خاموش می‌کنیم. به این ترتیب فقط وب‌سوکت
    // نیست؛ روش‌های دیگری هم برای شبکه‌های مختلف وجود دارد.
    connectWS() {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      let socket;
      try {
        socket = new WebSocket(`${proto}://${location.host}/ws`);
      } catch (err) {
        this.onWSDown();
        return;
      }
      this.ws = socket;

      socket.onopen = () => {
        this.connected = true;
        this.stopFallbackPoll();
        // reconcile: state ممکن است در زمان قطعی تغییر کرده باشد.
        this.fetchStateSilently();
      };

      socket.onclose = () => {
        if (this.ws === socket) this.ws = null;
        this.onWSDown();
      };

      socket.onerror = () => {
        // خطا معمولاً به onclose می‌رسد؛ اینجا کاری نمی‌کنیم تا جلوی reconnect دوگانه نگیرد.
      };

      socket.onmessage = (event) => {
        try {
          const wsEvent = JSON.parse(event.data);
          if (wsEvent.type === 'state') this.mergeState(wsEvent.data.state || {});
          else if (wsEvent.type === 'products_synced') {
            this.products = wsEvent.data.products || [];
            this.categories = wsEvent.data.categories || [];
          }
        } catch (err) {
          console.error('خطا در پردازش دیتای وب‌سوکت:', err);
        }
      };
    },

    // وب‌سوکت قطع شده: polling fallback را روشن کن و بعد از تأخیر دوباره وصل شو.
    onWSDown() {
      this.connected = false;
      this.startFallbackPoll();
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = setTimeout(() => this.connectWS(), 2000);
    },

    // polling fallback: هر pollDelay ثانیه یک /api/state می‌گیرد و نرم merge می‌کند.
    // با هر تلاش ناموفق (وب‌سوکت هنوز وصل نیست) تأخیر را با backoff زیاد می‌کنیم تا
    // روی شبکه‌ی کند فشار نیاید (حداکثر ۸ث). وقتی وب‌سوکت وصل شد stopFallbackPoll آن را خاموش می‌کند.
    startFallbackPoll() {
      if (this.pollTimer) return;
      this.pollDelay = 1500;
      const tick = async () => {
        if (this.connected || !this.pollTimer) { this.pollTimer = null; return; }
        try {
          await this.fetchStateSilently();
        } catch (err) { /* نادیده‌گرفته: تلاش بعدی */ }
        if (this.connected) { this.pollTimer = null; return; }
        this.pollDelay = Math.min(Math.round(this.pollDelay * 1.5), 8000);
        this.pollTimer = setTimeout(tick, this.pollDelay);
      };
      this.pollTimer = setTimeout(tick, this.pollDelay);
    },

    stopFallbackPoll() {
      if (this.pollTimer) {
        clearTimeout(this.pollTimer);
        this.pollTimer = null;
      }
    },
  };
};
