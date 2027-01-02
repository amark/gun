// gun/kit/mend.js: shared UI drift recovery for kit pages (roll spacer, app/shell scroll, overflow locks, keyboard state, skim peek offsets, sub-iframe focus)
// Event-driven; checks are coalesced into one idle turn. Always-on checks only undo drift that is stale against a known correct value.
// Debug-only (riskier) corrections + state listing: kit.mend.debug = 1, or ?mend=debug / #mend=debug, or localStorage.mendDebug = 1
;(function(W, D){
if(W.kit && W.kit.mend){ return }
var ON = 'addEventListener', R = D.documentElement, kit = W.kit = W.kit || function(){};
var K = kit.mend = {hooks: [], last: null, debug: 0};
var wait = 0, wake = 0, why = '';

try{ K.debug = /[?#&]mend=debug\b/.test(location.href) || '1' === localStorage.mendDebug }catch(e){}

function top(){ try{ return W.top || W }catch(e){ return W } }
function par(){ try{ return W.parent !== W && W.parent.document ? W.parent : null }catch(e){ return null } }
function idle(fn){
  if(W.requestIdleCallback){ return W.requestIdleCallback(fn, {timeout: 180}) }
  return requestAnimationFrame(function(){ setTimeout(fn, 0) });
}
// deepest focused element, walking down through same-origin iframes (iframe focus does not bubble to the parent document)
K.live = function(d, a){
  d = D; a = d.activeElement;
  while(a && 'IFRAME' === a.tagName){
    try{ d = a.contentDocument; a = d && d.activeElement }catch(e){ return a }
  }
  return a;
};
// keyboard height from the top visual viewport; 0 when closed (< 60px is URL bar noise) or when pinch-zoomed
K.kbpx = function(w, vv, n){
  w = top(); vv = w && w.visualViewport;
  if(!vv || vv.scale > 1.01){ return 0 }
  n = Math.max(0, Math.round((w.innerHeight || 0) - vv.height - vv.offsetTop));
  return n < 60 ? 0 : n;
};
function editable(a){ return !!(a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) }
function foc(a){
  a = K.live();
  if(!a || a === D.body || a === R){ return 'none' }
  if(a.matches && a.matches('prompt')){ return 'prompt' }
  if('code' === a.id && a.isContentEditable){ return 'cat' }
  if(editable(a)){ return 'other' }
  return 'none';
}

K.read = function(tag, p, n, s){
  p = par(); n = K.kbpx();
  s = {
    view: R.classList.contains('roll') || (p && p.document.documentElement.classList.contains('roll')) ? 'roll' : 'page',
    focus: foc(),
    kb: n,
    scroll: p && p.document.documentElement.classList.contains('roll') ? 'app' : 'shell',
    vp: 'wake' === tag ? 'wake' : (n > 120 ? 'kb' : 'full'),
    drift: []
  };
  return s;
};

// phantom prompt focus: a <prompt> that is focused but not editable cannot take typing, yet can hold the keyboard open
// keyboard state: with nothing editable focused and the keyboard closed, kbon and --key must be off
K.key = function(s, tag, a, p, k){
  a = D.activeElement;
  if(a && a.matches && a.matches('prompt') && !a.isContentEditable){
    a.blur(); s.focus = 'none'; s.drift.push('focus');
  }
  if('none' === s.focus && s.kb < 60){
    if(R.classList.contains('kbon')){ R.classList.remove('kbon'); s.drift.push('kbon') }
    p = top();
    try{
      k = parseFloat(p.document.documentElement.style.getPropertyValue('--key')) || 0;
      if(k > 0){ p.document.documentElement.style.setProperty('--key', '0px'); s.drift.push('key') }
    }catch(e){}
    k = parseFloat(R.style.getPropertyValue('--key')) || 0;
    if(k > 0){ R.style.setProperty('--key', '0px'); s.drift.push('key') }
  }
};

// overflow lock is stale only when kit itself says this page is the main (unlocked) page; a sub page that kit locked on purpose keeps its lock
function locked(w){ try{ return !!(w.frameElement && w.frameElement._kitSubLocked) }catch(e){ return 0 } }
function unlock(el, s){
  if(el && 'hidden' === el.style.overflow){ el.style.overflow = ''; s.drift.push('flow') }
}
K.roll = function(s, tag, p, pd, pr, pad, want, cur, max, py, wy, fe, list, all, i){
  p = par();
  try{ fe = W.frameElement }catch(e){ fe = null }
  if(!p || !fe || !fe.classList.contains('main')){ return }
  pd = p.document; pr = pd.documentElement;
  if(!locked(W)){
    unlock(D.body, s); unlock(R, s);
    unlock(pd.body, s); unlock(pr, s);
  }
  if(!pr.classList.contains('roll') && p.kit && p.kit.roll){ p.kit.roll(); s.drift.push('roll') }
  want = Math.max(R.scrollHeight || 0, D.body.scrollHeight || 0);
  pad = pd.getElementById('roll');
  if(pad && want > 0){
    cur = parseFloat(pad.style.height) || 0;
    if(Math.abs(cur - want) > 4){ pad.style.height = want + 'px'; s.drift.push('roll') }
  }
  max = Math.max(0, want - (p.innerHeight || W.innerHeight || 0));
  py = p.scrollY || 0; wy = W.scrollY || 0;
  // always-on: only pull back a scroll position that is past the end of the content (never valid)
  if(py > max + 2){ p.scrollTo(0, max); s.drift.push('sync') }
  if(wy > max + 2){ W.scrollTo(0, max); s.drift.push('sync') }
  // debug-only: force app and shell scroll to agree (kit.roll already syncs them on scroll; forcing it can fight a peek shift mid-gesture)
  if(K.debug && Math.abs(py - wy) > 2 && py <= max + 2){
    wy = Math.max(0, Math.min(py, max));
    W.scrollTo(0, wy); s.drift.push('sync');
  }
  if('wake' === tag){
    // skim marks its list with data-shift while a peek shift intentionally offsets cards via style.top; never clear those
    list = D.querySelector('.skim');
    if(list && !list.hasAttribute('data-shift')){
      all = list.children;
      for(i = 0; i < all.length; i++){ if(all[i].style.top){ all[i].style.top = ''; s.drift.push('top') } }
    }
  }
};

K.step = function(){
  var tag = why, i; wait = 0; why = '';
  if(D.hidden){ return }
  var s = K.read(tag);
  K.key(s, tag);
  K.roll(s, tag);
  for(i = 0; i < K.hooks.length; i++){ try{ K.hooks[i](s, tag) }catch(e){} }
  K.last = s;
  if(K.debug && s.drift.length){ try{ console.debug('mend', tag, s.name || '', s.drift.join(','), s) }catch(e){} }
};

K.run = function(tag){
  if('wake' === tag || !why){ why = tag || 'ev' }
  if(wait){ return }
  wait = idle(K.step);
};

K.wake = function(){
  if(D.hidden){ return }
  K.run('wake');
  if(wake){ clearTimeout(wake) }
  wake = setTimeout(function(){ wake = 0; K.run('wake') }, 300);
};

K.state = function(){ return K.last || K.read('') };
K.use = function(fn){ if('function' === typeof fn && K.hooks.indexOf(fn) < 0){ K.hooks.push(fn) } };

D[ON]('visibilitychange', K.wake);
W[ON]('pageshow', K.wake);
W[ON]('focus', K.wake);
W[ON]('resize', function(){ K.run('size') }, {passive: true});
W[ON]('orientationchange', K.wake);
D[ON]('focusin', function(){ K.run('focus') });
D[ON]('focusout', function(){ K.run('blur') });
if(W.visualViewport){ W.visualViewport[ON]('resize', function(){ K.run('vp') }) }
(function(p){
  if(!p){ return }
  p.document[ON]('visibilitychange', K.wake);
  p[ON]('pageshow', K.wake);
  p[ON]('focus', K.wake);
  p[ON]('resize', function(){ K.run('size') }, {passive: true});
  if(p.visualViewport){ p.visualViewport[ON]('resize', function(){ K.run('vp') }) }
}(par()));
var seen = new WeakSet(), docs = new WeakMap();
// focus inside a sub iframe (e.g. tapping an editor) does not reach this document, so listen inside each same-origin iframe too
K.hear = function(f, d){
  try{ d = f.contentDocument }catch(e){ return }
  if(!d || docs.get(f) === d){ return }
  docs.set(f, d);
  d[ON]('focusin', function(){ K.run('focus') });
  d[ON]('focusout', function(){ K.run('blur') });
  d[ON]('visibilitychange', K.wake);
};
K.hook = function(f){
  if(!f || 'IFRAME' !== f.tagName || seen.has(f)){ return }
  seen.add(f);
  f[ON]('load', function(){ K.hear(f) });
  K.hear(f);
};
D.querySelectorAll('iframe').forEach(K.hook);
if(W.MutationObserver){ new MutationObserver(function(ms){
  ms.forEach(function(m){ m.addedNodes.forEach(function(n){
    if(1 !== n.nodeType){ return }
    if('IFRAME' === n.tagName){ K.hook(n) }
    else if(n.querySelectorAll){ n.querySelectorAll('iframe').forEach(K.hook) }
  }) });
}).observe(D.documentElement, {childList: true, subtree: true}) }
if(kit.ear){ kit.ear('style', function(){ K.run('style') }, D.documentElement) }
K.run('init');
}(window, document));
