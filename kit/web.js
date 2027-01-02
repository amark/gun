/* gun/kit/web.js: layered web component runtime (file:// + HTTP safe, zero innerHTML).
   Layers: core -> size -> mood -> vars -> frame -> http -> nav */

/* ===== layer: core (boilerplate, auto-css, iframe bus, ear/say/up, phone debug) ===== */
;(function(W, D){
var ON = 'addEventListener', HI = 'createElement', U, DEV = ('file:' === location.protocol);
var R = D.documentElement, me = D.currentScript, base = (me && me.src || '').replace(/[^\/]+$/, '');
var kit = W.kit = W.kit || function(){};
kit.ears = kit.ears || {}; kit.q = kit.q || {}; kit.views = kit.views || new Map();

function meta(n, c, keep){
  var m = D.querySelector('meta[name="' + n + '"]');
  if(!m){ m = Object.assign(D[HI]('meta'), {name: n}); D.head.appendChild(m) }
  else if(keep){ return m }
  m.content = c; return m;
}
if(W.parent !== W){ R.classList.add('part') }
(function(v, c){
  c = (v && v.content) || 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-visual';
  if(!/viewport-fit/.test(c)){ c += ', viewport-fit=cover' }
  if(!/interactive-widget/.test(c)){ c += ', interactive-widget=resizes-visual' }
  meta('viewport', c);
}(D.querySelector('meta[name="viewport"]')));
if(W.parent === W){
  meta('mobile-web-app-capable', 'yes', 1);
  meta('apple-mobile-web-app-capable', 'yes', 1);
  meta('apple-mobile-web-app-status-bar-style', 'black-translucent', 1);
}
if(me){
  if(me.className){ me.className.trim().split(/\s+/).forEach(function(c){ if(c){ R.classList.add(c) } }) }
  if(me.hasAttribute('dir')){ R.setAttribute('dir', me.getAttribute('dir')) }
  ['hue', 'mood', 'ash', 'size', 'hit', 'gap', 'sap', 'time'].forEach(function(k){
    if(me.hasAttribute(k)){ R.style.setProperty('--' + k, me.getAttribute(k)) }
  });
  var firstCss = D.head.querySelector('style,link[rel~="stylesheet"]');
  if(base && !me.hasAttribute('dull') && !D.querySelector('link[rel~="stylesheet"][href*="web.css"]')){
    var lk = Object.assign(D[HI]('link'), {rel: 'stylesheet', href: base + 'web.css'});
    lk.onload = function(){ kit.mood && kit.mood(); kit.vars && kit.vars.sync && kit.vars.sync() };
    D.head.insertBefore(lk, firstCss);
  }
  if(base && (me.hasAttribute('aim') || /\baim\b/.test(me.getAttribute('use') || ''))){
    if(!D.querySelector('link[href*="aim.css"]')){ D.head.insertBefore(Object.assign(D[HI]('link'), {rel: 'stylesheet', href: base + 'aim.css'}), firstCss) }
    if(!D.querySelector('script[src*="aim.js"]')){ D.head.appendChild(Object.assign(D[HI]('script'), {src: base + 'aim.js', defer: true})) }
  }
  if(base && !me.hasAttribute('nofeel') && !D.querySelector('script[src*="feel.js"]')){ // uniform spring + haptics (kit/feel.js)
    D.head.appendChild(Object.assign(D[HI]('script'), {src: base + 'feel.js', defer: true}));
  }
  if(base && (me.hasAttribute('fix') || /\bfix\b/.test(me.getAttribute('use') || ''))){
    if(!D.querySelector('script[src*="fix.js"]')){ D.head.appendChild(Object.assign(D[HI]('script'), {src: base + 'fix.js'})) }
  }
  if(base && (me.hasAttribute('pen') || /\bpen\b/.test(me.getAttribute('use') || ''))){
    if(!D.querySelector('script[src*="pen.js"]')){ D.head.appendChild(Object.assign(D[HI]('script'), {src: base + 'pen.js', defer: true})) }
  }
  if(me.hasAttribute('dom') || /\bdom\b/.test(me.getAttribute('use') || '')){
    // Inlined from kit/dom.js — all edits MUST update kit/dom.js first, then sync here.
    (function(){
      var dom = HTMLElement.prototype, doms = NodeList.prototype, all = function(t,e){ (t.forEach?t:[t]).forEach(e); return t; }
      dom.all = function(q){ return this.querySelectorAll(q) };
      dom.new = function(t){ return (this.all(t)[0]||document.createElement(t)).cloneNode(1); };
      dom.ear =doms.ear= function(e,h){ return all(this,v=>{ (e+'').split(' ').forEach(n=>{ n && v.addEventListener(n,h) }) }) };
      dom.tag =doms.tag= function(c,s){ return all(this,v=>{v.classList[s?(s>0?'add':'remove'):'toggle'](c)}) };
      dom.pin =doms.pin= function(t,p,m,s){ p = p||0.1; if(p.pin){ p.pin(this,t); return this }
        m = {'-1':'beforebegin','-0.1':'afterbegin','0.1':'beforeend','1':'afterend'};
        return all(this,(v,i,a)=>{all(t,e=>{ v.insertAdjacentElement(m[p]||m[0.1],e) })});
      }

      dom.up =doms.up= function(q,l){ if(!q){ return this.parentNode }; // deprecate in favor of .closest()
        l = []; all(this,v=>{ while(v && v !== document){
          if(v.matches && v.matches(q)){ break }
          v = v.parentNode;
        }; l.push(v);
      }); return l };
    }());
  }
  if(!DEV && (me.hasAttribute('manifest') || me.hasAttribute('app')) && !D.querySelector('link[rel="manifest"]')){ // manifest or app attribute: installable web app manifest (page-relative ./manifest.json by default)
    D.head.appendChild(Object.assign(D[HI]('link'), {rel: 'manifest', href: me.getAttribute('manifest') || me.getAttribute('app') || './manifest.json'}));
  }
  if(!DEV && me.hasAttribute('sw') && navigator.serviceWorker && navigator.serviceWorker.register){
    var swu = me.getAttribute('sw') || './sw.js';
    (navigator.serviceWorker.getRegistration ? navigator.serviceWorker.getRegistration('./') : Promise.resolve()).catch(function(){}).then(function(reg){ // skip if this scope is already registered
      if(reg && (reg.active || reg.installing || reg.waiting)){ return }
      return navigator.serviceWorker.register(swu, {scope: './'}).catch(function(){});
    });
  }
  if(!DEV && (me.hasAttribute('manifest') || me.hasAttribute('app'))){ // home screen icon: default ./icon.png unless the page brings its own apple-touch-icon link
    var touchIcon = function(){
      if(!D.querySelector('link[rel~="icon"]')){ D.head.appendChild(Object.assign(D[HI]('link'), {rel: 'icon', href: './icon.png'})) }
      if(!D.querySelector('link[rel~="apple-touch-icon"], link[rel~="apple-touch-icon-precomposed"]')){ D.head.appendChild(Object.assign(D[HI]('link'), {rel: 'apple-touch-icon', href: './icon.png'})) }
    };
    if('loading' === D.readyState){ D[ON]('DOMContentLoaded', touchIcon) } else { touchIcon() }
  }
}
(function(s){
  if(W.parent === W){ s['overscroll-behavior-y'] = 'contain'; s['background-color'] = 'var(--fill, var(--base))' }
  else { s.overflowX = 'clip'; s.overflowY = 'visible'; s['overscroll-behavior-y'] = 'auto' }
}(R.style));

if(kit.ios = /iP(ad|hone|od)/.test(navigator.userAgent) || navigator.platform == 'MacIntel' && navigator.maxTouchPoints > 1){
  var loadBelt = function(){
    if(!base || D.querySelector('script[src*="belt.js"]')){ return }
    D.head.appendChild(Object.assign(D[HI]('script'), {src: base + 'belt.js', defer: true}));
  };
  if(me && me.hasAttribute('belt')){ loadBelt() }
  else { D[ON]('DOMContentLoaded', function(){ if(D.querySelector('kit')){ loadBelt() } }) }
}

kit.ear = function(h, e, v){
  (v = v || W)[ON](e = (h.call ? (h.where = e) : (e.where = h, (h = e).where)) || '', h);
  v.tagName === 'IFRAME' && v.contentWindow && kit.views.set(v.contentWindow, v);
  kit.ears[e] = 1;
  h.off = function(){ v.removeEventListener(e, h) }; W === v && kit.up(e, 'ear');
  if(kit.q[e]){ var q = kit.q[e]; kit.q[e] = null; q.forEach(function(m){ kit.say(m.d, e, v, m.s) }) }
  return h;
};
kit.say = function(d, e, v, s){
  e = e || ''; v = v || W;
  v.tagName === 'IFRAME' && v.contentWindow && kit.views.set(v.contentWindow, v);
  if(v === W && !kit.ears[e]){
    var qi = {d: d, s: s}; (kit.q[e] = kit.q[e] || []).push(qi);
    setTimeout(function(){ if(kit.q[e]){ var x = kit.q[e].indexOf(qi); if(x > -1){ kit.q[e].splice(x, 1) } } }, 9999);
  }
  var ev = new CustomEvent(e, {detail: d, bubbles: true, cancelable: true});
  v.dispatchEvent(ev);
  (!s && W === v || s === 1 && !ev.defaultPrevented) && kit.up(d, e);
  if(v.tagName === 'IFRAME'){
    if(kit._echo && kit._echo.i === v && kit._echo.t === e){ return }
    var send = function(){ if(send.off){ send.off() } if(v.contentWindow){ v.contentWindow.postMessage({data: d, type: e, wrap: -1}, DEV ? '*' : location.origin) } };
    if(v.readyState){ send() } else { kit.ear('ready', send, v) }
  }
};
kit.up = function up(data, type){
  if(W === W.parent || U === data || 'message' == type){ return }
  W.parent.postMessage({detail: data, type: type, wrap: 1}, DEV ? '*' : location.origin);
};
W[ON]('message', function(eve, data, i){
  if(W === eve.source){ return }
  if(eve.origin !== (DEV ? 'null' : location.origin)){
    eve.preventDefault(); eve.stopImmediatePropagation(); eve.stopPropagation(); return;
  }
  if(U === (data = eve.data || eve.detail)){ return }
  if(data && ('kit:vars' === data.type || 'kit:vars?' === data.type || 'kit:skim' === data.type)){ return }
  if(!(i = kit.views.get(eve.source))){
    try{ i = eve.source.frameElement }catch(e){}
    if(i && i.ownerDocument !== D){ i = null }
    if(i){ kit.views.set(eve.source, i); if(kit.frame){ kit.frame.lockScroll(i); kit.frame.refresh() } }
    else { if(eve.source !== W.parent){ return } kit.say(data.data || data.detail, data.type, 0, data.wrap || -1); return }
  }
  if(i.hasAttribute('sandbox') && !i.sandbox.contains('allow-same-origin')){ return }
  i.readyState = 1;
  if(kit.frame && !kit.frame.pass(i, 'ear' === data.type ? (data.detail || data.data) : data.type)){ return }
  if('ear' == data.type){
    var t = data.detail || data.data, set = i.ears || (i.ears = new Set());
    if(set.has(t)){ return } set.add(t);
    kit.ear(t, function hear(eve){ if(!(i || '').contentWindow){ hear.off(); return } if(eve.defaultPrevented || kit._echo && kit._echo.i === i && kit._echo.t === eve.type){ return } if(((eve.target || '').tagName) === 'IFRAME'){ return } i.contentWindow.postMessage({data: eve.detail || eve.data, type: eve.type, wrap: -1}, DEV ? '*' : location.origin) });
    return;
  }
  kit._echo = {i: i, t: data.type}; kit.say(data.data || data.detail, data.type, i, data.wrap || 1); kit._echo = null;
});
}(window, document));

