/* gun/kit/aim.js: global `aim` pointer/touch/gyro session state + .pop gestures (tap, hop, sit, zip, snap).
   Standalone or composable on top of kit/web.js; updated in capture phase before element listeners run. */
;(function(D, W){
'use strict';
var R = D.documentElement, slots = [], frame = 0, raf = 0, rf = -1, rOut = null, MAX = 10, tickEl = null;
var KEYS = ['x', 'y', 'z', 't', 'w', 'b', 'l', 'dx', 'dy', 'vx', 'vy', 'cx', 'cy'];
var ALL = ['aim-press', 'aim-zip', 'aim-snap', 'aim-fly', 'aim-back', 'aim-hop', 'aim-sit', 'aim-tap'];
var CSS = { x: 'ax', y: 'ay', z: 'az', t: 'at', w: 'aw', b: 'ab', l: 'al', dx: 'adx', dy: 'ady', vx: 'avx', vy: 'avy', cx: 'acx', cy: 'acy' };

var aim = W.aim = { n: 0, r: 0, r_: 0, go: '', dir: '', gyroOn: 0,
  opt: { build: 1, angry: 1, pop: 1, taps: 0, ios: !!(W.kit && kit.ios) || /iP(ad|hone|od)/.test(navigator.userAgent) }
};

function sfx(i){ return i ? String(i + 1) : '' }
function pick(s, p){ return aim['it' + s] == null ? null : D.elementFromPoint(aim['cx' + s + p], aim['cy' + s + p]) }
for(var i = 0; i < MAX; i++)(function(s){
  KEYS.forEach(function(k){ aim[k + s] = 0; aim[k + s + '_'] = 0 });
  aim['e' + s] = 0; aim['k' + s] = 1; aim['id' + s] = null; aim['it' + s] = null;
  aim['at' + s] = function(){ return pick(s, '') };
  aim['at' + s + '_'] = function(){ return pick(s, '_') };
  aim['on' + s] = function(){ var a = pick(s, ''); return a && a.closest ? a.closest('.pop') : null };
  aim['on' + s + '_'] = function(){ var a = pick(s, '_'); return a && a.closest ? a.closest('.pop') : null };
})(sfx(i));

function ease(w){ return w >= 1 ? 1 : w <= 0 ? 0 : 1 - Math.pow(1 - w, 3) }
function num(cs, n, d){ var v = parseFloat(cs.getPropertyValue(n)); return isFinite(v) ? v : d }
function ms(cs){ var v = (cs.getPropertyValue('--time') || '').trim(), n = parseFloat(v); return !(n > 0) ? 1000 : /ms$/.test(v) ? n : n * 1000 }
function px(cs){
  var v = (cs.getPropertyValue('--hit') || '').trim() || '2em', n = parseFloat(v) || 2, fs = parseFloat(cs.fontSize) || 16;
  return /rem$/.test(v) ? n * (parseFloat(getComputedStyle(R).fontSize) || 16) : /px$/.test(v) ? n : n * fs;
}
function vib(p){ if(navigator.vibrate){ try{ navigator.vibrate(p) }catch(e){} } }
function tick(n){
  if(!aim.opt.ios || !D.body){ return }
  if(!tickEl){
    tickEl = D.createElement('label'); tickEl.setAttribute('aria-hidden', 'true');
    tickEl.style.cssText = 'position:fixed;left:-99em;top:-99em;width:1px;height:1px;opacity:0;pointer-events:none';
    var sw = D.createElement('input'); sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.tabIndex = -1;
    sw.style.appearance = 'auto'; sw.style.webkitAppearance = 'auto';
    tickEl.appendChild(sw); D.body.appendChild(tickEl);
  }
  for(var j = 0; j < n; j++){
    if(!j){ tickEl.click() }
    else { setTimeout(function(){ tickEl.click() }, j * 110) }
  }
}
aim.tick = tick;
function slotOf(id){ for(var j = 0; j < slots.length; j++){ if(slots[j] && slots[j].id === id){ return j } } return -1 }

function put(i, cx, cy, now, start){
  var s = sfx(i), S = slots[i], k, j;
  if(!start && S.f !== frame){ for(j = 0; j < KEYS.length; j++){ k = KEYS[j]; aim[k + s + '_'] = aim[k + s] } }
  S.f = frame;
  var dt = now - S.tn, dx = cx - S.sx, dy = cy - S.sy, t = now - S.t0;
  if(start){ aim['vx' + s] = aim['vy' + s] = 0 }
  else if(dt > 0){ aim['vx' + s] = aim['vx' + s] * .6 + (cx - S.lx) / dt * .4; aim['vy' + s] = aim['vy' + s] * .6 + (cy - S.ly) / dt * .4 }
  S.lx = cx; S.ly = cy; S.tn = now;
  aim['cx' + s] = cx; aim['cy' + s] = cy; aim['x' + s] = cx - S.ox; aim['y' + s] = cy - S.oy; aim['z' + s] = S.z;
  aim['dx' + s] = dx; aim['dy' + s] = dy; aim['l' + s] = Math.sqrt(dx * dx + dy * dy);
  aim['t' + s] = t; aim['w' + s] = t / S.time; aim['b' + s] = ease(t / S.time);
  if(start){ for(j = 0; j < KEYS.length; j++){ k = KEYS[j]; aim[k + s + '_'] = aim[k + s] } }
}

function r3(v){ return Math.round(v * 1000) / 1000 }
function css(st, s, o){
  for(var j = 0; j < KEYS.length; j++){ var k = KEYS[j], n = '--' + CSS[k] + o; st.setProperty(n, r3(aim[k + s])); st.setProperty(n + '_', r3(aim[k + s + '_'])) }
  st.setProperty('--ae' + o, r3(aim['e' + s])); st.setProperty('--ak' + o, r3(aim['k' + s]));
}
function vars(S, i){ css(S.pop.style, sfx(i), '') }
function bodyVars(i){ if(!D.body){ return } var s = sfx(i); css(D.body.style, s, s) }
function play(p, cls){
  ALL.forEach(function(c){ p.classList.remove(c) });
  if(cls){ void p.offsetWidth; cls.split(' ').forEach(function(c){ p.classList.add(c) }) }
}
function fire(p, name, S, s, pow){
  aim.go = name;
  var det = { name: name, dir: aim.dir, w: aim['w' + s], d: aim['l' + s] / S.hit, l: aim['l' + s], k: S.k, pow: pow || 0, slot: s || '1' };
  var ev = new CustomEvent(name, { bubbles: true, cancelable: true, detail: det });
  p.dispatchEvent(ev);
  if(W.kit && kit.say){ kit.say(det, 'aim', p) }
  return ev;
}

function begin(S, i){
  var p = S.pop, cs = getComputedStyle(p), r = p.getBoundingClientRect(), s = sfx(i);
  S.hit = px(cs); S.zipN = num(cs, '--zip', 3);
  var nx = (S.sx - S.ox) / (r.width / 2 || 1), ny = (S.sy - S.oy) / (r.height / 2 || 1);
  S.e = Math.min(1, Math.sqrt(nx * nx + ny * ny)); S.k = 1 + num(cs, '--bias', 1) * (1 - S.e);
  aim['e' + s] = S.e; aim['k' + s] = S.k;
  p.aimBy = S; S.zip = 0; S.angry = 0; S.lock = 0;
  if(S.zipN > 0){ try{ p.setPointerCapture(S.id) }catch(e){} }
  play(p, 'aim-press'); vars(S, i);
}
function hold(S, i, now){
  var s = sfx(i), b = aim['b' + s], o = aim.opt;
  if(S.zip || (S.zipN <= 0 && aim['l' + s] > 14)){ return }
  if(aim['w' + s] < 1){ if(o.build && now - S.buzz > 220 - 170 * b){ S.buzz = now; vib(Math.round(6 + 16 * b)) } }
  else if(!S.angry){
    S.angry = 1;
    var hev = fire(S.pop, 'hold', S, s, 1);
    if(hev && hev.defaultPrevented){ S.noHop = 1 }
    tick(1);
    if(o.angry){ var a = []; for(var j = 0; j < 60; j++){ a.push(28, 14) } vib(a) }
  }
  else if(!o.angry && o.build && now - S.buzz > 50){ S.buzz = now; vib(22) }
}
function end(S, i, cancel){
  var p = S.pop, s = sfx(i), w = aim['w' + s], d = aim['l' + s] / S.hit, k = S.k, pow, o = aim.opt;
  p.aimBy = null;
  try{ p.releasePointerCapture(S.id) }catch(e){}
  if(S.angry){ vib(0) }
  aim.dir = '';
  if(cancel){ play(p, ''); fire(p, 'cancel', S, s); return }
  if(S.zip){
    if(d > S.zipN){
      var dx = aim['dx' + s], dy = aim['dy' + s], h = Math.abs(dx) >= Math.abs(dy);
      aim.dir = h ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'top' : 'down');
      p.style.setProperty('--zx', h ? (dx < 0 ? -1 : 1) : 0); p.style.setProperty('--zy', h ? 0 : (dy < 0 ? -1 : 1));
      play(p, 'aim-fly'); fire(p, 'zip', S, s);
      if(o.taps){ vib([12, 40, 12]) } tick(1);
    } else {
      p.classList.remove('aim-zip'); p.classList.add('aim-snap');
      fire(p, 'snap', S, s); if(o.taps){ vib(6) }
    }
    return;
  }
  if(w >= 1 || d < .5 * k && w >= .5){
    var sit = w >= 1; pow = sit ? 1 : ease(w);
    if(sit && S.noHop){
      fire(p, 'sit', S, s, pow);
      return;
    }
    var s0 = parseFloat(getComputedStyle(p).scale); if(!(s0 > 0)){ s0 = 1 }
    p.style.setProperty('--pow', pow.toFixed(3)); p.style.setProperty('--s0', s0.toFixed(3));
    play(p, sit ? 'aim-hop aim-sit' : 'aim-hop'); fire(p, sit ? 'sit' : 'hop', S, s, pow);
    if(o.pop){ vib([Math.round(25 + 55 * pow), 50, Math.round(35 * pow), 70, Math.round(15 * pow)]) }
    tick(sit ? 3 : 2);
  } else if(d < .5 * k){
    play(p, 'aim-tap'); fire(p, 'tap', S, s); if(o.taps){ vib(10) } tick(1);
  } else { play(p, ''); aim.go = 'none' }
}

function frameTick(){
  raf = 0; frame++;
  var now = performance.now();
  for(var j = 0; j < slots.length; j++){
    var S = slots[j]; if(!S || S.id == null){ continue }
    put(j, S.lx, S.ly, now); bodyVars(j);
    if(S.pop){ vars(S, j); hold(S, j, now) }
  }
  if(D.body && (rOut === null || Math.abs(rOut - aim.r) > .3)){
    rOut = aim.r; D.body.style.setProperty('--ar', aim.r.toFixed(1)); D.body.style.setProperty('--ar_', aim.r_.toFixed(1));
  }
  if(aim.onframe){ aim.onframe(aim) }
  if(aim.n){ loop() }
}
function loop(){ if(!raf){ raf = requestAnimationFrame(frameTick) } }

W.addEventListener('pointerdown', function(e){
  if(e.pointerType === 'mouse' && e.button){ return }
  var j = 0; while(j < MAX && slots[j] && slots[j].id != null){ j++ }
  if(j >= MAX){ return }
  var now = performance.now(), t = e.target, pop = t && t.closest ? t.closest('.pop') : null, s = sfx(j);
  if(pop && pop.aimBy){ pop = null }
  var r = pop ? pop.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
  var S = slots[j] = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: r.left + r.width / 2, oy: r.top + r.height / 2, t0: now, tn: now,
    lx: e.clientX, ly: e.clientY, z: e.pressure || 0, f: -1, pop: pop, k: 1, hit: 1, buzz: now, time: ms(getComputedStyle(pop || D.querySelector('.pop') || R)) };
  aim['id' + s] = e.pointerId; aim['it' + s] = t; aim['e' + s] = 0; aim['k' + s] = 1; aim.n++;
  put(j, e.clientX, e.clientY, now, true);
  if(pop){ begin(S, j) }
  loop();
}, true);

