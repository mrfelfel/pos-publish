// components/nav.js — ماژول نویگیشن دراور
// استفاده: fikaNav.init(containerEl, config)
//   config: { title, subtitle, connected, pages, tabs, activeTab, actionsHTML, onTabChange }
//   برای آپدیت ری‌اکتیو: fikaNav.update({ connected, activeTab })

window.fikaNav = {
  _el: null,
  _config: null,

  init(el, config) {
    this._el = el;
    this._config = config;
    this._render();
  },

  update(changes) {
    if (!this._config) return;
    // getter-only properties رو نمیشه مستقیم assign کرد
    for (const [k, v] of Object.entries(changes)) {
      const desc = Object.getOwnPropertyDescriptor(this._config, k);
      if (desc && desc.get && !desc.set) {
        // getter-only — skip (مقدار از getter خونده میشه)
      } else {
        this._config[k] = v;
      }
    }
    this._render();
  },

  _render() {
    const c = this._config;
    const el = this._el;
    const { title = '', pages = [], tabs = [], actionsHTML = '', onTabChange } = c;

    // ارزیابی getterها
    const connected = typeof c.connected === 'function' ? c.connected() : !!c.connected;
    const subtitle = typeof c.subtitle === 'function' ? c.subtitle() : (c.subtitle || '');
    const activeTab = typeof c.activeTab === 'function' ? c.activeTab() : (c.activeTab || '');

    const colorMap = {
      slate: { active: 'bg-slate-900 text-white', idle: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400' },
      blue: { active: 'bg-blue-600 text-white', idle: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500' },
      indigo: { active: 'bg-indigo-600 text-white', idle: 'bg-indigo-50 text-indigo-700', dot: 'bg-indigo-500' },
      emerald: { active: 'bg-emerald-600 text-white', idle: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
      teal: { active: 'bg-teal-600 text-white', idle: 'bg-teal-50 text-teal-700', dot: 'bg-teal-500' },
      violet: { active: 'bg-violet-600 text-white', idle: 'bg-violet-50 text-violet-700', dot: 'bg-violet-500' },
      rose: { active: 'bg-rose-600 text-white', idle: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
      amber: { active: 'bg-amber-600 text-white', idle: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
    };

    const pagesHTML = pages.map((p) => {
      const isCurrent = window.location.pathname === p.href;
      return `<a href="${p.href}" class="flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-colors ${isCurrent ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-100'}">
        <span class="material-symbols-outlined text-xl">${p.icon || 'link'}</span>
        <span>${p.label}</span>
      </a>`;
    }).join('');

    const tabsHTML = tabs.map((t) => {
      const c2 = colorMap[t.color] || colorMap.slate;
      const isActive = activeTab === t.id;
      return `<button data-nav-tab="${t.id}" class="flex items-center gap-3 w-full px-4 py-3 rounded-2xl text-sm font-bold transition-colors text-right ${isActive ? c2.active : c2.idle}">
        <span class="w-2 h-2 rounded-full ${c2.dot} shrink-0"></span>
        <span>${t.label}</span>
      </button>`;
    }).join('');

    el.innerHTML = `
      <header class="h-16 bg-white border-b border-slate-200 px-4 flex items-center gap-3">
        <button data-nav-hamburger class="shrink-0 w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors">
          <span class="material-symbols-outlined text-slate-700">menu</span>
        </button>
        <div class="min-w-0 flex items-center gap-2">
          <h1 class="font-black text-xl text-slate-800 truncate">${title}</h1>
          <span class="text-[11px] shrink-0 ${connected ? 'text-emerald-600' : 'text-rose-500'}">${subtitle}</span>
        </div>
        <div class="mr-auto flex items-center gap-2">
          ${actionsHTML}
        </div>
      </header>

      <div data-nav-overlay class="fixed inset-0 z-40 bg-black/40 opacity-0 pointer-events-none transition-opacity duration-200"></div>

      <nav data-nav-drawer class="fixed top-0 right-0 bottom-0 z-50 w-72 bg-white shadow-2xl translate-x-full transition-transform duration-200 overflow-y-auto">
        <div class="p-4 border-b border-slate-100">
          <div class="flex items-center justify-between mb-1">
            <span class="font-black text-lg text-slate-800">${title}</span>
            <button data-nav-close class="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center">
              <span class="material-symbols-outlined text-slate-500 text-xl">close</span>
            </button>
          </div>
          <p class="text-xs ${connected ? 'text-emerald-600' : 'text-rose-500'}">${subtitle}</p>
        </div>

        ${pages.length ? `
          <div class="p-3">
            <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-4 mb-2">صفحات</div>
            <div class="space-y-1">${pagesHTML}</div>
          </div>
        ` : ''}

        ${tabs.length ? `
          <div class="p-3 border-t border-slate-100">
            <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-4 mb-2">منو</div>
            <div class="space-y-1">${tabsHTML}</div>
          </div>
        ` : ''}
      </nav>
    `;

    // event bindings
    el.querySelector('[data-nav-hamburger]').addEventListener('click', () => {
      el.querySelector('[data-nav-drawer]').classList.remove('translate-x-full');
      el.querySelector('[data-nav-drawer]').classList.add('translate-x-0');
      el.querySelector('[data-nav-overlay]').classList.remove('opacity-0', 'pointer-events-none');
      el.querySelector('[data-nav-overlay]').classList.add('opacity-100');
    });

    const closeDrawer = () => {
      el.querySelector('[data-nav-drawer]').classList.remove('translate-x-0');
      el.querySelector('[data-nav-drawer]').classList.add('translate-x-full');
      el.querySelector('[data-nav-overlay]').classList.remove('opacity-100');
      el.querySelector('[data-nav-overlay]').classList.add('opacity-0', 'pointer-events-none');
    };

    el.querySelector('[data-nav-close]').addEventListener('click', closeDrawer);
    el.querySelector('[data-nav-overlay]').addEventListener('click', closeDrawer);

    el.querySelectorAll('[data-nav-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (onTabChange) onTabChange(btn.dataset.navTab);
        closeDrawer();
      });
    });
  }
};