/* ===== layer: size (intrinsic iframe ResizeObserver + DOM join events) ===== */
;(function(W, D){
var U, kit = W.kit;
kit.size = function(e, b, h){
  b = ((e || [])[0] || '').borderBoxSize || ''; h = (b[0] || b).blockSize;
  if(U === h){ h = D.body ? D.body.getBoundingClientRect().height : 0 }
  return {height: Math.ceil(h)};
};
kit.watch = {};
kit.watch.resize = function(e, s){
  s = kit.size(e); if(s.height === kit.watch.last){ return }
  kit.watch.last = s.height; kit.up(s, 'style');
};
kit.watch.start = function(){
  if(!D.body || kit.watch.body === D.body || W === W.parent){ return }
  kit.watch.body = D.body; kit.watch.last = U;
  if(kit.watch.ro){ kit.watch.ro.disconnect() }
  if(W.ResizeObserver){ (kit.watch.ro = new ResizeObserver(kit.watch.resize)).observe(D.body) }
  else { kit.watch.resize() }
};
kit.watch.join = function(node, all, i){
  if(!node || !node.nodeName){ return }
  node.dispatchEvent(new CustomEvent('join>' + node.nodeName.toLowerCase(), {bubbles: true}));
  node.dispatchEvent(new CustomEvent('join', {bubbles: true}));
  all = node.querySelectorAll && node.querySelectorAll('*'); if(!all){ return }
  for(i = 0; i < all.length; i += 1){ kit.watch.join(all[i]) }
};
(kit.watch.observer = new MutationObserver(function(eve){
  var syncVars = 0;
  eve.forEach(function(changes){
    changes.addedNodes.forEach(function(node){
      kit.watch.join(node);
      if(node.nodeType === 1 && (node.tagName === 'IFRAME' || node.tagName === 'STYLE' || node.tagName === 'LINK' || (node.querySelector && node.querySelector('iframe')))){ syncVars = 1 }
    });
  });
  kit.watch.start();
  if(syncVars && kit.vars && kit.vars.sync){ kit.vars.sync() }
  if(W !== W.parent && !kit.watch.ro){ kit.watch.resize() }
})).observe(D.documentElement || D, {childList: true, subtree: true});
kit.watch.start();
kit.view = function(){
  if(kit.view.on){ return kit.view.sync && kit.view.sync() }
  var R = D.documentElement, raf = 0, ly = -1e9, lh = -1, lw = 0, baseH = 0, wins = [];
  function sync(){
    raf = 0;
    var vy = 0, vh = W.innerHeight || R.clientHeight || 800, vw = W.innerWidth || R.clientWidth || 0, w = W;
    if(W === W.parent){ vy = W.scrollY }
    else {
      try{
        while(w && w !== w.parent && w.frameElement){
          vy -= w.frameElement.getBoundingClientRect().top;
          w = w.parent;
          vh = w.innerHeight || vh;
          vw = w.innerWidth || vw;
          if(w.document && w.document.documentElement.classList.contains('roll')){ break }
        }
      }catch(e){ return }
    }
    if(vw && vw !== lw){ lw = vw; baseH = vh }
    else if(vh > baseH){ baseH = vh }
    vy = Math.round(vy); vh = Math.round(baseH || vh);
    if(vy !== ly){ ly = vy; R.style.setProperty('--vy', vy) }
    if(vh !== lh){ lh = vh; R.style.setProperty('--vh', vh) }
  }
  function on(){ raf = raf || W.requestAnimationFrame(sync) }
  try{
    var w = W;
    while(w){
      wins.push(w);
      w.addEventListener('scroll', on, {passive: true});
      w.addEventListener('resize', on, {passive: true});
      if(w === w.parent){ break }
      w = w.parent;
    }
  }catch(e){}
  if(W !== W.parent && wins.length < 2){ return }
  kit.view.on = 1; kit.view.sync = sync;
  R.classList.add('kit-view');
  sync();
};
if(W === W.parent && W.visualViewport){
  var vv = W.visualViewport, lastKb = -1, kbWait = 0, kbTid = 0;
  var liveEl = function(d, a){ a = d.activeElement; while(a && 'IFRAME' === a.tagName){ try{ d = a.contentDocument; a = d && d.activeElement }catch(e){ return } } return a };
  var showEl = function(){
    var a = liveEl(D), r, y = 0, w, ws = [], i, dy, was;
    if(!(lastKb > 50 && a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)))){ return }
    r = a.getBoundingClientRect(); w = a.ownerDocument.defaultView;
    while(w){ ws.push(w); if(w === W){ break } try{ y += w.frameElement.getBoundingClientRect().top; w = w.parent }catch(e){ return } }
    dy = (r.bottom + y) - (W.innerHeight - lastKb - 96);
    if(dy <= 0){ dy = Math.min(0, r.top + y - 24) }
    if(Math.abs(dy) < 4){ return }
    if(D.documentElement.classList.contains('roll')){
      try{ W.scrollBy({top: dy, behavior: 'smooth'}) }catch(e){ W.scrollBy(0, dy) }
      return;
    }
    for(i = 0; i < ws.length; i++){
      was = ws[i].scrollY;
      try{ ws[i].scrollBy({top: dy, behavior: 'smooth'}) }catch(e){ ws[i].scrollBy(0, dy) }
      if(ws[i].scrollHeight > ws[i].innerHeight + 2 || Math.abs(ws[i].scrollY - was) > .5){ return }
    }
  };
  var soonEl = function(){ clearTimeout(kbTid); kbTid = setTimeout(showEl, 180) };
  var syncKb = function(){
    kbWait = 0;
    if(vv.scale > 1.01){ return }
    var kb = Math.max(0, Math.round(W.innerHeight - vv.height - vv.offsetTop));
    if(kb < 60){ kb = 0 }
    if(kb !== lastKb){
      lastKb = kb;
      D.documentElement.style.setProperty('--cap', kb + 'px');
      if(kit.vars && kit.vars.sync){ kit.vars.sync() }
      if(kb){ soonEl() }
    }
  };
  var onVv = function(){ if(!kbWait){ kbWait = W.requestAnimationFrame(syncKb) } };
  vv.addEventListener('resize', onVv); vv.addEventListener('scroll', onVv);
  D.addEventListener('focusin', function(){ if(lastKb > 50){ soonEl() } });
}
kit.ear('style', function(eve, i){
  if(!eve.target || !eve.target.style){ return } eve.preventDefault();
  var h = (eve.detail || '').height, val;
  if(U !== h && null !== h && '' !== h){
    if(isNaN(h)){ val = h }
    else {
      i = W.getComputedStyle(eve.target); h = +h;
      if('border-box' === i.boxSizing){ h += (parseFloat(i.borderTopWidth) || 0) + (parseFloat(i.borderBottomWidth) || 0) + (parseFloat(i.paddingTop) || 0) + (parseFloat(i.paddingBottom) || 0) }
      val = Math.ceil(h) + 'px';
    }
    if(eve.target.style.height !== val){ eve.target.style.height = val }
  }
}, D);
}(window, document));

/* ===== layer: mood (mood.js thirds + flip.js details tray) ===== */
;(function(W, D){
var R = D.documentElement, kit = W.kit, ON = 'addEventListener', tc;
function meta(n){ return D.querySelector('meta[name=' + n + ']') || D.head.appendChild(Object.assign(D.createElement('meta'), {name: n})) }
W.mood = kit.mood = function(){
  if(W !== W.parent && !R.style.getPropertyValue('--mood')){
    try{ var pm = W.parent.document.documentElement.getAttribute('mood'); if(pm){ if(R.getAttribute('mood') !== pm){ R.setAttribute('mood', pm) } return } }catch(e){}
  }
  var cs = W.getComputedStyle(R), m = parseFloat(cs.getPropertyValue('--mood'));
  if(isNaN(m)){ return }
  var next = m <= 0.25 ? 'light' : m < 0.5 ? 'neon' : m < 0.75 ? 'neon0' : 'dark';
  if(R.getAttribute('mood') !== next){ R.setAttribute('mood', next) }
  var bg = W.getComputedStyle(R).backgroundColor;
  if(bg && tc !== bg){ tc = bg; meta('theme-color').content = bg }
};
kit.mood();
D[ON]('DOMContentLoaded', kit.mood);
W[ON]('load', kit.mood);
new MutationObserver(function(){ kit.mood(); if(kit.vars && kit.vars.sync){ kit.vars.sync() } }).observe(R, {attributes: true, attributeFilter: ['style']});

function wrap(d){
  if(!d || 'DETAILS' !== d.tagName || d.querySelector(':scope > .tray')){ return }
  var s = d.querySelector(':scope > summary'), t = D.createElement('div'), i = 0, kids = [].slice.call(d.childNodes);
  t.className = 'tray';
  for(; i < kids.length; i++){ if(kids[i] !== s){ t.appendChild(kids[i]) } }
  d.appendChild(t);
}
kit.flip = function(root){
  if(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches){ return }
  if(root && 'DETAILS' === root.tagName){ wrap(root); return }
  (root || D).querySelectorAll('details').forEach(wrap);
};
D[ON]('DOMContentLoaded', function(){ kit.flip(D) });
kit.ear('join>details', function(eve){ kit.flip(eve.target) });
D[ON]('click', function(e){
  var s = e.target && e.target.closest && e.target.closest('summary'), d = s && s.parentNode;
  if(!d || !d.open || 'DETAILS' !== d.tagName || !d.querySelector(':scope > .tray')){ return }
  var tv = (W.getComputedStyle(R).getPropertyValue('--time') || '').trim(), n = parseFloat(tv);
  var ms = !n ? 0 : /ms$/i.test(tv) ? n : n * 1000;
  if(!(ms > 0)){ return }
  e.preventDefault(); clearTimeout(d.shut);
  if(d.classList.toggle('shut')){ d.shut = setTimeout(function(){ d.open = false; d.classList.remove('shut') }, ms) }
});
}(window, document));

