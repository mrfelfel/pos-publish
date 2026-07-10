// admin/users.js — مدیریت کاربران (مدیر/صندوق‌دار). فقط مدیر به این تب/API دسترسی دارد
// ( gating در سطح صفحه با Protect و در سطح API با managerOnly انجام می‌شود).

window.adminUsers = function () {
  return {
    // --- state ---
    users: [],
    showUserModal: false,
    userDraft: { username: '', password: '', role: 'cashier' },
    savingUser: false,

    // loadUsers لیست کاربران را از /api/users برمی‌دارد (managerOnly).
    async loadUsers() {
      try {
        const r = await fetch('/api/users');
        if (!r.ok) { this.statusText = 'خطا در بارگذاری کاربران'; return; }
        const d = await r.json();
        this.users = d.users || [];
      } catch (e) {
        this.statusText = 'خطا در بارگذاری کاربران: ' + e.message;
      }
    },

    openNewUser() {
      this.userDraft = { username: '', password: '', role: 'cashier' };
      this.showUserModal = true;
    },

    async saveUser() {
      const u = (this.userDraft.username || '').trim();
      const p = this.userDraft.password || '';
      if (!u || !p) { this.statusText = 'نام کاربری و رمز عبور الزامی است'; return; }
      this.savingUser = true;
      try {
        const d = await this.postJSON('/api/users', {
          username: u,
          password: p,
          role: this.userDraft.role === 'manager' ? 'manager' : 'cashier',
        });
        this.users = d.users || [];
        this.showUserModal = false;
        this.statusText = 'کاربر «' + u + '» ساخته شد';
      } catch (e) {
        this.statusText = 'خطا در ساخت کاربر: ' + e.message;
      } finally {
        this.savingUser = false;
      }
    },

    async deleteUser(user) {
      if (!confirm('حذف کاربر «' + user.username + '»؟')) return;
      try {
        const d = await this.delJSON('/api/users/' + user.id);
        this.users = d.users || [];
        this.statusText = 'کاربر «' + user.username + '» حذف شد';
      } catch (e) {
        this.statusText = 'خطا در حذف کاربر: ' + e.message;
      }
    },

    roleBadge(role) { return role === 'manager' ? 'مدیر' : 'صندوق‌دار'; },
  };
};
