/* Answer book: template copied unchanged from the old system (code.gs v94.1). */
(function(){var DR=window.DR;
function _akEscapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function _akBnDigits(str) {
  const bn = '০১২৩৪৫৬৭৮৯';
  return String(str == null ? '' : str).replace(/[0-9]/g, function (d) { return bn.charAt(Number(d)); });
}
function _akDriveId(u) {
  const m = String(u || '').match(/(?:\/file\/d\/|\/d\/|[?&]id=)([-\w]{20,})/);
  return m ? m[1] : '';
}
function _akImageSrc(u, w) {
  u = String(u || '').trim();
  if (!/^https?:\/\//i.test(u)) return '';
  const id = _akDriveId(u);
  return id ? 'https://drive.google.com/thumbnail?id=' + id + '&sz=w' + (w || 1600) : u;
}

DR.Print.chooser=function(ex,q,key){
var secs=ex.sections&&ex.sections.length?ex.sections:[{n:1,title:''}];
var bank={sections:secs.map(function(s){return{sectionNum:s.n,examTitle:s.title||ex.name,questions:q.map(function(z,i){return{s:z.s||1,question:z.t||'',options:z.o,correctIndex:Number(key.k[i]),explanation:(key.x||[])[i]||'',image:z.img||''};}).filter(function(z){return z.s===s.n;}).map(function(z,j){z.qidx=j+1;z.qno=s.n+'.'+(j+1);return z;})};}).filter(function(s){return s.questions.length;})};
const allQuestions=[].concat(...bank.sections.map(s=>s.questions));
const posMark=ex.posMark||1,negMark=Number(ex.negMark)||0,labels=['ক','খ','গ','ঘ'];
const noneCorrect=0,withExplain=allQuestions.filter(q=>q.explanation).length;
const logoSrc=location.origin+'/img/logo-light.png',bookFontSrc=location.origin+'/fonts/july.woff2',bookFontFormat='woff2';
const labelFeat='ss03',answerFeat='ss04',answerMark='font',DR_BOOK_OPT_WRAP_CHARS=22;
const props={getProperty:()=>ex.bookTitle||''};
  const titleSuffix = withExplain > 0 ? 'সঠিক উত্তর ও ব্যাখ্যা' : 'সঠিক উত্তর';
  const isMultiSection = bank.sections.length > 1;
  const manualTitle = props.getProperty('akExamTitle') || '';
  const examTitle = isMultiSection
    ? (manualTitle || 'DreamRise Answer Book')
    : (bank.sections[0] ? bank.sections[0].examTitle : (manualTitle || 'পরীক্ষা'));

  const infoLine = [
    `সঠিক উত্তর: +${posMark}`,
    negMark > 0 ? `ভুল উত্তর: −${negMark}` : 'নেগেটিভ মার্কিং নেই',
    'মোট প্রশ্ন: %%QC%%' // replaced with the selected question count in the page
  ].join('  |  ');

  function buildCardHtml(q, isSectionStart, sectionNum) {
    const correctLetter = q.correctIndex >= 0 ? labels[q.correctIndex] : '';
    // Book style: a long option makes this question's options flow inline
    const flow = q.options.some(o => o && o.length > DR_BOOK_OPT_WRAP_CHARS);
    // Number without the part before the point ("12.5" -> "5")
    const qStr   = String(q.qno);
    const qShort = qStr.indexOf('.') >= 0 ? qStr.slice(qStr.indexOf('.') + 1) : qStr;
    const optsHtml = q.options.map((opt, i) => {
      if (!opt) return '';
      const isCorrect = i === q.correctIndex;
      return `<div class="opt${isCorrect ? ' correct' : ''}"><span class="olab">${labels[i]})</span> ${_akEscapeHtml(opt)}${isCorrect ? ' <span class="tick">✅</span>' : ''}</div>`;
    }).join('');
    const explainHtml = q.explanation
      ? `<div class="explain"><b>ব্যাখ্যা:</b> ${_akEscapeHtml(q.explanation)}</div>`
      : '';
    const imgSrc  = _akImageSrc(q.image, 1000);
    const imgHtml = imgSrc ? `<div class="qimg"><img src="${_akEscapeHtml(imgSrc)}" alt="" referrerpolicy="no-referrer"></div>` : '';
    return `
      <div class="card${isSectionStart ? ' section-start' : ''}${flow ? ' opts-flow' : ''}" data-qno="${_akEscapeHtml(String(q.qno))}" data-qno-bn="${_akEscapeHtml(_akBnDigits(q.qno))}" data-qno-s="${_akEscapeHtml(qShort)}" data-qno-bn-s="${_akEscapeHtml(_akBnDigits(qShort))}" data-correct="${correctLetter}" data-section="${_akEscapeHtml(String(sectionNum))}" data-qidx="${_akEscapeHtml(String(q.qidx))}">
        <div class="qhead"><span class="qno"><span class="qlabel">প্রশ্ন </span><span class="qnum qnum-en">${q.qno}</span><span class="qnum qnum-en-s">${_akEscapeHtml(qShort)}</span><span class="qnum qnum-bn">${_akEscapeHtml(_akBnDigits(q.qno))}</span><span class="qnum qnum-bn-s">${_akEscapeHtml(_akBnDigits(qShort))}</span></span>${q.autoText ? '' : `<span class="qtext">${_akEscapeHtml(q.question)}</span>`}</div>
        ${imgHtml}
        <div class="opts">${optsHtml}</div>
        ${explainHtml}
      </div>`;
  }

  const cardsHtml = bank.sections.map((section, sIdx) => {
    const dividerHtml = isMultiSection
      ? `<div class="section-divider${sIdx > 0 ? ' force-break' : ''}" data-section="${_akEscapeHtml(String(section.sectionNum))}">📘 ${_akEscapeHtml(section.examTitle)}</div>`
      : '';
    const questionsHtml = section.questions.map((q, qIdx) => buildCardHtml(q, isMultiSection && sIdx > 0 && qIdx === 0, section.sectionNum)).join('');
    return dividerHtml + questionsHtml;
  }).join('');

  // Section picker (only when there is more than one section)
  const sectionsMeta = bank.sections.map(sec => ({ n: sec.sectionNum, title: sec.examTitle, count: sec.questions.length }));
  const sectionsJson = JSON.stringify(sectionsMeta).replace(/</g, '\\u003c');
  const selectorHtml = !isMultiSection ? '' : `
  <div class="sel-panel" id="selPanel" style="display:none">
    <div class="sel-row">
      <b>রেঞ্জ:</b>
      <input id="selRange" class="sel-input" placeholder="যেমন: 35-40 বা 1,3,5-8" oninput="rangeDirty=true" onkeydown="if(event.key==='Enter'){applySelection();}">
      <button class="mode-btn" onclick="selRangeApply()">রেঞ্জ বাছাই করো</button>
      <button class="mode-btn" onclick="selAll(true)">সব</button>
      <button class="mode-btn" onclick="selAll(false)">কিছু না</button>
    </div>
    <div class="sel-list" id="selList"></div>
    <div class="sel-opt"><b>পেজ নম্বর:</b>
      <label><input type="radio" name="pgnum" value="restart" checked> ১ থেকে শুরু</label>
      <label><input type="radio" name="pgnum" value="normal"> বইয়ের স্বাভাবিক নম্বর</label>
    </div>
    <div class="sel-opt"><b>সেকশন / প্রশ্ন নম্বর:</b>
      <label><input type="radio" name="secnum" value="orig" checked> স্বাভাবিক (মূল নম্বর)</label>
      <label><input type="radio" name="secnum" value="renumber"> ১ থেকে নতুন করে</label>
    </div>
    <div class="sel-row">
      <button class="pdf-btn" onclick="applySelection()">✔ প্রয়োগ করো</button>
      <button class="pdf-btn" onclick="applySelection(true)">🖨️ বাছাই করা সেকশন প্রিন্ট</button>
      <span class="sel-msg" id="selMsg"></span>
    </div>
  </div>`;
  const selToggleHtml = !isMultiSection ? '' :
    '<button class="pdf-btn secondary" id="selToggleBtn" onclick="toggleSelPanel()">📑 সেকশন বাছাই (সব)</button>';

  const warnHtml = noneCorrect > 0
    ? `<div class="warn">⚠️ ${noneCorrect}টি প্রশ্নে এখনো সঠিক উত্তর সেট করা নেই — "Answer Setup" শীটে গিয়ে সেগুলো পূরণ করে আবার এই ডায়ালগটা খোলো।</div>`
    : '';

  const headerHtml =
    '<table class="topbar"><tr>' +
    '<td class="logocell"><div class="logo"></div></td>' +
    '<td class="infocell"><div class="ttitle">' + _akEscapeHtml(examTitle.toUpperCase()) + ' — ' + titleSuffix + '</div>' +
    '<div class="tsub">' + infoLine + '</div></td>' +
    '</tr></table>';
  const creditHtml = 'Developed by <a href="https://www.facebook.com/dreamriseadmission" target="_blank" rel="noopener">DreamRise</a> &amp; <a href="https://www.facebook.com/muhammadibrahimsiddiknasib" target="_blank" rel="noopener">Muhammad Ibrahim</a>';
  const explainNote = ' — ব্যাখ্যা আছে ' + withExplain + '/' + allQuestions.length + ' প্রশ্নে';

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Anek+Bangla:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  /* PAGE MODEL: every page is a fixed-size A4 box (slightly under A4
     height, overflow hidden) with its own header, border and page
     number, so a blank extra page cannot occur. */
  @page { size:A4; margin:0; }
  * , body { box-sizing:border-box; margin:0; padding:0; font-family:'Anek Bangla',sans-serif; }
  html, body{ background:#eef2f7; color:#0f172a; font-size:15px; }

  .mode-bar{ display:flex; gap:8px; padding:12px 16px 0; background:#eef2f7; flex-wrap:wrap; align-items:center; }
  .mode-btn{
    font-family:inherit; font-size:12px; font-weight:600; padding:7px 14px; border-radius:20px;
    border:1px solid #cbd5e1; background:#fff; color:#334155; cursor:pointer;
  }
  .mode-btn.active{ background:#0f1f3d; color:#fff; border-color:#0f1f3d; }
  .actions{ display:flex; justify-content:flex-end; flex-wrap:wrap; gap:8px; padding:10px 16px 0; background:#eef2f7; }
  .pdf-btn{
    display:inline-flex; align-items:center; gap:6px; background:#0f1f3d; color:#fff;
    border:1px solid #0f1f3d; padding:8px 16px; border-radius:8px; font-size:12.5px;
    font-weight:600; cursor:pointer; font-family:inherit;
  }
  .pdf-btn:hover{ background:#1e2f52; }
  .pdf-btn.secondary{ background:#fff; color:#0f1f3d; border:1px solid #cbd5e1; }
  .pdf-btn.secondary:hover{ background:#f1f5f9; }
  .pdf-btn.secondary.active{ background:#0f1f3d; color:#fff; border-color:#0f1f3d; }
  .warn{
    background:#fffbeb; border:1px solid #fde68a; color:#92400e; font-size:12.5px;
    padding:8px 12px; margin:10px 16px 0; border-radius:8px;
  }
  /* section picker */
  .sel-panel{ margin:10px 16px 0; padding:12px; background:#fff; border:1px solid #cbd5e1; border-radius:10px; font-size:12.5px; }
  .sel-row{ display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:8px; }
  .sel-input{ font-family:inherit; font-size:12.5px; padding:6px 10px; border:1px solid #cbd5e1; border-radius:8px; width:230px; }
  .sel-list{ display:grid; grid-template-columns:1fr 1fr; gap:3px 14px; max-height:170px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px; padding:8px; margin-bottom:8px; }
  .sel-item{ display:flex; gap:6px; align-items:flex-start; line-height:1.4; cursor:pointer; }
  .sel-cnt{ color:#64748b; }
  .sel-opt{ display:flex; gap:14px; flex-wrap:wrap; align-items:center; margin-bottom:6px; }
  .sel-opt label{ cursor:pointer; }
  .sel-msg{ color:#b91c1c; font-size:12px; }

  /* Question number states: normal / book, full / short (hide button) */
  .qnum{ display:none; }
  body:not(.book-mode):not(.hide-sec) .qnum-en{ display:inline; }
  body:not(.book-mode).hide-sec .qnum-en-s{ display:inline; }
  body.book-mode:not(.hide-sec) .qnum-bn{ display:inline; }
  body.book-mode.hide-sec .qnum-bn-s{ display:inline; }
  /* "Hide question number": removes the auto number from the question cards */
  body.hide-qnum .qnum{ display:none !important; }
  body.book-mode.hide-qnum .qhead .qno{ display:none; }
  body.mode-practice .opt.correct, body.mode-blank .opt.correct{
    background:#f8fafc; color:#1e293b; font-weight:normal; border-color:transparent;
  }
  body.mode-practice .opt.correct .tick, body.mode-blank .opt.correct .tick{ display:none; }
  body.mode-practice .explain, body.mode-blank .explain{ display:none; }

  #pages{ padding:14px 0 30px; }
  .pdf-page{
    position:relative; width:210mm; height:296mm; margin:0 auto 16px; background:#fff;
    padding:9mm 11mm 8mm; display:flex; flex-direction:column; overflow:hidden;
    box-shadow:0 2px 10px rgba(15,23,42,.18);
    break-after:page; page-break-after:always; contain:layout style;
  }
  .pdf-page:last-child{ break-after:auto; page-break-after:auto; }
  .pg-frame{
    position:absolute; top:5mm; left:5mm; right:5mm; bottom:5mm;
    border:2.5px solid #2563eb; border-radius:14px; pointer-events:none;
  }
  .pg-header{ flex-shrink:0; }
  .page-content{
    flex:1; min-height:0; overflow:hidden; display:flex; flex-direction:column;
    padding:3mm 3mm 0;
  }
  .page-content > *{ flex-shrink:0; }
  .pg-footer{ flex-shrink:0; text-align:center; padding-top:5px; }
  .pg-num{ color:#64748b; font-size:12px; font-weight:700; }
  .pg-credit{ color:#94a3b8; font-size:10px; margin-top:1px; }
  .pg-credit a{ color:#64748b; font-weight:700; text-decoration:underline; }

  /* hidden measuring areas (same inner width as a page's content box) */
  #stage{ position:fixed; left:-30000px; top:0; width:188mm; visibility:hidden; overflow:visible; flex:none; min-height:0; }
  #probe{ position:fixed; left:-30000px; top:0; visibility:hidden; }

  table.topbar{ width:100%; border-collapse:collapse; background:#fff; border-bottom:3px solid #2563eb; }
  table.topbar td{ padding:12px 16px; vertical-align:middle; }
  table.topbar .logocell{ width:1%; white-space:nowrap; }
  .logo{ height:48px; width:calc(48px * var(--logo-r,3.54)); background:var(--logo-url) left center / contain no-repeat; }
  table.topbar .infocell{ text-align:left; padding-left:16px; border-left:1px solid #cbd5e1; }
  .ttitle{ color:#0f1f3d; font-weight:800; font-size:18px; line-height:1.4; letter-spacing:.2px; }
  .tsub{ color:#2563eb; font-size:14px; margin-top:6px; font-weight:700; line-height:1.5; }

  .card{
    background:#fff; border:1px solid #e2e8f0; border-left:4px solid #2563eb; border-radius:8px;
    padding:12px 14px; margin-bottom:10px;
  }
  .qhead{ display:flex; align-items:flex-start; gap:8px; font-weight:700; margin-bottom:9px; font-size:16px; line-height:1.5; }
  .qhead .qno{
    flex-shrink:0; background:#eff6ff; color:#1d4ed8; font-weight:800; font-size:14px;
    border-radius:6px; padding:3px 9px; white-space:nowrap;
  }
  .qhead .qtext{ padding-top:2px; }
  .qimg{ margin:0 0 9px; max-width:100%; overflow:hidden; }
  .qimg img{ display:block; width:auto; height:auto; max-width:100%; max-height:240px; object-fit:contain; border-radius:6px; border:1px solid #e2e8f0; background:#fff; }
  .card{ break-inside:avoid; }
  body.book-mode .qimg{ margin-bottom:5px; }
  body.book-mode .qimg img{ max-height:120px; border-radius:2px; }
  body.book-mode .book-col{ overflow:hidden; }
  .opts{ display:grid; grid-template-columns:1fr 1fr; gap:7px; }
  .opt{
    padding:8px 10px; border-radius:6px; font-size:15px; line-height:1.4;
    border:1px solid transparent; background:#f8fafc; color:#1e293b;
  }
  .opt.correct{ background:#dcfce7; color:#166534; font-weight:700; border-color:#16a34a; }
  .explain{
    margin-top:9px; padding:8px 11px; border-radius:6px;
    background:#f1f5f9; font-size:14px; line-height:1.55; color:#475569;
  }
  .explain b{ color:#0f172a; }

  .section-divider{
    background:#1d4ed8; color:#fff; font-weight:800; font-size:15px; text-align:center;
    padding:10px 14px; margin:14px 0 10px; border-radius:8px;
  }

  /* per-page answer strip (practice/blank), pinned above the page number */
  .mini-answer-table{
    background:#eff6ff; border:1.5px solid #93c5fd; border-radius:8px;
    padding:9px 11px; margin:10px 0 2px;
  }
  .page-content > .mini-answer-table{ margin-top:auto; }
  .mini-answer-table .mat-label{
    display:block; font-size:11.5px; font-weight:800; color:#1d4ed8; letter-spacing:.03em; margin-bottom:6px;
  }
  .mini-answer-table .mat-cells{ display:flex; flex-wrap:wrap; gap:7px; justify-content:center; }
  .mat-cell{
    display:flex; align-items:center; gap:5px; font-size:12.5px; font-weight:700;
    background:#fff; border:1px solid #bfdbfe; border-radius:5px; padding:4px 10px;
  }
  .mat-cell .mat-q{ color:#1d4ed8; }
  .mat-cell .mat-a{ color:#166534; min-width:14px; text-align:center; }
  .mat-cell .mat-a.blank{ min-width:20px; border-bottom:1.5px solid #94a3b8; color:transparent; }

  /* ═══ BOOK STYLE: two columns, borderless, compact. Everything is
     scoped to body.book-mode, so the normal layout is untouched. ═══ */
  ${bookFontSrc ? `@font-face{
    font-family:'DRBookFont';
    src:url("${bookFontSrc}") format("${bookFontFormat}");
    font-weight:normal; font-style:normal; font-display:swap;
  }` : ''}

  /* The global "*" rule above sets font-family on every element, so the
     book font must be applied to the page elements directly. */
  body.book-mode .pdf-page, body.book-mode .pdf-page *,
  body.book-mode #stage, body.book-mode #stage *,
  body.book-mode #probe, body.book-mode #probe *{
    font-family:${bookFontSrc ? "'DRBookFont'," : ''}'Anek Bangla',sans-serif;
  }

  /* stage width = one column (88mm) + the stage's own 3mm+3mm padding */
  body.book-mode #stage{ width:94mm; }
  .book-cols{ display:flex; gap:6mm; align-items:flex-start; }
  .book-col{ flex:1 1 0; min-width:0; display:flex; flex-direction:column; }
  .book-col > *{ flex-shrink:0; }

  body.book-mode table.topbar{ border-bottom-width:2px; }
  body.book-mode table.topbar td{ padding:4px 10px; }
  body.book-mode .logo{ height:30px; width:calc(30px * var(--logo-r,3.54)); }
  body.book-mode .ttitle{ font-size:12px; line-height:1.3; letter-spacing:0; }
  body.book-mode .tsub{ font-size:10px; line-height:1.3; margin-top:1px; }

  body.book-mode .card{ background:none; border:0; border-radius:0; padding:0; margin-bottom:7px; }
  body.book-mode .qhead{ display:block; font-size:13px; font-weight:700; line-height:1.45; margin-bottom:2px; }
  body.book-mode .qhead .qno{
    display:inline; background:none; color:inherit; padding:0; border-radius:0;
    font-size:inherit; font-weight:700; margin-right:4px;
  }
  body.book-mode .qhead .qtext{ display:inline; padding-top:0; }
  body.book-mode .qlabel{ display:none; }
  body.book-mode .qnum-bn::after, body.book-mode .qnum-bn-s::after{ content:"."; }

  body.book-mode .opts{ display:grid; grid-template-columns:1fr 1fr; gap:1px 8px; }
  body.book-mode .card.opts-flow .opts{ display:block; }
  body.book-mode .card.opts-flow .opt{ display:inline; margin-right:12px; }
  body.book-mode .opt{
    padding:0; background:none; border:0; border-radius:0;
    font-size:13px; line-height:1.5; color:#000;
  }
  /* no green highlight / bold for the correct option in book style */
  body.book-mode .opt.correct{ background:none; border-color:transparent; color:#000; font-weight:normal; }
  body.book-mode .tick{ display:none; }

  ${labelFeat ? `body.book-mode .olab{ font-feature-settings:"${labelFeat}" 1; }` : ''}
  ${answerMark === 'tick'
    ? `/* correct answer = small tick */
  body.book-mode.mode-full .opt.correct::after{ content:" ✓"; font-weight:800; color:#000; }`
    : `/* correct answer = label with the ANSWER feature set */
  ${answerFeat ? `body.book-mode.mode-full .opt.correct .olab{ font-feature-settings:"${answerFeat}" 1; }` : ''}`}

  body.book-mode .explain{
    font-size:12px; line-height:1.45; padding:0 0 0 7px; margin-top:2px;
    background:none; border-left:2px solid #cbd5e1; border-radius:0;
  }
  body.book-mode .section-divider{ font-size:13px; padding:4px 8px; margin:0 0 6px; border-radius:4px; }
  /* plain black-and-white answer table */
  body.book-mode .mini-answer-table{ background:#fff; border:1px solid #000; border-radius:0; padding:5px 7px 6px; margin:6px 0 2px; }
  body.book-mode .mini-answer-table .mat-label{ color:#000; font-size:14px; margin-bottom:5px; }
  body.book-mode .mini-answer-table .mat-cells{ gap:0; justify-content:flex-start; padding:0 1px 1px 0; }
  body.book-mode .mat-cell{ background:#fff; color:#000; border:1px solid #000; border-radius:0; font-size:16px; padding:3px 9px; gap:8px; margin:0 -1px -1px 0; }
  body.book-mode .mat-cell .mat-q, body.book-mode .mat-cell .mat-a{ color:#000; }
  body.book-mode .mat-cell .mat-a.blank{ border-bottom:0; min-width:22px; }

  @media print{
    html, body{ background:#fff; }
    .mode-bar, .actions, .warn, .sel-panel, #stage, #probe{ display:none !important; }
    #pages{ padding:0; }
    .pdf-page{ margin:0; box-shadow:none; }
    *{ -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  }
</style>
</head>
<body class="mode-full">

  <div class="mode-bar">
    <button class="mode-btn active" id="modeBtn_full" onclick="setMode('full')">✅ উত্তর দেখাও</button>
    <button class="mode-btn" id="modeBtn_practice" onclick="setMode('practice')">📝 প্র্যাকটিসের জন্য সীমিত উত্তর</button>
    <button class="mode-btn" id="modeBtn_blank" onclick="setMode('blank')">✏️ কোনো উত্তর নাই</button>
  </div>

  <div class="actions">
    ${selToggleHtml}
    <button class="pdf-btn secondary" id="secToggleBtn" onclick="toggleSec()">🔢 সেকশন নম্বর লুকাও</button>
    <button class="pdf-btn secondary" id="qnumToggleBtn" onclick="toggleQnum()">🔢 প্রশ্ন নম্বর লুকাও</button>
    <button class="pdf-btn secondary" id="bookModeBtn" onclick="toggleBookMode()">📖 বই স্টাইল (কমপ্যাক্ট)</button>
    <button class="pdf-btn" onclick="window.print()">
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none"><rect x="3" y="1" width="10" height="9" rx="1" stroke="white" stroke-width="1.5"/><rect x="1" y="7" width="14" height="7" rx="1" stroke="white" stroke-width="1.5"/><rect x="4" y="11" width="8" height="1.5" rx=".75" fill="white"/></svg>
      Print / Download PDF
    </button>
  </div>

  ${selectorHtml}
  ${warnHtml}

  <div id="pages"></div>
  <div id="stage" class="page-content">${cardsHtml}</div>
  <div id="probe"></div>

  <script>
    var LOGO_SRC     = ${JSON.stringify(logoSrc)};
    var HEADER_HTML  = ${JSON.stringify(headerHtml)};
    var CREDIT_HTML  = ${JSON.stringify(creditHtml)};
    var EXPLAIN_NOTE = ${JSON.stringify(explainNote)};
    var SECTIONS     = ${sectionsJson};
    var TOTAL_Q      = ${allQuestions.length};
    var selected     = null;        // null = all sections, else { sectionNum: true }
    var pageNumMode  = 'restart';   // 'restart' = pages from 1, 'normal' = numbers as in the full book
    var secNumMode   = 'orig';      // 'orig' = original numbers, 'renumber' = sections renumbered from 1
    var qCountSel    = TOTAL_Q;
    var rangeDirty   = false;       // a typed range not yet turned into checkboxes
    var BOOK_FONT_ON = ${bookFontSrc ? 'true' : 'false'};
    var currentMode  = 'full';

    (function(){
      var root = document.documentElement.style;
      root.setProperty('--logo-url', 'url("' + LOGO_SRC + '")');
      var im = new Image();
      im.onload = function(){
        if (im.naturalHeight) root.setProperty('--logo-r', String(im.naturalWidth / im.naturalHeight));
      };
      im.src = LOGO_SRC;
    })();

    var stage    = document.getElementById('stage');
    var pagesEl  = document.getElementById('pages');
    var probeEl  = document.getElementById('probe');
    var nodes    = Array.prototype.slice.call(stage.children);

    // items = each question card (+ the section divider right before a
    // section's first card), in document order
    var items = [];
    (function(){
      var pendingDivider = null;
      nodes.forEach(function(n){
        if (n.classList.contains('section-divider')) { pendingDivider = n; return; }
        if (n.classList.contains('card')) {
          items.push({
            card: n, divider: pendingDivider, h: 0,
            sec:  n.getAttribute('data-section') || '',
            qidx: n.getAttribute('data-qidx') || '',
            en:   n.querySelector('.qnum-en'),
            bn:   n.querySelector('.qnum-bn'),
            startsSection: n.classList.contains('section-start'),
            pair: {
              qno:   n.getAttribute('data-qno') || '',
              qnoBn: n.getAttribute('data-qno-bn') || '',
              qnoS:  n.getAttribute('data-qno-s') || '',
              qnoBnS: n.getAttribute('data-qno-bn-s') || '',
              ans:   n.getAttribute('data-correct') || ''
            }
          });
          pendingDivider = null;
        }
      });
    })();

    function isBook(){ return document.body.classList.contains('book-mode'); }

    function toBn(str){
      var d = '০১২৩৪৫৬৭৮৯';
      return String(str).replace(/[0-9]/g, function(x){ return d.charAt(+x); });
    }
    function escHtml(s){
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function isSel(it){ return !selected || !!selected[it.sec]; }

    // Full question numbers (section.index). With "renumber", the selected
    // sections are numbered 1, 2, 3... in order; otherwise original numbers.
    function applyNumbering(){
      var order = {}, k = 0;
      SECTIONS.forEach(function(s){
        if (!selected || selected[String(s.n)]) { k++; order[String(s.n)] = k; }
      });
      items.forEach(function(it){
        var secShown = (secNumMode === 'renumber' && order[it.sec]) ? order[it.sec] : it.sec;
        var full = secShown + '.' + it.qidx;
        it.pair.qno   = full;
        it.pair.qnoBn = toBn(full);
        if (it.en) it.en.textContent = full;
        if (it.bn) it.bn.textContent = toBn(full);
      });
    }

    // ── Section picker ──
    function buildSelPanel(){
      var box = document.getElementById('selList');
      if (!box) return;
      box.innerHTML = SECTIONS.map(function(s){
        return '<label class="sel-item"><input type="checkbox" class="sel-cb" value="' + escHtml(s.n) + '" checked>' +
               '<span><b>' + escHtml(s.n) + '.</b> ' + escHtml(s.title) + ' <span class="sel-cnt">(' + s.count + ')</span></span></label>';
      }).join('');
    }
    function toggleSelPanel(){
      var p = document.getElementById('selPanel');
      if (p) p.style.display = (p.style.display === 'none') ? 'block' : 'none';
    }
    function setSelMsg(t, ok){ var m = document.getElementById('selMsg'); if (m) { m.textContent = t; m.style.color = ok ? '#15803d' : '#b91c1c'; } }
    function selAll(on){
      Array.prototype.forEach.call(document.querySelectorAll('.sel-cb'), function(c){ c.checked = on; });
    }
    // "35-40", "1,3,5-8" (Bengali digits accepted) → { '35': true, ... }
    function parseRange(text){
      text = toEnDigits(text).replace(/\\s*[-–—]\\s*/g, '-');
      var set = {};
      text.split(/[,\\s]+/).forEach(function(tok){
        if (!tok) return;
        var m = tok.match(/^(\\d+)-(\\d+)$/);
        if (m) {
          var a = +m[1], b = +m[2];
          if (a > b) { var t = a; a = b; b = t; }
          SECTIONS.forEach(function(s){ if (+s.n >= a && +s.n <= b) set[String(s.n)] = true; });
        } else if (/^\\d+$/.test(tok)) {
          set[String(+tok)] = true;
        }
      });
      return set;
    }
    function toEnDigits(str){
      return String(str).replace(/[০-৯]/g, function(d){ return '০১২৩৪৫৬৭৮৯'.indexOf(d); });
    }
    function selRangeApply(){
      var set = parseRange(document.getElementById('selRange').value);
      var any = false;
      Array.prototype.forEach.call(document.querySelectorAll('.sel-cb'), function(c){
        c.checked = !!set[c.value];
        if (c.checked) any = true;
      });
      rangeDirty = false;
      setSelMsg(any ? '' : 'এই রেঞ্জে কোনো সেকশন পাওয়া যায়নি।');
    }
    function radioVal(name, def){
      var r = document.querySelector('input[name="' + name + '"]:checked');
      return r ? r.value : def;
    }
    function applySelection(thenPrint){
      var rin = document.getElementById('selRange');
      if (rin && rin.value.trim() && rangeDirty) selRangeApply();
      var sel = {}, cnt = 0;
      Array.prototype.forEach.call(document.querySelectorAll('.sel-cb'), function(c){
        if (c.checked) { sel[c.value] = true; cnt++; }
      });
      if (!cnt) { setSelMsg('কমপক্ষে একটা সেকশন বাছাই করো।'); return; }
      setSelMsg('');
      selected    = (cnt === SECTIONS.length) ? null : sel;
      pageNumMode = radioVal('pgnum', 'restart');
      secNumMode  = radioVal('secnum', 'orig');
      var b = document.getElementById('selToggleBtn');
      if (b) b.textContent = '📑 সেকশন বাছাই (' + cnt + '/' + SECTIONS.length + ')';
      paginate();
      setSelMsg(toBn(cnt) + 'টি সেকশন · ' + toBn(qCountSel) + 'টি প্রশ্ন · ' + toBn(pagesEl.children.length) + ' পৃষ্ঠা', true);
      if (thenPrint === true) window.print();
    }

    function setMode(m){
      currentMode = m;
      document.body.classList.remove('mode-full','mode-practice','mode-blank');
      document.body.classList.add('mode-' + m);
      ['full','practice','blank'].forEach(function(mm){
        var btn = document.getElementById('modeBtn_' + mm);
        if (btn) btn.classList.toggle('active', mm === m);
      });
      paginate();
    }

    // Hides only the part before the point ("12.5" shows as "5"), on the
    // question cards and on the answer strip.
    function toggleSec(){
      document.body.classList.toggle('hide-sec');
      var hidden = document.body.classList.contains('hide-sec');
      document.getElementById('secToggleBtn').textContent = hidden ? '🔢 সেকশন নম্বর দেখাও' : '🔢 সেকশন নম্বর লুকাও';
      paginate();
    }

    // Hides the whole auto number on the question cards (for questions
    // that already carry their own numbers). The answer strip keeps its
    // numbers so answers can still be matched.
    function toggleQnum(){
      document.body.classList.toggle('hide-qnum');
      var hidden = document.body.classList.contains('hide-qnum');
      document.getElementById('qnumToggleBtn').textContent = hidden ? '🔢 প্রশ্ন নম্বর দেখাও' : '🔢 প্রশ্ন নম্বর লুকাও';
      paginate();
    }

    function toggleBookMode(){
      document.body.classList.toggle('book-mode');
      var on = isBook();
      document.getElementById('bookModeBtn').classList.toggle('active', on);
      document.getElementById('bookModeBtn').textContent = on ? '📖 স্বাভাবিক সাইজ' : '📖 বই স্টাইল (কমপ্যাক্ট)';
      // The custom font loads on first use; repaginate when it arrives
      if (on && BOOK_FONT_ON && document.fonts && document.fonts.load) {
        document.fonts.load("12px 'DRBookFont'", 'ক').then(schedulePaginate, function(){});
      }
      paginate();
    }

    function buildMatCellsHtml(pairs){
      var bn = isBook();
      var hide = document.body.classList.contains('hide-sec');
      return pairs.map(function(p){
        var ansHtml = currentMode === 'blank'
          ? '<span class="mat-a blank"></span>'
          : '<span class="mat-a">' + p.ans + '</span>';
        var q = bn ? (hide ? p.qnoBnS : p.qnoBn) : (hide ? p.qnoS : p.qno);
        if (!q) q = p.qno;
        return '<span class="mat-cell"><span class="mat-q">' + q + '</span>' + ansHtml + '</span>';
      }).join('');
    }
    function matInner(pairs){
      return '<span class="mat-label">উত্তরপত্র</span><span class="mat-cells">' + buildMatCellsHtml(pairs) + '</span>';
    }

    function makePage(num, total, isLast){
      var pg = document.createElement('div');
      pg.className = 'pdf-page';
      pg.innerHTML =
        '<div class="pg-frame"></div>' +
        '<div class="pg-header">' + HEADER_HTML.split('%%QC%%').join(String(qCountSel)) + '</div>' +
        '<div class="page-content"></div>' +
        '<div class="pg-footer"><div class="pg-num">পৃষ্ঠা ' + num + ' / ' + total + '</div>' +
        '<div class="pg-credit">' + CREDIT_HTML + (isLast ? EXPLAIN_NOTE : '') + '</div></div>';
      return pg;
    }

    // Real height (with margin) of an answer strip holding these pairs,
    // measured inside a real page content box so the width is exact.
    function measureMat(host, pairs){
      var el = document.createElement('div');
      el.className = 'mini-answer-table';
      el.innerHTML = matInner(pairs);
      host.appendChild(el);
      var h = el.getBoundingClientRect().height;
      host.removeChild(el);
      return h + 12;
    }
    function samplePairs(n){
      var a = [];
      for (var i = 1; i <= n; i++) a.push({ qno: '12.' + i, qnoBn: '১২.' + i, qnoS: '' + i, qnoBnS: '' + i, ans: currentMode === 'blank' ? '' : 'ক' });
      return a;
    }
    // Learns pills-per-row and row height once per pagination so the
    // packing loop is plain arithmetic.
    function calibrateMat(host){
      var el = document.createElement('div');
      el.className = 'mini-answer-table';
      el.innerHTML = matInner(samplePairs(20));
      host.appendChild(el);
      var tops = {};
      Array.prototype.forEach.call(el.querySelectorAll('.mat-cell'), function(c){
        tops[Math.round(c.getBoundingClientRect().top)] = true;
      });
      host.removeChild(el);
      var rows = Object.keys(tops).length || 1;
      var perRow = Math.max(1, Math.ceil(20 / rows));
      var h1 = measureMat(host, samplePairs(perRow));
      var h2 = measureMat(host, samplePairs(perRow * 2));
      var rowH = Math.max(1, h2 - h1);
      return { perRow: perRow, rowH: rowH, base: Math.max(0, h1 - rowH) };
    }
    function estimateMat(m, n){
      if (!m || n <= 0) return 0;
      return m.base + Math.ceil(n / m.perRow) * m.rowH;
    }

    // ── Normal (single column) packing ──
    function pack(list, avail, needMat, matM, probeContent){
      var groups = [];
      var cur = null, acc = 0;
      list.forEach(function(it){
        var startNew = !cur || it.startsSection ||
          (cur.items.length > 0 && acc + it.h + (needMat ? estimateMat(matM, cur.items.length + 1) : 0) > avail);
        if (startNew) { cur = { items: [] }; groups.push(cur); acc = 0; }
        cur.items.push(it);
        acc += it.h;
      });

      // Safety net: check each page's answer strip with a real
      // measurement; if the estimate was short, push the last question
      // to the next page. A section's first page never mixes sections.
      if (needMat) {
        for (var gi = 0; gi < groups.length; gi++) {
          for (;;) {
            var g = groups[gi];
            if (g.items.length <= 1) break;
            var sum = g.items.reduce(function(s, it){ return s + it.h; }, 0);
            var mh = measureMat(probeContent, g.items.map(function(it){ return it.pair; }));
            if (sum + mh <= avail) break;
            var moved = g.items.pop();
            if (gi + 1 >= groups.length || groups[gi + 1].items[0].startsSection) {
              groups.splice(gi + 1, 0, { items: [] });
            }
            groups[gi + 1].items.unshift(moved);
          }
        }
      }
      return groups;
    }

    function render(groups, needMat, nums, total){
      var frag = document.createDocumentFragment();
      groups.forEach(function(g, i){
        var pg = makePage(nums[i], total, i === groups.length - 1);
        var content = pg.querySelector('.page-content');
        g.items.forEach(function(it){
          if (it.divider) content.appendChild(it.divider);
          content.appendChild(it.card);
        });
        if (needMat) {
          var mat = document.createElement('div');
          mat.className = 'mini-answer-table';
          mat.innerHTML = matInner(g.items.map(function(it){ return it.pair; }));
          content.appendChild(mat);
        }
        frag.appendChild(pg);
      });
      pagesEl.appendChild(frag);
    }

    // ── Book style (two column) packing ──
    // Fill column 1, then column 2, then start a new page. In practice /
    // blank mode the full-width answer strip height (based on the number
    // of questions on the page so far) is reserved for both columns. A
    // section's first question always starts a new page.
    function packBook(list, avail, needMat, matM){
      var pages = [];
      var page = null, col = 0, acc = 0, count = 0;
      function newPage(){ page = { cols: [[], []] }; pages.push(page); col = 0; acc = 0; count = 0; }
      list.forEach(function(it){
        if (!page || it.startsSection) newPage();
        for (;;) {
          var limit = avail - (needMat ? estimateMat(matM, count + 1) : 0);
          if (acc + it.h <= limit || page.cols[col].length === 0) break;
          if (col === 0) { col = 1; acc = 0; } else { newPage(); }
        }
        page.cols[col].push(it);
        acc += it.h;
        count++;
      });
      return pages;
    }

    function renderBook(pages, needMat, nums, total){
      var frag = document.createDocumentFragment();
      pages.forEach(function(p, i){
        var pg = makePage(nums[i], total, i === pages.length - 1);
        var content = pg.querySelector('.page-content');
        var wrap = document.createElement('div');
        wrap.className = 'book-cols';
        var all = [];
        p.cols.forEach(function(colItems){
          var colEl = document.createElement('div');
          colEl.className = 'book-col';
          colItems.forEach(function(it){
            if (it.divider) colEl.appendChild(it.divider);
            colEl.appendChild(it.card);
            all.push(it);
          });
          wrap.appendChild(colEl);
        });
        content.appendChild(wrap);
        if (needMat) {
          var mat = document.createElement('div');
          mat.className = 'mini-answer-table';
          mat.innerHTML = matInner(all.map(function(it){ return it.pair; }));
          content.appendChild(mat);
        }
        frag.appendChild(pg);
      });
      pagesEl.appendChild(frag);
    }

    function resetToStage(){
      nodes.forEach(function(n){ stage.appendChild(n); });
      pagesEl.textContent = '';
    }

    // Element height plus its own top/bottom margin (margins do not
    // collapse in the flex stage, same as on the real page/column).
    function outerH(el){
      var cs = getComputedStyle(el);
      return el.getBoundingClientRect().height +
        (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
    }

    // Section of a packed page (first item on it)
    function pageSecOf(g){
      var it = g.items ? g.items[0] : (g.cols[0][0] || g.cols[1][0]);
      return it ? it.sec : '';
    }

    // Images must be loaded before heights are measured (else columns overflow
    // and one book column ends up empty). Waits at most ~6 s for slow images.
    var imgWaitUntil = Date.now() + 6000;
    function pendingImgs(){
      return Array.prototype.filter.call(stage.querySelectorAll('img'), function(im){ return !im.complete; });
    }
    function paginate(){
      if (!items.length) return;
      resetToStage();
      var pend = pendingImgs();
      if (pend.length && Date.now() < imgWaitUntil) {
        pend.forEach(function(im){
          im.addEventListener('load',  schedulePaginate, { once: true });
          im.addEventListener('error', schedulePaginate, { once: true });
        });
        setTimeout(schedulePaginate, 1200);
        return;
      }
      applyNumbering();
      qCountSel = items.filter(isSel).length;

      var needMat = currentMode !== 'full';
      var book = isBook();

      // Real content height of one page (nothing hard-coded)
      probeEl.textContent = '';
      var probePg = makePage(1, 1, false);
      probeEl.appendChild(probePg);
      var probeContent = probePg.querySelector('.page-content');
      var cs = getComputedStyle(probeContent);
      var availFull = probeContent.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      var matM = needMat ? calibrateMat(probeContent) : null;

      // Batched height read (all items sit in #stage)
      var hs = items.map(function(it){
        return [ outerH(it.card), it.divider ? outerH(it.divider) : 0 ];
      });
      items.forEach(function(it, i){ it.h = hs[i][0] + hs[i][1]; });

      // Pack ALL sections (so "normal" page numbers match the full book),
      // render only the selected ones, then verify no page overflows; on
      // overflow retry with more headroom. Overflow is clipped, so this can
      // only leave pages slightly emptier, never create a blank page.
      var safety = 4;
      for (var attempt = 0; attempt < 6; attempt++) {
        var all = book
          ? packBook(items, availFull - safety, needMat, matM)
          : pack(items, availFull - safety, needMat, matM, probeContent);
        var shown = [], nums = [];
        all.forEach(function(g, i){
          if (!isSel({ sec: pageSecOf(g) })) return;
          shown.push(g);
          nums.push(pageNumMode === 'normal' ? i + 1 : shown.length);
        });
        var total = pageNumMode === 'normal' ? all.length : shown.length;
        if (book) { renderBook(shown, needMat, nums, total); }
        else      { render(shown, needMat, nums, total); }
        var maxOver = 0;
        Array.prototype.forEach.call(pagesEl.children, function(pg){
          var c = pg.querySelector('.page-content');
          var o = c.scrollHeight - c.clientHeight;
          if (o > maxOver) maxOver = o;
        });
        if (maxOver <= 0.5) break;
        resetToStage();
        safety += Math.ceil(maxOver) + 4;
      }
      probeEl.textContent = '';
    }

    var pgTimer = null;
    function schedulePaginate(){ clearTimeout(pgTimer); pgTimer = setTimeout(paginate, 80); }

    buildSelPanel();
    paginate();
    if (document.fonts) {
      if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', schedulePaginate);
      if (document.fonts.ready) document.fonts.ready.then(schedulePaginate);
    }
    window.addEventListener('load', schedulePaginate);
    // Question images change a card's height as they load: paginate again
    stage.addEventListener('load', schedulePaginate, true);
  </script>

</body>
</html>`;


var w=document.createElement('div');w.id='abook';w.style.cssText='position:fixed;inset:0;z-index:90;background:#eef2f7;display:flex;flex-direction:column';
w.innerHTML='<button type="button" class="btn dan sm" style="margin:6px;align-self:flex-end">✕ বন্ধ</button><iframe style="flex:1;border:0;width:100%"></iframe>';
document.body.appendChild(w);w.querySelector('button').onclick=function(){w.remove();};w.querySelector('iframe').srcdoc=html;
};})();