/* ===== layer: vars (CSS variables + font inheritance into child iframes) ===== */
;(function(W, D){
var ON = 'addEventListener', kit = W.kit, DEV = ('file:' === location.protocol);
kit.vars = {};
kit.vars.face = 'font-family font-weight font-style line-height'.split(' ');
kit.vars.knobs = ['--hue', '--mood', '--ash', '--size', '--hit', '--gap', '--sap', '--time', '--blur', '--cap', '--font', '--lvh', '--lvw', '--svh', '--dvh', '--dvw'];
kit.vars.fix = function(val, all, seen){
  return String(val || '').replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)/g, function(_, key, alt){
    if((seen = seen || {})[key]){ return alt || '' } seen[key] = 1;
    return kit.vars.fix(all[key] || alt || '', all, seen);
  }).trim();
};
kit.vars.take = function(css, out, i, key, val){
  if(!css){ return out }
  for(i = 0; i < css.length; i += 1){
    key = css[i]; if(key.slice(0, 2) !== '--'){ continue }
    val = css.getPropertyValue(key); if(val){ out[key] = val }
  }
  val = css.getPropertyValue && css.getPropertyValue('--font'); if(val){ out['--font'] = val }
  return out;
};
kit.vars.rule = function(el, out, rules, i, rule, css){
  if(!rules){ return out }
  for(i = 0; i < rules.length; i += 1){
    rule = rules[i];
    if(rule.conditionText && W.matchMedia && !W.matchMedia(rule.conditionText).matches){ continue }
    if(rule.cssRules){ kit.vars.rule(el, out, rule.cssRules); continue }
    css = rule.style; if(!css || !rule.selectorText){ continue }
    try{ if(!el.matches(rule.selectorText)){ continue } }catch(e){ continue }
    kit.vars.take(css, out);
  }
  return out;
};
kit.vars.get = function(el, out, css, i){
  out = {};
  for(i = 0; i < D.styleSheets.length; i += 1){ try{ kit.vars.rule(el, out, D.styleSheets[i].cssRules) }catch(e){} }
  kit.vars.take(el.style, out); css = W.getComputedStyle(el); kit.vars.take(css, out);
  return out;
};
kit.vars.all = function(out, key){
  out = kit.vars.get(D.documentElement);
  if(D.body){ var bod = kit.vars.get(D.body); for(key in bod){ out[key] = bod[key] } }
  for(key in out){ out[key] = kit.vars.fix(out[key], out) }
  return out;
};
kit.vars.pull = function(src, dst, was, key, val, now){
  src = src && src.style; if(!src){ return }
  dst = dst || D.documentElement; if(!dst){ return }
  was = dst._kitVar || (dst._kitVar = {});
  for(var i = 0; i < src.length; i += 1){
    key = src[i]; if(key.slice(0, 2) !== '--'){ continue }
    val = src.getPropertyValue(key); now = dst.style.getPropertyValue(key);
    if(was[key] && now && now !== was[key]){ continue }
    dst.style.setProperty(key, val); was[key] = val;
  }
};
kit.vars.ink = function(i, d, el, css, j, key, val){
  d = d || (i && i.contentDocument); el = el || (d && d.documentElement);
  if(!i || !el){ return }
  try{ css = W.getComputedStyle(i) }catch(e){ return }
  for(j = 0; j < kit.vars.face.length; j++){
    key = kit.vars.face[j]; val = css && css.getPropertyValue(key);
    if(val){ el.style.setProperty(key, val); d.body && d.body.style.setProperty(key, val) }
  }
};
kit.vars.apply = function(msg, key, el){
  if(!msg || typeof msg !== 'object'){ return }
  el = D.documentElement; if(!el){ return }
  for(key in msg){
    if(key.slice(0, 2) === '--'){ el.style.setProperty(key, msg[key]) }
    else if(key.slice(0, 1) !== '_'){
      el.style.setProperty(key, msg[key]);
      if(D.body){ D.body.style.setProperty(key, msg[key]) }
    }
  }
  if(msg._mood && el.getAttribute('mood') !== msg._mood){ el.setAttribute('mood', msg._mood) }
  if(W.mood){ W.mood() }
  if(kit.vars && kit.vars.sync){ kit.vars.sync() }
};
kit.vars.put = function(i, d, el, css, all, was, key, val, now, msg){
  if(!i){ return }
  all = kit.vars.all();
  msg = {_mood: D.documentElement.getAttribute('mood') || ''};
  kit.vars.knobs.forEach(function(k){
    if(all[k]){
      val = String(all[k]).trim();
      msg[k] = val;
      i.style.setProperty(k, val);
    }
  });
  try{
    css = W.getComputedStyle(i);
    kit.vars.face.forEach(function(f){ var fv = css && css.getPropertyValue(f); if(fv){ msg[f] = fv } });
  }catch(e){}
  try{
    if(i.contentWindow){ i.contentWindow.postMessage({type: 'kit:vars', vars: msg}, DEV ? '*' : location.origin) }
  }catch(e){}
  try{
    d = i.contentDocument; if(!d){ return }
    el = d.documentElement; if(!el){ return }
    if(i._kitDoc !== d){ i._kitDoc = d; i._kitVar = {} }
    was = i._kitVar || (i._kitVar = {});
    kit.vars.knobs.forEach(function(k){
      val = msg[k]; if(!val){ return }
      now = (el.style.getPropertyValue(k) || '').trim();
      if(was[k] && now && now !== was[k]){ return }
      el.style.setProperty(k, val); was[k] = val;
    });
    if(msg._mood && el.getAttribute('mood') !== msg._mood){ el.setAttribute('mood', msg._mood) }
    if(i.contentWindow && i.contentWindow.mood){ i.contentWindow.mood() }
    kit.vars.font(d);
    kit.vars.ink(i, d, el);
  }catch(e){}
};
kit.vars.font = function(d){
  if(!d || !d.head){ return }
  D.head.querySelectorAll('link[rel~="stylesheet"][href*="fonts.googleapis.com"]').forEach(function(lk){
    var href = lk.getAttribute('href');
    if(!href || d.head.querySelector('link[href="' + href.replace(/"/g, '') + '"]')){ return }
    d.head.appendChild(Object.assign(d.createElement('link'), {rel: 'stylesheet', href: href}));
  });
};
kit.vars.push = function(){ D.querySelectorAll('iframe').forEach(kit.vars.put) };
kit.vars.sync = function(){ if(kit.vars.wait){ return } kit.vars.wait = W.requestAnimationFrame(function(){ kit.vars.wait = 0; kit.vars.push() }) };
W[ON]('message', function(e){
  if(W === e.source || e.origin !== (DEV ? 'null' : location.origin)){ return }
  var d = e.data; if(!d){ return }
  if('kit:vars' === d.type && d.vars){ kit.vars.apply(d.vars); return }
  if('kit:vars?' === d.type){
    var fr = kit.views && kit.views.get(e.source);
    if(!fr){ D.querySelectorAll('iframe').forEach(function(f){ if(f.contentWindow === e.source){ fr = f } }) }
    if(fr){ kit.vars.put(fr) }
  }
});
if(W.parent !== W){
  try{ if(W.parent.kit && W.parent.kit.vars && W.frameElement){ W.parent.kit.vars.put(W.frameElement) } kit.vars.pull(W.frameElement) }catch(e){}
  try{ W.parent.postMessage({type: 'kit:vars?'}, DEV ? '*' : location.origin) }catch(e){}
}
var lastW = W.innerWidth, maxH = 0, minH = 0;
kit.vars.size = function(vv, w, h, s, changed){
  if(W !== W.parent){ return }
  vv = W.visualViewport;
  w = Math.round(vv ? vv.width : W.innerWidth);
  h = Math.round(vv ? vv.height : W.innerHeight);
  if(!w || !h){ return }
  if(Math.abs(W.innerWidth - lastW) > 40 || !maxH){ maxH = Math.max(W.innerHeight, h); minH = Math.min(W.innerHeight, h) }
  if(W.innerHeight > maxH){ maxH = W.innerHeight }
  if(h > maxH){ maxH = h }
  if(W.innerHeight < minH){ minH = W.innerHeight }
  s = D.documentElement.style;
  [['--lvh', maxH + 'px'], ['--lvw', W.innerWidth + 'px'], ['--svh', minH + 'px'], ['--dvh', h + 'px'], ['--dvw', w + 'px']].forEach(function(pair){
    if(s.getPropertyValue(pair[0]) !== pair[1]){ s.setProperty(pair[0], pair[1]); changed = 1 }
  });
  if(changed){ kit.vars.sync() }
};
kit.vars.size();
W[ON]('load', function(){ kit.vars.size(); kit.vars.push() });
W[ON]('resize', function(){ var same = W.innerWidth === lastW; kit.vars.size(); if(!same){ lastW = W.innerWidth; kit.vars.sync() } }, {passive: true});
W.visualViewport && W.visualViewport[ON]('resize', kit.vars.size, {passive: true});
W[ON]('pageshow', function(){ kit.vars.size(); kit.vars.push() });
W[ON]('transitionend', kit.vars.push, true); W[ON]('animationend', kit.vars.push, true);
}(window, document));

