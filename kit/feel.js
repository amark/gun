/* gun/kit/feel.js: uniform feel for button-like items everywhere (auto-loaded by kit/web.js).
   - springy/squishy press + release, same motion as ls items (kit/aim.css squeeze, tap, hop)
   - small haptic on every tap and on long-press activation (navigator.vibrate: Android Chrome; iOS Safari has no vibrate API)
   - kit.buzz(pattern) shared helper */
;(function(D, W){
'use strict';
var kit = W.kit = W.kit || function(){};
if(kit.feel){ return }
var SEL = 'button, summary, [role=button], a.pop, .pop > a, label.pop';
var AIM = ['aim-press', 'aim-hop', 'aim-tap', 'aim-zip', 'aim-fly', 'aim-back'];
var HOLD = 450, down = null;

kit.buzz = function(p){ if(W.navigator && navigator.vibrate){ try{ navigator.vibrate(p == null ? 10 : p) }catch(e){} } };

var css = D.createElement('style'); css.id = 'feel-css';
css.textContent =
  ':where(button, summary, [role=button]) { --time: 460ms; --squeeze: .08; --lift: .2em; --pow: .6; --s0: 1; position: relative; }'
  + ':is(button, summary, [role=button]).feel-press, :is(button, summary, [role=button]).feel-hop, :is(button, summary, [role=button]).feel-tap { transform: none; }'
  + ':is(button, summary, [role=button]).feel-press { animation: feel-squeeze var(--time) cubic-bezier(.33, 1, .68, 1) forwards, feel-ready calc(var(--time) * .6) ease-in-out var(--time) infinite; }'
  + ':is(button, summary, [role=button]).feel-hop { z-index: 1; animation: feel-hop-s calc(var(--time) * .55) linear both, feel-hop-y calc(var(--time) * .55) both; }'
  + ':is(button, summary, [role=button]).feel-tap { animation: feel-tap calc(var(--time) * .32) cubic-bezier(.22, 1, .36, 1); }'
  + '@keyframes feel-squeeze { to { scale: calc(1 - var(--squeeze)); } }'
  + '@keyframes feel-ready { 0%, 100% { scale: calc(1 - var(--squeeze)); } 50% { scale: calc(1 - var(--squeeze) * .65); } }'
  + '@keyframes feel-hop-s { 0% { scale: var(--s0); } 38% { scale: calc(1 + .08 * var(--pow)); } 70% { scale: calc(1 - .025 * var(--pow)); } 100% { scale: 1; } }'
  + '@keyframes feel-hop-y { 0% { translate: 0 0; animation-timing-function: cubic-bezier(.2, .8, .35, 1); } 38% { translate: 0 calc(var(--lift) * -1 * var(--pow)); animation-timing-function: cubic-bezier(.55, 0, .75, .4); } 78%, 100% { translate: 0 0; } }'
  + '@keyframes feel-tap { 0% { scale: .92; } 45% { scale: 1; } 72% { scale: .96; } 100% { scale: 1; } }'
  + '@media (prefers-reduced-motion: reduce) { :is(button, summary, [role=button]).feel-hop { --lift: 0em; } }'
  /* entrance animations (puddle-in, pop-in) are switched off once done (.feel-in), so a later press can't restart them
     from opacity 0 */
  + '.feel-in, .puddle > .feel-in, kit button.feel-in { animation: none; }' /* unlayered: beats entrance animations in any layer */
  /* kit.aim is a sub-layer of kit, so kit-layer rules beat it; restate aim's press/squish animations unlayered so they win over finished entrances */
  + '.pop.aim-press { animation: aim-squeeze var(--time) cubic-bezier(.33, 1, .68, 1) forwards, aim-ready calc(var(--time) * .6) ease-in-out var(--time) infinite; }'
  + '.pop.aim-hop { animation: aim-hop-s calc(var(--time) * .55) linear both, aim-hop-y calc(var(--time) * .55) both; }'
  + '.pop.aim-hop.aim-sit { animation: aim-hop-s calc(var(--time) * .6) linear both, aim-hop-y calc(var(--time) * .6) both, aim-flash calc(var(--time) * .65) ease-out both; }'
  + '.pop.aim-tap { animation: aim-tap calc(var(--time) * .32) cubic-bezier(.22, 1, .36, 1); }'
  + '.pop.aim-fly { animation: aim-fly calc(var(--time) * .45) cubic-bezier(.4, 0, 1, .6) forwards; }'
  + '.pop.aim-back { animation: aim-back calc(var(--time) * .45) cubic-bezier(.22, 1, .36, 1) both; }'
  /* keep animated items on one stable compositing layer so they don't blink when a layer is created/dropped */
  + ':where(button, summary, [role=button], .pop) { -webkit-backface-visibility: hidden; backface-visibility: hidden; }';
(D.head || D.documentElement).appendChild(css);

function item(t){ return t && t.closest ? t.closest(SEL) : null }
function owned(el){ // ls items (.pop) already get this motion from kit/aim.js
  if(!el || el.disabled){ return true }
  if(el.closest('.pop')){ return true } // .pop items are driven by kit/aim.js (ls)
  for(var i = 0; i < AIM.length; i++){ if(el.classList.contains(AIM[i])){ return true } }
  return false;
}
function clear(el){ if(el){ el.classList.remove('feel-press', 'feel-hop', 'feel-tap') } }
function play(el, cls, s0){
  clear(el);
  if(s0 != null){ el.style.setProperty('--s0', s0) }
  void el.offsetWidth; el.classList.add(cls);
}
function scaleOf(el){ var s = parseFloat(getComputedStyle(el).scale); return s > 0 ? s.toFixed(3) : '1' }

W.addEventListener('pointerdown', function(e){
  if(e.pointerType === 'mouse' && e.button){ return }
  var el = item(e.target);
  if(down){ clearTimeout(down.tid); down = null }
  if(!el || el.disabled){ return }
  down = { el: el, id: e.pointerId, x: e.clientX, y: e.clientY, t0: performance.now(), moved: 0, held: 0, tid: 0, own: owned(el) };
  if(!down.own){ play(el, 'feel-press') }
  down.tid = setTimeout(function(){
    if(!down || down.moved){ return }
    down.held = 1; if(!down.own){ kit.buzz(18) } // long-press activation (.pop: kit/aim.js already buzzes its hold)
  }, HOLD);
}, true);

W.addEventListener('pointermove', function(e){
  if(!down || e.pointerId !== down.id || down.moved){ return }
  if(Math.abs(e.clientX - down.x) > 8 || Math.abs(e.clientY - down.y) > 8){
    down.moved = 1; clearTimeout(down.tid);
    if(!down.own){ clear(down.el) }
  }
}, true);

function up(e, cancel){
  if(!down || e.pointerId !== down.id){ return }
  var d = down; down = null; clearTimeout(d.tid);
  if(cancel || d.moved){ if(!d.own){ clear(d.el) } return }
  if(!d.own){
    var s0 = scaleOf(d.el);
    play(d.el, d.held ? 'feel-hop' : 'feel-tap', d.held ? s0 : null);
  }
  if(!d.held){ kit.buzz(10) } // tap (long press already buzzed when it activated)
}
W.addEventListener('pointerup', function(e){ up(e, false) }, true);
W.addEventListener('pointercancel', function(e){ up(e, true) }, true);

var ENTER = /^(puddle-in|pop-in)$/;
D.addEventListener('animationend', function(e){
  var el = e.target;
  if(!el || !el.classList){ return }
  if(/^feel-(tap|hop-s)$/.test(e.animationName)){ el.classList.remove('feel-tap', 'feel-hop') }
  if(ENTER.test(e.animationName)){ el.classList.add('feel-in') } // entrance finished: don't replay it later
});


kit.feel = 1;
}(document, window));