W.addEventListener('pointermove', function(e){
  var j = slotOf(e.pointerId); if(j < 0){ return }
  var S = slots[j], s = sfx(j);
  S.z = e.pressure || 0;
  put(j, e.clientX, e.clientY, performance.now());
  if(S.pop && S.zipN > 0 && !S.lock && Math.abs(aim['dx' + s]) > Math.abs(aim['dy' + s]) && Math.abs(aim['dx' + s]) > .1 * S.k * S.hit){ S.lock = 1 }
  if(S.pop && S.zipN > 0 && !S.zip && aim['w' + s] < .1 && aim['l' + s] / S.hit > .1 * S.k){ S.zip = 1; vars(S, j); play(S.pop, 'aim-zip') }
  if(S.pop && S.zipN <= 0 && aim['l' + s] > 14){
    if(S.pop.classList.contains('aim-press')){ play(S.pop, '') }
    S.pop.aimBy = null; S.pop = null;
  }
}, true);

function stop(e, cancel){
  var j = slotOf(e.pointerId); if(j < 0){ return }
  var S = slots[j]; S.z = 0;
  if(cancel){ put(j, S.lx, S.ly, performance.now()) } else { put(j, e.clientX, e.clientY, performance.now()) }
  bodyVars(j);
  if(S.pop){ vars(S, j); end(S, j, cancel) }
  S.id = null; aim['id' + sfx(j)] = null; aim.n = Math.max(0, aim.n - 1);
  if(aim.onframe){ aim.onframe(aim) }
}
W.addEventListener('pointerup', function(e){ stop(e, false) }, true);
W.addEventListener('pointercancel', function(e){ stop(e, true) }, true);

