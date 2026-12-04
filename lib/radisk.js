;(function(){

	function Radisk(opt){

		opt = opt || {};
		opt.log = opt.log || console.log;
		opt.file = String(opt.file || 'radata');
		var has = (Radisk.has || (Radisk.has = Object.create(null)))[opt.file];
		if(has){ return has }

		opt.max = opt.max || (opt.memory? (opt.memory * 999 * 999) : 300000000) * 0.3;
		opt.until = opt.until || opt.wait || 250;
		opt.batch = opt.batch || (10 * 1000);
		opt.chunk = opt.chunk || (1024 * 1024 * 1); // 1MB
		opt.code = opt.code || {};
		opt.code.from = opt.code.from || '!';
		opt.jsonify = true;

		var ban = BAN, fast = FAST, enc = Radisk.enc, dec = Radisk.dec;
		function min(root){
			if(!root || 'object' !== typeof root || Array.isArray(root)){ return '' }
			var stack = [[root, '', Object.keys(root).sort(), 0]];
			while(stack.length){
				var top = stack[stack.length - 1], node = top[0], pre = top[1], ks = top[2];
				if(top[3] >= ks.length){ stack.pop(); continue }
				var k = ks[top[3]++];
				if('' === k){ return pre }
				var child = node[k];
				if(!child || 'object' !== typeof child || Array.isArray(child)){ return pre + k }
				stack.push([child, pre + k, Object.keys(child).sort(), 0]);
			}
			return u;
		}
		function edge(file, data){
			var key = u, txt;
			try{
				txt = ('string' === typeof data) ? data : (data && data.toString ? data.toString() : '');
				if(txt){
					if('{' === txt[0]){ key = min(JSON.parse(txt)); }
					else if(String.fromCharCode(31) === txt[0]){
						var rf = (mig && mig.radfirst) || Radisk.radfirst;
						if(rf){ key = rf(txt); }
					}
				}
			}catch(e){ key = u; }
			if('string' === typeof key && (enc(key) === file || (mig && mig.match && mig.match(key, file)))){ return key }
			if(file.indexOf(',~') >= 0){ return u }
			var k2 = dec(file);
			if('string' === typeof k2 && (enc(k2) === file || (mig && mig.match && mig.match(k2, file)))){ return k2 }
			return u;
		}
		function boundary(file, cb){
			if(file.indexOf(',~') < 0){
				var k = dec(file);
				if('string' === typeof k && (enc(k) === file || (mig && mig.match && mig.match(k, file)))){ cb(k); return }
				if(mig){ try{ cb(decodeURIComponent(file)); return }catch(e){} }
				cb(u);
				return;
			}
			if(!opt.store || !opt.store.get){ cb(u); return }
			opt.store.get(file, function(err, data){ cb(edge(file, data)); });
		}
		function splitok(key){ return opt.code.from <= key; }
		function bound(tree, total){
			var i = 0, mid = total / 2, best = u, bestd = Infinity;
			Radix.map(tree, function(v, k){
				var at = i++;
				if(at < 1 || !splitok(k)){ return }
				var d = at - mid; if(d < 0){ d = -d }
				if(d < bestd){ bestd = d; best = k }
			});
			return best;
		}
		function atomic(v){ return u !== v && (!v || 'object' != typeof v) }
		var timediate = (''+u === typeof setImmediate)? setTimeout : setImmediate;
		var puff = setTimeout.turn || timediate, u;
		var map = Radix.object;
		var ST = 0;

		if(!opt.store){
			return opt.log("ERROR: Radisk needs `opt.store` interface with `{get: fn, put: fn (, list: fn)}`!");
		}
		if(!opt.store.put){
			return opt.log("ERROR: Radisk needs `store.put` interface with `(file, data, cb)`!");
		}
		if(!opt.store.get){
			return opt.log("ERROR: Radisk needs `store.get` interface with `(file, cb)`!");
		}

		if(''+u != typeof require){ require('./yson') }
		function parse(t,cb,r){ if(JSON.parseAsync){ return JSON.parseAsync(t,cb,r) } var u, d; try{ d = JSON.parse(t,r) }catch(e){ return cb(e) } cb(u, d) }

		var r = function(key, data, cb, tag, DBG){
			if('function' === typeof data){
				var o = cb || {};
				cb = data;
				r.read(key, cb, o, DBG || tag);
				return;
			}
			r.save(key, data, cb, tag, DBG);
		}
		var mig = null;
		r.corrupt = function(file, reason, info){
			return mig && mig.corrupt && mig.corrupt(file, reason, info);
		}
		var parses = Object.create(null);
		var live = Object.create(null);
		function bump(f){
			var a = live[f];
			if(!a){ return }
			for(var i = 0; i < a.length; i++){ a[i].stale = true; }
			delete live[f];
		}
		var flushing = null, pend = false;
		function make(){
			return { rad: Radix(), Q: [], tags: Object.create(null), count: 0, to: null, DBG: null };
		}
		function queue(b){
			if(b.count >= opt.batch){
				if(b.to){ clearTimeout(b.to); b.to = null; }
				if(flushing){ pend = true; return; }
				timediate(r.flush, 0);
				return;
			}
			if(!b.to){
				b.to = setTimeout(r.flush, opt.until);
			}
		}
		r.flush = function(){
			if(flushing){ pend = true; return; }
			var b = r.batch;
			if(!b || !b.count){ return; }
			flushing = b;
			r.batch = null;
			pend = false;
			if(b.to){ clearTimeout(b.to); b.to = null; }
			var berr;
			function finish(){
				flushing = null;
				var id, ack, i = 0, q = b.Q, l = q.length;
				for(id in b.tags){
					(ack = b.tags[id]) && ack(berr, berr ? u : 1);
				}
				for(; i < l; i++){
					(ack = q[i]) && ack(berr, berr ? u : 1);
				}
				if(!flushing && r.batch && r.batch.count && (pend || r.batch.count >= opt.batch)){
					timediate(r.flush, 0);
				}
			}
			function flush(cursor){
				var start;
				Radix.map(b.rad, function(v, k){
					start = k;
					return true;
				}, u === cursor ? {} : {start: cursor});
				if(u === start){
					finish();
					return;
				}
				var range = r.find.range(start);
				var file = range.file, end = range.next;
				var seg = [], next = u;
				Radix.map(b.rad, function(val, k){
					if(u !== end && k >= end){
						next = k;
						return true;
					}
					seg.push([k, val]);
				}, {start: start});
				function merge(err, disk, info){
					function skip(){
						if(u !== next){ flush(next); }
						else { finish(); }
					}
					function apply(){
						if(!disk && file !== opt.code.from){
							r.find.bad(file, function(){ timediate(function(){ flush(start); }, 0); });
							return;
						}
						var stray = (mig && mig.check && mig.flush && disk) ? mig.flush(file, disk, end) : null;
						if(stray){
							disk = stray.disk;
							if(r.disk[file]){ r.disk[file] = disk; }
						}
						disk = disk || Radix();
						disk.file = file;
						var i = 0, l = seg.length, pair, k, val;
						for(; i < l; i++){
							pair = seg[i];
							k = pair[0];
							val = pair[1];
							if(opt.compare){
								val = opt.compare(disk(k), val, k, file);
								if(u === val){ continue }
							}
							disk(k, val);
						}
						r.write(file, disk, function(werr){
							if(werr && !berr){ berr = werr; }
							function step(){
								if(u !== next){ flush(next); }
								else { finish(); }
							}
							if(stray && stray.items && stray.items.length && !werr && mig && mig.heal){
								mig.heal(stray.items, b.DBG, function(serr){
									if(serr && !berr){ berr = serr; }
									step();
								});
							} else {
								step();
							}
						}, u, b.DBG);
					}
					if(err && info && info.corrupt){
						var qed = mig && mig.corrupt && mig.corrupt(file, err, info);
						if(file !== opt.code.from){
							r.find.bad(file, function(){ timediate(function(){ flush(start); }, 0); });
							return;
						}
						if(qed){
							err = u; disk = Radix(); disk.file = file;
							apply();
							return;
						}
						if(false !== opt.corruptQuarantine && 'string' === typeof info.raw && opt.store && opt.store.put){
							opt.store.put('.corrupt.' + enc(file), info.raw, function(qerr){
								if(qerr){ berr = berr || err; skip(); return; }
								err = u; disk = Radix(); disk.file = file;
								apply();
							});
							return;
						}
						berr = berr || err;
						skip();
						return;
					}
					if(err){ berr = berr || err; skip(); return; }
					apply();
				}
				if(r.disk[file]){
					merge(u, r.disk[file]);
					return;
				}
				r.parse(file, merge, u, b.DBG, true);
			}
			r.find.ready(function(d, err){
				if(err){ berr = berr || err; finish(); return; }
				flush(u);
			});
		}
		r.save = function(key, data, cb, tag, DBG){
			var b = r.batch || (r.batch = make());
			b.rad(key, data);
			b.count++;
			cb = cb || function(err){ if(!err){ return } };
			if(tag){
				if(!b.tags[tag]){ b.tags[tag] = cb; }
			} else {
				b.Q.push(cb);
			}
			if(DBG && !b.DBG){ b.DBG = DBG; }
			queue(b);
		}
		r.disk = Object.create(null);
		var lock = Object.create(null), kept = Object.create(null), pool = [], used = 0;
		var cap = opt.cache || Math.max(opt.chunk * 16, Math.min(opt.max, 64 * 1024 * 1024));
		function evict(){
			var left = pool.length;
			while(used > cap && pool.length > 1 && left-- > 0){
				var it = pool.shift();
				if(kept[it[0]] !== it){ continue }
				if(lock[it[0]]){ pool.push(it); continue }
				used -= it[1];
				delete kept[it[0]];
				if(r.disk[it[0]] === it[2]){ delete r.disk[it[0]]; }
			}
		}
		function pin(f, rad){ lock[f] = (lock[f] || 0) + 1; r.disk[f] = rad; }
		function free(f, rad, keep){
			var n = lock[f], old;
			if(n){ if(!--n){ delete lock[f]; } else { lock[f] = n; } }
			if(!n && r.disk[f] === rad){
				if(keep){ return track(f, rad); }
				delete r.disk[f];
				if(old = kept[f]){ used -= old[1]; old[2] = null; delete kept[f]; }
			}
		}
		function track(f, rad, size){
			var old = kept[f], sz = size || rad.size || opt.chunk, it;
			if(old){
				used += sz - old[1];
				old[1] = sz;
				old[2] = rad;
				evict();
				return rad;
			}
			it = kept[f] = [f, sz, rad];
			used += sz;
			pool.push(it);
			evict();
			return rad;
		}
		function hold(f, rad, size){
			var tmp;
			if((tmp = r.disk[f]) && kept[f] && kept[f][2] === tmp){ return tmp }
			if(!tmp){ r.disk[f] = rad; }
			else { rad = tmp; }
			return track(f, rad, size);
		}

		var RWC = 0;
		r.write = function(file, rad, cb, o, DBG){
			if(!rad){ cb('No radix!'); return }
			o = ('object' == typeof o)? o : {force: o};
			file = rad.file || (rad.file = file);
			if(!file){ cb('What file?'); return }
			var raw = ('string' === typeof o.text) ? o.text : '';
			var S = +new Date;
			DBG && (DBG.w = S);
			if(!raw){
				try{ raw = JSON.stringify(rad.$ || {}); }catch(e){ cb("Cannot radisk!"); return }
			}
			DBG && (DBG.ws = +new Date);
			console.STAT && console.STAT(S, +new Date - S, "rad stringified JSON");
			if(!o.force && opt.chunk < raw.length){
				var c = 0;
				Radix.map(rad, function(){
					if(c++){ return true } // more than 1 item
				});
				if(c > 1){
					return r.write.split(rad, cb, o, DBG);
				}
			}
			if(opt.max && opt.max <= raw.length){
				if(!lock[file] && r.disk[file] === rad){ free(file, rad); }
				cb("Data too big!");
				return;
			}
			rad.size = raw.length;
			pin(file = rad.file || file, rad);
			S = +new Date;
			DBG && (DBG.wd = S);
			opt.store.put(enc(file), raw, function safe(err, ok){
				DBG && (DBG.wp = +new Date);
				console.STAT && console.STAT(S, ST = +new Date - S, "wrote disk", JSON.stringify(file), ++RWC, 'total all writes.');
				if(err){
					free(file, rad);
					cb(err, ok);
					return;
				}
				r.find.add(file, function add(err2){
					DBG && (DBG.wa = +new Date);
					bump(file);
					delete parses[file];
					if(mig && mig.wrote){ mig.wrote(file); }
					if(err2){
						free(file, rad);
						cb(err2);
						return;
					}
					cb(u, ok || 1);
					free(file, rad, true);
				});
			});
		}

		r.write.split = function(rad, cb, o, DBG){
			function fail(msg){
				if(!lock[rad.file] && r.disk[rad.file] === rad){ free(rad.file, rad); }
				cb(msg);
				return true;
			}
			var out = [], stack = [[rad.file, rad]];
			while(stack.length){
				var frame = stack.pop(), name = frame[0], tree = frame[1], raw;
				try{ raw = JSON.stringify(tree.$ || {}); }catch(e){ return fail("Cannot radisk!"); }
				if(raw.length <= opt.chunk){
					if(opt.max && opt.max <= raw.length){ return fail("Data too big!"); }
					tree.file = name;
					out.push({ file: name, rad: tree, text: raw });
					continue;
				}
				var total = 0;
				Radix.map(tree, function(){ total++; });
				if(total <= 1){
					if(opt.max && opt.max <= raw.length){ return fail("Data too big!"); }
					tree.file = name;
					out.push({ file: name, rad: tree, text: raw });
					continue;
				}
				var half = Math.ceil(total / 2), n = 0, sub = Radix(), end = u;
				Radix.map(tree, function(v, k){
					sub(end = k, v);
					if(half <= (++n)){ return true }
				}, { reverse: 1 });
				if(!end || end === name){
					if(opt.max && opt.max <= raw.length){ return fail("Data too big!"); }
					tree.file = name;
					out.push({ file: name, rad: tree, text: raw });
					continue;
				}
				if(!splitok(end)){ // the median's file name would be too long: split at the nearest valid boundary instead.
					end = bound(tree, total);
					if(u === end || end === name){
						if(opt.max && opt.max <= raw.length){ return fail("Data too big!"); }
						tree.file = name;
						out.push({ file: name, rad: tree, text: raw });
						continue;
					}
					sub = Radix();
					Radix.map(tree, function(v, k){ if(k >= end){ sub(k, v) } });
				}
				var hub = Radix();
				Radix.map(tree, function(v, k){
					if(k >= end){ return true }
					hub(k, v);
				});
				stack.push([end, sub]);
				stack.push([name, hub]);
			}
			if(out.length <= 1){
				r.write(rad.file, rad, cb, {force: true, text: out[0] ? out[0].text : u}, DBG);
				return true;
			}
			var at = out.length - 1, live = 0, fail = u, pins = [], list = [], stop = false, busy = false;
			function drop(keep){
				for(var j = 0; j < pins.length; j++){ free(pins[j].file, pins[j].rad, keep); }
			}
			function done(){
				if(stop){ return } stop = true;
				if(fail){
					drop();
					if(!lock[rad.file] && r.disk[rad.file] === rad){ free(rad.file, rad); }
					return cb(fail);
				}
				r.find.add(list, function(bad){
					if(bad){
						drop();
						if(!lock[rad.file] && r.disk[rad.file] === rad){ free(rad.file, rad); }
						return cb(bad);
					}
					drop(true);
					r.write(out[0].file, out[0].rad, cb, {force: true, text: out[0].text}, DBG);
				});
			}
			function send(part){
				part.rad.size = part.text.length;
				pin(part.file, part.rad);
				opt.store.put(enc(part.file), part.text, function(err){
					live--;
					if(err){
						free(part.file, part.rad);
						if(!fail){ fail = err; }
					} else {
						bump(part.file);
						delete parses[part.file];
						if(mig && mig.wrote){ mig.wrote(part.file); }
						pins.push(part);
						list.push(part.file);
					}
					if(!busy){ pump(); }
				});
			}
			function pump(){
				if(busy){ return }
				busy = true;
				while(!fail && live < 2 && at >= 1){
					live++;
					send(out[at--]);
				}
				busy = false;
				if(live === 0 && (fail || at < 1)){ done(); }
			}
			pump();
			return true;
		}

		r.range = function(tree, o){
			if(!tree || !o){ return }
			if(u === o.start && u === o.end){ return tree }
			if(atomic(tree)){ return tree }
			var sub = Radix();
			Radix.map(tree, function(v,k){ sub(k,v) }, o);
			return sub('');
		}

		;(function(){
			function take(got, src, key, o){
				var pv = src(key), pu = src.unit, win;
				if(u === pv){ return got }
				if(pu){
					if(got && got.unit && opt.compare){
						win = opt.compare(got.val, pv, key);
						return (u !== win) ? { unit: 1, val: win } : got;
					}
					return { unit: 1, val: pv };
				}
				var sub = r.range(pv, o);
				if(!sub || atomic(sub)){ return got }
				var any = false;
				Radix.map(sub, function(v, k){
					if(!got || got.unit){ got = { unit: 0, rad: Radix() }; }
					var val = v;
					if(opt.compare){
						val = opt.compare(got.rad(k), val, key + k);
						if(u === val){ return }
					}
					got.rad(k, val);
					any = true;
				});
				if(!any && got && !got.unit && !got.rad('')){ got = null; }
				return got;
			}
			function snap(key, o){
				var got = null, tmp;
				if(flushing && (tmp = flushing.rad)){ got = take(got, tmp, key, o); }
				if(r.batch && (tmp = r.batch.rad)){ got = take(got, tmp, key, o); }
				return got;
			}
			function mix(data, key, o, file, prev, mem){
				if(!mem){ return data; }
				var lo = o.reverse ? ((o.more && o.next) ? file : u) : (file === opt.code.from ? u : file);
				var hi = o.reverse ? prev : ((o.more && o.next) ? o.next : u);
				var unit = o.unit, win;
				if(mem.unit){
					if((u === lo || key >= lo) && (u === hi || key < hi)){
						if(opt.compare && unit && u !== data){
							win = opt.compare(data, mem.val, key, file);
							if(u !== win){ data = win; }
						} else {
							data = mem.val;
						}
						o.unit = 1;
					}
					return data;
				}
				var rows = [];
				Radix.map(mem.rad, function(v, k){
					var full = key + k;
					if((u === lo || full >= lo) && (u === hi || full < hi)){
						rows.push([k, v, full]);
					}
				});
				if(!rows.length){ return data; }
				var tree = Radix();
				if(data && !unit && !atomic(data)){
					Radix.map(data, function(v, k){ tree(k, v); });
				}
				for(var i = 0; i < rows.length; i++){
					var row = rows[i], val = row[1];
					if(opt.compare){
						val = opt.compare(tree(row[0]), val, row[2], file);
						if(u === val){ continue }
					}
					tree(row[0], val);
				}
				o.unit = 0;
				return tree('');
			}
			r.read = function(key, cb, o, DBG){
				o = o || {};
				var g = {key: key}, mem = (flushing || r.batch) ? snap(key, o) : null;
				g.find = function(file, err){ var tmp;
					if(err){ cb(err); return; }
					g.file = file || (file = opt.code.from);
					g.retries = 0;
					DBG && (DBG = DBG[file] = DBG[file] || {});
					DBG && (DBG.rf = DBG.rf || +new Date);
					if(tmp = r.disk[g.file = file]){ g.get(u, tmp); return }
					r.parse(file, g.get, u, DBG);
				}
				g.get = function(err, disk, info){
					DBG && (DBG.rgl = +new Date);
					DBG && (DBG.rg = DBG.rg || +new Date);
					var healed = false;
					function proceed(){
						if(g.err = err || g.err){ cb(err); return }
						var file = g.file = (disk||'').file || g.file;
						if(info && info.stale){
							if(r.disk[file]){
								disk = r.disk[file];
							} else if((g.retries = (g.retries || 0) + 1) <= 3){
								r.parse(file, g.get, u, DBG);
								return;
							}
						} else if(disk && !healed){
							disk = hold(file, disk, info && info.parsed);
						}
						if(!disk && file !== opt.code.from){
							if((o.bad = (o.bad || 0) + 1) > 8){ cb("No file!"); return }
							r.find.bad(file, function(){ r.read(key, cb, o); });
							return;
						}
						if(!disk){
							if(file === opt.code.from && mem){
								disk = Radix();
								disk.file = file;
							} else {
								cb(file === opt.code.from? u : "No file!");
								return;
							}
						}
						disk.file || (disk.file = file);
						var data = r.range(disk(key), o);
						DBG && (DBG.rr = +new Date);
						o.unit = disk.unit;
						o.chunks = (o.chunks || 0) + 1;
						o.parsed = (o.parsed || 0) + ((info||'').parsed||(o.chunks*opt.chunk));
						o.more = 1;
						o.next = u;
						Radix.map(r.list, function next(v,f){
							if(!v || file === f){ return }
							o.next = f;
							return 1;
						}, o.reverse? {reverse: 1, end: file} : {start: file});
						DBG && (DBG.rl = +new Date);
						if(!o.next){ o.more = 0 }
						if(o.next){
							if(!o.reverse && ((key < o.next && 0 != o.next.indexOf(key)) || (u !== o.end && (o.end || '\uffff') < o.next))){ o.more = 0 }
							if(o.reverse && ((key > o.next && 0 != key.indexOf(o.next)) || ((u !== o.start && (o.start || '') > o.next && file <= o.start)))){ o.more = 0 }
						}
						if(mem){
							data = mix(data, key, o, file, g.prev, mem);
						}
						if(!o.more){ cb(g.err, data, o); return }
						if(data){ cb(g.err, data, o) }
						if(o.parsed >= o.limit){ return }
						var S = +new Date;
						DBG && (DBG.rm = S);
						var next = o.next, prev = file;
						timediate(function(){
							var tmp;
							console.STAT && console.STAT(S, +new Date - S, 'rad more');
							g.prev = prev;
							g.file = next;
							g.retries = 0;
							if(tmp = r.disk[next]){ g.get(u, tmp); return }
							r.parse(next, g.get, u, DBG);
						},0);
					}
					if(err && info && info.corrupt){
						var bad = (disk||'').file || g.file;
						if(!info.done){
							info.done = true;
							mig && mig.corrupt && mig.corrupt(bad, err, info);
						}
						err = u;
						disk = Radix();
						disk.file = bad;
						info = { file: bad, parsed: info.parsed || 0 };
						healed = true;
						if(bad && bad !== opt.code.from){
							r.find.bad(bad, proceed);
							return;
						}
					}
					proceed();
				}
				r.find(key || (o.reverse? (o.end||'') : (o.start||'')), g.find);
			}
		}());

		;(function(){
			var RPC = 0;
			function unpin(f, info){
				var a = live[f];
				if(!a){ return }
				var j = a.indexOf(info);
				if(j >= 0){ a.splice(j, 1); }
				if(!a.length){ delete live[f]; }
			}
			function keep(info, data){
				var qmax = ('number' === typeof opt.quarantineMax) ? opt.quarantineMax : 1048576;
				if('string' === typeof data && data.length <= qmax){ info.raw = data; }
			}
			r.parse = function(file, cb, raw, DBG, fresh){ var q;
				if(!file){ return cb(); }
				if(!fresh){
					if(q = parses[file]){ q.push(cb); return } q = parses[file] = [cb];
				}
				var p = function Parse(){}, info = {file: file, stale: false};
				(live[file] || (live[file] = [])).push(info);
				(p.disk = Radix()).file = file;
				p.check = function(raw){
					if(mig && mig.save && mig.save(file, raw, info, p)){ return }
					p.done();
				};
				p.read = function(err, data){
					DBG && (DBG.rpg = +new Date);
					console.STAT && console.STAT(S, +new Date - S, 'read disk', JSON.stringify(file), ++RPC, 'total all parses.');
					if((p.err = err) || (p.not = (u === data || null === data || false === data))){
						if(mig && mig.miss && mig.miss(file, p, info)){ return }
						if(!fresh && parses[file] === q){ delete parses[file] }
						p.done();
						return;
					}
					if('string' !== typeof data){
						try{
							if(opt.max <= data.length){
								p.err = "Chunk too big!";
								info.corrupt = true;
								info.bytes = data.length;
							} else {
								data = data.toString();
							}
						}catch(e){
							p.err = e;
							info.corrupt = true;
						}
					} else if(opt.max <= data.length){
						p.err = "Chunk too big!";
						info.corrupt = true;
						info.bytes = data.length;
					}
					if(p.err){
						if(!fresh && parses[file] === q){ delete parses[file] }
						p.done();
						return;
					}
					info.parsed = data.length;
					DBG && (DBG.rpl = info.parsed);
					DBG && (DBG.rpa = fresh ? 1 : q.length);
					S = +new Date;
					if('{' !== data[0]){
						if(!fresh && parses[file] === q){ delete parses[file] }
						var rd = (mig && mig.decode) || Radisk.radec;
						if(rd){
							rd(file, data, p, info, mig);
							return;
						}
						p.err = "Invalid JSON radix root!";
						info.corrupt = true;
						info.bytes = data.length;
						info.sample = data.slice(0, 120);
						keep(info, data);
						p.done();
						return;
					}
					function parsed(err, tree){
						if(err && data.length > 1048576){
							try{ tree = JSON.parse(data); err = u; }catch(e){}
						}
						if(!fresh && parses[file] === q){ delete parses[file] }
						if(!err){
							if(!tree || 'object' !== typeof tree || Array.isArray(tree)){
								p.err = "Invalid JSON radix root!";
								info.corrupt = true;
								info.bytes = data.length;
								info.sample = data.slice(0, 120);
								keep(info, data);
								p.done();
								return;
							}
							if(mig && mig.check && mig.parse){ mig.parse(file, tree); }
							p.disk.$ = tree;
							p.disk.size = data.length;
							console.STAT && (ST = +new Date - S) > 9 && console.STAT(S, ST, 'rad parsed JSON');
							DBG && (DBG.rpd = +new Date);
							p.check(data);
							return;
						}
						p.err = err || "JSON error!";
						info.corrupt = true;
						info.bytes = data.length;
						info.sample = data.slice(0, 120);
						keep(info, data);
						p.done();
					}
					var end = data.length;
					while(end > 0 && ' \t\r\n'.indexOf(data[end - 1]) !== -1){ end--; }
					if('}' !== data[end - 1]){
						parsed("JSON error!");
						return;
					}
					if(data.length <= 1048576){
						var tree, perr;
						try{ tree = JSON.parse(data); }catch(e){ perr = e || "JSON error!"; }
						parsed(perr, tree);
						return;
					}
					parse(data, parsed);
				}
				p.done = function(){
					if(fresh){
						unpin(file, info);
						p.ack(cb);
						return;
					}
					p.map();
				}
				p.map = function(){
					if(!q || !q.length){ unpin(file, info); return }
					var S = +new Date;
					var err = p.err, data = (p.err || p.not)? u : p.disk;
					var i = 0, ack; while(i < 9 && (ack = q[i++])){ ack(err, data, info) }
					console.STAT && console.STAT(S, +new Date - S, 'rad packs', enc(file));
					console.STAT && console.STAT(S, i, 'rad packs #', enc(file));
					if(!(q = q.slice(i)).length){ unpin(file, info); return }
					puff(p.map, 0);
				}
				p.ack = function(cb){
					if(!cb){ return }
					if(p.err || p.not){
						cb(p.err, u, info);
						return;
					}
					cb(u, p.disk, info);
				}
				var S = +new Date;
				DBG && (DBG.rp = S);
				if(raw){ return puff(function(){ p.read(u, raw) }, 0) }
				opt.store.get(enc(file), p.read);
			}
		}());

		;(function(){
			var dir, f = String.fromCharCode(28), Q;
			r.find = function(key, cb){
				if(!dir || Q){
					if(Q){ Q.push([key, cb]); return } Q = [[key, cb]];
					r.parse(f, init);
					return;
				}
				Radix.map(r.list = dir, function(val, key){
					if(!val){ return }
					return cb(key) || true;
				}, {reverse: 1, end: key}) || cb(opt.code.from);
			}
			r.find.ready = function(cb){
				if(dir && !Q){ cb(dir); return }
				r.find(opt.code.from, function(file, err){ cb(dir, err); });
			}
			r.find.range = function(start){
				var file, next;
				r.list = dir;
				Radix.map(dir, function(val, key){
					if(!val){ return }
					file = key;
					return true;
				}, {reverse: 1, end: start});
				file = (file && file >= opt.code.from) ? file : opt.code.from;
				Radix.map(dir, function(val, key){
					if(!val || key === file){ return }
					if(key <= start || key <= file){ return }
					next = key;
					return true;
				}, {start: start > file ? start : file});
				return {file: file, next: next};
			}
			r.find.add = function(file, cb){
				cb = cb || noop;
				if(!dir){
					r.find.ready(function(d, err){
						if(err){ cb(err); return; }
						r.find.add(file, cb);
					});
					return;
				}
				r.list = dir;
				if('string' === typeof file && (!file || file === f || dir(file))){ cb(u, 1); return }
				var list = Array.isArray(file) ? file : [file];
				var added = [], i = 0, k;
				for(; i < list.length; i++){
					k = list[i];
					if(!k || k === f || dir(k)){ continue }
					dir(k, 1);
					added.push(k);
				}
				if(!added.length){ cb(u, 1); return }
				cb.found = (cb.found || 0) + 1;
				r.write(f, dir, function(err, ok){
					if(err){
						for(var j = 0; j < added.length; j++){ dir(added[j], 0); }
						cb(err);
						return;
					}
					cb.found = (cb.found || 0) - 1;
					if(0 !== cb.found){ return }
					cb(u, 1);
				}, true);
			}
			r.find.bad = function(file, cb){
				if(!dir){ return (cb||noop)() }
				r.list = dir;
				if(!dir(file)){ return (cb||noop)() }
				dir(file, 0);
				r.write(f, dir, cb||noop, true);
			}
			var tries = 0;
			function rebuild(done, fix){
				var nd = Radix();
				nd.$ = {};
				nd.file = f;
				if(!opt.store.list){
					dir = nd; r.list = dir;
					r.write(f, dir, function(){ done(); }, true);
					return;
				}
				var added = 0, listed = false, names = [], lto = null;
				var wait = opt.store.list && opt.store.list.wait;
				function arm(){
					if(!wait){ return }
					if(lto){ clearTimeout(lto); }
					lto = setTimeout(function(){
						if(listed){ return }
						listed = true;
						done(false, 'list.timeout');
					}, wait);
				}
				arm();
				function finish2(){
					dir = nd; r.list = dir;
					if(!added){
						if(fix){
							r.write(f, dir, function(){ done(); }, true);
						} else {
							done();
						}
						return;
					}
					r.write(f, dir, function(){
						if(fix && mig && mig.fix){ mig.fix(f, 'Rebuilt directory from store.list', added); }
						done(added > 0);
					}, true);
				}
				function drain(){
					try{
						var hashed = [], idx = 0, file, key;
						for(var j = 0; j < names.length; j++){
							file = names[j];
							if(file.indexOf(',~') >= 0){ hashed.push(file); continue }
							key = dec(file);
							if(u === key || (enc(key) !== file && !(mig && mig.match && mig.match(key, file)))){
								if(mig){ try{ key = decodeURIComponent(file); }catch(e){ key = u; } }
								else { key = u; }
							}
							if(u === key){
								if(mig && mig.corrupt){ mig.corrupt(file, 'Invalid URI encoding in directory filename', { keep: true }); }
							} else if(!nd(key)){ nd(key, 1); added++; }
						}
						if(!hashed.length){ finish2(); return }
						function step(){
							if(idx >= hashed.length){ finish2(); return }
							var hf = hashed[idx++];
							boundary(hf, function(hkey){
								if(u === hkey){
									if(mig && mig.corrupt){ mig.corrupt(hf, 'Could not derive boundary from file', { keep: true }); }
								} else if(!nd(hkey)){ nd(hkey, 1); added++; }
								timediate(step, 0);
							});
						}
						step();
					}catch(e){ done(false, e || 'list.error'); }
				}
				function each(file, err){
					if(listed){ return }
					if(err && (!file || 'number' !== typeof err)){
						listed = true;
						if(lto){ clearTimeout(lto); }
						done(false, err);
						return;
					}
					if(!file){
						listed = true;
						if(lto){ clearTimeout(lto); }
						drain();
						return;
					}
					arm();
					if(file === f || file === enc(f)){ return }
					if('.' === file[0] || '.tmp' === file.slice(-4)){ return }
					names.push(file);
				}
				try{
					opt.store.list(each);
				}catch(e){
					if(!listed){
						listed = true;
						if(lto){ clearTimeout(lto); }
						done(false, e || 'list.error');
					}
				}
			}
			function fail(err){
				dir = null; r.list = null;
				var q = Q; Q = null;
				if(!q){ return }
				for(var i = 0; i < q.length; i++){ q[i][1](u, err); }
			}
			function init(err, disk, info){
				if(err){
					opt.log('list', err);
					if((info && info.corrupt) || (++tries > 3)){
						if(mig && mig.corrupt){ mig.corrupt(f, err, info); }
						tries = 0;
						rebuild(function(has, rerr){ if(rerr){ fail(rerr); return; } drain(dir, u, has); }, true);
						return;
					}
					setTimeout(function(){ r.parse(f, init) }, 250);
					return;
				}
				tries = 0;
				if(disk){ drain(disk, u, true); return }
				if(!opt.store.list){
					dir = dir || Radix();
					drain(dir, u, false);
					return;
				}
				rebuild(function(has, rerr){ if(rerr){ fail(rerr); return; } drain(dir, u, has); }, false);
			}
			function drain(rad, tmp, old){
				dir = dir || rad;
				dir.file = f;
				r.list = dir;
				function flush(){
					if(!Q){ return }
					tmp = Q; Q = null;
					map(tmp, function(arg){
						r.find(arg[0], arg[1]);
					});
				}
				if(mig && mig.init){
					mig.init(dir, !!old, flush);
					return;
				}
				flush();
			}
		}());

		r.enc = enc;
		r.boundary = boundary;
		var api = { enc: enc, dec: dec, scrub: scrub, ban: ban, Radix: Radix, Gun: Gun };
		if(false !== opt.migrate){
			var fn = Radisk.migrate || (Gun.window && Gun.window.RadiskMigrate);
			if(!fn && !Gun.window && ''+u !== typeof require){
				try{ fn = require('./radmigtmp'); }catch(e){}
			}
			if('function' === typeof fn){
				if(!Radisk.encode && fn.encode){ Radisk.encode = fn.encode; }
				if(!Radisk.decode && fn.decode){ Radisk.decode = fn.decode; }
				if(!Radisk.radec && fn.radec){ Radisk.radec = fn.radec; }
				if(!Radisk.radfirst && fn.radfirst){ Radisk.radfirst = fn.radfirst; }
				try{ mig = fn(r, opt, api); }catch(e){}
			}
		}
		if(mig){ r.mig = mig; }

		var noop = function(){};
		Radisk.has[opt.file] = r;
		return r;
	}

	var cry; try{ cry = ('undefined' === typeof window || !window.document) && require('crypto') }catch(e){}
	var K256 = [
		0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
		0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
		0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
		0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
		0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
		0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
		0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
		0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
	];
	function rotr(x, n){ return (x >>> n) | (x << (32 - n)); }
	function lone(s){
		for(var i = 0, n = s.length; i < n; i++){
			var c = s.charCodeAt(i);
			if((c & 0xf800) === 0xd800){
				if((c & 0xfc00) === 0xd800 && i + 1 < n && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00){ i++; continue }
				return true;
			}
		}
		return false;
	}
	function sha256(s, pure){
		s = '' + s;
		// safe: single surrogate class guard, O(n); fall back to WTF-8 pure JS when unpaired surrogates exist so they never collide with U+FFFD
		if(!pure && cry && cry.createHash && (!/[\uD800-\uDFFF]/.test(s) || !lone(s))){ return cry.createHash('sha256').update(s, 'utf8').digest('hex'); }
		var b = [], i = 0, c, n = s.length;
		for(; i < n; i++){
			c = s.charCodeAt(i);
			if(c < 128){ b.push(c); }
			else if(c < 2048){ b.push((c >> 6) | 192, (c & 63) | 128); }
			else if((c & 0xfc00) === 0xd800 && i + 1 < n && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00){
				c = 0x10000 + ((c & 0x3ff) << 10) + (s.charCodeAt(++i) & 0x3ff);
				b.push((c >> 18) | 240, ((c >> 12) & 63) | 128, ((c >> 6) & 63) | 128, (c & 63) | 128);
			} else { b.push((c >> 12) | 224, ((c >> 6) & 63) | 128, (c & 63) | 128); }
		}
		var bits = b.length * 8, hi = Math.floor(bits / 0x100000000), lo = bits >>> 0;
		b.push(0x80);
		while((b.length & 63) !== 56){ b.push(0); }
		b.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255, (lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
		var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19], W = new Array(64);
		for(i = 0; i < b.length; i += 64){
			for(var j = 0; j < 16; j++){
				var k = i + (j << 2);
				W[j] = ((b[k] << 24) | (b[k + 1] << 16) | (b[k + 2] << 8) | b[k + 3]) | 0;
			}
			for(; j < 64; j++){
				var w15 = W[j - 15], w2 = W[j - 2];
				var s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ (w15 >>> 3);
				var s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ (w2 >>> 10);
				W[j] = (W[j - 16] + s0 + W[j - 7] + s1) | 0;
			}
			var a = H[0], b0 = H[1], c0 = H[2], d = H[3], e = H[4], f0 = H[5], g = H[6], h = H[7];
			for(j = 0; j < 64; j++){
				var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
				var ch = (e & f0) ^ ((~e) & g);
				var t1 = (h + S1 + ch + K256[j] + W[j]) | 0;
				var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
				var maj = (a & b0) ^ (a & c0) ^ (b0 & c0);
				var t2 = (S0 + maj) | 0;
				h = g; g = f0; f0 = e; e = (d + t1) | 0; d = c0; c0 = b0; b0 = a; a = (t1 + t2) | 0;
			}
			H[0] = (H[0] + a) | 0; H[1] = (H[1] + b0) | 0; H[2] = (H[2] + c0) | 0; H[3] = (H[3] + d) | 0;
			H[4] = (H[4] + e) | 0; H[5] = (H[5] + f0) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
		}
		var out = '';
		for(i = 0; i < 8; i++){ out += ('00000000' + (H[i] >>> 0).toString(16)).slice(-8); }
		return out;
	}

	var Gun = (typeof window !== "undefined" && window.Gun)? window.Gun : require('../gun');
	var Radix = (typeof window !== "undefined" && window.Radix)? window.Radix : require('./radix');

	// MAXNAME <= 128 leaves >120 bytes of headroom for rfs temp suffixes on 255-byte FS (ext4/APFS/HFS+/NTFS); enc is ASCII so .length == bytes.
	var BAN = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i; // safe: anchored fixed literals, O(1)
	var FAST = /^[a-z0-9_~!-]{1,128}$/; // safe: single bounded class, O(n)
	Radisk.enc = function enc(t){
		if('string' === typeof t && FAST.test(t) && !BAN.test(t)){ return t }
		var raw = '' + t;
		var e = raw.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]?|[\uDC00-\uDFFF]|[^\uD800-\uDFFF]+/g, function(m){ // safe: disjoint 1-2 unit surrogate vs non-surrogate runs, O(n)
			if(1 === m.length){
				var c = m.charCodeAt(0);
				if(c >= 0xD800 && c <= 0xDFFF){ return ',_' + c.toString(16); }
			}
			return encodeURIComponent(m);
		}).replace(/(%[0-9A-F]{2})|([A-Z])|\*/g, function(m, h, up){ // safe: disjoint alternatives on escaped ASCII, O(n)
			return h || (up ? ',' + up.toLowerCase() : '%2A');
		}).replace(/^\./, '%2E').replace(/\.$/, '%2E').replace(/\.tmp$/i, '%2Etmp'); // safe: anchored single/suffix literals, O(n)
		if(BAN.test(e)){ e = '%' + e.charCodeAt(0).toString(16).toUpperCase() + e.slice(1); }
		if(e.length > 128){
			var pre = e.slice(0, 16).replace(/%[0-9A-Fa-f]{0,1}$/, '').replace(/,$/, ''); // safe: anchored <=2 char suffix on <=16B pre, O(1)
			e = pre + ',~' + sha256(raw).slice(0, 32);
		}
		return e;
	};
	Radisk.dec = function dec(name){ // recover raw key from non-hashed filename (current OR legacy); undefined if hashed or invalid
		if('string' !== typeof name || name.indexOf(',~') >= 0){ return }
		var folded = name.replace(/,([a-z])/g, function(_, c){ return c.toUpperCase() }).replace(/,_([dD][89a-fA-F][0-9a-fA-F]{2})/g, function(_, h){ return String.fromCharCode(parseInt(h, 16)) }); // safe: fixed 2-char and 6-char hex matches, O(n)
		var k; try{ k = decodeURIComponent(folded); }catch(e){ return }
		if(Radisk.enc(k) === name){ return k }
		if(folded !== name){ try{ return decodeURIComponent(name); }catch(e){ return } }
		return k;
	};

	function scrub(t){ return ('' + t).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]?|[\uDC00-\uDFFF]/g, function(m){ return m.length === 2 ? m : '\uFFFD' }); } // safe: fixed 1-2 unit match, O(n)
	Radisk.Radix = Radix;
	Radisk.sha256 = sha256;
	Radisk.hash = function(t){ return sha256('' + t).slice(0, 32); };
	var M = Radisk.migrate || ('undefined' !== typeof window && window.RadiskMigrate) || null;
	if(M){
		Radisk.migrate = M;
		if(!Radisk.encode && M.encode){ Radisk.encode = M.encode; }
		if(!Radisk.decode && M.decode){ Radisk.decode = M.decode; }
		if(!Radisk.radec && M.radec){ Radisk.radec = M.radec; }
		if(!Radisk.radfirst && M.radfirst){ Radisk.radfirst = M.radfirst; }
	}
	try{ module.exports = Radisk }catch(e){}
	if(typeof window !== "undefined"){
		window.Radisk = window.Radisk || Radisk;
	}

}());
