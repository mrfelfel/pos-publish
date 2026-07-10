// admin/sync.js — تب سینک: انتخاب ماژول سینک (zero/woo)، پیکربندی اعتبارنامه‌ی ووکامرس،
// و ارسال دستی ویرایش‌های محلی. ماژول zero پیش‌فرض است؛ ارسال آن mock است.
// ماژول woo کامل (دریافت + ارسال واقعی) است.

window.adminSync = function () {
  return {
    syncerActive: '',
    syncerAvailable: [],
    wooConfigured: false,
    localEditsCount: 0,
    wooDraft: { url: '', key: '', secret: '' },
    savingSyncer: false,
    pushingEdits: false,

    // بارگذاری وضعیت ماژول سینک از سرور.
    async loadSyncer() {
      try {
        const r = await fetch('/api/syncer');
        const d = await r.json();
        this.syncerActive = d.active || 'zero';
        this.syncerAvailable = d.available || ['zero', 'woo'];
        this.wooConfigured = !!d.woo_configured;
        this.wooDraft.url = d.woo_url || '';
        this.wooDraft.key = d.woo_key || '';
        // secret از سرور ماسک می‌آید → خالی بگذار (به‌معنای «بدون تغییر» در ذخیره).
        this.wooDraft.secret = '';
        this.localEditsCount = d.local_edits || 0;
      } catch (e) {
        this.statusText = 'خطا در بارگذاری تنظیمات سینک: ' + e.message;
      }
    },

    syncerBadge(name) {
      if (name === 'woo') return 'ووکامرس';
      return 'فیکا (zero)';
    },

    // فعال‌کردن ماژول انتخاب‌شده. woo بدون پیکرببری رد می‌شود.
    async selectSyncer(name) {
      this.savingSyncer = true;
      try {
        await this.postJSON('/api/syncer', { active: name });
        await this.loadSyncer();
        this.statusText = 'ماژول سینک روی «' + this.syncerBadge(name) + '» تنظیم شد';
      } catch (e) {
        this.statusText = 'خطا: ' + e.message;
        await this.loadSyncer(); // برگرداندن انتخاب واقعی
      } finally {
        this.savingSyncer = false;
      }
    },

    // ذخیره‌ی اعتبارنامه‌ی ووکامرس (secret خالی = بدون تغییر).
    async saveWooConfig() {
      if (!this.wooDraft.url.trim() || !this.wooDraft.key.trim()) {
        this.statusText = 'آدرس سایت و consumer key الزامی است';
        return;
      }
      this.savingSyncer = true;
      try {
        await this.postJSON('/api/syncer/woo/config', {
          url: this.wooDraft.url.trim(),
          key: this.wooDraft.key.trim(),
          secret: this.wooDraft.secret.trim(), // خالی → سرور secret قبلی را حفظ می‌کند
        });
        await this.loadSyncer();
        this.statusText = 'اعتبارنامه‌ی ووکامرس ذخیره شد';
      } catch (e) {
        this.statusText = 'خطا در ذخیره: ' + e.message;
      } finally {
        this.savingSyncer = false;
      }
    },

    // ارسال دستی ویرایش‌های محلی از طریق ماژول فعال.
    async pushEdits() {
      this.pushingEdits = true;
      try {
        const d = await this.postJSON('/api/local-edits/push', {});
        await this.loadSyncer();
        const parts = ['ارسال شد: ' + d.queued + ' کالا'];
        if (d.acked !== undefined) parts.push('تأییدشده (ack): ' + d.acked);
        if (d.remaining !== undefined) parts.push('باقیمانده در صف: ' + d.remaining);
        this.statusText = parts.join(' — ');
      } catch (e) {
        this.statusText = 'خطا در ارسال: ' + e.message;
      } finally {
        this.pushingEdits = false;
      }
    },
  };
};
