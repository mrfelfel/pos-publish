// admin/admin.js — نقطه‌ی ورود پنل مدیریت.
// منطق در ماژول‌های مستقل web/static/admin/ است؛ اینجا در قالب یک ریشه‌ی Alpine ترکیب می‌شوند
// (الگوی مشابه pos.js).

function adminApp() {
  // posCommon اول می‌آید تا helper‌های مشترک (formatPrice/paymentLabel/localYMD/...) در دسترس
  // باشند؛ ماژول‌های admin می‌توانند wording اختصاصی خود را override کنند.
  return Object.assign(
    {},
    window.posCommon(),
    window.adminBase(),
    window.adminProducts(),
    window.adminCategories(),
    window.adminCustomers(),
    window.adminOrders(),
    window.adminUsers(),
    window.adminLogs(),
    window.adminSync(),
    window.adminSettings(),
  );
}
