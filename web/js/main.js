/* Start-up and routing. */
(function () {
  'use strict';
  var DR = window.DR;
  DR.route = function () {
    var p = DR.path(), parts = p.split('/').filter(Boolean);
    DR.closeModal();
    if (!parts.length) return DR.Student.home();
    if (parts[0] === 'admin') return DR.Admin.open();
    if (parts[0] === 'result') return DR.Student.portal();
    var slug = decodeURIComponent(parts[0]).toLowerCase();
    if (parts[1] === 'review') return DR.Exam.review(slug);
    if (parts[1] === 'merit') return DR.Student.merit(slug);
    return DR.Exam.open(slug);
  };
  DR.on(DR.$('aboutLink'), 'click', function (e) { e.preventDefault(); DR.modal('<h2>DreamRise</h2><p>Your Path to Smart Admission</p><p><a target="_blank" rel="noopener" href="https://www.facebook.com/dreamriseadmission">📘 DreamRise Facebook পেজ</a></p><p><a target="_blank" rel="noopener" href="https://www.facebook.com/muhammadibrahimsiddiknasib">👤 Developer: Muhammad Ibrahim</a></p>'); });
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
