/* Box-style editor for the exam settings step. It writes into the old (now hidden) textareas, so saving and validation stay the same. */
(function () {
  function $(i) { return document.getElementById(i); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  function clean(v) { return String(v || '').replace(/[|\r\n]/g, ' ').trim(); }
  function field(label, value, type, ph) {
    var w = el('div'), i = el('input', 'inp'); w.appendChild(el('label', 'f', label));
    i.type = type || 'text'; i.value = value || ''; i.placeholder = ph || ''; if (type === 'number') i.min = 0;
    i.setAttribute('aria-label', label); w.appendChild(i); return { box: w, i: i };
  }
  function btn(text) { var b = el('button', 'btn ghost sm'); b.type = 'button'; b.textContent = text; return b; }
  function lines(ta) { return ta.value.split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (l) { return l.split('|').map(function (z) { return z.trim(); }); }); }
  function hideOld(ta) { var p = ta.previousElementSibling; if (p && p.tagName === 'LABEL') p.classList.add('hide'); ta.classList.add('hide'); var n = ta.nextElementSibling; if (n && n.classList.contains('hint')) n.classList.add('hide'); }

  // generic list: title, add button, one card per row
  function list(ta, title, addText, make, after) {
    var wrap = el('div'), box = el('div'), rows = [], add = btn(addText), note = el('div', 'hint');
    wrap.appendChild(el('h3', '', title)); wrap.appendChild(box); wrap.appendChild(add); wrap.appendChild(note);
    ta.parentNode.insertBefore(wrap, ta);
    function sync() { ta.value = after(rows, note); }
    function push(data) {
      var card = el('div', 'srow'), r = make(card, data || []), del = btn('✕ বাদ দিন');
      del.onclick = function () { box.removeChild(card); rows.splice(rows.indexOf(r), 1); sync(); };
      card.appendChild(del); box.appendChild(card); rows.push(r);
    }
    add.onclick = function () { push(); sync(); };
    wrap.addEventListener('input', sync); wrap.addEventListener('change', sync);
    return { wrap: wrap, push: push, sync: sync };
  }

  DR.settingsRows = function (total) {
    var subs = $('eSubs'), parts = $('eParts'), extras = $('eExtras'), col = $('eCol1');

    var oldSubs = lines(subs), base = colNum(col.value || 'A');
    function colNum(s) { return String(s).toUpperCase().split('').reduce(function (n, c) { return n * 26 + c.charCodeAt(0) - 64; }, 0); }
    function qn(v) { v = DR.en(v).trim(); return /^\d+$/.test(v) ? Number(v) : colNum(v) - base + 1; }
    hideOld(subs); col.classList.add('hide');
    var S = list(subs, 'সাবজেক্ট (ঐচ্ছিক)', '+ সাবজেক্ট যোগ করুন', function (card, p) {
      var g = el('div', 'row3'), ab = String(p[1] || '').split(/[-–]/);
      var n = field('সাবজেক্টের নাম', p[0], 'text', 'বাংলা'), c = field('প্রশ্ন কয়টি', ab.length === 2 ? qn(ab[1]) - qn(ab[0]) + 1 : '', 'number'), m = field('পাস নম্বর', p[2], 'number');
      [n, c, m].forEach(function (f) { g.appendChild(f.box); }); card.appendChild(g);
      return { n: n.i, c: c.i, m: m.i };
    }, function (rows, note) {
      var at = 1, out = rows.filter(function (r) { return r.n.value.trim() || r.c.value || r.m.value; }).map(function (r) {
        var k = Math.floor(Number(r.c.value) || 0), a = at; at += k;
        return clean(r.n.value) + ' | ' + (k > 0 ? a + '-' + (at - 1) : '') + (r.m.value ? ' | ' + r.m.value : '');
      });
      note.textContent = rows.length ? 'মোট প্রশ্ন ' + DR.bn(total) + 'টি, সাবজেক্টে ভাগ হয়েছে ' + DR.bn(at - 1) + 'টি। প্রশ্ন যে ক্রমে আছে, সাবজেক্টও সেই ক্রমে দিন।' : 'সাবজেক্ট ভাগ না থাকলে খালি রাখুন।';
      return out.join('\n');
    });
    oldSubs.forEach(S.push); if (oldSubs.length) S.sync();

    var oldParts = lines(parts); hideOld(parts);
    var P = list(parts, 'MCQ-এর বাইরের নম্বর', '+ আরেকটি নম্বর', function (card, p) {
      var g = el('div', 'row3'), n = field('কিসের নম্বর', p[0], 'text', 'লিখিত'), f = field('পূর্ণমান (বোনাস হলে ফাঁকা)', p[1] === '0' ? '' : p[1], 'number'), m = field('পাস নম্বর', p[2], 'number');
      [n, f, m].forEach(function (x) { g.appendChild(x.box); }); card.appendChild(g);
      return { n: n.i, f: f.i, m: m.i };
    }, function (rows, note) {
      note.textContent = 'প্রত্যেক ছাত্রের প্রাপ্ত নম্বর পরীক্ষার পর "✍️ লিখিত নম্বর" থেকে বসাবেন।';
      if (!yes.checked) return '';
      return rows.map(function (r) { return (clean(r.n.value) || 'অতিরিক্ত নম্বর') + ' | ' + (r.f.value || 0) + (r.m.value ? ' | ' + r.m.value : ''); }).join('\n');
    });
    var yl = el('label', 'cbx', '<input type="checkbox"> হ্যাঁ, অতিরিক্ত নম্বর যোগ হবে'), yes = yl.firstChild;
    P.wrap.insertBefore(yl, P.wrap.children[1]);
    oldParts.forEach(P.push); yes.checked = !!oldParts.length;
    function showP() { [].forEach.call(P.wrap.children, function (c, i) { if (i > 1) c.classList.toggle('hide', !yes.checked); }); }
    yes.onchange = function () { if (yes.checked && !P.wrap.querySelector('.srow')) P.push(); showP(); P.sync(); }; showP();

    var oldX = lines(extras); hideOld(extras);
    var TYPES = { yn: 'হ্যাঁ / না', text: 'ছোট উত্তর (এক লাইন)', para: 'লিখিত উত্তর (কয়েক লাইন)', mc: 'একটা বাছাই', check: 'একাধিক বাছাই', scale: '১ থেকে ৫ রেটিং' };
    var X = list(extras, 'বাড়তি প্রশ্ন (MCQ-এর পরে, ঐচ্ছিক)', '+ প্রশ্ন যোগ করুন', function (card, p) {
      var opts = String(p[3] || '').split(/[,،]/).map(function (o) { return o.trim(); }).filter(Boolean);
      var q = field('প্রশ্ন', p[0]), s = el('select', 'inp'), ob = el('div'), inner = el('div'), more = btn('+ অপশন'), ins = [];
      Object.keys(TYPES).forEach(function (k) { var o = el('option'); o.value = k; o.textContent = TYPES[k]; s.appendChild(o); });
      s.value = p[1] === 'mc' && opts.join() === 'হ্যাঁ,না' ? 'yn' : TYPES[p[1]] ? p[1] : 'yn';
      function opt(v) { var f = field('অপশন ' + DR.bn(ins.length + 1), v); ins.push(f.i); inner.appendChild(f.box); }
      (opts.length ? opts : ['', '']).forEach(opt); more.onclick = function () { opt(''); };
      ob.appendChild(inner); ob.appendChild(more);
      var req = el('label', 'cbx', '<input type="checkbox"> উত্তর দেওয়া বাধ্যতামূলক'); req.firstChild.checked = p[2] === 'হ্যাঁ';
      function show() { ob.classList.toggle('hide', s.value !== 'mc' && s.value !== 'check'); } s.onchange = show; show();
      [q.box, el('label', 'f', 'উত্তরের ধরন'), s, ob, req].forEach(function (z) { card.appendChild(z); });
      return { q: q.i, s: s, ins: ins, req: req.firstChild };
    }, function (rows) {
      return rows.map(function (r) {
        var t = clean(r.q.value); if (!t) return '';
        var type = r.s.value === 'yn' ? 'mc' : r.s.value;
        var o = r.s.value === 'yn' ? ['হ্যাঁ', 'না'] : type === 'mc' || type === 'check' ? r.ins.map(function (i) { return clean(i.value).replace(/[,،]/g, ' '); }).filter(Boolean) : [];
        return t + ' | ' + type + ' | ' + (r.req.checked ? 'হ্যাঁ' : 'না') + ' | ' + o.join(', ');
      }).filter(Boolean).join('\n');
    });
    oldX.forEach(X.push);

    // make a blocked "next" obvious
    var next = $('edNext2');
    next.addEventListener('click', function () { var e = $('eErr'); if (e && e.textContent) { DR.toast('⚠️ ' + e.textContent, 6000); e.scrollIntoView({ block: 'center' }); } });
  };
})();
