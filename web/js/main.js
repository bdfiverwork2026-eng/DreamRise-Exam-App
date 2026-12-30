/* Start-up and routing. */
(function () {
  'use strict';
  var DR = window.DR;
  DR.route = function () {
    var p = DR.path(), parts = p.split('/').filter(Boolean);
    DR.hideModal(); DR.guard = null;
    if (!parts.length) return DR.Student.home();
    if (parts[0] === 'admin') return DR.Admin.open(parts.slice(1));
    if (parts[0] === 'result') return DR.Student.portal();
    var slug = decodeURIComponent(parts[0]).toLowerCase();
    if (parts[1] === 'review') return DR.Exam.review(slug);
    if (parts[1] === 'merit') return DR.Student.merit(slug);
    return DR.Exam.open(slug);
  };
  DR.on(DR.$('aboutLink'), 'click', function (e) {
    e.preventDefault();
    DR.modal('<div class="about"><img src="/img/mark.png" alt=""><h2>DreamRise</h2><p class="tag">Your Path to Smart Admission</p>' +
      '<p>বিশ্ববিদ্যালয় ভর্তি-প্রস্তুতির অনলাইন পরীক্ষা: সময় ধরে MCQ, সাথে সাথে ফল, মেধাতালিকা আর ব্যাখ্যাসহ উত্তরপত্র।</p>' +
      '<a class="alink" target="_blank" rel="noopener" href="https://www.facebook.com/dreamriseadmission"><b>DreamRise ফেসবুক পেজ</b><span>নোটিশ ও আপডেট</span></a>' +
      '<a class="alink" target="_blank" rel="noopener" href="https://www.facebook.com/muhammadibrahimsiddiknasib"><b>Muhammad Ibrahim</b><span>ডেভেলপার · ফেসবুক প্রোফাইল</span></a></div>');
  });
  function boot() {
    if (!API.init()) {
      DR.fail('সেটআপ বাকি আছে', 'config.js ফাইলে Firebase-এর তথ্য বসানো হয়নি। সেটআপ গাইডের ধাপ দেখুন।');
      return;
    }
    var first = true;
    API.onAuth(function () { if (first) { first = false; DR.route(); } else DR.Student.showWho(); });
    if ('serviceWorker' in navigator && !window.Capacitor) navigator.serviceWorker.register('/sw.js').catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
