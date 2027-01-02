// kit/key.js: the soft keyboard, once, for the top page (web.js loads it; iframes get its var from kit.vars).
// Keyboard overlays the page (interactive-widget=resizes-visual), so the layout never resizes and 100lvh holds still while bars slide.
// --key = px of the layout viewport the keyboard covers. Fixed bottom things: translate: 0 calc(var(--key) * -1) (compositor only).
// A focused field below the keyboard's top is scrolled up above it (show); html also has scroll-padding-bottom: var(--key) for the browser's own scrolls.
;(function(){
var W = window, D = document, vv = W.visualViewport, R = D.documentElement, last = -1, raf = 0, tid = 0;
if(W !== W.parent || !vv){ return }
function live(d, a){ a = d.activeElement; while(a && 'IFRAME' === a.tagName){ try{ d = a.contentDocument; a = d && d.activeElement }catch(e){ return } } return a }
function edit(a){ return a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) }
function show(a, r, y, w, ws, i, dy, was){ a = live(D); if(!(last > 0 && edit(a))){ return }
  // the field's box in top window px, then scroll the nearest window that can (its own frame first, as the browser would; works with roll.js too)
  r = a.getBoundingClientRect(); y = 0; w = a.ownerDocument.defaultView; ws = [];
  while(w){ ws.push(w); if(w === W){ break } try{ y += w.frameElement.getBoundingClientRect().top; w = w.parent }catch(e){ return } }
  dy = (r.bottom + y) - (W.innerHeight - last - 8); if(dy <= 0){ dy = Math.min(0, r.top + y) } if(!dy){ return }
  for(i = 0; i < ws.length; i++){ was = ws[i].scrollY; ws[i].scrollBy(0, dy); if(Math.abs(ws[i].scrollY - was) > .5){ return } }
}
function soon(n){ W.clearTimeout(tid); n = 0; (function go(){ tid = W.setTimeout(function(){ show(); if(++n < 3){ go() } }, [160, 260, 380][n]) }()) } // after --key reached the iframes (kit.vars), then again as kit's .3s transitions and roll.js's spacer settle (show only moves a hidden field)
function sync(kb){ raf = 0;
  if(vv.scale > 1.01){ return } // pinch zoom shrinks vv too: not a keyboard
  kb = Math.max(0, Math.round(W.innerHeight - vv.height - vv.offsetTop)); if(kb < 60){ kb = 0 } // bar/URL jitter is not a keyboard
  if(kb === last){ return } last = kb;
  R.style.setProperty('--key', kb + 'px');
  if(W.kit && kit.vars && kit.vars.sync){ kit.vars.sync() }
  if(kb){ soon() }
}
function on(){ raf = raf || W.requestAnimationFrame(sync) }
vv.addEventListener('resize', on); vv.addEventListener('scroll', on);
D.addEventListener('focusin', soon);
sync();
}());
