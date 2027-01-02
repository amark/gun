;(function(){
	// Unified Layer-3 OPFS Blob Store implementing {get, put, list, del, move}.
	// Works natively in browsers (navigator.storage.getDirectory) and accepts an injected opt.opfs directory handle for tests/workers.
	var u, noop = function(){};
	var mix = ('undefined' !== typeof window && window.RadMix) || (function(){ try{ return require('./rfsmix'); }catch(e){} }());
	var safe = (mix && mix.safe) || function(f){ // update copy also in lib/rfsmix.js
		return ('string' === typeof f && f && '.' !== f && '..' !== f && f.indexOf('/') < 0 && f.indexOf('\\') < 0 && f.indexOf(':') < 0 && f.indexOf('\0') < 0);
	};
	function noent(err){
		if(!err){ return false }
		var nm = err.name || err.code || '';
		return ('NotFoundError' === nm || 'ENOENT' === nm);
	}
	function miss(err){
		if(!err){ return false }
		var nm = err.name || err.code || '';
		return ('NotFoundError' === nm || 'ENOENT' === nm || 'TypeMismatchError' === nm || 'EISDIR' === nm);
	}
	function utf8(str){
		if('undefined' !== typeof TextEncoder){ return new TextEncoder().encode(str); }
		var b = [], i = 0, c, n = str.length;
		for(; i < n; i++){
			c = str.charCodeAt(i);
			if(c < 128){ b.push(c); }
			else if(c < 2048){ b.push((c >> 6) | 192, (c & 63) | 128); }
			else if((c & 0xfc00) === 0xd800 && i + 1 < n && (str.charCodeAt(i + 1) & 0xfc00) === 0xdc00){
				c = 0x10000 + ((c & 0x3ff) << 10) + (str.charCodeAt(++i) & 0x3ff);
				b.push((c >> 18) | 240, ((c >> 12) & 63) | 128, ((c >> 6) & 63) | 128, (c & 63) | 128);
			} else { b.push((c >> 12) | 224, ((c >> 6) & 63) | 128, (c & 63) | 128); }
		}
		return new Uint8Array(b);
	}

	function Store(opt){
		opt = opt || {};
		opt.file = String(opt.file || 'radata');
		var stores = Store.stores || (Store.stores = Object.create(null));
		if(stores[opt.file]){
			console.log("Warning: reusing same OPFS store and options as 1st.");
			return stores[opt.file];
		}

		var store = function Store(){};
		stores[opt.file] = store;

		try{opt.opfs = opt.opfs || Store.storage || navigator.storage}catch(e){}
		try{
      var hasOpfs = opt.opfs && ('function' === typeof opt.opfs.getDirectory || 'function' === typeof opt.opfs.getDirectoryHandle || 'function' === typeof opt.opfs.getFileHandle || 'function' === typeof opt.opfs);
      if(!hasOpfs || ('undefined' !== typeof location && 'file:' == location.protocol)){
      var s = store.d || (store.d = Object.create(null));
      store.put = function(f, d, cb){ if(!safe(f)){ return cb && cb('Invalid file name!') } s[f] = d; setTimeout(function(){ cb && cb(null, 1) },0) };
      store.get = function(f, cb){ if(!safe(f)){ return cb && cb('Invalid file name!') } setTimeout(function(){ cb && cb(null, s[f]) },5) };
      store.del = function(f, cb){ if(!safe(f)){ return cb && cb('Invalid file name!') } delete s[''+f]; setTimeout(function(){ cb && cb(null, 1) },0) };
      store.list = function(cb){ cb = cb || noop; var ks = Object.keys(s); for(var i = 0; i < ks.length; i++){ if(ks[i] && '.' !== ks[i][0] && '.tmp' !== ks[i].slice(-4) && cb(ks[i])){ return } } cb(); };
      store.move = function(a, b, cb){ cb = cb || noop; if(!safe(a) || !safe(b) || a === b){ return cb('Invalid file name!') } if(u !== s[b]){ return cb('EEXIST') } if(u === s[a]){ return cb('ENOENT') } s[b] = s[a]; delete s[a]; setTimeout(function(){ cb(u, 1) }, 0); };
      console.log('Warning: No OPFS exists to persist data to!');
      return store;
    }}catch(e){}

		var wait = null, busy = 0, lim = opt.maxOpfs || 8, pend = [];
		function slot(fn){
			function go(){ var done = 0; fn(function(){ if(done++){ return } var n = pend.shift(); if(n){ n(); return } if(busy > 0){ busy--; } }); }
			if(busy < lim){ busy++; go(); return }
			pend.push(go);
		}
		var sub = Store.dir(opt.file);
		if(sub.length > 120){
			var h = 2166136261, si = 0;
			for(; si < opt.file.length; si++){ h ^= opt.file.charCodeAt(si); h = (h + (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0; }
			sub = sub.slice(0, 80).replace(/%[0-9A-Fa-f]{0,1}$/, '') + '_' + h.toString(36); // safe: anchored <=2 char suffix on <=80B prefix, O(1)
		}

		function root(){
			try{
				if(opt.opfs){
					if('function' === typeof opt.opfs.getDirectoryHandle || 'function' === typeof opt.opfs.getFileHandle){
						return Promise.resolve(opt.opfs);
					}
					if('function' === typeof opt.opfs.getDirectory){
						return Promise.resolve(opt.opfs.getDirectory());
					}
					if('function' === typeof opt.opfs){
						return Promise.resolve(opt.opfs());
					}
				}
				if('undefined' !== typeof navigator && navigator.storage && 'function' === typeof navigator.storage.getDirectory){
					return Promise.resolve(navigator.storage.getDirectory());
				}
			}catch(e){
				return Promise.reject(e);
			}
			return Promise.reject('OPFS unavailable');
		}

		function dir(){
			if(wait){ return wait; }
			wait = root().then(function(rt){
				if(!rt){ throw new Error('OPFS root missing'); }
				if(opt.opfs && 'function' === typeof opt.opfs.getFileHandle && !('function' === typeof rt.getDirectoryHandle)){
					return rt;
				}
				if('function' === typeof rt.getDirectoryHandle){
					return rt.getDirectoryHandle(sub, { create: true });
				}
				return rt;
			}).then(function(d){
				return d;
			}, function(err){
				wait = null;
				throw err;
			});
			return wait;
		}

		function save(d, file, text){
			return d.getFileHandle(file, { create: true }).then(function(fh){
				if('function' === typeof fh.createWritable){
					return fh.createWritable().then(function(w){
						return Promise.resolve(w.write(text)).then(function(){
							return w.close();
						}, function(err){
							try{ w.abort && w.abort(); }catch(e){}
							throw err;
						});
					});
				}
				if('function' === typeof fh.createSyncAccessHandle){
					return Promise.resolve(fh.createSyncAccessHandle()).then(function(ah){
						try{
							var buf = utf8(text);
							ah.truncate && ah.truncate(0);
							ah.write(buf, { at: 0 });
							ah.flush && ah.flush();
							ah.close();
						}catch(e){
							try{ ah.close(); }catch(e2){}
							throw e;
						}
					});
				}
				throw new Error('OPFS writable unsupported');
			});
		}

		var io = function(file, del, data, done){
			var txt = del ? u : (('string' === typeof data) ? data : (data && data.toString ? data.toString() : '' + data));
			slot(function(free){
				dir().then(function(d){
					if(del){
						if('function' !== typeof d.removeEntry){ return }
						return d.removeEntry(file).then(noop, function(err){
							if(noent(err)){ return }
							throw err;
						});
					}
					return save(d, file, txt);
				}).then(function(){
					free();
					done(null, 1);
				}, function(err){
					free();
					done(err || (del ? 'OPFS del failed' : 'OPFS write failed'));
				});
			});
		};
		var gate = (mix && mix.gate) ? mix.gate(io) : (function(){ // update copy also in lib/rfsmix.js
			var map = Object.create(null), q = Object.create(null), DEL = {};
			function step(f, s, d, v, c){
				io(f, d, v, function(err, ok){
					var n = s.n; s.n = null;
					if(!n){ delete map[f]; }
					if(!n && (!s.w || !s.w.length) && q[f] === s){ delete q[f]; }
					for(var i = 0; i < c.length; i++){ c[i](err, ok); }
					if(n){ step(f, s, n.d, n.v, n.c); return; }
					if(s.n){ var m = s.n; s.n = null; step(f, s, m.d, m.v, m.c); return; }
					if(s.w && s.w.length){ s.lock = true; s.w.shift()(); }
				});
			}
			function go(f, del, raw, cb){
				cb = cb || noop;
				map[f] = del ? DEL : raw;
				var s = q[f];
				if(s){
					var n = s.n || (s.n = { c: [] });
					n.d = !!del; n.v = del ? u : raw; n.c.push(cb);
					return;
				}
				s = q[f] = { n: null, w: null };
				step(f, s, !!del, raw, [cb]);
			}
			go.hit = function(f){ return map[f]; };
			go.del = DEL;
			go.mv = function(a, b){ var v = map[a]; if(u !== v && (!q[a] || !q[a].n)){ if(u === map[b] && DEL !== v){ map[b] = v; } delete map[a]; } };
			go.lock = function(a, b, fn){
				var ks = (a === b) ? [a] : (a < b ? [a, b] : [b, a]), held = [], i = 0, done;
				function free(){
					if(done){ return } done = 1;
					for(var j = held.length - 1; j >= 0; j--){
						var k = held[j], s = q[k]; if(!s){ continue } s.lock = false;
						if(s.n){ var m = s.n; s.n = null; step(k, s, m.d, m.v, m.c); }
						else if(s.w && s.w.length){ s.lock = true; s.w.shift()(); }
						else { delete q[k]; }
					}
				}
				function take(){
					if(i >= ks.length){ fn(free); return; }
					var k = ks[i++], s = q[k];
					if(!s){ q[k] = { n: null, w: null, lock: true }; held.push(k); take(); return; }
					(s.w || (s.w = [])).push(function(){ held.push(k); take(); });
				}
				take();
			};
			return go;
		}());

		store.put = function(file, data, cb){
			cb = cb || noop;
			if(!safe(file)){ return cb('Invalid file name!'); }
			gate(file, false, data, cb);
		};

		store.get = function(file, cb){
			cb = cb || noop;
			if(!safe(file)){ return cb('Invalid file name!'); }
			var tmp;
			if(u !== (tmp = gate.hit(file))){ cb(u, gate.del === tmp ? u : tmp); return }
			slot(function(free){
				dir().then(function(d){
					return d.getFileHandle(file);
				}).then(function(fh){
					return fh.getFile();
				}).then(function(f){
					return f.text();
				}).then(function(text){
					free();
					cb(u, text);
				}, function(err){
					free();
					if(miss(err)){ return cb(); }
					cb(err);
				});
			});
		};

		store.list = function(cb){
			cb = cb || noop;
			var stopped = false;
			slot(function(free){
				dir().then(function(d){
					var iter = ('function' === typeof d.entries) ? d.entries() : (('function' === typeof d.keys) ? d.keys() : null);
					if(!iter || 'function' !== typeof iter.next){
						free();
						if(!stopped){ stopped = true; cb(); }
						return;
					}
					function pump(){
						return iter.next().then(function(res){
							if(stopped){ free(); return }
							if(!res || res.done){
								free();
								stopped = true;
								cb();
								return;
							}
							var v = res.value;
							var name = Array.isArray(v) ? v[0] : v;
							var handle = Array.isArray(v) ? v[1] : null;
							if(name && '.' !== name[0] && '.tmp' !== name.slice(-4)){
								if(!handle || !handle.kind || 'file' === handle.kind){
									if(cb(name)){
										stopped = true;
										if('function' === typeof iter['return']){
											try{ iter['return'](); }catch(e){}
										}
										free();
										return;
									}
								}
							}
							return pump();
						});
					}
					return pump();
				}).then(free, function(err){
					free();
					if(!stopped){ stopped = true; cb(u, err || 'list.error'); }
				});
			});
		};

		store.del = function(file, cb){
			cb = cb || noop;
			if(!safe(file)){ return cb('Invalid file name!'); }
			gate(file, true, u, cb);
		};

		store.move = function(from, to, cb){
			cb = cb || noop;
			if(!safe(from) || !safe(to) || from === to){ return cb('Invalid file name!'); }
			gate.lock(from, to, function(rel){
				var ended = false;
				function end(err, ok){ if(ended){ return } ended = true; rel(); cb(err, ok); }
				slot(function(free){
					function moved(){ free(); gate.mv(from, to); end(u, 1); }
					dir().then(function(d){
						return d.getFileHandle(to).then(function(){
							free();
							end('EEXIST');
						}, function(err){
							if(!noent(err)){
								free();
								end(err || 'EEXIST');
								return;
							}
							return d.getFileHandle(from).then(function(fh){
								function copyMove(){
									return fh.getFile().then(function(f){ return f.text(); }).then(function(text){
										free(); // release slot BEFORE calling io() so slot() never deadlocks
										io(to, false, text, function(perr){
											if(perr){ return end(perr); }
											io(from, true, u, moved);
										});
									});
								}
								if('function' === typeof fh.move){
									// Chrome/mock uses move(newName); Safari WebKit uses move(destDir, newName); fall back to copy+delete on any non-ENOENT error.
									return Promise.resolve().then(function(){ return fh.move(to); }).then(moved, function(merr){
										if(noent(merr)){ throw merr; }
										return Promise.resolve().then(function(){ return fh.move(d, to); }).then(moved, function(merr2){
											if(noent(merr2)){ throw merr2; }
											return copyMove();
										});
									});
								}
								return copyMove();
							});
						});
					}).then(noop, function(err){
						free();
						end(noent(err) ? 'ENOENT' : err);
					});
				});
			});
		};

		return store;
	}

	Store.dir = function(f){ // safe: anchored single dot, O(1)
		return (encodeURIComponent(f || 'radata')).replace(/^\./, '%2E').replace(/\.$/, '%2E');
	};
	if('undefined' !== typeof window){
		(Store.window = window).Ropfs = Store;
	} else {
		try{ module.exports = Store; }catch(e){}
	}

	try{
		var Gun = (Store.window && Store.window.Gun) || require('../gun');
		Gun.on('create', function(root){
			this.to.next(root);
			if(false === root.opt.opfs || (!Store.window && !root.opt.opfs)){ return }
			root.opt.store = root.opt.store || Store(root.opt)
		});
	}catch(e){}
}());
