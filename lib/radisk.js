;(function(){

	function Radisk(opt){

		opt = opt || {};
		opt.log = opt.log || console.log;
		opt.file = String(opt.file || 'radata');
		var has = (Radisk.has || (Radisk.has = {}))[opt.file];
		if(has){ return has }

		opt.max = opt.max || (opt.memory? (opt.memory * 999 * 999) : 300000000) * 0.3;
		opt.until = opt.until || opt.wait || 250;
		opt.batch = opt.batch || (10 * 1000);
		opt.chunk = opt.chunk || (1024 * 1024 * 1); // 1MB
		opt.code = opt.code || {};
		opt.code.from = opt.code.from || '!';
		opt.jsonify = true;


		function ename(t){ return encodeURIComponent(t).replace(/\*/g, '%2A') } // TODO: Hash this also, but allow migration!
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
		if(!opt.store.list){
			//opt.log("WARNING: `store.list` interface might be needed!");
		}

		if(''+u != typeof require){ require('./yson') }
		var parse = JSON.parseAsync || function(t,cb,r){ var u; try{ cb(u, JSON.parse(t,r)) }catch(e){ cb(e) } }
		var json = JSON.stringifyAsync || function(v,cb,r,s){ var u; try{ cb(u, JSON.stringify(v,r,s)) }catch(e){ cb(e) } }
		/*
			Any and all storage adapters should...
			1. Because writing to disk takes time, we should batch data to disk. This improves performance, and reduces potential disk corruption.
			2. If a batch exceeds a certain number of writes, we should immediately write to disk when physically possible. This caps total performance, but reduces potential loss.
		*/
		var r = function(key, data, cb, tag, DBG){
			if('function' === typeof data){
				var o = cb || {};
				cb = data;
				r.read(key, cb, o, DBG || tag);
				return;
			}
			//var tmp = (tmp = r.batch = r.batch || {})[key] = tmp[key] || {};
			//var tmp = (tmp = r.batch = r.batch || {})[key] = data;
			r.save(key, data, cb, tag, DBG);
		}
		var mig = null;
		r.corrupt = function(file, reason, info){
			return mig && mig.corrupt && mig.corrupt(file, reason, info);
		}
		var parseQ = {};
		var writeGen = {};
		var flushing = null, flushPending = false;
		function newBatch(){
			return { rad: Radix(), Q: [], tags: {}, count: 0, to: null, DBG: null };
		}
		function scheduleFlush(b){
			if(b.count >= opt.batch){
				if(b.to){ clearTimeout(b.to); b.to = null; }
				if(flushing){ flushPending = true; return; }
				timediate(r.flush, 0);
				return;
			}
			if(!b.to){
				b.to = setTimeout(r.flush, opt.until);
			}
		}
		r.flush = function(){
			if(flushing){ flushPending = true; return; }
			var b = r.batch;
			if(!b || !b.count){ return; }
			flushing = b;
			r.batch = null;
			flushPending = false;
			if(b.to){ clearTimeout(b.to); b.to = null; }
			var firstErr;
			function finish(){
				flushing = null;
				var id, ack, i = 0, q = b.Q, l = q.length;
				for(id in b.tags){
					if(!b.tags.hasOwnProperty(id)){ continue }
					(ack = b.tags[id]) && ack(firstErr, firstErr ? u : 1);
				}
				for(; i < l; i++){
					(ack = q[i]) && ack(firstErr, firstErr ? u : 1);
				}
				if(!flushing && r.batch && r.batch.count && (flushPending || r.batch.count >= opt.batch)){
					timediate(r.flush, 0);
				}
			}
			function flushFrom(cursor){
				var startKey;
				Radix.map(b.rad, function(v, k){
					startKey = k;
					return true;
				}, u === cursor ? {} : {start: cursor});
				if(u === startKey){
					finish();
					return;
				}
				var range = r.find.range(startKey);
				var file = range.file, nextFile = range.next;
				var seg = [], nextCursor = u;
				Radix.map(b.rad, function(val, k){
					if(u !== nextFile && k >= nextFile){
						nextCursor = k;
						return true;
					}
					seg.push([k, val]);
				}, {start: startKey});
				function mergeAndWrite(err, disk, info){
					if(err && info && info.corrupt){
						mig && mig.corrupt && mig.corrupt(file, err, info);
						if(file !== opt.code.from){
							r.find.bad(file, function(){ flushFrom(startKey); });
							return;
						}
						err = u;
						disk = Radix();
						disk.file = file;
					}
					if(err){
						firstErr = firstErr || err;
						if(u !== nextCursor){ flushFrom(nextCursor); }
						else { finish(); }
						return;
					}
					if(!disk && file !== opt.code.from){
						r.find.bad(file, function(){ flushFrom(startKey); });
						return;
					}
					var stray = (mig && mig.check && mig.onFlush && disk) ? mig.onFlush(file, disk, nextFile) : null;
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
						if(werr && !firstErr){ firstErr = werr; }
						function afterSalvage(){
							if(u !== nextCursor){ flushFrom(nextCursor); }
							else { finish(); }
						}
						if(stray && stray.items && stray.items.length && !werr && mig && mig.salvage){
							mig.salvage(stray.items, b.DBG, function(serr){
								if(serr && !firstErr){ firstErr = serr; }
								afterSalvage();
							});
						} else {
							afterSalvage();
						}
					}, u, b.DBG);
				}
				if(r.disk[file]){
					mergeAndWrite(u, r.disk[file]);
					return;
				}
				r.parse(file, mergeAndWrite, u, b.DBG, true);
			}
			r.find.ready(function(){ flushFrom(u); });
		}
		r.save = function(key, data, cb, tag, DBG){
			var b = r.batch || (r.batch = newBatch());
			b.rad(key, data);
			b.count++;
			cb = cb || function(err){ if(!err){ return } };
			if(tag){
				if(!b.tags[tag]){ b.tags[tag] = cb; }
			} else {
				b.Q.push(cb);
			}
			if(DBG && !b.DBG){ b.DBG = DBG; }
			scheduleFlush(b);
		}
		r.disk = {};
		r.one = {};
		r.tags = {};

		/*
			Any storage engine at some point will have to do a read in order to write.
			This is true of even systems that use an append only log, if they support updates.
			Therefore it is unavoidable that a read will have to happen,
			the question is just how long you delay it.
		*/
		var RWC = 0;
		r.write = function(file, rad, cb, o, DBG){
			if(!rad){ cb('No radix!'); return }
			o = ('object' == typeof o)? o : {force: o};
			var f = function Fractal(){}, a, b;
			f.text = '';
			f.file = file = rad.file || (rad.file = file);
			if(!file){ cb('What file?'); return }
			f.write = function(){
				var text = rad.raw = f.text;
				r.disk[file = rad.file || f.file || file] = rad;
				var S = +new Date;
				DBG && (DBG.wd = S);
				opt.store.put(ename(file), text, function safe(err, ok){
					DBG && (DBG.wp = +new Date);
					console.STAT && console.STAT(S, ST = +new Date - S, "wrote disk", JSON.stringify(file), ++RWC, 'total all writes.');
					if(err){
						if(r.disk[file] === rad){ delete r.disk[file] }
						cb(err, ok);
						return;
					}
					r.find.add(file, function add(err2){
						DBG && (DBG.wa = +new Date);
						writeGen[file] = (writeGen[file] || 0) + 1;
						delete parseQ[file];
						if(mig && mig.onWritten){ mig.onWritten(file); }
						if(err2){
							if(r.disk[file] === rad){ delete r.disk[file] }
							cb(err2);
							return;
						}
						cb(u, ok || 1);
						if(r.disk[file] === rad){ delete r.disk[file] }
					});
				});
			}
			f.split = function(){
				var S = +new Date;
				DBG && (DBG.wf = S);
				f.text = '';
				f.count = 0;
				Radix.map(rad, function count(){ f.count++ });
				if(f.count <= 1){
					r.write(rad.file, rad, cb, {force: true}, DBG);
					return true;
				}
				DBG && (DBG.wfc = f.count);
				f.limit = Math.ceil(f.count/2);
				var SC = f.count;
				f.count = 0;
				DBG && (DBG.wf1 = +new Date);
				f.sub = Radix();
				f.end = u;
				Radix.map(rad, f.slice, {reverse: 1}); // IMPORTANT: DO THIS IN REVERSE, SO LAST HALF OF DATA MOVED TO NEW FILE BEFORE DROPPING FROM CURRENT FILE.
				if(!f.end || f.end === rad.file){
					r.write(rad.file, rad, cb, {force: true}, DBG);
					return true;
				}
				DBG && (DBG.wf2 = +new Date);
				r.write(f.end, f.sub, function(err, ok){
					if(err){
						if(r.disk[rad.file] === rad){ delete r.disk[rad.file] }
						return cb(err);
					}
					DBG && (DBG.wf3 = +new Date);
					f.hub = Radix();
					Radix.map(rad, f.stop);
					DBG && (DBG.wf4 = +new Date);
					r.write(rad.file, f.hub, cb, o);
				}, o);
				DBG && (DBG.wf5 = +new Date);
				console.STAT && console.STAT(S, +new Date - S, "rad split", ename(rad.file), SC);
				return true;
			}
			f.slice = function(val, key){
				f.sub(f.end = key, val);
				if(f.limit <= (++f.count)){ return true }
			}
			f.stop = function(val, key){
				if(key >= f.end){ return true }
				f.hub(key, val);
			}
			f.both = function(err, ok){
				DBG && (DBG.wfd = +new Date);
				if(b){ cb(err || b); return }
				if(a){ cb(err, ok); return }
				a = true;
				b = err;
			}
			f.each = function(val, key, k, pre){
				if(u !== val){ f.count++ }
				if(opt.max <= (val||'').length){ return cb("Data too big!"), true }
				var enc = Radisk.encode(pre.length) +'#'+ Radisk.encode(k) + (u === val? '' : ':'+ Radisk.encode(val)) +'\n';
				if((opt.chunk < f.text.length + enc.length) && (1 < f.count) && !o.force){
					return f.split();
				}
				f.text += enc;
			}
			//console.only.i && console.log('writing');
			if(opt.jsonify){ r.write.jsonify(f, rad, cb, o, DBG); return } // temporary testing idea
			if(!Radix.map(rad, f.each, true)){ f.write() }
		}

		r.write.jsonify = function(f, rad, cb, o, DBG){
			var raw;
			var S = +new Date;
			DBG && (DBG.w = S);
			try{raw = JSON.stringify(rad.$ || {});
			}catch(e){ cb("Cannot radisk!"); return }
			DBG && (DBG.ws = +new Date);
			console.STAT && console.STAT(S, +new Date - S, "rad stringified JSON");
			if(opt.chunk < raw.length && !o.force){
				var c = 0;
				Radix.map(rad, function(){
					if(c++){ return true } // more than 1 item
				});
				if(c > 1){
					return f.split();
				}
			}
			f.text = raw;
			f.write();
		}

		r.range = function(tree, o){
			if(!tree || !o){ return }
			if(u === o.start && u === o.end){ return tree }
			if(atomic(tree)){ return tree }
			var sub = Radix();
			Radix.map(tree, function(v,k){ sub(k,v) }, o); // ONLY PLACE THAT TAKES TREE, maybe reduce API for better perf?
			return sub('');
		}

		;(function(){
			r.read = function(key, cb, o, DBG){
				o = o || {};
				var g = {key: key};
				g.find = function(file){ var tmp;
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
					var recoveredCorrupt = false;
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
						} else if(disk && !recoveredCorrupt){
							disk = r.disk[file] || (r.disk[file] = disk);
						}
						if(!disk && file !== opt.code.from){ // corrupt file?
							r.find.bad(file); // remove from dir list
							r.read(key, cb, o); // try again
							return;
						}
						if(!disk){ cb(file === opt.code.from? u : "No file!"); return }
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
						//console.log(5, process.memoryUsage().heapUsed);
						if(!o.more){ cb(g.err, data, o); return }
						if(data){ cb(g.err, data, o) }
						if(o.parsed >= o.limit){ return }
						var S = +new Date;
						DBG && (DBG.rm = S);
						var next = o.next;
						timediate(function(){
							var tmp;
							console.STAT && console.STAT(S, +new Date - S, 'rad more');
							g.file = next;
							g.retries = 0;
							if(tmp = r.disk[next]){ g.get(u, tmp); return }
							r.parse(next, g.get, u, DBG);
						},0);
					}
					if(err && info && info.corrupt){
						var corruptFile = (disk||'').file || g.file;
						mig && mig.corrupt && mig.corrupt(corruptFile, err, info);
						err = u;
						disk = Radix();
						disk.file = corruptFile;
						info = { file: corruptFile, parsed: info.parsed || 0 };
						recoveredCorrupt = true;
						if(corruptFile && corruptFile !== opt.code.from){
							r.find.bad(corruptFile, proceed);
							return;
						}
					}
					proceed();
				}
				r.find(key || (o.reverse? (o.end||'') : (o.start||'')), g.find);
			}
			function rev(a,b){ return b }
			var revo = {reverse: true};
		}());

		;(function(){
			/*
				Let us start by assuming we are the only process that is
				changing the directory or bucket. Not because we do not want
				to be multi-process/machine, but because we want to experiment
				with how much performance and scale we can get out of only one.
				Then we can work on the harder problem of being multi-process.
			*/
			var RPC = 0;
			var s = String.fromCharCode(31);
			r.parse = function(file, cb, raw, DBG, fresh){ var q;
				if(!file){ return cb(); }
				var gen = writeGen[file] || 0;
				if(!fresh){
					if(q = parseQ[file]){ q.push(cb); return } q = parseQ[file] = [cb];
				}
				var p = function Parse(){}, info = {file: file, gen: gen};
				(p.disk = Radix()).file = file;
				p.read = function(err, data){ var tmp;
					DBG && (DBG.rpg = +new Date);
					console.STAT && console.STAT(S, +new Date - S, 'read disk', JSON.stringify(file), ++RPC, 'total all parses.');
					//console.log(2, process.memoryUsage().heapUsed);
					if((p.err = err) || (p.not = (u === data || null === data || false === data))){
						if(!fresh && parseQ[file] === q){ delete parseQ[file] }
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
								data = data.toString(); // If it crashes, it crashes here. How!?? We check size first!
							}
						}catch(e){
							p.err = e;
							info.corrupt = true;
						}
						if(p.err){
							if(!fresh && parseQ[file] === q){ delete parseQ[file] }
							p.done();
							return;
						}
					}
					info.parsed = data.length;
					DBG && (DBG.rpl = info.parsed);
					DBG && (DBG.rpa = fresh ? 1 : q.length);
					S = +new Date;
					if(!(opt.jsonify || '{' === data[0]) || s === data[0] || !data.length){
						p.radec(err, data);
						return;
					}
					function finishJson(err, tree){
						if(err && '{' === data[0] && data.length > 1048576){
							try{ tree = JSON.parse(data); err = u; }catch(e){}
						}
						if(!err){
							if(!fresh && parseQ[file] === q){ delete parseQ[file] }
							if(!tree || 'object' !== typeof tree || Array.isArray(tree)){
								p.err = "Invalid JSON radix root!";
								info.corrupt = true;
								info.bytes = data.length;
								info.sample = data.slice(0, 120);
								p.done();
								return;
							}
							if(mig && mig.check && mig.onParse){ mig.onParse(file, tree); }
							p.disk.$ = tree;
							console.STAT && (ST = +new Date - S) > 9 && console.STAT(S, ST, 'rad parsed JSON');
							DBG && (DBG.rpd = +new Date);
							p.done();
							return;
						}
						if('{' === data[0]){
							if(!fresh && parseQ[file] === q){ delete parseQ[file] }
							p.err = tmp || err || "JSON error!";
							info.corrupt = true;
							info.bytes = data.length;
							info.sample = data.slice(0, 120);
							p.done();
							return;
						}
						p.radec(err, data);
					}
					if('{' === data[0]){
						var trimmedEnd = data.length;
						while(trimmedEnd > 0 && ' \t\r\n'.indexOf(data[trimmedEnd - 1]) !== -1){ trimmedEnd--; }
						if('}' !== data[trimmedEnd - 1]){
							finishJson("JSON error!");
							return;
						}
						if(data.length <= 1048576){
							var parsedTree, parseErr;
							try{ parsedTree = JSON.parse(data); }catch(e){ parseErr = e || "JSON error!"; }
							finishJson(parseErr, parsedTree);
							return;
						}
					}
					parse(data, finishJson);
				}
				p.done = function(){
					info.stale = (gen !== (writeGen[file] || 0));
					if(fresh){
						p.ack(cb);
						return;
					}
					p.map();
				}
				p.map = function(){ // switch to setTimeout.each now?
					if(!q || !q.length){ return }
					info.stale = (gen !== (writeGen[file] || 0));
					var S = +new Date;
					var err = p.err, data = (p.err || p.not)? u : p.disk;
					var i = 0, ack; while(i < 9 && (ack = q[i++])){ ack(err, data, info) } // too much?
					console.STAT && console.STAT(S, +new Date - S, 'rad packs', ename(file));
					console.STAT && console.STAT(S, i, 'rad packs #', ename(file));
					if(!(q = q.slice(i)).length){ return }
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
				p.radec = function(err, data){
					if(!fresh && parseQ[file] === q){ delete parseQ[file] }
					S = +new Date;
					function markCorrupt(msg){
						p.err = msg;
						info.corrupt = true;
						info.bytes = data ? data.length : 0;
						info.sample = 'string' === typeof data ? data.slice(0, 120) : '';
					}
					try{
						var tmp = p.split(data), pre = [], i, k, v, prevLen;
						if(!tmp || 0 !== tmp[1] || tmp.unclosed){
							markCorrupt("File '"+file+"' does not have root radix! ");
							p.done();
							return;
						}
						while(tmp){
							prevLen = (tmp[2]||'').length;
							k = v = u;
							i = tmp[1];
							if('number' !== typeof i || !isFinite(i) || i < 0 || i !== (i|0)){
								markCorrupt("Corrupt RAD depth in '"+file+"'");
								break;
							}
							var rem1 = tmp[2];
							tmp = p.split(rem1)||'';
							if(!tmp || tmp.unclosed || '#' != tmp[0] || 'string' !== typeof tmp[1]){
								markCorrupt("Corrupt RAD key in '"+file+"'");
								break;
							}
							k = tmp[1];
							pre = pre.slice(0,i);
							if(i <= pre.length){
								pre.push(k);
							}
							var rem2 = tmp[2];
							tmp = p.split(rem2)||'';
							if(tmp && tmp.unclosed){
								markCorrupt("Corrupt RAD token in '"+file+"'");
								break;
							}
							if('\n' == tmp[0]){ continue }
							if('=' == tmp[0] || ':' == tmp[0]){
								v = tmp[1];
							} else if(rem2 && rem2.replace(/[\r\n\s]/g, '').length){
								markCorrupt("Truncated RAD record in '"+file+"'");
								break;
							}
							if(u !== k && u !== v){ p.disk(pre.join(''), v) }
							var rem3 = tmp[2];
							tmp = p.split(rem3);
							if(tmp && tmp.unclosed){
								markCorrupt("Corrupt RAD record in '"+file+"'");
								break;
							}
							if(!tmp && rem3 && rem3.replace(/[\r\n\s]/g, '').length){
								markCorrupt("Trailing corrupt RAD bytes in '"+file+"'");
								break;
							}
							if(tmp && (tmp[2]||'').length >= prevLen){
								markCorrupt("Corrupt RAD loop in '"+file+"'");
								break;
							}
						}
					}catch(e){
						markCorrupt(e || "RAD parse error!");
					}
					if(!p.err && mig && mig.check && mig.onParse){ mig.onParse(file, p.disk.$); }
					console.STAT && console.STAT(S, +new Date - S, 'parsed RAD');
					p.done();
				};
				p.split = function(t){
					if(!t){ return }
					var l = [], o = {}, i = -1, a = '', b, c;
					i = t.indexOf(s);
					if(!t[i]){ return }
					a = t.slice(0, i);
					l[0] = a;
					l[1] = b = Radisk.decode(t.slice(i), o);
					if(o.unclosed){ l.unclosed = true; }
					if(!o.i || (i + o.i) <= 0){ return }
					l[2] = t.slice(i + o.i);
					return l;
				}
				if(!fresh && r.disk){ raw || (raw = (r.disk[file]||'').raw) }
				var S = +new Date, SM, SL;
				DBG && (DBG.rp = S);
				if(raw){ return puff(function(){ p.read(u, raw) }, 0) }
				opt.store.get(ename(file), p.read);
			}
		}());

		;(function(){
			var dir, f = String.fromCharCode(28), Q;
			r.find = function(key, cb){
				if(!dir){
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
				if(dir){ cb(dir); return }
				r.find(opt.code.from, function(){ cb(dir); });
			}
			r.find.range = function(startKey){
				var file, next;
				r.list = dir;
				Radix.map(dir, function(val, key){
					if(!val){ return }
					file = key;
					return true;
				}, {reverse: 1, end: startKey});
				file = file || opt.code.from;
				Radix.map(dir, function(val, key){
					if(!val || key === file){ return }
					if(key <= startKey){ return }
					next = key;
					return true;
				}, {start: startKey});
				return {file: file, next: next};
			}
			r.find.add = function(file, cb){
				cb = cb || noop;
				if(!dir){
					r.find.ready(function(){ r.find.add(file, cb); });
					return;
				}
				r.list = dir;
				var has = dir(file);
				if(has || file === f){ cb(u, 1); return }
				dir(file, 1);
				cb.found = (cb.found || 0) + 1;
				r.write(f, dir, function(err, ok){
					if(err){
						dir(file, 0);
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
				dir(file, 0);
				r.write(f, dir, cb||noop, true);
			}
			var initRetries = 0;
			function rebuildDir(onDone, recordRepair){
				dir = Radix();
				dir.$ = {};
				dir.file = f;
				r.list = dir;
				if(!opt.store.list){
					r.write(f, dir, function(){ onDone(); }, true);
					return;
				}
				var added = 0;
				opt.store.list(function(file){
					if(!file){
						if(!added){
							if(recordRepair){
								r.write(f, dir, function(){ onDone(); }, true);
							} else {
								onDone();
							}
							return;
						}
						r.write(f, dir, function(){
							if(recordRepair && mig && mig.repaired){ mig.repaired(f, 'Rebuilt directory from store.list', added); }
							onDone(added > 0);
						}, true);
						return;
					}
					if(file === f || file === ename(f)){ return }
					if('.' === file[0] || '.tmp' === file.slice(-4)){ return }
					try{ file = decodeURIComponent(file); }catch(e){
						if(mig && mig.corrupt){ mig.corrupt(file, 'Invalid URI encoding in directory filename', { noQuarantine: true }); }
						return;
					}
					if(!dir(file)){ dir(file, 1); added++; }
				});
			}
			function init(err, disk, info){
				if(err){
					opt.log('list', err);
					if((info && info.corrupt) || (++initRetries > 3)){
						if(mig && mig.corrupt){ mig.corrupt(f, err, info); }
						initRetries = 0;
						rebuildDir(function(has){ drain(dir, u, has); }, true);
						return;
					}
					setTimeout(function(){ r.parse(f, init) }, 250);
					return;
				}
				initRetries = 0;
				if(disk){ drain(disk, u, true); return }
				if(!opt.store.list){
					dir = dir || Radix();
					drain(dir, u, false);
					return;
				}
				rebuildDir(function(has){ drain(dir, u, has); }, false);
			}
			function drain(rad, tmp, hasExisting){
				dir = dir || rad;
				dir.file = f;
				r.list = dir;
				function flushQ(){
					if(!Q){ return }
					tmp = Q; Q = null;
					map(tmp, function(arg){
						r.find(arg[0], arg[1]);
					});
				}
				if(mig && mig.onInit){
					mig.onInit(dir, !!hasExisting, flushQ);
					return;
				}
				flushQ();
			}
		}());

		var migApi = { ename: ename, Radix: Radix, Gun: Gun, decode: Radisk.decode };
		if(false !== opt.migrate){
			var migFn = Radisk.migrate || (Gun.window && Gun.window.RadiskMigrate);
			if(!migFn && !Gun.window && ''+u !== typeof require){
				try{ migFn = require('./radmigtmp'); }catch(e){}
			}
			if('function' === typeof migFn){
				try{ mig = migFn(r, opt, migApi); }catch(e){}
			}
		}
		if(mig){ r.mig = mig; }

		var noop = function(){}, RAD, u;
		Radisk.has[opt.file] = r;
		return r;
	}

	;(function(){
		var _ = String.fromCharCode(31), u;
		Radisk.encode = function(d, o, s){ s = s || _;
			var t = s, tmp;
			if(typeof d == 'string'){
				var i = d.indexOf(s);
				while(i != -1){ t += s; i = d.indexOf(s, i+1) }
				return t + '"' + d + s;
			} else
			if(d && d['#'] && 1 == Object.keys(d).length){
				return t + '#' + tmp + t;
			} else
			if('number' == typeof d){
				return t + '+' + (d||0) + t;
			} else
			if(null === d){
				return t + ' ' + t;
			} else
			if(true === d){
				return t + '+' + t;
			} else
			if(false === d){
				return t + '-' + t;
			}// else
			//if(binary){}
		}
		Radisk.decode = function(t, o, s){ s = s || _;
			if(!t || 'string' !== typeof t || s !== t[0]){ return }
			var d = '', i = -1, n = 0, c, p;
			while(s === t[++i]){ ++n }
			p = t[c = n] || true;
			while(--n >= 0){
				i = t.indexOf(s, i+1);
				if(i == -1){ break }
			}
			if(i == -1){
				if(o){ o.unclosed = true; }
				i = t.length;
			}
			d = t.slice(c+1, i);
			if(o){ o.i = i+1 }
			if('"' === p){
				return d;
			} else
			if('#' === p){
				return {'#':d};
			} else
			if('+' === p){
				if(0 === d.length){
					return true;
				}
				return parseFloat(d);
			} else
			if(' ' === p){
				return null;
			} else
			if('-' === p){
				return false;
			}
		}
	}());

	var Gun = (typeof window !== "undefined" && window.Gun)? window.Gun : require('../gun');
	var Radix = (typeof window !== "undefined" && window.Radix)? window.Radix : require('./radix');

	Radisk.Radix = Radix;
	Radisk.migrate = Radisk.migrate || ('undefined' !== typeof window && window.RadiskMigrate) || null;
	((name, exports) => {
		try { module.exports = exports } catch (e) { }
		if (typeof window !== "undefined") {
			window[name] = window[name]||exports;
		}
	})("Radisk", Radisk);

}());