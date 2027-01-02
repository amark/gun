;(function(){ if(!window.kit || !kit.ios){ return } // iOS only: WebKit won't scroll a pointer-events:none overflow belt
var W = window, D = document, on = 'addEventListener', st, no, cut = 6, rail = 7;

function css(){
	var s = D.createElement('style');
	s.textContent = 'kit, kit tin, kit belt, kit .belt { overflow: visible !important; pointer-events: none !important; touch-action: none !important; scroll-snap-type: none !important; overscroll-behavior: none !important; } kit grip, kit tray, kit .belt .drawer, kit button { pointer-events: auto !important; touch-action: none !important; will-change: transform; }';
	D.head.appendChild(s);
}

function up(n, q){
	while(n && n !== D){
		if(n.matches && n.matches(q)){ return n }
		n = n.parentNode;
	}
}

function hit(e, n){
	n = e.target;
	while(n && n !== D){
		if(n.matches && (n.matches('kit grip') || n.matches('kit tin > button') || n.matches('kit belt button') || n.matches('kit .belt button') || n.matches('kit tray') || n.matches('kit .belt .drawer'))){ return n }
		n = n.parentNode;
	}
}

function setX(b, v, d){
	if(!b || !b.draw){ return }
	b.pos = v;
	b.draw.style.transition = d ? 'transform '+d+'ms cubic-bezier(.16,.8,.2,1)' : 'none';
	b.draw.style.transform = 'translate3d('+(-b.pos)+'px,0,0)';
}

function setY(k, v, d){
	if(!k || !k.tin){ return }
	k.pos = v;
	k.tin.style.transition = d ? 'transform '+d+'ms cubic-bezier(.16,.8,.2,1)' : 'none';
	k.tin.style.transform = 'translate3d(0,'+(-k.pos)+'px,0)';
}

function hit(){ // 1 --hit in px
	var d = D.createElement('div'), h;
	d.style.cssText = 'position:absolute;visibility:hidden;width:0;height:var(--hit)';
	D.body.appendChild(d); h = d.offsetHeight; d.remove();
	return h || 44;
}

function prepB(b){
	if(!b){ return b }
	b.draw = b.querySelector('tray') || b.querySelector('.drawer'); if(!b.draw){ return b }
	if(!b.ready){ b.ready = 1; b.pos = 0; }
	var keep = (b.draw.querySelector('button') || '').offsetWidth || (4 * parseFloat(getComputedStyle(D.documentElement).fontSize || 16));
	var bt = parseFloat(b.style.getPropertyValue('--bt') || 0) || 0;
	b.min = bt > 0.05 ? -Math.max(0, (W.innerWidth - keep) * bt) : 0;
	// right limit: slide until the tray's right edge sits 1 --hit in from the left screen edge (belt::after gives the room)
	b.max = Math.max(0, b.draw.getBoundingClientRect().right + (b.pos || 0) - hit());
	return b;
}

function prepK(k){
	if(!k){ return k }
	k.tin = k.querySelector('tin'); if(!k.tin){ return k }
	if(!k.ready){ k.ready = 1; k.pos = 0; }
	k.max = Math.max(0, k.tin.getBoundingClientRect().bottom + (k.pos || 0) - hit()); // bottom limit: slide until the last row's bottom sits 1 --hit below the top edge (kit::after gives the room)
	return k;
}

function begin(e, t, n, b, k){
	if(!(n = hit(e)) || up(n, '.free')){ return }
	t = e.touches && e.touches[0]; if(!t){ return }
	b = prepB(up(n, 'belt') || up(n, '.belt'));
	k = prepK(up(n, 'kit'));
	st = {x:t.clientX, y:t.clientY, lx:t.clientX, ly:t.clientY, t:Date.now(), vx:0, vy:0, axis:'', move:0, belt:b, kit:k};
	if(b && b.ani){ W.cancelAnimationFrame(b.ani); b.ani = 0 }
	if(k && k.ani){ W.cancelAnimationFrame(k.ani); k.ani = 0 }
	if(b && b.draw){ b.draw.style.transition = 'none' }
	if(k && k.tin){ k.tin.style.transition = 'none' }
}

function move(e, t, now, dx, dy, dt, ax, ay){
	if(!st){ return }
	t = e.touches && e.touches[0]; if(!t){ return }
	now = Date.now(); dx = t.clientX - st.lx; dy = t.clientY - st.ly; dt = Math.max(1, now - st.t);
	ax = Math.abs(t.clientX - st.x); ay = Math.abs(t.clientY - st.y);
	if(!st.axis && (ax > cut || ay > cut)){ st.axis = ax > ay ? 'x' : 'y' }
	
	if(st.axis == 'x' && st.belt){
		var p = st.belt.pos - dx;
		if(p < (st.belt.min || 0) || p > st.belt.max){ dx *= 0.3; p = st.belt.pos - dx; }
		setX(st.belt, p);
		st.vx = -dx / dt;
		st.move = 1; e.preventDefault();
	}
	else if(st.axis == 'y' && st.kit){
		var p = st.kit.pos - dy;
		if(p < 0 || p > st.kit.max){ dy *= 0.3; p = st.kit.pos - dy; }
		setY(st.kit, p);
		st.vy = -dy / dt;
		st.move = 1; e.preventDefault();
	}
	st.lx = t.clientX; st.ly = t.clientY; st.t = now;
}

function glideX(b, v){
	if(!b){ return }
	var out = 0, lo = b.min || 0;
	if(b.pos < lo){ out = lo - b.pos }
	else if(b.pos > b.max){ out = b.max - b.pos }

	if(out !== 0){
		v += out * 0.005;
		v *= 0.8;
	} else {
		v *= 0.94;
	}
	var next = b.pos + v * 16;
	if(out !== 0 && ((b.pos > b.max && next <= b.max) || (b.pos < lo && next >= lo))){
		next = b.pos > b.max ? b.max : lo;
		v = 0;
	}
	setX(b, next);
	if(Math.abs(v) < 0.02 && next >= lo && next <= b.max){ return }
	b.ani = W.requestAnimationFrame(function(){ glideX(b, v) });
}

function glideY(k, v){
	if(!k){ return }
	var out = 0;
	if(k.pos < 0){ out = 0 - k.pos }
	else if(k.pos > k.max){ out = k.max - k.pos }

	if(out !== 0){
		v += out * 0.005;
		v *= 0.8;
	} else {
		v *= 0.94;
	}
	var next = k.pos + v * 16;
	if(out !== 0 && ((k.pos > k.max && next <= k.max) || (k.pos < 0 && next >= 0))){
		next = k.pos > k.max ? k.max : 0;
		v = 0;
	}
	setY(k, next);
	if(Math.abs(v) < 0.02 && next >= 0 && next <= k.max){ return }
	k.ani = W.requestAnimationFrame(function(){ glideY(k, v) });
}

function end(){
	if(st && st.move){ no = 1; setTimeout(function(){ no = 0 }, 450) }
	if(st && st.axis == 'x'){ glideX(st.belt, st.vx) }
	if(st && st.axis == 'y'){ glideY(st.kit, st.vy) }
	st = 0;
}

function tap(e){
	if(no){ e.preventDefault(); e.stopPropagation() }
}

css();
D[on]('touchstart', begin, true);
D[on]('touchmove', move, {capture:true, passive:false});
D[on]('touchend', end, true);
D[on]('touchcancel', end, true);
D[on]('click', tap, true);

}());
