;(function(){
	// Generic loosely-coupled blob cache stack: fast cache in front of slow store (e.g. mem -> opfs -> rfs -> s3).
	// Each layer implements only {get, put, list?, del?, move?} with zero knowledge of sibling layers.
	var noop = function(){}, DEL = {}, u;
	function safe(f){ // update copy also in lib/ropfs.js
		return ('string' === typeof f && f && '.' !== f && '..' !== f && f.indexOf('/') < 0 && f.indexOf('\\') < 0 && f.indexOf(':') < 0 && f.indexOf('\0') < 0);
	}
	function gate(io){ // per-key put/del serializer, write coalescer, in-flight cache, and key barrier lock; update copy also in lib/ropfs.js
		var map = Object.create(null), q = Object.create(null);
		function step(f, s, d, v, c){
			io(f, d, v, function(err, ok){
				var n = s.n;
				s.n = null;
				if(!n){ delete map[f]; }
				if(!n && (!s.w || !s.w.length) && q[f] === s){ delete q[f]; }
				for(var i = 0; i < c.length; i++){ c[i](err, ok); }
				if(n){ step(f, s, n.d, n.v, n.c); return; }
				if(s.n){ var m = s.n; s.n = null; step(f, s, m.d, m.v, m.c); return; }
				if(s.w && s.w.length){
					s.lock = true;
					s.w.shift()();
				}
			});
		}
		function go(f, del, raw, cb){
			cb = cb || noop;
			map[f] = del ? DEL : raw;
			var s = q[f];
			if(s){
				var n = s.n || (s.n = { c: [] });
				n.d = !!del;
				n.v = del ? u : raw;
				n.c.push(cb);
				return;
			}
			s = q[f] = { n: null, w: null };
			step(f, s, !!del, raw, [cb]);
		}
		go.hit = function(f){ return map[f]; };
		go.del = DEL;
		go.mv = function(a, b){
			var v = map[a];
			if(u !== v && (!q[a] || !q[a].n)){
				if(u === map[b] && DEL !== v){ map[b] = v; }
				delete map[a];
			}
		};
		go.lock = function(a, b, fn){
			var ks = (a === b) ? [a] : (a < b ? [a, b] : [b, a]), held = [], i = 0, done;
			function free(){
				if(done){ return } done = 1;
				for(var j = held.length - 1; j >= 0; j--){
					var k = held[j], s = q[k];
					if(!s){ continue }
					s.lock = false;
					if(s.n){
						var m = s.n; s.n = null;
						step(k, s, m.d, m.v, m.c);
					} else if(s.w && s.w.length){
						s.lock = true;
						s.w.shift()();
					} else {
						delete q[k];
					}
				}
			}
			function take(){
				if(i >= ks.length){ fn(free); return; }
				var k = ks[i++], s = q[k];
				if(!s){
					q[k] = { n: null, w: null, lock: true };
					held.push(k);
					take();
					return;
				}
				(s.w || (s.w = [])).push(function(){
					held.push(k);
					take();
				});
			}
			take();
		};
		return go;
	}
	function mix(fast, slow){
		if(!slow){ return fast }
		if(!fast || 'function' !== typeof fast.get || 'function' !== typeof fast.put){
			try{ fast = ('undefined' !== typeof require) ? require('./rfs')(fast || {}) : null; }catch(e){ fast = null; }
		}
		if(!fast || 'function' !== typeof fast.get || 'function' !== typeof fast.put){ return slow }
		if(fast === slow){ return slow }
		// list is authoritative only when slow supports it; never fall back to a partial/cold fast cache.
		var p = slow.put, g = slow.get, d = slow.del, m = slow.move, l = slow.list;
		var fd = fast.del, fm = fast.move;
		var live = Object.create(null);
		function touch(f){ var s = live[f]; if(s){ s.v++; } }
		var box = function Store(){};
		box.fast = fast;
		box.slow = slow;
		box.put = function(file, data, cb){
			touch(file);
			cb = cb || noop;
			p(file, data, function(err, ok){
				if(err){ return cb(err); }
				fast.put(file, data, function(ferr, fok){
					cb(ferr, u !== fok ? fok : ok);
				});
			});
		};
		box.get = function(file, cb){
			cb = cb || noop;
			var s = live[file] || (live[file] = { n: 0, v: 0 }), snap = s.v, done;
			s.n++;
			function drop(){ if(done){ return } done = 1; if(--s.n <= 0 && live[file] === s){ delete live[file]; } }
			fast.get(file, function(err, data){
				if(!err && u !== data && null !== data){ drop(); return cb(err, data) }
				g(file, function(serr, sdata){
					drop();
					if(!serr && u !== sdata && null !== sdata && s.v === snap){
						try{ fast.put(file, sdata, noop); }catch(e){}
					}
					cb(serr, sdata);
				});
			});
		};
		if('function' === typeof l){ box.list = l; }
		if('function' === typeof fd || 'function' === typeof d){
			box.del = function(file, cb){
				touch(file);
				cb = cb || noop;
				if('function' !== typeof d){ return fd(file, cb); }
				d(file, function(err, ok){
					if(err){ return cb(err); }
					if('function' !== typeof fd){ return cb(u, ok); }
					fd(file, function(ferr, fok){ cb(ferr, u !== fok ? fok : ok); });
				});
			};
		}
		if('function' === typeof fm && 'function' === typeof m){
			box.move = function(from, to, cb){
				touch(from);
				touch(to);
				cb = cb || noop;
				m(from, to, function(err, ok){
					if(err){ return cb(err); }
					fm(from, to, function(ferr, fok){ cb(ferr, u !== fok ? fok : ok); });
				});
			};
		}
		return box;
	}
	mix.safe = safe;
	mix.gate = gate;
	try{ module.exports = mix; }catch(e){}
	if('undefined' !== typeof window){ window.RadMix = mix; }
}());