/* ===== layer: frame (scroll focus lock + lazy iframe loading) ===== */
;(function(W, D){
var ON = 'addEventListener', kit = W.kit, DEV = ('file:' === location.protocol);
kit.frame = {};
kit.frame.pass = function(i, type, all){
  if(!i || !i.hasAttribute('flow')){ return 1 }
  all = (' ' + (i.getAttribute('flow') || '').trim() + ' ').replace(/\s+/g, ' ');
  return -1 < all.indexOf(' ' + type + ' ');
};
kit.frame.visible = function(i, r, s){
  if(!i || !i.isConnected){ return 0 }
  r = i.getBoundingClientRect(); if(!r || r.width < 2 || r.height < 2){ return 0 }
  s = W.getComputedStyle(i); if(!s || s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0'){ return 0 }
  return 1;
};
kit.frame.active = function(vw, vh, best, bestZ, bestI, r, s, z){
  var hash = (location.hash || '').replace(/^#/, ''), byHash;
  if(hash && (byHash = D.getElementById(hash)) && byHash.tagName === 'IFRAME' && kit.frame.visible(byHash)){ return byHash }
  best = D.querySelector('iframe.main.page') || D.querySelector('iframe.main') || D.querySelector('iframe.page');
  if(best && kit.frame.visible(best)){ return best }
  vw = W.innerWidth || D.documentElement.clientWidth || 0; vh = W.innerHeight || D.documentElement.clientHeight || 0;
  D.querySelectorAll('iframe').forEach(function(i, idx){
    var area, visW, visH; if(!kit.frame.visible(i)){ return }
    r = i.getBoundingClientRect();
    visW = Math.max(0, Math.min(vw, r.right) - Math.max(0, r.left)); visH = Math.max(0, Math.min(vh, r.bottom) - Math.max(0, r.top));
    area = visW * visH; if(area <= 0){ return }
    s = W.getComputedStyle(i); z = parseInt(s.zIndex, 10); z = isNaN(z) ? 0 : z;
    if(!best || z > bestZ || (z === bestZ && area > bestI) || (z === bestZ && area === bestI && idx > (best && best.__kitIdx || -1))){
      best = i; bestZ = z; bestI = area; best.__kitIdx = idx;
    }
  });
  return best || null;
};
kit.frame.isMain = function(i){ return !!(i && i === kit.frame.active()) };
function setScroll(i, lock){
  try{
    var d = i && i.contentDocument, b; if(!d){ return }
    var isPage = i.classList && i.classList.contains('page');
    i._kitSubLocked = isPage && lock ? 1 : 0; b = d.body || d.documentElement;
    d.documentElement.style.overflow = isPage && lock ? 'hidden' : '';
    d.documentElement.style.overscrollBehavior = '';
    if(b){ b.style.overflow = isPage && lock ? 'hidden' : ''; b.style.overscrollBehavior = ''; b.style.touchAction = '' }
    i.style.overscrollBehavior = ''; i.style.touchAction = '';
  }catch(e){}
}
kit.frame.setMainScroll = function(i){ setScroll(i, 0) };
kit.frame.setSubScroll = function(i){ setScroll(i, 1) };
kit.frame.refresh = function(){
  D.querySelectorAll('iframe').forEach(function(i){ kit.frame.isMain(i) ? kit.frame.setMainScroll(i) : kit.frame.setSubScroll(i) });
};
kit.frame.lockScroll = function(i){
  if(!i){ return }
  function apply(){ try{ if(i.contentDocument && i.contentWindow){ kit.frame.isMain(i) ? kit.frame.setMainScroll(i) : kit.frame.setSubScroll(i) } }catch(e){} }
  apply(); i[ON]('load', apply);
};

kit.lazy = function(el, u){ if(!el || el.getAttribute('src')){ return } u = el.getAttribute('lazy'); if(u){ el.setAttribute('src', u) } };
kit.lazy.io = W.IntersectionObserver ? new IntersectionObserver(function(es){
  es.forEach(function(e){ if(e.isIntersecting){ kit.lazy(e.target); kit.lazy.io.unobserve(e.target) } });
}, {rootMargin: '250px'}) : 0;
kit.lazy.watch = function(el){
  if(!el || !el.getAttribute || !el.getAttribute('lazy') || el.getAttribute('src')){ return }
  if(kit.lazy.io){ kit.lazy.io.observe(el) } else { kit.lazy(el) }
};
D[ON]('DOMContentLoaded', function(){ D.querySelectorAll('iframe[lazy]').forEach(kit.lazy.watch) });
kit.ear('join>iframe', kit.add = function(eve){
  kit.lazy.watch(eve.target);
  kit.views.set(eve.target.contentWindow, eve.target);
  if(kit.vars){ kit.vars.put(eve.target); eve.target[ON]('load', function(){ kit.vars.put(eve.target) }) }
  kit.frame.lockScroll(eve.target); kit.frame.refresh();
});
W[ON]('hashchange', kit.frame.refresh);
}(window, document));

/* ===== layer: skim (sticky peek card list) ===== */
;(function(W, D){
var ON = 'addEventListener', HI = 'createElement', R = D.documentElement, kit = W.kit;
if(!kit){ return }

function px(list, d){
  d = D[HI]('div');
  d.style.cssText = 'position:absolute;visibility:hidden;height:var(--peek)';
  list.appendChild(d);
  var h = d.offsetHeight || 48;
  d.remove();
  return h;
}

function paint(el, c){
  try{
    c = el && W.getComputedStyle(el).backgroundColor;
    return c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent' ? c : '';
  }catch(e){ return '' }
}

function state(el){
  return el._skim || (el._skim = {full: 0, hs: 0, bg: '', pin: '', top: 0, bot: 0});
}

function isEdit(a){
  return !!(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && a.type !== 'range');
}

function editing(d, a){
  d = D; a = d.activeElement;
  while(a && 'IFRAME' === a.tagName){
    try{ d = a.contentDocument; a = d && d.activeElement }catch(e){ return 0 }
  }
  return isEdit(a) ? 1 : 0;
}

function init(list){
  if(!list || list._skim){ return }
  list._skim = 1;
  list.classList.add('on');
  var box = [], wait = 0, peek = px(list), wide = W.innerWidth, tint = '', cap = 0, lock = 0, dirty = new Set(), scanWait = 0, topCut = -1, botCut = -1, coarse = !!(W.matchMedia && W.matchMedia('(pointer: coarse)').matches), baseH = 0;
  var lastY = W.scrollY, lastT = performance.now(), animT = 0, rev = 0, dir = '', showT = 0, showB = 0, grab = '', focused = 0, active = 0, topIdx = -1, botIdx = -1, inTouch = 0, viaTouch = 0, idle = 1, idleTid = 0;
  var shiftSide = '', shiftIdx = -1, shiftY = 0, restoreHold = 0, restoreAt = 0;
  function clearShift(restore){
    var i, dy, before, moved;
    if(!shiftSide){ return }
    dy = restore ? -shiftY : 0;
    if(dy){
      // restore the scroll first; if it did not move (e.g. ignored mid-gesture), keep the offsets so the view does not jump to the shifted scroll position
      // while the finger is down, or after a restore that did not move, do not call scroll again: each programmatic scroll can blank the iframe paint on iOS
      if(inTouch){ return }
      if(restoreHold && Math.abs(rollY() - restoreAt) < 1){ return }
      before = rollY();
      scrollStep(dy);
      moved = rollY() - before;
      if(Math.abs(moved) < 1 || Math.abs(moved - dy) > Math.abs(dy) / 2){ restoreHold = 1; restoreAt = rollY(); return }
    }
    restoreHold = 0;
    for(i = 0; i < box.length; i++){ box[i].style.top = '' }
    shiftSide = ''; shiftIdx = -1; shiftY = 0;
    list.removeAttribute('data-shift');
  }
  function engageTop(pIdx){
    var pSt = pIdx >= 0 && pIdx < box.length ? state(box[pIdx]) : 0, pBot, maxY, delta, prevY, actual, pOff, i;
    if(!pSt || !pSt.full || pIdx >= box.length - 1){ return }
    if(shiftSide === 't' && pIdx === shiftIdx - 1){ return }
    pBot = box[pIdx].getBoundingClientRect().bottom;
    if(!(pBot > 0 && pBot <= peek * 2)){ pBot = peek }
    pOff = (shiftSide === 't' && pIdx >= shiftIdx) || (shiftSide === 'b' && pIdx <= shiftIdx) ? shiftY : 0;
    clearShift(pOff ? 1 : 0);
    maxY = Math.max(0, R.scrollHeight - (W.innerHeight || R.clientHeight));
    delta = Math.min(maxY, Math.max(0, pSt.bot - pBot)) - W.scrollY;
    if(Math.abs(delta) < 4){ return }
    shiftSide = 't'; shiftIdx = pIdx + 1; shiftY = delta;
    list.setAttribute('data-shift', 't'); // mend: peek shift owns the style.top offsets while this is set
    for(i = shiftIdx; i < box.length; i++){ box[i].style.top = delta + 'px' }
    prevY = W.scrollY;
    scrollStep(delta);
    actual = W.scrollY - prevY;
    if(Math.abs(actual) < 1){ clearShift(0); return }
    if(Math.abs(actual - delta) >= 1){
      shiftY = actual;
      for(i = shiftIdx; i < box.length; i++){ box[i].style.top = actual + 'px' }
    }
    sync();
  }
  function engageBot(pIdx){
    var pSt = pIdx >= 0 && pIdx < box.length ? state(box[pIdx]) : 0, v = W.innerHeight || R.clientHeight, vh = Math.max(v, R.clientHeight), pTop, maxY, delta, prevY, actual, pOff, i;
    if(!pSt || !pSt.full || pIdx <= 0){ return }
    if(shiftSide === 'b' && pIdx === shiftIdx + 1){ return }
    pTop = box[pIdx].getBoundingClientRect().top;
    if(!(pTop >= vh - peek * 2 && pTop < vh)){ pTop = v - peek }
    pOff = (shiftSide === 't' && pIdx >= shiftIdx) || (shiftSide === 'b' && pIdx <= shiftIdx) ? shiftY : 0;
    clearShift(pOff ? 1 : 0);
    maxY = Math.max(0, R.scrollHeight - v);
    delta = Math.min(maxY, Math.max(0, pSt.top - pTop)) - W.scrollY;
    if(Math.abs(delta) < 4){ return }
    shiftSide = 'b'; shiftIdx = pIdx - 1; shiftY = delta;
    list.setAttribute('data-shift', 'b'); // mend: peek shift owns the style.top offsets while this is set
    for(i = 0; i <= shiftIdx; i++){ box[i].style.top = delta + 'px' }
    prevY = W.scrollY;
    scrollStep(delta);
    actual = W.scrollY - prevY;
    if(Math.abs(actual) < 1){ clearShift(0); return }
    if(Math.abs(actual - delta) >= 1){
      shiftY = actual;
      for(i = 0; i <= shiftIdx; i++){ box[i].style.top = actual + 'px' }
    }
    sync();
  }

  function prep(el){
    if(el.tagName !== 'IFRAME'){ return el }
    var w = D[HI]('div');
    lock = 1;
    el.parentNode.insertBefore(w, el);
    w.appendChild(el);
    lock = 0;
    return w;
  }

  function setFull(el, st, h){
    if(!h || h === st.full){ return 0 }
    var old = st.full, y = rollY(), idx, base, dy = 0;
    st.full = h;
    if(!old){ return 0 }
    base = list.getBoundingClientRect().top - list.clientTop + y; // st.top/st.bot are list-relative; y is document scroll (list starts after the body's top scroll edge, e.g. shell's 100lvh - --hit buffer)
    if(el !== active && base + st.bot <= y + 1){ dy = h - old } // 1px: layout offsets are rounded
    // only when the shrunk card ends above the viewport top (scrolled past it); the bottom cushion lets the viewport top sit within a peek or two of the last card's end, which is not past it
    else if(h < old && base + st.top < y && (base + st.top + h) < y){
      idx = box.indexOf(el);
      dy = Math.max(0, base + st.top - (idx > 0 ? peek : 0)) - y;
      // a card that still straddled the viewport top before shrinking (e.g. tapped ls re-rendering shorter): keep what is below it in place instead of jumping up to its top
      if(el === active || base + st.bot > y + 1){ dy = Math.max(dy, h - old) } // active: the card the user just tapped/acted in (e.g. ls dir tap), keep its place
    }
    if(dy < 0 && y >= base && y + dy < base){ dy = base - y } // never compensate up into the blank top scroll edge
    return dy;
  }

  function readInline(el, st){
    var h, c = paint(el), prevH = el.style.height, prevTop = el.scrollTop, sub, d;
    // toy tasks wrap their view iframe (task > out > iframe): use the view's own background when it paints one, else the card's
    sub = el.querySelector(':scope > iframe') ? 0 : el.querySelector('iframe:not(.shut)[src]');
    if(sub){ try{ d = sub.contentDocument; c = paint(d && d.documentElement) || paint(d && d.body) || c }catch(e){} }
    if(c){ st.bg = c }
    if(prevH){ el.style.height = 'auto' }
    h = Math.ceil(el.getBoundingClientRect().height);
    if(prevH){ el.style.height = prevH }
    if(prevTop){ el.scrollTop = prevTop }
    return h > 0 ? setFull(el, st, h) : 0;
  }

  function rollY(){
    try{
      if(W.parent !== W && W.parent.kit && W.parent.kit.rollBy){ return W.parent.scrollY }
    }catch(e){}
    return W.scrollY;
  }
  function scrollStep(dy){
    if(!dy){ return }
    try{
      if(W.parent !== W && W.parent.kit && W.parent.kit.rollBy){
        W.parent.kit.rollBy(dy);
        return;
      }
    }catch(e){}
    W.scrollBy(0, dy);
  }

  function bind(win, doc, dy, hitEl){
    var key = doc || win;
    if(!win || key._skimOn){ return }
    key._skimOn = 1;
    win._skimOn = 1;
    function yOf(cy){ return cy + (dy ? dy() : 0) }
    function cardOf(e){ return hitEl || owner(e.target) }
    function skip(e){ return !dy && e.target && e.target !== D && e.target !== D.body && e.target !== R && !list.contains(e.target) && !(e.target.classList && e.target.classList.contains('skimcap')) }
    var opt = {passive: true, capture: true};
    win[ON]('touchstart', function(e){
      var t = e.touches[0];
      if(!t || skip(e)){ return }
      pick(yOf(t.clientY), 0, cardOf(e));
      viaTouch = inTouch = 1;
      soon();
    }, opt);
    function onTouchEnd(e){
      if(e.touches && e.touches.length){ return }
      viaTouch = inTouch = 0;
      if(grab){ grab = '' }
      soon();
    }
    win[ON]('touchend', onTouchEnd, opt);
    win[ON]('touchcancel', onTouchEnd, opt);
    win[ON]('pointerdown', function(e){
      if(skip(e)){ return }
      var cy = yOf(e.clientY);
      if(e.pointerType !== 'touch'){ pick(cy, 0, cardOf(e)) }
      else if(!inTouch){ pick(cy, 0, cardOf(e)); inTouch = 1 }
    }, opt);
    function onPointerUp(e){
      if(e.pointerType === 'touch'){
        if(e.type === 'pointerup' && !viaTouch){ inTouch = 0; grab = ''; soon() }
      }
      else if(grab){ grab = ''; soon() }
    }
    win[ON]('pointerup', onPointerUp, opt);
    win[ON]('pointercancel', onPointerUp, opt);
    doc && doc[ON]('focusin', function(e){ if(isEdit(e.target)){ focused = 1; soon() } });
    doc && doc[ON]('focusout', function(){ setTimeout(function(){ focused = editing(); soon() }, 0) });
    win[ON]('wheel', function(e){ if(!skip(e)){ pick(yOf(e.clientY), e.deltaY > 0 ? 1 : (e.deltaY < 0 ? -1 : 0), cardOf(e)) } }, opt);
    if(doc && dy){
      var bindSub = function(f){
        if(!f || f.tagName !== 'IFRAME'){ return }
        try{ if(f.contentWindow && f.contentDocument){ bind(f.contentWindow, f.contentDocument, function(){ return dy() + f.getBoundingClientRect().top }, hitEl) } }catch(e){}
      };
      doc.querySelectorAll('iframe').forEach(bindSub);
      doc[ON]('load', function(e){ bindSub(e.target) }, true);
    }
  }

  function readFrame(el, f){
    var st = state(el), d, b, c, h, jump = 0;
    try{
      d = f.contentDocument && f.contentDocument.documentElement;
      b = f.contentDocument && f.contentDocument.body;
      c = paint(d) || paint(b) || paint(el); if(c){ st.bg = c }
      if(f.contentWindow && f.contentDocument){ bind(f.contentWindow, f.contentDocument, function(){ return f.getBoundingClientRect().top }, el) }
      if(!st.full && b && b.childElementCount){
        h = Math.ceil(b.getBoundingClientRect().height);
        if(h > 0){ f.style.height = h + 'px'; jump = setFull(el, st, h) }
      }
    }catch(e){ st.bg = paint(el) || st.bg }
    layout();
    if(jump){ scrollStep(jump); sync() }
  }

  function layout(){
    var y = 0, i = 0, el, st;
    for(; i < box.length; i++){
      el = box[i]; st = state(el);
      if(st.full && st.full !== st.hs){
        st.hs = st.full;
        el.style.setProperty('--h', st.full + 'px');
      }
      st.top = y;
      y += st.hs || el.offsetHeight;
      st.bot = y;
    }
    sync();
  }

  function kbUp(){
    var k = parseFloat(R.style.getPropertyValue('--cap')) || 0;
    if(k > 50){ return 1 }
    try{
      var tw = W.top || W, tv = tw.visualViewport, h;
      if(tv && tv.scale <= 1.01){
        h = Math.max(tw.innerHeight || 0, tv.height || 0);
        if(h > baseH){ baseH = h }
        if((tw.innerHeight - tv.height) > 100 || (baseH - tv.height) > 120){ return 1 }
      }
    }catch(e){}
    return 0;
  }

  function sync(){
    wait = 0;
    var y = W.scrollY, v = W.innerHeight || R.clientHeight;
    var now = performance.now(), dt = now - lastT, edt = animT ? Math.min(50, Math.max(1, now - animT)) : 16, kb;
    if(dt > 4){
      var dyDir = y - lastY, nd;
      if(dyDir < -1 || dyDir > 1){
        nd = dyDir < 0 ? 't' : 'b';
        if(!dir || dir === nd){ dir = nd; rev = 0 }
        else {
          // opposite of the committed direction: a slight adjust shows both peeks, a clear reverse commits
          rev += Math.abs(dyDir);
          if(rev > peek * 0.5){ dir = nd; rev = 0 }
          else { dir = 'both' }
        }
      }
      lastY = y; lastT = now;
    }
    kb = kbUp();
    var vh = Math.max(v, R.clientHeight);
    if(shiftSide === 't'){
      if(shiftIdx <= 0 || shiftIdx >= box.length){ clearShift(0) }
      else if(y >= state(box[shiftIdx - 1]).bot){ clearShift(1); y = W.scrollY; if(!shiftSide && inTouch){ grab = ''; showT = 0 } }
      else if(y + vh <= state(box[shiftIdx - 1]).bot){ clearShift(0) }
    }else if(shiftSide === 'b'){
      if(shiftIdx < 0 || shiftIdx >= box.length - 1){ clearShift(0) }
      else if(y + vh <= state(box[shiftIdx + 1]).top){ clearShift(1); y = W.scrollY; if(!shiftSide && inTouch){ grab = ''; showB = 0 } }
      else if(y >= state(box[shiftIdx + 1]).top){ clearShift(0) }
    }
    var fullView = 0;
    for(var k = 0; k < box.length; k++){
      var ks = state(box[k]), koff = (shiftSide === 't' && k >= shiftIdx) || (shiftSide === 'b' && k <= shiftIdx) ? shiftY : 0;
      if(ks.full && (ks.top + koff - y) <= peek && (ks.bot + koff - y) >= v - peek){ fullView = 1; break }
    }
    var allow = fullView && idle && !kb && !inTouch && !(!coarse && (focused || editing()));
    var goalT = grab === 't' ? 1 : (allow && (dir === 't' || dir === 'both') ? 1 : 0);
    var goalB = grab === 'b' ? 1 : (allow && (dir === 'b' || dir === 'both') ? 1 : 0);
    showT += (goalT - showT) * (1 - Math.exp(-edt / (goalT > showT ? 220 : 120)));
    showB += (goalB - showB) * (1 - Math.exp(-edt / (goalB > showB ? 220 : 120)));
    if(showT < 0.005 && goalT === 0){ showT = 0 }
    if(showB < 0.005 && goalB === 0){ showB = 0 }
    var slimT = Math.round((1 - showT) * peek);
    var slimB = Math.round((1 - showB) * peek);
    var n = box.length, i = 0, bar = '', el, st, nxt, prv, ft, fb, nb, pt, push, pull, dy, z, m, tc = 0, bc = 0, tGap, bGap, tPin, bPin, off;
    topIdx = botIdx = -1;
    for(i = 0; i < n; i++){
      st = state(box[i]);
      if(!st.full){ continue }
      off = (shiftSide === 't' && i >= shiftIdx) || (shiftSide === 'b' && i <= shiftIdx) ? shiftY : 0;
      if(st.bot + off - y < peek){ topIdx = i }
      else if(botIdx < 0 && st.top + off - y > v - peek){ botIdx = i }
    }
    for(i = 0; i < n; i++){
      el = box[i]; st = state(el);
      if(!st.full){
        if(st.pin){ st.pin = ''; el.removeAttribute('data-pin') }
        if(st.fade){ st.fade = ''; el.removeAttribute('data-fade') }
        if(st.same){ st.same = ''; el.removeAttribute('data-same') }
        if(st.z !== 0){ st.z = 0; el.style.zIndex = 0 }
        if(st.dy){ st.dy = 0; el.style.translate = '' }
        continue;
      }
      nxt = i < n - 1 ? state(box[i + 1]) : 0;
      prv = i > 0 ? state(box[i - 1]) : 0;
      off = (shiftSide === 't' && i >= shiftIdx) || (shiftSide === 'b' && i <= shiftIdx) ? shiftY : 0;
      ft = st.top + off - y;
      fb = st.bot + off - y;
      nb = nxt ? nxt.bot + ((shiftSide === 't' && i + 1 >= shiftIdx) || (shiftSide === 'b' && i + 1 <= shiftIdx) ? shiftY : 0) - y : 0;
      pt = prv ? prv.top + ((shiftSide === 't' && i - 1 >= shiftIdx) || (shiftSide === 'b' && i - 1 <= shiftIdx) ? shiftY : 0) - y : 0;
      push = fb < peek && nxt && nb < 2 * peek ? Math.min(peek, 2 * peek - nb) : 0;
      pull = ft > v - peek && prv && pt > v - 2 * peek ? Math.min(peek, pt - (v - 2 * peek)) : 0;
      if(ft > v - peek && y < peek){ pull = Math.max(pull, peek - y) }
      var pin = '';
      if(shiftSide === 't' && i < shiftIdx){
        z = 3; dy = 0;
        if(fb > 0 && fb < v){ tc = Math.max(tc, Math.max(0, Math.round(fb) - 1)) }
        if(!bar && fb > 0 && st.bg){ bar = st.bg }
      }else if(shiftSide === 'b' && i > shiftIdx){
        z = 3; dy = 0;
        if(ft > 0 && ft < v){ bc = Math.max(bc, Math.max(0, Math.round(v - ft) - 1)) }
        if(!bar && fb > 0 && st.bg){ bar = st.bg }
      }else if(i === topIdx){
        tGap = Math.max(push, slimT);
        tPin = fullView && tGap < peek;
        pin = tPin ? 't' : '';
        z = tPin ? 3 : 0;
        if((tPin || fb > 0 || (fullView && dir === 't')) && st.bg){ bar = st.bg }
        if(tPin){ tc = Math.max(tc, Math.max(0, Math.min(st.hs, peek) - tGap - 1)) }
        dy = tPin ? pull - tGap : 0;
      }else if(i === botIdx){
        bGap = Math.max(pull, slimB);
        bPin = fullView && bGap < peek;
        pin = bPin ? 'b' : '';
        z = bPin ? 3 : 0;
        if(bPin){ bc = Math.max(bc, Math.max(0, Math.min(st.hs, peek) - bGap - 1)) }
        dy = bPin ? bGap - push : 0;
      }else if(fb < peek || ft > v - peek){
        z = 0;
        dy = 0;
      }else{
        z = 1;
        if(!bar && fb > 0 && st.bg){ bar = st.bg }
        dy = pull - push;
      }
      if(pin !== st.pin){ st.pin = pin; pin ? el.setAttribute('data-pin', pin) : el.removeAttribute('data-pin') }
      // fade anchor: pinned peek, or the peek revealed by pulling it (shift), which has no data-pin
      var fade = pin;
      if(!fade && shiftSide === 't' && i === shiftIdx - 1 && fb > 0 && fb < v){ fade = 't' }
      if(!fade && shiftSide === 'b' && i === shiftIdx + 1 && ft > 0 && ft < v){ fade = 'b' }
      if(fade !== (st.fade || '')){ st.fade = fade; fade ? el.setAttribute('data-fade', fade) : el.removeAttribute('data-fade') }
      // same-color mark: peek fade shows only if the peek and its neighbor share a background (unknown/transparent keeps it)
      var same = '', nbEl = fade === 't' ? box[i + 1] : (fade === 'b' ? box[i - 1] : 0), nbBg = nbEl ? state(nbEl).bg : '';
      if(fade && (!st.bg || !nbBg || st.bg === nbBg)){ same = fade }
      if(same !== (st.same || '')){ st.same = same; same ? el.setAttribute('data-same', same) : el.removeAttribute('data-same') }
      if(dy !== st.dy){ st.dy = dy; el.style.translate = dy ? '0 ' + dy + 'px' : '' }
      if(z !== st.z){ st.z = z; el.style.zIndex = z }
    }
    // body fallback fades (no peek on that edge): hide an edge whose fade color differs from the card filling that edge
    if(D.body){
      var fc = W.getComputedStyle(D.body, '::before').backgroundColor, et = '', eb = '', es, eo;
      for(i = 0; i < n; i++){
        es = state(box[i]); if(!es.full || !es.bg){ continue }
        eo = (shiftSide === 't' && i >= shiftIdx) || (shiftSide === 'b' && i <= shiftIdx) ? shiftY : 0;
        if(es.top + eo - y <= 1 && es.bot + eo - y >= 1){ et = es.bg }
        if(es.top + eo - y <= v - 2 && es.bot + eo - y >= v - 2){ eb = es.bg }
      }
      et = et && fc && et !== fc ? 'diff' : ''; eb = eb && fc && eb !== fc ? 'diff' : '';
      if(et !== (D.body.getAttribute('data-wanet') || '')){ et ? D.body.setAttribute('data-wanet', et) : D.body.removeAttribute('data-wanet') }
      if(eb !== (D.body.getAttribute('data-waneb') || '')){ eb ? D.body.setAttribute('data-waneb', eb) : D.body.removeAttribute('data-waneb') }
    }
    if(tc !== topCut){ topCut = tc; D.body && D.body.style.setProperty('--skimt', tc + 'px') }
    if(bc !== botCut){ botCut = bc; D.body && D.body.style.setProperty('--skimb', bc + 'px') }
    if(W.parent === W && bar && bar !== tint){
      tint = bar;
      if(!cap){ cap = D[HI]('div'); cap.className = 'skimcap'; D.body.appendChild(cap) }
      cap.style.backgroundColor = bar;
      R.style.backgroundColor = bar;
      D.body.style.backgroundColor = bar;
      D.querySelectorAll('meta[name="theme-color"]').forEach(function(x){ x.remove() });
      m = D[HI]('meta'); m.name = 'theme-color'; m.content = bar; D.head.appendChild(m);
    }
    if(Math.abs(goalT - showT) > 0.005 || Math.abs(goalB - showB) > 0.005){
      animT = now;
      soon();
    }else{ animT = 0 }
  }

  function pick(cy, dir, hitCard){
    var v = W.innerHeight || R.clientHeight;
    var hitIdx = hitCard ? box.indexOf(hitCard) : -1;
    var hitSt = hitIdx >= 0 ? state(hitCard) : 0;
    if((shiftSide === 't' && hitIdx >= 0 && hitIdx < shiftIdx) || (shiftSide === 'b' && hitIdx >= 0 && hitIdx > shiftIdx)){
      return;
    }
    if(((hitSt && hitSt.pin === 't') || (topCut > 4 && cy <= Math.max(topCut, peek))) && dir <= 0){
      engageTop(hitSt && hitSt.pin === 't' ? hitIdx : topIdx);
      if(dir === 0){ grab = 't' }
      return;
    }
    if(((hitSt && hitSt.pin === 'b') || (botCut > 4 && cy >= v - Math.max(botCut, peek))) && dir >= 0){
      engageBot(hitSt && hitSt.pin === 'b' ? hitIdx : botIdx);
      if(dir === 0){ grab = 'b' }
      return;
    }
    grab = '';
    if(hitSt && !hitSt.pin){ active = hitCard }
  }

  function owner(n){
    while(n && n.parentNode !== list){ n = n.parentNode }
    return n && n.nodeType === 1 ? n : 0;
  }

  function soonScan(){
    scanWait = scanWait || requestAnimationFrame(function(){
      var els, jump = 0;
      scanWait = 0;
      if(!dirty.size){ return }
      els = Array.from(dirty); dirty.clear();
      els.forEach(function(el){
        if(el.isConnected && el.parentNode === list){ jump += readInline(el, state(el)) }
      });
      layout();
      if(jump){ scrollStep(jump); sync() }
    });
  }

  var subRo = W.ResizeObserver ? new ResizeObserver(function(es){
    var i = 0, el;
    for(; i < es.length; i++){
      el = owner(es[i].target);
      if(el){ dirty.add(el) }
    }
    if(dirty.size){ soonScan() }
  }) : 0;

  function scan(){
    if(active && !active.isConnected){ active = 0 }
    var kids = [].slice.call(list.children), i = 0, el, f, st, fs, j;
    box = [];
    for(; i < kids.length; i++){
      el = kids[i];
      if(el.nodeType !== 1 || el.hidden || (el.matches && el.matches('.model,.none,template,script,style'))){ continue }
      el = prep(el); st = state(el); box.push(el);
      f = el.querySelector(':scope > iframe');
      if(f){
        if(!f._skim){
          f._skim = el;
          (function(el, f){ f[ON]('load', function(){ readFrame(el, f) }) }(el, f));
          readFrame(el, f);
        }
      }else{
        fs = el.querySelectorAll('iframe');
        for(j = 0; j < fs.length; j++){
          if(!fs[j]._skim){
            fs[j]._skim = el;
            subRo && subRo.observe(fs[j]);
            (function(el, sub){
              function onSub(){
                try{ if(sub.contentWindow && sub.contentDocument){ bind(sub.contentWindow, sub.contentDocument, function(){ return sub.getBoundingClientRect().top }, el) } }catch(e){}
                var jump = readInline(el, state(el));
                layout();
                if(jump){ scrollStep(jump); sync() }
              }
              sub[ON]('load', onSub);
              onSub();
            }(el, fs[j]));
          }
        }
        if(!st.full){ readInline(el, st) }
      }
    }
    layout();
  }

  function soon(){ wait = wait || requestAnimationFrame(sync) }

  kit.ear('style', function(eve){
    var f = eve.target, el, st, h, jump;
    if(!f || f.tagName !== 'IFRAME'){ return }
    el = f._skim || owner(f);
    if(!el){ return }
    st = state(el); h = +((eve.detail || '').height);
    if(!(h > 0)){ return }
    if(el.querySelector(':scope > iframe') === f){
      jump = setFull(el, st, Math.ceil(h));
      if(!st.bg){
        try{ st.bg = paint(f.contentDocument && f.contentDocument.documentElement) || paint(f.contentDocument && f.contentDocument.body) || paint(el) }
        catch(e){ st.bg = paint(el) }
      }
      layout();
      if(jump){ scrollStep(jump); sync() }
      return;
    }
    if(!f._skim){ f._skim = el; subRo && subRo.observe(f) }
    Promise.resolve().then(function(){
      if(!el.isConnected){ return }
      var j = readInline(el, st);
      layout();
      if(j){ scrollStep(j); sync() }
    });
  }, list);

  if(W.MutationObserver){
    new MutationObserver(function(ms){
      var i = 0, m, el, needScan = 0, needSub = 0;
      if(lock){ return }
      for(; i < ms.length; i++){
        m = ms[i];
        if(m.type === 'childList' && m.target === list){ needScan = 1 }
        else{
          el = owner(m.target);
          if(el){ dirty.add(el); needSub = 1 }
        }
      }
      if(needScan){ scan() }
      else if(needSub){ soonScan() }
    }).observe(list, {childList: true, subtree: true, characterData: true});
    function rePeek(){ var nx = px(list); if(nx !== peek){ peek = nx; layout() } else { soon() } }
    new MutationObserver(rePeek).observe(R, {attributes: true, attributeFilter: ['style']});
    new MutationObserver(rePeek).observe(list, {attributes: true, attributeFilter: ['style']});
  }
  bind(W, D);
  try{
    if(W !== W.parent && W.parent.document && W.parent.document.documentElement.classList.contains('roll')){
      bind(W.parent, W.parent.document, function(){ return 0 }, 0);
    }
  }catch(e){}
  var reset = function(){ clearShift(1); clearTimeout(idleTid); idleTid = 0; idle = 1; grab = ''; viaTouch = inTouch = 0; dir = ''; showT = showB = 0; topIdx = botIdx = -1; soon() };
  D[ON]('visibilitychange', reset);
  W[ON]('blur', reset);
  W[ON]('pageshow', reset);
  var lastKbUp = kbUp();
  function onVvSkim(){
    var nowKb = kbUp();
    if(nowKb !== lastKbUp){ lastKbUp = nowKb; soon() }
  }
  W.visualViewport && W.visualViewport[ON]('resize', onVvSkim, {passive: true});
  try{ W.top && W.top !== W && W.top.visualViewport && W.top.visualViewport[ON]('resize', onVvSkim, {passive: true}) }catch(e){}
  W[ON]('scroll', function(){
    idle = 0;
    clearTimeout(idleTid);
    idleTid = setTimeout(function(){ idle = 1; idleTid = 0; soon() }, 200);
    soon();
  }, {passive: true});
  W[ON]('load', function(){ peek = px(list); layout() });
  W[ON]('resize', function(){
    if(W.innerWidth !== wide){
      wide = W.innerWidth; baseH = 0; peek = px(list);
      box.forEach(function(el){
        var st = state(el), f = el.querySelector(':scope > iframe');
        if(!f){ readInline(el, st) }
      });
      layout();
    }else{ onVvSkim() }
  }, {passive: true});
  W[ON]('message', function(e){
    var d = e.data, fr, cy, hit;
    if(!d || 'kit:skim' !== d.type || e.origin !== (DEV ? 'null' : location.origin)){ return }
    fr = kit.views && kit.views.get(e.source);
    if(!fr){ list.querySelectorAll('iframe').forEach(function(f){ if(f.contentWindow === e.source){ fr = f } }) }
    if(!fr || !list.contains(fr)){ return }
    cy = (d.y || 0) + fr.getBoundingClientRect().top;
    hit = owner(fr);
    if('ts' === d.ev){ inTouch = 1; pick(cy, 0, hit) }
    else if('pd' === d.ev){ pick(cy, 0, hit) }
    else if('te' === d.ev || 'pu' === d.ev || 'tc' === d.ev){ inTouch = 0; if(grab){ grab = '' } soon() }
    else if('wh' === d.ev){ pick(cy, d.dir || 0, hit) }
  });
  scan();
}

var DEV = ('file:' === location.protocol);
if(W !== W.parent){
  var post = function(ev, y, dir){
    if(W._skimOn){ return }
    try{ W.parent.postMessage({type: 'kit:skim', ev: ev, y: y || 0, dir: dir || 0}, DEV ? '*' : location.origin) }catch(e){}
  };
  W[ON]('touchstart', function(e){ var t = e.touches[0]; if(t){ post('ts', t.clientY) } }, {passive: true, capture: true});
  W[ON]('touchend', function(e){ if(!e.touches || !e.touches.length){ post('te') } }, {passive: true, capture: true});
  W[ON]('touchcancel', function(e){ if(!e.touches || !e.touches.length){ post('tc') } }, {passive: true, capture: true});
  W[ON]('pointerdown', function(e){ if(e.pointerType !== 'touch'){ post('pd', e.clientY) } }, {passive: true, capture: true});
  W[ON]('pointerup', function(e){ if(e.pointerType !== 'touch'){ post('pu') } }, {passive: true, capture: true});
  W[ON]('pointercancel', function(e){ if(e.pointerType !== 'touch'){ post('pu') } }, {passive: true, capture: true});
  W[ON]('wheel', function(e){ post('wh', e.clientY, e.deltaY > 0 ? 1 : (e.deltaY < 0 ? -1 : 0)) }, {passive: true, capture: true});
  W[ON]('message', function(e){
    var d = e.data, fr;
    if(!d || 'kit:skim' !== d.type || e.origin !== (DEV ? 'null' : location.origin) || D.querySelector('.skim')){ return }
    fr = kit.views && kit.views.get(e.source);
    if(!fr){ D.querySelectorAll('iframe').forEach(function(f){ if(f.contentWindow === e.source){ fr = f } }) }
    if(!fr){ return }
    try{ W.parent.postMessage({type: 'kit:skim', ev: d.ev, y: (d.y || 0) + fr.getBoundingClientRect().top, dir: d.dir || 0}, DEV ? '*' : location.origin) }catch(err){}
  });
}

kit.skim = function(root){
  if(root && root.classList && root.classList.contains('skim')){ init(root); return root }
  (root || D).querySelectorAll('.skim').forEach(init);
};
if('loading' !== D.readyState){ kit.skim(D) }
else { D[ON]('DOMContentLoaded', function(){ kit.skim(D) }) }
kit.ear('join>.skim', function(eve){ kit.skim(eve.target) });
}(window, document));

/* ===== layer: http (kit.fetch, kit.createServer, kit.bind, form submit, onload ready) ===== */
;(function(W, D){
var ON = 'addEventListener', HI = 'createElement', U, DEV = ('file:' === location.protocol), kit = W.kit;
var tag = Math.random().toString(36).slice(2), seq = 0, job = {}, pool = {}, late = [], live = new WeakMap(), nav = new WeakMap(), busy = new WeakMap(), server, skip, seen;
kit.querystring = {
  parse: function(qs){ var o = Object.create(null); new URLSearchParams(qs).forEach(function(v, k){ if('__proto__' !== k){ o[k] = v } }); return o }
};
function root(node){ return node === W ? D : node || D }
function read(node, top, body, key){
  if(node !== top){ body = read(node.parentNode, top, body); key = node.getAttribute && node.getAttribute('name'); if(key && null != body){ body = body[key] } }
  return body;
}
function head(node, top, key, name){
  while(node !== top){ name = node.getAttribute && node.getAttribute('name'); if(name){ key = name } node = node.parentNode }
  return key;
}
kit.bind = function(top, body, all, i, node, val){
  top = root(top); top.bound = body; all = top.querySelectorAll('[name]');
  for(i = 0; i < all.length; i += 1){
    node = all[i]; if(null == body || !(head(node, top) in Object(body))){ continue } val = read(node, top, body);
    node.hidden = U === val || null === val || false === val;
    if(node.hidden || val && 'object' === typeof val){ continue }
    if(/^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName)){ node.value = val } else { node.textContent = val }
  }
  return top;
};
function url(raw, out){
  out = new URL(raw || location.href, location.href);
  if(DEV ? 'file:' !== out.protocol : location.origin !== out.origin){ throw new TypeError('Kit URL must be local') }
  out.hash = ''; return out.href;
}
function name(raw){ raw = '' + (raw || ''); return '_' === raw[0] ? '' : raw }
function say(view, msg){ skip = msg; kit.say(msg, 'http', view); skip = null }
function keep(id, one){
  if(one = job[id]){ return one } one = job[id] = {};
  one.stop = setTimeout(function(){ lose(id, 1) }, kit.wait || 5099); return one;
}
function lose(id, no, one, list, i){
  if(!(one = job[id])){ return } delete job[id]; clearTimeout(one.stop);
  if(one.view){
    list = nav.get(one.view) || [];
    for(i = 0; i < list.length; i += 1){ if(list[i].ask === id){ list.splice(i, 1); break } }
    if(busy.get(one.view) === id){ busy.delete(one.view) }
    list = one.view; Promise.resolve().then(function(){ pump(list) });
  }
  if(no && one.no){ one.no(new Error('timeout')) }
  return one;
}
function done(msg, one, err){
  one = lose(msg.reply);
  if(one && one.ok){
    if(300 > msg.code){ one.ok(msg.body) }
    else { err = new Error(msg.body || msg.code); err.status = msg.code; err.body = msg.body; one.no(err) }
    return;
  }
  if(one && one.back){ say(one.back, msg); return }
  if(W !== W.parent){ kit.up(msg, 'http') }
}
function fail(req, code, body){ done({reply: req.ask, code: code, body: body}) }
function find(want, omit){ return [].filter.call(D.getElementsByName(want), function(i){ return i !== omit && 'IFRAME' === i.tagName }) }
function pump(view, list, req, src){
  if(busy.has(view)){ return }
  list = nav.get(view); if(!list || !list.length){ nav.delete(view); return }
  req = list[0];
  if(live.get(view) !== req.url){
    try{ src = url(view.getAttribute('src')) }catch(err){ src = '' }
    if(src !== req.url || view.readyState){ live.delete(view); view.readyState = 0; view.src = req.url + '#kit' }
    return;
  }
  list.shift(); busy.set(view, req.ask); req.to = ''; say(view, req);
}
function push(view, req, list){
  if(!view || !view.contentWindow){ throw new TypeError('Kit iframe missing window') }
  if((job[req.ask] || '').view === view){ return }
  try{ if(view.readyState && url(view.contentWindow.location.href) === req.url){ live.set(view, req.url) } }catch(err){}
  list = nav.get(view) || []; list.push(req); nav.set(view, list);
  keep(req.ask).view = view; pump(view);
}
function wake(eve, view, src){
  view = eve.target; if(!view || 'IFRAME' !== view.tagName){ return }
  try{ src = url(eve.detail || view.getAttribute('src')) }catch(err){ return }
  if(src !== url(view.getAttribute('src'))){ return }
  live.set(view, src); pump(view);
}
function seek(req, omit, hit){
  hit = find(req.to, omit);
  if(1 < hit.length){ fail(req, 409); return }
  if(hit.length){ try{ push(hit[0], req) }catch(err){ fail(req, 410) } return }
  if(W !== W.parent){ kit.up(req, 'http'); return }
  fail(req, 404);
}
function take(req, res){
  req.query = kit.querystring.parse(new URL(req.url).search);
  if(!server){ if('loading' === D.readyState){ late.push(req) } else { fail(req, 501) } return }
  seen = 1; res = res || {status: 200, sent: 0};
  res.end = res.end || function(body){ if(res.sent){ return } res.sent = 1; done({reply: req.ask, code: res.status, body: body}) };
  res.send = function(node, body){ node = root(node); body = node.bound; node.bound = U; res.end(U === body ? (node.nodeType ? req.body : node) : body); return node };
  Promise.resolve().then(function(){ return server(req, res) }).then(function(data){ if(!res.sent){ res.end(data) } }, function(err){ if(!res.sent){ res.status = 500; res.end(err.message || '' + err) } });
}
function drain(no, list){ list = late; late = []; list.forEach(function(req){ no && !server ? fail(req, 501) : take(req) }) }
function ask(req, send){
  return new Promise(function(ok, no, id, one){
    req.ask = id = tag + (++seq); one = keep(id); one.ok = ok; one.no = no;
    try{ send(req) }catch(err){ lose(id); no(err) }
  });
}
function pod(src, view){
  view = pool[src]; if(view && view.isConnected){ return view }
  view = D[HI]('iframe'); view.hidden = true; view.src = src + '#kit'; (D.body || D.documentElement).appendChild(view);
  return pool[src] = view;
}
kit.fetch = function(to, body, target, view, src, req, aim){
  try{
    if(to && 'IFRAME' === to.tagName){ view = to; src = view.getAttribute('src') || view.getAttribute('lazy'); if(!src){ throw new TypeError('Kit iframe needs a URL') } kit.lazy && kit.lazy(view) }
    else { src = to }
    src = url(src); req = {url: src, body: body, to: ''};
    if(view){ return ask(req, function(msg){ push(view, msg) }) }
    if(target && 'IFRAME' === target.tagName){ return ask(req, function(msg){ push(target, msg) }) }
    if(target){ aim = name(target); if(!aim){ return Promise.reject(Object.assign(new Error(400), {status: 400})) } req.to = aim; return ask(req, function(msg){ seek(msg) }) }
    return ask(req, function(msg){ push(pod(src), msg) });
  }catch(err){ return Promise.reject(err) }
};
kit.createServer = function(fn){
  server = fn || function(){}; Promise.resolve().then(drain);
  if(location.search && '#kit' !== location.hash){ W[ON]('load', function(){ if(seen){ return } take({url: location.href, body: kit.querystring.parse(location.search)}, {status: 200, end: function(){}}) }) }
};
kit.ears.http = 1;
D[ON]('ready', wake);
W[ON]('http', function(eve, msg, src, one){
  msg = eve.detail; if(!msg || skip === msg){ return }
  if(msg.reply){ done(msg); return } if(!msg.ask){ return }
  src = eve.target && 'IFRAME' === eve.target.tagName ? eve.target : null;
  if(src){ if((job[msg.ask] || '').back === src){ return } one = keep(msg.ask); one.back = src }
  msg.to ? seek(msg, src) : take(msg);
});
W[ON]('DOMContentLoaded', function(){ drain(1) });
function fields(f, data){
  data = Object.create(null);
  new FormData(f).forEach(function(val, key){ if('__proto__' !== key){ data[key] = U === data[key] ? val : [].concat(data[key], val) } });
  return data;
}
W[ON]('submit', function(eve, f, aim){
  f = eve.target; aim = f && name(f.target);
  if(!aim || 'FORM' !== f.tagName || 'post' !== f.method || eve.defaultPrevented){ return }
  eve.preventDefault(); kit.fetch(f.action, fields(f), aim);
});
var p = HTMLIFrameElement.prototype, _ifL;
while(p && !(_ifL = Object.getOwnPropertyDescriptor(p, 'onload'))){ p = Object.getPrototypeOf(p) }
_ifL = _ifL || {};
Object.defineProperty(HTMLIFrameElement.prototype, 'onload', {
  set: function(fn){
    var i = this; if(i.contentWindow){ kit.views.set(i.contentWindow, i) }
    if(!fn){ return _ifL.set ? _ifL.set.call(i, fn) : (i.onloaded = fn) }
    var w = function(e){
      if(i.readyState){ return fn.call(i, e) }
      var r = function(){ if(r.d){ return } r.d = 1; fn.call(i, e) };
      kit.ear('ready', function(){ i.readyState = 1; r() }, i); setTimeout(r, 99);
    };
    _ifL.set ? _ifL.set.call(i, w) : i[ON]('load', w);
  }
});
}(window, document));

/* ===== layer: nav (hash path router + root-scroll page bridge + kit.fs shim + ready signal) ===== */
;(function(W, D){
var ON = 'addEventListener', HI = 'createElement', ID = 'getElementById', R = D.documentElement, kit = W.kit;
var rf, rd, rw, rro, rpad, rraf = 0, rdownAt = 0, rlastW = -1, rlastY = -1, ridle = 0;
function rsize(){ if(rd && rd.documentElement && rpad){ rpad.style.height = Math.max(rd.documentElement.scrollHeight, (rd.body || '').scrollHeight || 0) + 'px' } }
function rsync(){
  rraf = 0;
  if(!rw){ return }
  var y = W.scrollY;
  if(y !== rlastW){
    rlastW = y; ridle = 0; rdownAt = performance.now();
    if(rw.scrollY !== y){ rlastY = y; rw.scrollTo(0, y) }
    rraf = requestAnimationFrame(rsync);
  } else if(++ridle < 3){
    rraf = requestAnimationFrame(rsync);
  }
}
function rdown(){
  if(!rw){ return }
  rdownAt = performance.now();
  if(!rraf){ ridle = 0; rraf = requestAnimationFrame(rsync) }
}
function rback(){
  if(!rw || performance.now() - rdownAt < 140){ return }
  if(Math.abs(rw.scrollY - W.scrollY) > 1){
    rlastY = W.scrollY;
    rw.scrollTo(0, W.scrollY);
  }
}
kit.rollBy = function(dy){
  if(!dy || !rw){ return }
  rsize();
  var ny = Math.max(0, W.scrollY + dy);
  rlastW = rlastY = ny;
  rdownAt = performance.now();
  W.scrollTo(0, ny);
  rw.scrollTo(0, ny);
};
kit.roll = function(i){
  if(W !== W.parent){ return }
  i = D.querySelector('iframe.main.page');
  if(!i){
    if(rf){ R.classList.remove('roll'); if(rro){ rro.disconnect(); rro = 0 } rf = rd = rw = 0 }
    return;
  }
  try{ if((i === rf && rd === i.contentDocument) || !i.contentDocument || !i.contentDocument.body){ return } }catch(e){ return }
  rf = i; rd = i.contentDocument; rw = i.contentWindow;
  if(!rd.getElementById('roll-css')){
    var s = rd[HI]('style'); s.id = 'roll-css'; s.textContent = 'html{overflow:hidden!important;overscroll-behavior:auto!important}';
    (rd.head || rd.documentElement).appendChild(s);
  }
  if(!rpad){ rpad = D[HI]('div'); rpad.id = 'roll'; D.body.appendChild(rpad) }
  R.classList.add('roll');
  if(rro){ rro.disconnect() }
  if(W.ResizeObserver){ rro = new ResizeObserver(rsize); rro.observe(rd.body); rro.observe(rd.documentElement) }
  rw[ON]('scroll', rback, {passive: true});
  rsize(); W.scrollTo(0, rw.scrollY);
};
if(W === W.parent){
  W[ON]('scroll', rdown, {passive: true});
  var rwide = W.innerWidth, rsRaf = 0;
  W[ON]('resize', function(){ if(W.innerWidth === rwide){ return } rwide = W.innerWidth; if(!rsRaf){ rsRaf = requestAnimationFrame(function(){ rsRaf = 0; rsize() }) } }, {passive: true});
  D[ON]('load', function(){ kit.roll() }, true);
}
location.__dirname = location.href.split('/').slice(0, -1).join('/');
Object.defineProperty(location, 'path', {
  get: function(){ return kit.path },
  set: function(path, view){
    if(!path){ return }
    path = path.replace(location.__dirname, '').replace(/^\.?\//, '');
    if(kit.path === (kit.path = path)){ return }
    view = D[ID](path);
    if(!view){
      view = D[HI]('iframe'); view.id = path; view.style.opacity = '0';
      var show = function(){ view.style.opacity = ''; kit.frame && kit.frame.refresh() };
      view[ON]('load', show, {once: true});
      setTimeout(show, 1500);
      view.src = path; D.body.appendChild(view);
    }
    D.querySelectorAll('.main').forEach(function(one){ one.classList.remove('main') });
    view.classList.add('main', 'page');
    if(location.hash.slice(1) !== path){ location.hash = path }
    kit.frame && kit.frame.refresh();
    kit.roll();
  }
});
kit.fs = { files: {},
  createReadStream: function(url){
    url = (url || '').replace(location.__dirname + '/', '').split('#')[0];
    var data = this.files[url], end = 0, tmp;
    return { _: {},
      on: function(eve, cb){ this._[eve] = cb; 'open' == eve && setTimeout(cb, 0); return this },
      pipe: function(dest){
        var rs = this, i; if(end){ return dest } end = 1;
        function load(){
          (data = i).onload = 0; if(!data){ return (tmp = rs._.error) && tmp({code: 'ENOENT'}) }
          (tmp = rs._.data) && tmp(data); (tmp = rs._.end) && tmp(); dest.end(data);
        }
        if(i = D[ID](url)){ setTimeout(load, 0) }
        else { (i = D[HI]('iframe')).onload = load; i.id = (i.src = url); D.body.appendChild(i) }
        return dest;
      }
    };
  },
  readFileSync: function(){}, readFile: function(){}, writeFileSync: function(){}, writeFile: function(){}, createWriteStream: function(){}, readdir: function(){}
};
W[ON]('DOMContentLoaded', function(m){
  m = D.body; if(m){ m.classList.add('main', 'page'); m.id = (kit.path = location.href.replace(location.__dirname + '/', '').split('#')[0]) }
  function change(eve){
    eve = eve || ''; eve = eve.detail || eve.data || eve;
    var hash = (eve.newURL || '').split('#')[1] || '';
    if('.' == hash[0] || '/' == hash[0]){ location.hash = hash.slice(1); return }
    if(!eve && !hash){ return }
    location.path = hash;
    eve && kit.up({newURL: eve.newURL, oldURL: eve.oldURL}, 'hashchange');
  }
  W[ON]('hashchange', change);
  kit.frame && kit.frame.refresh();
});
kit.up(location.href, 'ready');
}(window, document));

/* ===== layer: edge (1 --hit top/bottom scroll limits: natural initial scroll for top-left pages) ===== */
;(function(W, D){
  var R = D.documentElement, done = 0, fresh = 0;
  try{ fresh = !W.history.state && !(W.performance && performance.getEntriesByType && (performance.getEntriesByType('navigation')[0] || {}).type.match(/reload|back_forward/)) }catch(e){ fresh = 1 }
  kit.edge = function(){ // top-left pages: start scrolled past the top edge so the page does not open on blank buffer (only while still at scroll 0)
    if(done || W !== W.parent || !fresh || location.hash || W.scrollY){ return }
    var b = D.body, cs, y;
    if(!b || R.classList.contains('part') || R.classList.contains('roll')){ return }
    cs = getComputedStyle(b);
    if(cs.display.indexOf('grid') >= 0 && /center/.test(cs.alignContent)){ return } // kit default center-center: buffers are symmetric, scroll 0 is already centered
    y = Math.round(b.getBoundingClientRect().top * -1 + (parseFloat(cs.paddingTop) || 0));
    if(y > 0){ done = 1; W.scrollTo(0, y) }
  };
  if(D.readyState === 'loading'){ D.addEventListener('DOMContentLoaded', function(){ kit.edge() }, {once: true}) } else { kit.edge() }
  W.addEventListener('load', function(){ kit.edge() }, {once: true});
  W.addEventListener('scroll', function(){ if(W.scrollY){ done = 1 } }, {passive: true, once: true});
}(window, document));
