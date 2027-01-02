/* gun/kit/fix.js: self-contained mobile/desktop thumb inspector + multi-iframe console aggregator.
   Works standalone (bookmarklet) or via <script src="kit/web.js" fix></script> (zero innerHTML).
   Activate: triple-tap + hold (450ms), Alt+Shift+F, or Fix.show() / Fix.open(). */
;(function(W, D){
'use strict';
if(W.Fix){ return }

var DEV = ('file:' === location.protocol), IS_ROOT = (W === W.parent);
var logs = [], picked = new Set(), lastPick = -1, rangeMode = false, raf = 0, ui = null;

function fmtArgs(a){
  var out = [], i = 0, x;
  for(; i < a.length; i++){
    x = a[i];
    if('string' === typeof x){ out.push(x) }
    else { try{ out.push(JSON.stringify(x)) }catch(e){ out.push('' + x) } }
  }
  return out.join(' ');
}

function sendUp(type, detail){
  if(W.kit && kit.up){ try{ kit.up(detail, type); return }catch(e){} }
  try{ W.parent.postMessage({type: type, detail: detail, wrap: 1}, DEV ? '*' : location.origin) }catch(e){}
}

function hookWin(win, tag){
  if(!win || win._fixHook){ return }
  try{
    win._fixHook = 1;
    var c = win.console;
    if(c){
      ['log', 'warn', 'error'].forEach(function(kind){
        var orig = c[kind] ? c[kind].bind(c) : function(){};
        c[kind] = function(){
          orig.apply(c, arguments);
          var entry = {t: Date.now(), kind: kind, from: tag, msg: fmtArgs(arguments)};
          if(IS_ROOT){ pushLog(entry) } else { sendUp('fixlog', entry) }
        };
      });
    }
    win.addEventListener('error', function(e){
      var msg = (e && e.message ? e.message : '' + e) + (e && e.lineno ? ' (' + (e.filename || '').split('/').pop() + ':' + e.lineno + ')' : '');
      var entry = {t: Date.now(), kind: 'error', from: tag, msg: msg};
      if(IS_ROOT){ pushLog(entry) } else { sendUp('fixlog', entry) }
    });
    win.addEventListener('unhandledrejection', function(e){
      var r = e && e.reason;
      var msg = 'UnhandledRejection: ' + (r && r.stack ? r.stack : r && r.message ? r.message : r);
      var entry = {t: Date.now(), kind: 'error', from: tag, msg: msg};
      if(IS_ROOT){ pushLog(entry) } else { sendUp('fixlog', entry) }
    });
  }catch(e){}
}

// Nested iframe mode: no duplicate HUD; only relay logs & triple-tap+hold upward.
if(!IS_ROOT){
  var myTag = (function(){ try{ return (W.frameElement && (W.frameElement.name || (W.frameElement.getAttribute('src') || '').split('?')[0].split('/').pop())) || 'part' }catch(e){ return 'part' } }());
  hookWin(W, myTag);
  var cTap = 0, cLast = 0, cHold = 0;
  D.addEventListener('pointerdown', function(e){
    if(e.defaultPrevented || (e.pointerType === 'mouse' && e.button)){ return }
    var now = performance.now();
    cTap = (now - cLast < 400) ? cTap + 1 : 1; cLast = now;
    if(cTap >= 3){ clearTimeout(cHold); cHold = setTimeout(function(){ cTap = 0; sendUp('fixopen', 1) }, 450) }
  }, true);
  D.addEventListener('pointerup', function(){ clearTimeout(cHold) }, true);
  D.addEventListener('pointercancel', function(){ clearTimeout(cHold) }, true);
  W.Fix = { log: function(){ sendUp('fixlog', {t: Date.now(), kind: 'log', from: myTag, msg: fmtArgs(arguments)}) }, show: function(){ sendUp('fixopen', 1) }, open: function(){ sendUp('fixopen', 2) } };
  return;
}

/* ===== Root Window Inspector & Log Aggregator ===== */
var listeners = new Map();
var Fix = W.Fix = W.FixInspector = {
  logs: logs,
  on: function(evt, fn){
    if(!listeners.has(evt)){ listeners.set(evt, new Set()) }
    listeners.get(evt).add(fn);
    return function(){ var s = listeners.get(evt); s && s.delete(fn) };
  },
  emit: function(evt, data){
    var s = listeners.get(evt);
    if(s){ s.forEach(function(fn){ try{ fn(data) }catch(e){} }) }
  },
  show: function(){ showBubble() },
  hide: function(){ hideAll() },
  open: function(tab){ showBubble(); openPanel(tab || 'logs') },
  clear: function(){ logs.length = 0; picked.clear(); lastPick = -1; refreshLogsUI() }
};

function pushLog(entry){
  logs.push(entry);
  Fix.emit('log', entry);
  refreshLogsUI();
}

// Immediately capture root console + errors before DOM or activation.
hookWin(W, 'root');

function hookFrame(fr){
  if(!fr || 'IFRAME' !== fr.tagName){ return }
  var attach = function(){
    try{
      if(fr.contentWindow){
        var tag = fr.name || (fr.getAttribute('src') || '').split('?')[0].split('/').pop() || 'frame';
        hookWin(fr.contentWindow, tag);
        if(!fr.contentWindow._fixScroll){
          fr.contentWindow._fixScroll = 1;
          fr.contentWindow.addEventListener('scroll', onScroll, {capture: true, passive: true});
          if(fr.contentDocument){ fr.contentDocument.addEventListener('scroll', onScroll, {capture: true, passive: true}) }
        }
      }
    }catch(e){}
  };
  attach();
  if(!fr._fixBound){ fr._fixBound = 1; fr.addEventListener('load', attach) }
}

if(W.kit && kit.ear){
  kit.ear('fixlog', function(e){ var d = e.detail; if(d && d.msg !== undefined){ pushLog(d) } });
  kit.ear('fixopen', function(e){ showBubble(); if(e.detail === 2){ openPanel('logs') } });
  kit.ear('join>iframe', function(e){ hookFrame(e.target) });
}
W.addEventListener('message', function(e){
  if(W === e.source || (e.origin !== (DEV ? 'null' : location.origin))){ return }
  var d = e.data; if(!d){ return }
  if('fixlog' === d.type && d.detail && !W.kit){ pushLog(d.detail) }
  if('fixopen' === d.type && !W.kit){ showBubble(); if(d.detail === 2){ openPanel('logs') } }
});

var state = {
  visible: false,
  panel: false,
  tab: 'logs',
  dragging: false,
  pointerId: null,
  x: Math.round((W.innerWidth || 360) * 0.72),
  y: Math.round((W.innerHeight || 640) * 0.42),
  vx: 0, vy: 0, lastT: 0,
  z: 0,
  stack: [],
  sel: null,
  dimmed: new Set(),
  g: { taps: 0, lastTap: 0, hold: 0, sx: 0, sy: 0, lx: 0, ly: 0, gx: 0, gy: 0, lock: null, slide: false, onBub: false, onHalo: false }
};

var CSS_TEXT = [
  '#fixroot{position:fixed;inset:0;pointer-events:none;z-index:2147483646;--fixsz:46px;--fixhalo:140px;font:13px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace}',
  '#fixbub{position:fixed;left:0;top:0;width:var(--fixsz);height:var(--fixsz);pointer-events:auto;z-index:2147483647;display:none;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;border-radius:0 50% 50% 50%;background:rgba(255,255,255,.08);box-shadow:0 0 0 1.5px rgba(255,255,255,.6),0 4px 16px rgba(0,0,0,.35);backdrop-filter:invert(1) blur(1px);-webkit-backdrop-filter:invert(1) blur(1px)}',
  '#fixbub.active{cursor:grabbing;box-shadow:0 0 0 2px #38bdf8,0 6px 24px rgba(0,0,0,.5)}',
  '#fixbub::after{content:"";position:absolute;left:50%;top:50%;width:var(--fixhalo);height:var(--fixhalo);transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,rgba(56,189,248,.16) 0%,transparent 70%);opacity:0;pointer-events:none;transition:opacity .2s}',
  '#fixbub.active::after{opacity:1}',
  '@keyframes fixspin{to{filter:hue-rotate(360deg)}}',
  '#fixout{position:fixed;pointer-events:none;z-index:2147483645;display:none;border-radius:6px;box-shadow:0 0 0 1px rgba(0,0,0,.55),inset 0 0 0 1px rgba(255,255,255,.55);background:transparent}',
  '#fixout::before{content:"";position:absolute;inset:-3px;padding:3px;border-radius:8px;background:conic-gradient(from 0deg,#ff3b30,#ff9500,#ffcc00,#34c759,#00c7be,#007aff,#af52de,#ff2d55,#ff3b30);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;filter:drop-shadow(0 0 1px rgba(0,0,0,.85));animation:fixspin 2.2s linear infinite}',
  '#fixtag{position:absolute;left:0;top:-22px;max-width:85vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:2px 7px;border-radius:5px;background:#0f172a;color:#f8fafc;font:600 11px/1.3 ui-monospace,Menlo,monospace;box-shadow:0 2px 8px rgba(0,0,0,.35)}',
  '#fixpanel{position:fixed;inset:0;z-index:2147483647;display:none;flex-direction:column;background:rgba(15,23,42,.95);color:#f1f5f9;font:13px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);translate:0 calc(var(--key,0px) * -1)}',
  '#fixpanel .fhdr{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:10px 12px;background:#020617;border-bottom:1px solid #334155}',
  '#fixpanel .ftitle{flex:1 1 140px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#38bdf8}',
  '#fixpanel button{appearance:none;-webkit-appearance:none;flex:0 0 auto;width:auto;white-space:nowrap;min-height:36px;padding:4px 10px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font:600 12px/1 ui-monospace,Menlo,monospace;cursor:pointer;margin:0}',
  '#fixpanel .ftabs{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px;background:#0f172a;border-bottom:1px solid #1e293b}',
  '#fixpanel button.on{background:#0284c7;border-color:#38bdf8;color:#fff}',
  '#fixpanel .fbody{flex:1 1 auto;overflow:auto;padding:10px 12px;overscroll-behavior:contain;user-select:text;-webkit-user-select:text}',
  '#fixpanel .frow{display:grid;grid-template-columns:minmax(100px,42%) 1fr;gap:8px;align-items:center;padding:6px 0;border-bottom:1px dashed #1e293b}',
  '#fixpanel .frow.click{cursor:pointer}#fixpanel .frow.cur{background:rgba(56,189,248,.16)}',
  '#fixpanel label{color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}',
  '#fixpanel input{width:100%;min-height:34px;padding:4px 8px;border-radius:6px;border:1px solid #334155;background:#020617;color:#f8fafc;font:inherit;text-align:left;margin:0}',
  '#fixpanel .flog{padding:5px 7px;border-bottom:1px solid #1e293b;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;cursor:pointer}',
  '#fixpanel .flog.pick{background:rgba(56,189,248,.22);border-left:3px solid #38bdf8}',
  '#fixpanel .flog.warn{color:#fbbf24;background:rgba(251,191,36,.08)}',
  '#fixpanel .flog.error{color:#f87171;background:rgba(248,113,113,.12)}',
  '#fixpanel .feval{display:flex;gap:6px;padding:8px 12px;background:#020617;border-top:1px solid #334155}',
  '#fixpanel .feval input{flex:1 1 0;min-width:0}',
  '#fixpanel h4{margin:12px 0 6px;color:#94a3b8;font-size:11px;text-transform:uppercase;letter-spacing:.08em}'
].join('\n');

function el(tag, cls, txt){
  var n = D.createElement(tag);
  if(cls){ n.className = cls }
  if(txt !== undefined){ n.textContent = txt }
  return n;
}

function ensureUI(){
  if(ui || !D.body){ return }
  var st = D.createElement('style'); st.id = 'fixcss'; st.textContent = CSS_TEXT;
  (D.head || D.documentElement).appendChild(st);

  var root = el('div'); root.id = 'fixroot';
  var out = el('div'); out.id = 'fixout';
  var tag = el('div'); tag.id = 'fixtag';
  out.appendChild(tag);
  var bub = el('div'); bub.id = 'fixbub';
  root.appendChild(out); root.appendChild(bub);

  var panel = el('div'); panel.id = 'fixpanel';
  var hdr = el('div', 'fhdr');
  var title = el('div', 'ftitle', 'Fix Inspector');
  var bUp = el('button', '', 'Z Up');
  var bDn = el('button', '', 'Z Dn');
  var bCur = el('button', '', 'Cursor');
  var bCls = el('button', '', 'Close');
  hdr.append(title, bUp, bDn, bCur, bCls);

  var tabs = el('div', 'ftabs');
  var tLogs = el('button', 'on', 'Logs (0)');
  var tCss = el('button', '', 'CSS');
  var tDom = el('button', '', 'DOM');
  var bRng = el('button', '', 'Range');
  var bCopy = el('button', '', 'Copy');
  var bAi = el('button', '', 'Copy AI');
  var bClr = el('button', '', 'Clear');
  tabs.append(tLogs, tCss, tDom, bRng, bCopy, bAi, bClr);

  var body = el('div', 'fbody');
  var evalBar = el('form', 'feval');
  var evalIn = el('input'); evalIn.placeholder = 'JS eval ($0 = selected element)...';
  var evalGo = el('button', '', 'Run'); evalGo.type = 'submit';
  evalBar.append(evalIn, evalGo);

  panel.append(hdr, tabs, body, evalBar);
  D.body.append(root, panel);

  function selectedLogs(){
    if(!picked.size){ return logs }
    var out = [], i = 0;
    for(; i < logs.length; i++){ if(picked.has(i)){ out.push(logs[i]) } }
    return out;
  }
  function clip(txt, label){
    try{ navigator.clipboard && navigator.clipboard.writeText(txt) }catch(e){}
    pushLog({t: Date.now(), kind: 'log', from: 'fix', msg: label});
  }
  function buildAiDump(){
    var sel = state.sel || D.body, item = state.stack[state.z] || {el: sel, frame: ''};
    var out = ['## Fix Debug Snapshot',
      '- URL: ' + location.href,
      '- Viewport: ' + W.innerWidth + 'x' + W.innerHeight + ' | mood=' + (D.documentElement.getAttribute('mood') || '') + ' | --key=' + (W.getComputedStyle(D.documentElement).getPropertyValue('--key').trim() || '0px')];
    if(sel){
      var box = sel.getBoundingClientRect(), cs = sel.ownerDocument.defaultView.getComputedStyle(sel);
      out.push('- Selected: ' + describeEl(item) + ' (' + Math.round(box.left) + ',' + Math.round(box.top) + ' ' + Math.round(box.width) + 'x' + Math.round(box.height) + ')');
      if(sel.style && sel.style.cssText){ out.push('- Inline CSS: ' + sel.style.cssText) }
      out.push('- Computed: display=' + cs.display + '; position=' + cs.position + '; font=' + cs.fontSize + '/' + cs.lineHeight + '; color=' + cs.color + '; bg=' + cs.backgroundColor);
    }
    if(state.stack.length){
      out.push('- Z-Stack: ' + state.stack.slice(0, 8).map(function(s, i){ return (i + 1) + ':' + describeEl(s) }).join(' | '));
    }
    var list = selectedLogs();
    out.push('- Logs (' + list.length + (picked.size ? ' selected of ' + logs.length : ' total') + '):');
    list.forEach(function(l){ out.push('[' + (l.from || 'root') + ' ' + (l.kind || 'log') + '] ' + l.msg) });
    return out.join('\n');
  }

  bUp.onclick = function(){ stepZ(1) };
  bDn.onclick = function(){ stepZ(-1) };
  bCur.onclick = function(){ closePanel(); showBubble() };
  bCls.onclick = function(){ closePanel() };
  tLogs.onclick = function(){ setTab('logs') };
  tCss.onclick = function(){ setTab('css') };
  tDom.onclick = function(){ setTab('dom') };
  bClr.onclick = function(){ Fix.clear() };
  bRng.onclick = function(){ rangeMode = !rangeMode; bRng.className = rangeMode ? 'on' : '' };
  bCopy.onclick = function(){
    var list = selectedLogs();
    var txt = list.map(function(l){ return '[' + l.from + ' ' + l.kind + '] ' + l.msg }).join('\n');
    clip(txt, 'Copied ' + list.length + ' log line(s)' + (picked.size ? ' (picked)' : '') + '.');
  };
  bAi.onclick = function(){
    var dump = buildAiDump(), list = selectedLogs();
    clip(dump, 'Copied AI snapshot (' + list.length + ' logs + element/CSS/Z-stack).');
  };
  evalBar.onsubmit = function(ev){
    ev.preventDefault();
    var code = (evalIn.value || '').trim(); if(!code){ return }
    evalIn.value = '';
    pushLog({t: Date.now(), kind: 'log', from: 'eval>', msg: code});
    try{
      var fn = new Function('$0', 'Fix', 'kit', 'return (' + code + ')');
      var res = fn(state.sel, Fix, W.kit);
      pushLog({t: Date.now(), kind: 'log', from: 'eval=', msg: fmtArgs([res])});
    }catch(e){
      try{
        var fn2 = new Function('$0', 'Fix', 'kit', code);
        var res2 = fn2(state.sel, Fix, W.kit);
        pushLog({t: Date.now(), kind: 'log', from: 'eval=', msg: fmtArgs([res2])});
      }catch(e2){
        pushLog({t: Date.now(), kind: 'error', from: 'eval!', msg: '' + (e2 && e2.message || e2)});
      }
    }
    setTab('logs');
  };

  bub.addEventListener('pointerdown', onBubDown);
  ui = { root: root, out: out, tag: tag, bub: bub, panel: panel, title: title, body: body, tLogs: tLogs, tCss: tCss, tDom: tDom };
  D.querySelectorAll('iframe').forEach(hookFrame);
  updateBub();
  refreshTabs();
}

function collectAt(doc, x, y, depth){
  var list = [], arr, i, item, fr, r;
  try{ arr = doc.elementsFromPoint(x, y) }catch(e){ return list }
  for(i = 0; i < arr.length; i++){
    item = arr[i];
    if(ui && (item === ui.bub || item === ui.out || item === ui.root || item === ui.panel || ui.root.contains(item) || ui.panel.contains(item))){ continue }
    list.push({el: item, frame: doc === D ? '' : (doc._fixName || 'iframe')});
    if('IFRAME' === item.tagName && depth < 4){
      try{
        if(item.contentDocument){
          item.contentDocument._fixName = item.name || (item.getAttribute('src') || '').split('?')[0].split('/').pop() || 'iframe';
          r = item.getBoundingClientRect();
          list = collectAt(item.contentDocument, x - r.left, y - r.top, depth + 1).concat(list);
        }
      }catch(e){}
    }
  }
  return list;
}

function describeEl(item){
  if(!item || !item.el){ return '' }
  var e = item.el, id = e.id ? '#' + e.id : '';
  var cls = e.classList && e.classList.length ? '.' + [].slice.call(e.classList, 0, 3).join('.') : '';
  return (item.frame ? '[' + item.frame + '] ' : '') + e.tagName.toLowerCase() + id + cls;
}

function globalRect(el){
  var r = el.getBoundingClientRect(), dx = 0, dy = 0, w = el.ownerDocument.defaultView;
  try{
    while(w && w !== W && w.frameElement){
      var fr = w.frameElement.getBoundingClientRect();
      dx += fr.left; dy += fr.top; w = w.parent;
    }
  }catch(e){}
  return {left: r.left + dx, top: r.top + dy, width: r.width, height: r.height};
}

function clearDim(){
  state.dimmed.forEach(function(e){
    if(e && e.style){ e.style.opacity = e.dataset.fixOp || ''; delete e.dataset.fixOp }
  });
  state.dimmed.clear();
}

function dimAbove(stack, idx){
  for(var i = 0; i < idx; i++){
    var e = stack[i] && stack[i].el;
    if(!e || e === e.ownerDocument.documentElement || e === e.ownerDocument.body || !e.style){ continue }
    if(!state.dimmed.has(e)){
      state.dimmed.add(e); e.dataset.fixOp = e.style.opacity || ''; e.style.opacity = '0.25';
    }
  }
}

function updateBub(){
  if(!ui){ return }
  ui.bub.style.left = state.x + 'px';
  ui.bub.style.top = state.y + 'px';
  ui.bub.style.transform = 'translate(-50%,-50%) scale(' + (1 + state.z * 0.02) + ')';
}

function syncOut(){
  if(!ui || !state.visible || !state.sel || !state.sel.isConnected){ if(ui){ ui.out.style.display = 'none' } return }
  var box = globalRect(state.sel);
  ui.out.style.display = 'block';
  ui.out.style.left = box.left + 'px'; ui.out.style.top = box.top + 'px';
  ui.out.style.width = Math.max(2, box.width) + 'px'; ui.out.style.height = Math.max(2, box.height) + 'px';
}

var sraf = 0;
function onScroll(){
  if(!state.visible || !state.sel || sraf){ return }
  sraf = requestAnimationFrame(function(){ sraf = 0; syncOut() });
}

function updateSelection(){
  if(!ui || !state.visible){ return }
  var r = ui.bub.getBoundingClientRect();
  var tx = r.left + r.width * 0.15, ty = r.top + r.height * 0.15; // teardrop tip points top-left
  var stack = collectAt(D, tx, ty, 0);
  state.stack = stack;
  var idx = Math.min(Math.max(state.z, 0), Math.max(0, stack.length - 1));
  state.z = idx;
  var item = stack[idx] || null, target = item && item.el || null;
  if(target !== state.sel){
    clearDim(); state.sel = target;
    if(target){ dimAbove(stack, idx) }
  }
  if(!item){ ui.out.style.display = 'none'; return }
  syncOut();
  ui.tag.textContent = describeEl(item) + (stack.length > 1 ? ' (z ' + (idx + 1) + '/' + stack.length + ')' : '');
  ui.title.textContent = ui.tag.textContent;
}

function stepZ(delta){
  if(!state.stack.length){ return }
  state.z = Math.min(Math.max(state.z + delta, 0), state.stack.length - 1);
  updateBub(); updateSelection();
  if(state.panel){ renderBody() }
}

function moveTo(x, y){
  var w = W.innerWidth || 360, h = W.innerHeight || 640;
  if(x < 12){ x = 12; state.vx = Math.abs(state.vx) * 0.5 }
  else if(x > w - 12){ x = w - 12; state.vx = -Math.abs(state.vx) * 0.5 }
  if(y < 12){ y = 12; state.vy = Math.abs(state.vy) * 0.5 }
  else if(y > h - 12){ y = h - 12; state.vy = -Math.abs(state.vy) * 0.5 }
  state.x = x; state.y = y;
  updateBub(); updateSelection();
}

function fling(){
  raf = 0;
  if(state.dragging || !state.visible){ return }
  state.vx *= 0.92; state.vy *= 0.92;
  if(Math.abs(state.vx) < 0.08 && Math.abs(state.vy) < 0.08){ state.vx = state.vy = 0; return }
  moveTo(state.x + state.vx * 16, state.y + state.vy * 16);
  raf = requestAnimationFrame(fling);
}

function showBubble(){
  ensureUI(); if(!ui){ return }
  state.visible = true;
  ui.bub.style.display = 'block';
  updateBub(); updateSelection();
  Fix.emit('show', state);
}
function hideAll(){
  state.visible = false; state.panel = false;
  clearDim(); cancelAnimationFrame(raf);
  if(ui){ ui.bub.style.display = 'none'; ui.out.style.display = 'none'; ui.panel.style.display = 'none' }
  Fix.emit('hide', state);
}
function openPanel(tab){
  ensureUI(); if(!ui){ return }
  state.panel = true; if(tab){ state.tab = tab }
  ui.panel.style.display = 'flex';
  refreshTabs(); renderBody();
}
function closePanel(){
  state.panel = false;
  if(ui){ ui.panel.style.display = 'none' }
}

function refreshTabs(){
  if(!ui){ return }
  ui.tLogs.textContent = 'Logs (' + logs.length + ')';
  ui.tLogs.className = state.tab === 'logs' ? 'on' : '';
  ui.tCss.className = state.tab === 'css' ? 'on' : '';
  ui.tDom.className = state.tab === 'dom' ? 'on' : '';
}
function setTab(t){ state.tab = t; refreshTabs(); renderBody() }
function refreshLogsUI(){
  if(!ui){ return }
  ui.tLogs.textContent = 'Logs (' + logs.length + ')';
  if(state.panel && state.tab === 'logs'){ renderBody() }
}

function renderBody(){
  if(!ui || !state.panel){ return }
  var body = ui.body;
  while(body.firstChild){ body.removeChild(body.firstChild) }

  if('logs' === state.tab){
    if(!logs.length){ body.appendChild(el('div', 'flog', 'No console logs or errors yet.')); return }
    for(var i = logs.length - 1; i >= 0; i--){
      (function(idx){
        var l = logs[idx], row = el('div', 'flog ' + (l.kind || '') + (picked.has(idx) ? ' pick' : ''), '[' + (l.from || 'root') + ' ' + (l.kind || 'log') + '] ' + l.msg);
        row.onclick = function(ev){
          if((ev.shiftKey || rangeMode) && lastPick >= 0){
            var lo = Math.min(lastPick, idx), hi = Math.max(lastPick, idx);
            for(var k = lo; k <= hi; k++){ picked.add(k) }
          } else if(picked.has(idx)){ picked.delete(idx) }
          else { picked.add(idx) }
          lastPick = idx;
          renderBody();
        };
        body.appendChild(row);
      }(i));
    }
    body.scrollTop = 0;
    return;
  }

  var target = state.sel || D.body;
  if(!target){ body.appendChild(el('div', 'flog', 'No element selected.')); return }

  if('css' === state.tab){
    body.appendChild(el('h4', '', 'Inline Styles (editable)'));
    var i, p, addRow = el('div', 'frow');
    addRow.appendChild(el('label', '', '+ add property'));
    var addIn = el('input'); addIn.placeholder = 'color: #fff';
    addIn.onchange = function(){
      var raw = (addIn.value || '').trim(), idx = raw.indexOf(':');
      if(idx > 0){ target.style.setProperty(raw.slice(0, idx).trim(), raw.slice(idx + 1).trim()); addIn.value = ''; updateSelection(); renderBody() }
    };
    addRow.appendChild(addIn); body.appendChild(addRow);

    var props = [];
    for(i = 0; i < target.style.length; i++){ p = target.style[i]; props.push([p, target.style.getPropertyValue(p)]) }
    props.sort(function(a, b){ return a[0].localeCompare(b[0]) });
    props.forEach(function(pair){
      var r = el('div', 'frow');
      r.appendChild(el('label', '', pair[0]));
      var inp = el('input'); inp.value = pair[1];
      inp.onchange = function(){ target.style.setProperty(pair[0], inp.value); updateSelection() };
      r.appendChild(inp); body.appendChild(r);
    });

    body.appendChild(el('h4', '', 'Computed Style'));
    try{
      var cs = target.ownerDocument.defaultView.getComputedStyle(target);
      ['display', 'position', 'width', 'height', 'margin', 'padding', 'font-size', 'line-height', 'color', 'background-color', 'z-index'].forEach(function(k){
        var r = el('div', 'frow'); r.appendChild(el('label', '', k));
        var inp = el('input'); inp.value = cs.getPropertyValue(k); inp.readOnly = true;
        r.appendChild(inp); body.appendChild(r);
      });
    }catch(e){}

    body.appendChild(el('h4', '', 'Matched Stylesheet Rules'));
    try{
      var sheets = target.ownerDocument.styleSheets, count = 0;
      for(var si = 0; si < sheets.length && count < 60; si++){
        var rules; try{ rules = sheets[si].cssRules }catch(e){ continue }
        if(!rules){ continue }
        for(var ri = 0; ri < rules.length && count < 60; ri++){
          var rule = rules[ri]; if(rule.type !== 1 || !rule.selectorText){ continue }
          try{
            if(target.matches(rule.selectorText)){
              var rr = el('div', 'frow'); rr.appendChild(el('label', '', rule.selectorText));
              var rin = el('input'); rin.value = rule.style.cssText; rin.readOnly = true;
              rr.appendChild(rin); body.appendChild(rr); count++;
            }
          }catch(e){}
        }
      }
    }catch(e){}
    return;
  }

  if('dom' === state.tab){
    body.appendChild(el('h4', '', 'Selected Element'));
    var box = target.getBoundingClientRect();
    [['tag', target.tagName.toLowerCase()], ['id', target.id || '-'], ['class', target.className || '-'],
     ['rect', Math.round(box.left) + ', ' + Math.round(box.top) + '  ' + Math.round(box.width) + 'x' + Math.round(box.height)],
     ['text', (target.textContent || '').trim().slice(0, 120)]
    ].forEach(function(pair){
      var r = el('div', 'frow'); r.appendChild(el('label', '', pair[0]));
      var inp = el('input'); inp.value = pair[1]; inp.readOnly = true; r.appendChild(inp); body.appendChild(r);
    });

    body.appendChild(el('h4', '', 'Elements Beneath Cursor (click to pick)'));
    state.stack.forEach(function(item, idx){
      var r = el('div', 'frow click' + (idx === state.z ? ' cur' : ''));
      r.appendChild(el('label', '', '#' + (idx + 1) + ' ' + (item.frame || 'root')));
      r.appendChild(el('div', '', describeEl(item)));
      r.onclick = function(){ state.z = idx; updateBub(); updateSelection(); renderBody() };
      body.appendChild(r);
    });
  }
}

/* ===== Gestures: triple-tap+hold, halo drag/fling, double-tap+slide-Y Z-step ===== */
function inHalo(x, y){ return Math.hypot(x - state.x, y - state.y) <= 75 }

function onBubDown(e){
  if(!state.visible || (e.pointerType === 'mouse' && e.button)){ return }
  e.preventDefault(); e.stopPropagation();
  startDrag(e, true, true);
}

function startDrag(e, onBub, onHalo){
  cancelAnimationFrame(raf);
  state.dragging = true; state.pointerId = e.pointerId;
  state.vx = state.vy = 0; state.lastT = performance.now();
  var g = state.g;
  g.sx = g.lx = e.clientX; g.sy = g.ly = e.clientY;
  g.gx = e.clientX - state.x; g.gy = e.clientY - state.y;
  g.lock = null; g.slide = false; g.onBub = onBub; g.onHalo = onHalo;
  if(ui){ ui.bub.classList.add('active'); try{ ui.bub.setPointerCapture(e.pointerId) }catch(err){} }
}

D.addEventListener('pointerdown', function(e){
  if(e.defaultPrevented || (e.pointerType === 'mouse' && e.button)){ return }
  if(ui && ui.panel && ui.panel.contains(e.target)){ return }
  var g = state.g, now = performance.now();
  g.taps = (now - g.lastTap < 400) ? g.taps + 1 : 1; g.lastTap = now;
  if(state.visible && inHalo(e.clientX, e.clientY)){
    startDrag(e, ui && (e.target === ui.bub || ui.bub.contains(e.target)), true);
    return;
  }
  if(g.taps >= 3){
    clearTimeout(g.hold);
    g.hold = setTimeout(function(){ g.taps = 0; state.visible ? hideAll() : showBubble() }, 450);
  }
}, true);

D.addEventListener('pointermove', function(e){
  if(!state.dragging || e.pointerId !== state.pointerId){ return }
  var now = performance.now(), dt = Math.max(1, now - state.lastT);
  state.vx = state.vx * 0.55 + ((e.clientX - state.g.lx) / dt) * 0.45;
  state.vy = state.vy * 0.55 + ((e.clientY - state.g.ly) / dt) * 0.45;
  state.lastT = now; state.g.lx = e.clientX; state.g.ly = e.clientY;
  moveTo(e.clientX - state.g.gx, e.clientY - state.g.gy);
  var g = state.g;
  if(g.taps >= 2 && g.onHalo){
    var dx = e.clientX - g.sx, dy = e.clientY - g.sy;
    if(!g.lock && Math.abs(dx) + Math.abs(dy) > 8){ g.lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; g.slide = true }
    if('y' === g.lock && Math.abs(dy) > 18){ g.sy = e.clientY; stepZ(dy < 0 ? 1 : -1) }
  }
  e.preventDefault();
}, {passive: false});

function endDrag(e){
  clearTimeout(state.g.hold);
  if(!state.dragging || e.pointerId !== state.pointerId){ return }
  state.dragging = false; state.pointerId = null;
  if(ui){ ui.bub.classList.remove('active'); try{ ui.bub.releasePointerCapture(e.pointerId) }catch(err){} }
  var g = state.g, dist = Math.hypot(g.lx - g.sx, g.ly - g.sy);
  if(g.onBub && dist < 7 && !g.slide){ openPanel(); return }
  if(Math.hypot(state.vx, state.vy) > 0.15){ raf = requestAnimationFrame(fling) }
}
D.addEventListener('pointerup', endDrag, true);
D.addEventListener('pointercancel', endDrag, true);

D.addEventListener('keydown', function(e){
  if(e.altKey && e.shiftKey && ('f' === e.key || 'F' === e.key)){
    e.preventDefault();
    state.panel ? closePanel() : (state.visible ? openPanel() : showBubble());
  }
});
W.addEventListener('scroll', onScroll, {capture: true, passive: true});
D.addEventListener('scroll', onScroll, {capture: true, passive: true});
W.addEventListener('resize', function(){ if(state.visible){ moveTo(state.x, state.y) } });
D.addEventListener('DOMContentLoaded', function(){ D.querySelectorAll('iframe').forEach(hookFrame) });
}(window, document));
