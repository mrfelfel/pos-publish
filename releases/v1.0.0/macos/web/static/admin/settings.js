// admin/settings.js — تب تنظیمات: پیکربندی تونل معکوس (server/key/فعال‌بودن) و خروج.
// کلید تونل محلی است (نه یک راز راه‌دور) بنابراین نمایش داده می‌شود و قابل ویرایش است.

window.adminSettings = function () {
  return {
    tunnelAvailable: false,
    tunnelConnected: false,
    tunnelDraft: { server: '', key: '', enabled: false },
    savingTunnel: false,

    // --- پشتیبان‌گیری و بازیابی ---
    restoring: false,
    pendingFile: null,
    restoreMsg: '',
    restoreErr: false,

    // بارگذاری وضعیت تونل از سرور. به‌محض ورود به تب تنظیمات صدا زده می‌شود.
    async loadSettings() {
      try {
        const r = await fetch('/api/tunnel');
        const d = await r.json();
        this.tunnelAvailable = !!d.available;
        this.tunnelConnected = !!d.connected;
        this.tunnelDraft.server = d.server || '';
        this.tunnelDraft.key = d.key || '';
        this.tunnelDraft.enabled = !!d.enabled;
      } catch (e) {
        this.statusText = 'خطا در بارگذاری تنظیمات: ' + e.message;
      }
    },

    // ذخیره‌ی پیکربندی تونل و reconnect کلاینت. key خالی = بدون تغییر.
    async saveTunnel() {
      this.savingTunnel = true;
      try {
        const d = await this.postJSON('/api/tunnel', {
          enabled: this.tunnelDraft.enabled,
          server: this.tunnelDraft.server.trim(),
          key: this.tunnelDraft.key.trim(),
        });
        this.tunnelConnected = !!d.connected;
        this.statusText = this.tunnelDraft.enabled
          ? 'تونل فعال شد — ' + (this.tunnelConnected ? 'متصل' : 'در حال اتصال...')
          : 'تونل غیرفعال شد';
        // وضعیت اتصال را کمی بعد دوباره چک کن (reconnect زمان‌بر است).
        setTimeout(() => this.loadSettings(), 2000);
      } catch (e) {
        this.statusText = 'خطا در ذخیره: ' + e.message;
      } finally {
        this.savingTunnel = false;
      }
    },

    // انتخاب فایل پشتیبان برای بازگردانی.
    pickRestore(ev) {
      const f = ev.target.files && ev.target.files[0];
      this.pendingFile = f || null;
      this.restoreMsg = '';
      this.restoreErr = false;
    },

    // بازگردانی داده‌ها از فایل انتخاب‌شده. با تأیید کاربر و آپلود multipart به /api/restore.
    async doRestore() {
      if (!this.pendingFile) return;
      if (!confirm('همه‌ی داده‌های فعلی با محتوای فایل پشتیبان جایگزین شود؟ این عمل قابل بازگشت نیست.')) {
        return;
      }
      this.restoring = true;
      this.restoreMsg = '';
      this.restoreErr = false;
      try {
        const fd = new FormData();
        fd.append('file', this.pendingFile);
        const r = await fetch('/api/restore', { method: 'POST', body: fd });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'بازیابی ناموفق بود');
        this.restoreErr = false;
        this.restoreMsg = 'بازیابی با موفقیت انجام شد. داده‌ها به‌روزرسانی شدند.';
        this.pendingFile = null;
        if (this.$refs.restoreInput) this.$refs.restoreInput.value = '';
      } catch (e) {
        this.restoreErr = true;
        this.restoreMsg = 'خطا: ' + e.message;
      } finally {
        this.restoring = false;
      }
    },

    // خروج: پاک‌کردن session cookie و بازگشت به صفحه‌ی ورود.
    async logout() {
      try {
        await fetch('/api/logout', { method: 'POST' });
      } catch (e) {
        // بی‌اهمیت؛ به هر حال به ورود هدایت می‌شویم.
      }
      location.href = '/login.html';
    },
  };
};
