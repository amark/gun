;(function(){
var Gun = (typeof window !== 'undefined') ? window.Gun : require('../gun');
if(!Gun){ return }
var State = Gun.state, has = Object.prototype.hasOwnProperty, puff = setTimeout.turn || setTimeout, u;

/*
// gun.js patch, after `mesh.fix = ` code in websocket module.
mesh.fix.say = mesh.fix.say || function(id, msg, dt){
	if(msg.get && 'string' === typeof msg.get['#']){ dt.ask = msg.get }
};
mesh.fix.hear = mesh.fix.hear || function(msg, p){
	var at = msg['@'], ask, s, k, n, rn, has = Object.prototype.hasOwnProperty;
	if(!at || !p || !p.url || 'string' !== typeof at || !has.call(msg, '@')){ return }
	if(!(ask = (root.dup.s[at] || '').ask) || 'string' !== typeof (s = ask['#']) || !(n = root.graph && root.graph[s])){ return }
	k = ask['.'];
	if(u === msg.put && !msg.err && u === msg.ok){
		if('string' === typeof k){ if(has.call(n, k) && u !== n[k]){ mesh.fix(s, k, Gun.state.is(n, k), n[k], p, at) } return }
		setTimeout.each(Object.keys(n), function(x){ if('_' !== x && has.call(n, x) && u !== n[x]){ mesh.fix(s, x, Gun.state.is(n, x), n[x], p, at) } }, 0, 9);
		return;
	}
	if(!msg.put || !Object.plain(msg.put) || msg['%']){ return }
	rn = Object.plain(msg.put[s]) ? msg.put[s] : u;
	if('string' === typeof k){ if((!rn || !has.call(rn, k)) && has.call(n, k) && u !== n[k]){ mesh.fix(s, k, Gun.state.is(n, k), n[k], p, at) } return }
	setTimeout.each(Object.keys(n), function(x){ if('_' !== x && has.call(n, x) && u !== n[x] && (!rn || !has.call(rn, x))){ mesh.fix(s, x, Gun.state.is(n, x), n[x], p, at) } }, 0, 9);
};
*/

Gun.on('opt', function(root){ this.to.next(root); mount(root); });

function mount(root){
	var opt = root.opt || {};
	if(false === opt.resync){ return }
	var env = Gun.window || {}, ws = opt.WebSocket || env.WebSocket || env.webkitWebSocket || env.mozWebSocket;
	var mesh = opt.mesh || ((false !== opt.WebSocket && ws) ? (opt.mesh = Gun.Mesh(root)) : null);
	if(!mesh || (mesh.fix && mesh.fix.sync)){ return }
	var dup = root.dup, fix = Object.create(null);
	fix.key = (opt.prefix || opt.file || 'gun/') + 'sync';
	fix.map = Object.create(null);
	fix.out = Object.create(null);
	fix.que = [];
	fix.len = fix.run = fix.tmr = fix.any = 0;
	fix.cap = 2000;
	fix.up = function(){ fix.any = 1 };
	if(opt.peers){ Object.keys(opt.peers).forEach(function(k){ if(opt.peers[k] && opt.peers[k].url){ fix.any = 1 } }) }
	fix.box = (function(){
		var s = opt.localStorage;
		if(s && 'function' === typeof s.getItem && 'function' === typeof s.setItem){ return s }
		if(false !== s){ try{ if('undefined' !== typeof localStorage && localStorage){ return localStorage } }catch(e){} }
		return null;
	}());
	fix.load = function(){ try{
		if(!fix.box){ return }
		var raw = fix.box.getItem(fix.key), obj = raw && JSON.parse(raw);
		if(!obj || 'object' !== typeof obj){ return }
		Object.keys(obj).forEach(function(s){
			var ks = obj[s];
			if(!ks || 'object' !== typeof ks){ return }
			Object.keys(ks).forEach(function(k){
				if(fix.len >= fix.cap){ return }
				(fix.map[s] || (fix.map[s] = Object.create(null)))[k] = 1;
				fix.len++;
			});
		});
	}catch(e){} };
	fix.load();
	fix.save = function(){
		if(!fix.box || fix.tmr){ return }
		fix.tmr = setTimeout(fix.flush, 50);
		fix.tmr && fix.tmr.unref && fix.tmr.unref();
	};
	fix.flush = function(){ fix.tmr = 0; try{
		if(fix.len > 0){ fix.box.setItem(fix.key, JSON.stringify(fix.map)) }
		else if(fix.box.removeItem){ fix.box.removeItem(fix.key) }
		else { fix.box.setItem(fix.key, '') }
	}catch(e){} };
	fix.add = function(s, k){
		if(!s || !k || '_' === k){ return }
		var box = fix.map[s];
		if((box && box[k]) || fix.len >= fix.cap){ return }
		(fix.map[s] || (fix.map[s] = Object.create(null)))[k] = 1;
		fix.len++;
		fix.save();
	};
	fix.del = function(s, k){
		var box = fix.map[s];
		if(!box || !box[k]){ return }
		delete box[k];
		fix.len--;
		if(!Object.keys(box).length){ delete fix.map[s] }
		fix.save();
	};
	fix.say = function(id, msg, dt, ack){
		if(msg.get && 'string' === typeof msg.get['#']){ dt.ask = msg.get }
		else if(!ack && msg.put && fix.any && Object.plain(msg.put)){ fix.put(id, msg.put) }
	};
	fix.put = function(id, put){
		var all = [], t;
		Object.keys(put).forEach(function(s){
			var n = put[s];
			if(!n || !Object.plain(n)){ return }
			Object.keys(n).forEach(function(k){
				if('_' === k){ return }
				fix.add(s, k);
				all.push([s, k]);
			});
		});
		if(!all.length){ return }
		fix.out[id] = all;
		t = setTimeout(function(){ delete fix.out[id] }, opt.lack || 9000);
		t && t.unref && t.unref();
	};
	fix.send = function(s, k, w, v, p, at){
		if(!p || !p.url || u === v || 'number' !== typeof w){ return }
		if(at){
			var ask = (dup.s[at] || '').ask;
			if(!ask || ask['#'] !== s || ('string' === typeof ask['.'] && ask['.'] !== k)){ return }
		}
		var dk = 'h|' + (p.id || p.url) + '|' + s + '|' + k + '|' + w;
		if(dup.check(dk)){ return }
		dup.track(dk);
		fix.que.push({s: s, k: k, w: w, v: v, p: p});
		if(fix.run){ return }
		fix.run = 1;
		puff(fix.step, 0);
	};
	fix.step = function(){
		var i = 0, it, g;
		while(i++ < 9 && (it = fix.que.shift())){
			g = Object.create(null);
			g[it.s] = State.ify({}, it.k, it.w, it.v, it.s);
			mesh.say({put: g}, it.p);
		}
		if(fix.que.length){ puff(fix.step, 0) } else { fix.run = 0 }
	};
	fix.hear = function(msg, p){
		var at = msg['@'];
		if(!at || !p || !p.url || 'string' !== typeof at || !has.call(msg, '@')){ return }
		if(u === msg.put && !msg.err && (msg.ok || 0 === msg.ok) && fix.out[at]){
			var done = fix.out[at], i = 0; delete fix.out[at];
			for(; i < done.length; i++){ fix.del(done[i][0], done[i][1]) }
			return;
		}
		var ask = (dup.s[at] || '').ask;
		if(!ask || 'string' !== typeof ask['#']){ return }
		var s = ask['#'], k = ask['.'], n = root.graph && root.graph[s];
		if(u === msg.put && !msg.err && u === msg.ok){
			if(!n){ return }
			if('string' === typeof k){
				if(has.call(n, k) && u !== n[k]){ fix.send(s, k, State.is(n, k), n[k], p, at) }
				return;
			}
			setTimeout.each(Object.keys(n), function(x){
				if('_' !== x && has.call(n, x) && u !== n[x]){ fix.send(s, x, State.is(n, x), n[x], p, at) }
			}, 0, 9);
			return;
		}
		if(!msg.put || !Object.plain(msg.put)){ return }
		var rn = msg.put[s];
		if(rn && !Object.plain(rn)){ rn = u }
		if('string' === typeof k){
			if(rn && has.call(rn, k)){
				var ls = n ? State.is(n, k) : u;
				ls = ('number' === typeof ls) ? ls : -Infinity;
				if(State.is(rn, k) >= ls){ fix.del(s, k) }
			} else if(n && has.call(n, k) && u !== n[k]){
				fix.send(s, k, State.is(n, k), n[k], p, at);
			}
			return;
		}
		if(msg['%'] || !n){ return }
		setTimeout.each(Object.keys(n), function(x){
			if('_' !== x && has.call(n, x) && u !== n[x]){
				if(!rn || !has.call(rn, x)){ fix.send(s, x, State.is(n, x), n[x], p, at) }
				else if(State.is(rn, x) >= State.is(n, x)){ fix.del(s, x) }
			}
		}, 0, 9);
	};
	fix.sync = function(p){
		if(!p || !p.url || !fix.len){ return }
		var all = [];
		Object.keys(fix.map).forEach(function(s){
			var ks = fix.map[s];
			ks && Object.keys(ks).forEach(function(k){ all.push([s, k]) });
		});
		setTimeout.each(all, function(one){ fix.pull(one[0], one[1], p) }, 0, 9);
	};
	fix.pull = function(s, k, p){
		var n = root.graph && root.graph[s];
		if(n && has.call(n, k) && u !== n[k]){ mesh.say({get: {'#': s, '.': k}}, p); return }
		var fin = 0, tmr;
		function go(){
			if(fin){ return } fin = 1; clearTimeout(tmr);
			var cur = root.graph && root.graph[s];
			if(cur && has.call(cur, k) && u !== cur[k]){ mesh.say({get: {'#': s, '.': k}}, p) }
			else { fix.del(s, k) }
		}
		var lid = root.ask(function(ack){
			if(fin){ return }
			var got = ack && ack.put && ack.put[s];
			if(got && has.call(got, k) && u !== got[k]){
				var st = State.is(got, k), cur = root.graph[s], cs = cur ? State.is(cur, k) : u;
				if('number' === typeof st && ('number' !== typeof cs || st > cs)){ root.graph[s] = State.ify(cur, k, st, got[k], s) }
				go();
				return;
			}
			if(!tmr){ tmr = setTimeout(go, 50); tmr && tmr.unref && tmr.unref(); }
		});
		root.on('get', {'#': lid, get: {'#': s, '.': k}, $: root.$, _: function(){}});
		if(!fin && !tmr){ tmr = setTimeout(go, 50); tmr && tmr.unref && tmr.unref(); }
	};

	var api = mesh.fix = fix.send;
	api.up = fix.up;
	api.say = fix.say;
	api.hear = fix.hear;
	api.sync = fix.sync;
}
try{ module.exports = mount }catch(e){}
}());