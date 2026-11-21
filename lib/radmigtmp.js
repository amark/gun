;(function(){

	function Radmig(r, opt, api){
		if(!r){ return }
		opt = opt || {};
		api = api || {};

		var u;
		var ename = api.ename || function(t){ return encodeURIComponent(t).replace(/\*/g, '%2A') };
		var Radix = api.Radix;
		var Gun = api.Gun;
		try{
			if(!Radix){
				Radix = ('undefined' !== typeof window && window.Radix) || require('./radix');
			}
		}catch(e){}
		try{
			if(!Gun){
				Gun = ('undefined' !== typeof window && window.Gun) || require('../gun');
			}
		}catch(e){}

		var nodeFs, nodePath;
		try{
			if(!(Gun && Gun.window) && ''+u !== typeof require){
				nodeFs = require('fs');
				nodePath = require('path');
			}
		}catch(e){}

		var ls = null;
		try{
			ls = (Gun && Gun.window && Gun.window.localStorage) || (('undefined' !== typeof localStorage) ? localStorage : null);
		}catch(e){}

		var f = String.fromCharCode(28);
		var MAX_CORRUPT_ENTRIES = 200;
		var corruptReport = null, corruptSessionCounted = false;

		function getCorruptPath(){
			if(false === opt.corruptedFile){ return null }
			if('string' === typeof opt.corruptedFile){ return opt.corruptedFile }
			if(nodeFs && nodePath){
				try{
					if(nodeFs.existsSync(opt.file)){
						var resolved = nodePath.resolve(opt.file);
						return nodePath.join(nodePath.dirname(resolved), 'old_' + nodePath.basename(resolved) + '_corrupted');
					}
				}catch(e){}
			}
			return null;
		}

		function loadCorruptReport(){
			if(corruptReport){ return corruptReport }
			var now = +new Date, parsed = null, cPath = getCorruptPath();
			if(cPath && nodeFs){
				try{
					if(nodeFs.existsSync(cPath)){
						parsed = JSON.parse(nodeFs.readFileSync(cPath, 'utf8'));
					}
				}catch(e){ parsed = null; }
			} else if(ls){
				try{
					var lsRaw = ls.getItem('old_' + opt.file + '_corrupted');
					if(lsRaw){ parsed = JSON.parse(lsRaw); }
				}catch(e){ parsed = null; }
			}
			if(!parsed || 'object' !== typeof parsed || Array.isArray(parsed)){
				parsed = {};
			}
			corruptReport = {
				file: opt.file,
				firstSeen: parsed.firstSeen || now,
				lastSeen: parsed.lastSeen || now,
				restarts: parsed.restarts || 0,
				totalCorrupted: parsed.totalCorrupted || 0,
				totalRepaired: parsed.totalRepaired || 0,
				corrupted: (parsed.corrupted && 'object' === typeof parsed.corrupted && !Array.isArray(parsed.corrupted)) ? parsed.corrupted : {},
				repaired: (parsed.repaired && 'object' === typeof parsed.repaired && !Array.isArray(parsed.repaired)) ? parsed.repaired : {}
			};
			return corruptReport;
		}

		function saveCorruptReport(rep, persistFile){
			r.corrupted = rep;
			if(opt.store){ opt.store.corrupted = rep; }
			var cPath = getCorruptPath();
			var hasCorrupt = !!(persistFile || (rep && rep.totalCorrupted > 0));
			if(!hasCorrupt){
				if(cPath && nodeFs){
					try{ hasCorrupt = nodeFs.existsSync(cPath); }catch(e){}
				} else if(ls && false !== opt.corruptedFile){
					try{ hasCorrupt = !!ls.getItem('old_' + opt.file + '_corrupted'); }catch(e){}
				}
			}
			if(!hasCorrupt){ return }
			var raw;
			try{ raw = JSON.stringify(rep, null, 2); }catch(e){ return }
			if(cPath && nodeFs){
				var tmpPath = cPath + '.tmp';
				try{
					nodeFs.writeFileSync(tmpPath, raw);
					nodeFs.renameSync(tmpPath, cPath);
				}catch(e){
					try{ nodeFs.writeFileSync(cPath, raw); }catch(e2){}
					try{ if(nodeFs.existsSync(tmpPath)){ nodeFs.unlinkSync(tmpPath); } }catch(e3){}
				}
			} else if(ls && false !== opt.corruptedFile){
				try{ ls.setItem('old_' + opt.file + '_corrupted', raw); }catch(e){}
			}
		}

		function quarantineRawFile(file, now){
			if(false === opt.corruptQuarantine || !nodeFs || !nodePath){ return }
			var cPath = getCorruptPath();
			if(!cPath){ return }
			try{
				var src = nodePath.join(opt.file, ename(file));
				if(!nodeFs.existsSync(src)){ return }
				if(!nodeFs.statSync(src).isFile()){ return }
				var qDir = cPath + '.files';
				try{ nodeFs.mkdirSync(qDir, { recursive: true }); }catch(e){
					try{ nodeFs.mkdirSync(qDir); }catch(e2){}
				}
				var dst = nodePath.join(qDir, ename(file) + '.' + now);
				if(nodeFs.copyFileSync){
					nodeFs.copyFileSync(src, dst);
				} else {
					nodeFs.writeFileSync(dst, nodeFs.readFileSync(src));
				}
				return dst;
			}catch(e){}
		}

		function sanitizeTree(rootObj){
			var stripped = 0;
			if(!rootObj || 'object' !== typeof rootObj || Array.isArray(rootObj)){ return 0 }
			var hasOwn = Object.prototype.hasOwnProperty;
			var stack = [rootObj];
			while(stack.length){
				var cur = stack.pop();
				var keys = Object.keys(cur);
				for(var i = 0; i < keys.length; i++){
					var k = keys[i];
					if('' === k){
						var leaf = cur[k];
						if(leaf && 'object' === typeof leaf && !Array.isArray(leaf) && hasOwn.call(leaf, 'undefined')){
							if(u !== leaf[':'] && u === leaf['>'] && 'number' === typeof leaf['undefined'] && isFinite(leaf['undefined'])){
								leaf['>'] = leaf['undefined'];
							} else if(u === leaf[':'] && 'number' === typeof leaf['>'] && isFinite(leaf['>'])){
								leaf[':'] = leaf['undefined'];
							}
							delete leaf['undefined'];
							stripped++;
						}
						continue;
					}
					if('undefined' === k || '__proto__' === k){
						delete cur[k];
						stripped++;
						continue;
					}
					var child = cur[k];
					if(!child || 'object' !== typeof child || Array.isArray(child)){
						delete cur[k];
						stripped++;
						continue;
					}
					stack.push(child);
				}
			}
			return stripped;
		}

		var legacyFiles = null;
		var cleanParse = {};
		var cleanFlush = {};
		var legacyParseLeft = 0;
		var legacyFlushLeft = 0;

		var mig = {};
		mig.check = true;

		function maybeDone(){
			if(legacyFiles && legacyParseLeft <= 0 && legacyFlushLeft <= 0){
				mig.check = false;
			}
		}

		mig.corrupt = function(file, reason, info){
			var now = +new Date;
			var rep = loadCorruptReport();
			if(!corruptSessionCounted){
				corruptSessionCounted = true;
				rep.restarts = (rep.restarts || 0) + 1;
			}
			rep.lastSeen = now;
			rep.totalCorrupted = (rep.totalCorrupted || 0) + 1;
			var key = String(file || '?');
			var entry = rep.corrupted[key];
			if(entry || Object.keys(rep.corrupted).length < MAX_CORRUPT_ENTRIES){
				if(!entry){
					entry = rep.corrupted[key] = {
						file: key,
						encoded: ename(key),
						reason: String(reason || 'corrupt'),
						count: 0,
						firstSeen: now,
						lastSeen: now
					};
				}
				entry.count = (entry.count || 0) + 1;
				entry.lastSeen = now;
				entry.reason = String(reason || entry.reason || 'corrupt');
				if(info && 'number' === typeof info.bytes){ entry.bytes = info.bytes; }
				if(info && 'string' === typeof info.sample){ entry.sample = info.sample.slice(0, 120); }
				if(!entry.quarantined && !(info && info.noQuarantine)){
					var qPath = quarantineRawFile(key, now);
					if(qPath){ entry.quarantined = qPath; }
				}
			}
			saveCorruptReport(rep, true);
			console.STAT && console.STAT(now, rep.totalCorrupted, 'rad corrupt');
		};

		mig.repaired = function(file, reason, count){
			var now = +new Date;
			var rep = loadCorruptReport();
			if(!corruptSessionCounted){
				corruptSessionCounted = true;
				rep.restarts = (rep.restarts || 0) + 1;
			}
			rep.lastSeen = now;
			rep.totalRepaired = (rep.totalRepaired || 0) + (count || 1);
			var key = String(file || '?');
			var entry = rep.repaired[key];
			if(entry || Object.keys(rep.repaired).length < MAX_CORRUPT_ENTRIES){
				if(!entry){
					entry = rep.repaired[key] = { reason: String(reason || 'repaired'), count: 0, lastSeen: now };
				}
				entry.reason = String(reason || entry.reason || 'repaired');
				entry.count = (entry.count || 0) + (count || 1);
				entry.lastSeen = now;
			}
			saveCorruptReport(rep, false);
		};

		mig.onInit = function(dir, hasExistingFiles, done){
			done = done || function(){};
			if(!hasExistingFiles || !dir){
				mig.check = false;
				done();
				return;
			}
			// Migrate old v0.2019.x %1B directory entries safely (merged from legacy radmigtmp.js)
			var l = [];
			Radix && Radix.map(dir, function(v, fk){
				if(!v){ return }
				if(!(fk.indexOf('%1B') + 1)){ return }
				l.push([fk, v]);
			});
			if(l.length){
				(opt.log || console.log)("\n! ! ! WARNING ! ! !\nRAD v0.2020.x has detected OLD v0.2019.x data & automatically migrating. Automatic migration will be turned OFF in future versions! If you are just developing/testing, we recommend you reset your data. Please contact us if you have any concerns.\nThis message should only log once.");
				var lastF;
				for(var i = 0; i < l.length; i++){
					var fk = l[i][0], fv = l[i][1];
					try{
						dir(decodeURIComponent(fk), fv);
						dir(fk, 0);
						lastF = fk;
					}catch(e){
						mig.corrupt(fk, 'Invalid URI encoding in directory entry', { noQuarantine: true });
					}
				}
				if(lastF && r.find && r.find.bad){ r.find.bad(lastF); }
			}
			function finishInit(){
				legacyFiles = {};
				legacyParseLeft = 0;
				legacyFlushLeft = 0;
				Radix && Radix.map(dir, function(v, k){
					if(!v){ return }
					legacyFiles[k] = 1;
					if(!cleanParse[k]){ legacyParseLeft++; }
					if(!cleanFlush[k]){ legacyFlushLeft++; }
				});
				maybeDone();
				done();
			}
			if(opt.store && opt.store.list && Radix){
				var reconciled = 0, listedDone = false, encF = ename(f);
				opt.store.list(function(file){
					if(listedDone){ return }
					if(!file){
						listedDone = true;
						if(!reconciled){
							finishInit();
							return;
						}
						mig.repaired(f, 'Reconciled directory entries from store.list', reconciled);
						if(r.write){
							r.write(f, dir, function(){
								finishInit();
							}, true);
						} else {
							finishInit();
						}
						return;
					}
					if(file === f || file === encF){ return }
					if('.' === file[0] || '.tmp' === file.slice(-4)){ return }
					try{ file = decodeURIComponent(file); }catch(e){
						mig.corrupt(file, 'Invalid URI encoding in directory filename', { noQuarantine: true });
						return;
					}
					if(file === f){ return }
					var existing = dir(file);
					// Never resurrect tombstoned entries (existing === 0 && dir.unit).
					if(u === existing || !dir.unit){
						dir(file, 1);
						reconciled++;
					}
				});
				return;
			}
			finishInit();
		};

		mig.onWritten = function(file){
			if(file === f){ return }
			if(legacyFiles && legacyFiles[file]){
				if(!cleanParse[file]){
					cleanParse[file] = 1;
					legacyParseLeft--;
				}
				maybeDone();
				return;
			}
			cleanParse[file] = 1;
			cleanFlush[file] = 1;
			maybeDone();
		};

		mig.onParse = function(file, tree){
			if(!mig.check || cleanParse[file]){ return }
			var stripped = sanitizeTree(tree);
			if(stripped){
				mig.repaired(file, 'Sanitized invalid/undefined radix branches', stripped);
			}
			if(file === f){ return }
			cleanParse[file] = 1;
			if(legacyFiles && legacyFiles[file]){
				legacyParseLeft--;
				maybeDone();
			}
		};

		mig.onFlush = function(file, disk, nextFile){
			if(!mig.check || cleanFlush[file]){ return null }
			cleanFlush[file] = 1;
			if(legacyFiles && legacyFiles[file]){
				legacyFlushLeft--;
				maybeDone();
			}
			if(!disk || u === nextFile || !Radix){ return null }
			var stray = [];
			Radix.map(disk, function(v, k){
				stray.push([k, v]);
			}, {start: nextFile});
			if(!stray.length){ return null }
			var cleanDisk = Radix();
			cleanDisk.file = file;
			Radix.map(disk, function(v, k){
				if(k >= nextFile){ return true }
				cleanDisk(k, v);
			});
			mig.repaired(file, 'Evicted legacy mislocated keys >= ' + nextFile, stray.length);
			return { disk: cleanDisk, items: stray };
		};

		function getState(v){
			if(v && 'object' === typeof v && 'number' === typeof v['>'] && isFinite(v['>'])){
				return v['>'];
			}
			if('string' === typeof v && api.decode){
				var idx = v.lastIndexOf('>');
				if(idx >= 0){
					var st = api.decode(v.slice(idx + 1), null, String.fromCharCode(27));
					if('number' === typeof st && isFinite(st)){
						return st;
					}
				}
			}
			return u;
		}

		mig.salvage = function(items, DBG, onDone){
			if(!items || !items.length || !Radix){ onDone(); return }
			var queue = items.slice(0);
			var idx = 0, badGuard = 0, cascades = 0, firstErr;
			var fromCode = (opt.code && opt.code.from) || '!';
			(function nextGroup(){
				if(idx >= queue.length){ onDone(firstErr); return }
				var groupStart = idx;
				var range = r.find.range(queue[idx][0]);
				var tf = range.file, tNext = range.next;
				var group = [];
				while(idx < queue.length && (tf === fromCode || queue[idx][0] >= tf) && (u === tNext || queue[idx][0] < tNext)){
					group.push(queue[idx++]);
				}
				function applyToTarget(err, tDisk, info){
					if(err && info && info.corrupt){
						mig.corrupt(tf, err, info);
						if(tf !== fromCode && badGuard < 8){
							badGuard++;
							idx = groupStart;
							r.find.bad(tf, nextGroup);
							return;
						}
						tDisk = Radix();
						tDisk.file = tf;
						err = u;
					}
					if(err){
						if(!firstErr){ firstErr = err; }
						nextGroup();
						return;
					}
					tDisk = tDisk || Radix();
					tDisk.file = tf;
					var subStray = (mig.check && mig.onFlush && u !== tNext) ? mig.onFlush(tf, tDisk, tNext) : null;
					if(subStray){
						tDisk = subStray.disk;
						if(r.disk && r.disk[tf]){ r.disk[tf] = tDisk; }
						if(subStray.items && subStray.items.length && cascades < 256){
							cascades++;
							for(var si = 0; si < subStray.items.length; si++){
								queue.push(subStray.items[si]);
							}
						}
					}
					var changed = 0;
					for(var gi = 0; gi < group.length; gi++){
						var sk = group[gi][0], sv = group[gi][1];
						if(u === sv){ continue }
						var existing = tDisk(sk);
						if(!tDisk.unit && u !== existing){ existing = u; }
						if(u === existing){
							tDisk(sk, sv);
							changed++;
						} else {
							var svState = getState(sv), exState = getState(existing);
							if(u !== svState && (u === exState || svState > exState)){
								tDisk(sk, sv);
								changed++;
							}
						}
					}
					if(!changed && !subStray){
						nextGroup();
						return;
					}
					r.write(tf, tDisk, function(swErr){
						if(swErr && !firstErr){ firstErr = swErr; }
						nextGroup();
					}, u, DBG);
				}
				if(r.disk && r.disk[tf]){
					applyToTarget(u, r.disk[tf]);
					return;
				}
				r.parse(tf, applyToTarget, u, DBG, true);
			}());
		};

		return mig;
	}

	try{ module.exports = Radmig; }catch(e){}
	if('undefined' !== typeof window){
		window.RadiskMigrate = window.RadiskMigrate || Radmig;
		if(window.Radisk && !window.Radisk.migrate){
			window.Radisk.migrate = Radmig;
		}
	}

}());
