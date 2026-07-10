// pos.js — نقطه ورود صندوق فروش
// همه منطق به ماژول‌های مستقل داخل web/static/app/ منتقل شده تا خوانایی و نگهداری
// بهتر بشه. اینجا فقط آن‌ها رو در قالب یک ریشه Alpine ترکیب می‌کنیم.

function posApp() {
  // ترتیب مهم است: posCommon اول می‌آید تا helper‌های مشترک (formatPrice/paymentLabel/...)
  // در دسترس باشند و ماژول‌های اختصاصی در صورت نیاز بتوانند override کنند.
  return Object.assign(
    {},
    window.posCommon(),
    window.posState(),
    window.posSync(),
    window.posInvoices(),
    window.posCart(),
    window.posProducts(),
    window.posCustomer(),
    window.posShift(),
    window.posPayment(),
    window.posHistory(),
    window.posUtils(),
    // مقدارهای داخلی برای پرداخت ترکیبی (split)
    { _splitCash: 0, _splitPos: 0 },
  );
}