function locked(){ for(var j = 0; j < slots.length; j++){ if(slots[j] && slots[j].id != null && slots[j].lock){ return true } } }
D.addEventListener('touchmove', function(e){ if(locked() && e.target && e.target.closest && e.target.closest('.pop')){ e.preventDefault() } }, { passive: false });
D.addEventListener('contextmenu', function(e){ if(e.target && e.target.closest && e.target.closest('.pop')){ e.preventDefault() } });
D.addEventListener('animationend', function(e){
  var p = e.target; if(!p || !p.classList || !p.classList.contains('pop') || e.pseudoElement){ return }
  if(e.animationName === 'aim-fly'){ play(p, 'aim-back') }
  else if(/^aim-(hop-s|tap|back)$/.test(e.animationName)){ play(p, '') }
});
D.addEventListener('transitionend', function(e){
  var p = e.target; if(p && p.classList && p.classList.contains('aim-snap') && e.propertyName === 'translate'){ p.classList.remove('aim-snap') }
});

function orient(e){
  if(e.beta == null || e.gamma == null){ return }
  var b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, ux = -Math.sin(g) * Math.cos(b), uy = Math.sin(b);
  if(ux * ux + uy * uy < .04){ return }
  var a = (screen.orientation && screen.orientation.angle) || W.orientation || 0;
  var r = Math.atan2(-ux, uy) * 180 / Math.PI + a;
  r = ((r + 180) % 360 + 360) % 360 - 180;
  if(rf !== frame){ aim.r_ = aim.r; rf = frame }
  aim.r = r; aim.gyroOn = 1; loop();
}
W.addEventListener('deviceorientation', orient);
aim.gyro = function(){
  var O = W.DeviceOrientationEvent;
  if(!O){ return Promise.resolve('no gyro') }
  if(typeof O.requestPermission === 'function'){
    return O.requestPermission().then(function(st){ return 'gyro: ' + st }).catch(function(){ return 'gyro: needs https + tap' });
  }
  return Promise.resolve(aim.gyroOn ? 'gyro: on' : 'gyro: no data yet');
};
}(document, window));
