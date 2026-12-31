function Store(opt){
	opt = opt || {};
	opt.log = opt.log || console.log;
	var fs = opt.fs || require('fs'), path = require('path'), mix = require('./rfsmix'), env, u;
	try{ env = require('./env'); }catch(e){}
	var auto = !opt.file, last = (env && env.app) || '';
	opt.file = String(opt.file || (last ? path.join(last, 'radata') : 'radata'));
	if(auto && last && !fs.existsSync(opt.file) && fs.existsSync('radata')){ opt.file = path.resolve('radata'); auto = false } // legacy: keep old cwd radata rather than orphan it.

	var store = function Store(){};
	var stores = Store.stores || (Store.stores = Object.create(null));
	if(stores[opt.file]){
		console.log("Warning: reusing same fs store and options as 1st.");
		return stores[opt.file];
	}
	stores[opt.file] = store;
	var seq = 0, noop = function(){}, same;
	var base = path.resolve(opt.file);
	var prefix = (base === path.sep) ? path.sep : base + path.sep;
	function bind(){ // rebind radata on each env.app change; hot path skips fs.existsSync when unchanged
		if(!auto || !env || !env.app || env.app === last){ return }
		last = env.app;
		opt.file = path.join(last, 'radata');
		base = path.resolve(opt.file);
		prefix = (base === path.sep) ? path.sep : base + path.sep;
		if(!fs.existsSync(opt.file)){ try{ fs.mkdirSync(opt.file, { recursive: true }); }catch(e){ try{ fs.mkdirSync(opt.file) }catch(e2){} } }
	}
	function safe(file){
		bind();
		if(!mix.safe(file)){ return }
		var full = path.resolve(base, file);
		if(full.slice(0, prefix.length) !== prefix){ return }
		return full;
	}

	function drop(p, fn){
		if(!fs.unlink){ return fn && fn(); }
		try{ fs.unlink(p, function(){ fn && fn(); }); }catch(e){ fn && fn(); }
	}

	function write(tmp, data, cb){
		var buf = ('undefined' !== typeof Buffer && Buffer.isBuffer(data)) ? data : Buffer.from('' + data, 'utf8');
		if(false === opt.fsync || !fs.open || !fs.write || !fs.fsync || !fs.close){
			return fs.writeFile(tmp, buf, function(err){
				if(err){ return drop(tmp, function(){ cb(err); }); }
				cb();
			});
		}
		var pos = 0, dead;
		function fail(fd, err){ fs.close(fd, function(){ drop(tmp, function(){ cb(err); }); }); }
		function close(fd, err){
			if(err){ return fail(fd, err); }
			if(dead){ return } dead = 1;
			fs.close(fd, function(err){
				if(err){ return drop(tmp, function(){ cb(err); }); }
				cb();
			});
		}
		fs.open(tmp, 'w', function(err, fd){
			if(err){ return drop(tmp, function(){ cb(err); }); }
			function step(){
				if(pos >= buf.length){
					return fs.fsync(fd, function(err){ close(fd, err); });
				}
				fs.write(fd, buf, pos, buf.length - pos, null, function(err, n){
					if(err){ return fail(fd, err); }
					if(!n){ return fail(fd, new Error('Short write on ' + tmp)); }
					pos += n;
					step();
				});
			}
			step();
		});
	}

	var dir = { busy: false, wait: [] };
	function sync(cb){
		if(false === opt.fsync || !fs.open || !fs.fsync || !fs.close || ('undefined' !== typeof process && 'win32' === process.platform)){
			return cb();
		}
		dir.wait.push(cb);
		if(dir.busy){ return }
		dir.busy = true;
		var run = function(){
			var cbs = dir.wait; dir.wait = [];
			function done(){
				for(var i = 0; i < cbs.length; i++){ cbs[i](); }
				if(dir.wait.length){ run(); } else { dir.busy = false; }
			}
			fs.open(base, 'r', function(err, fd){
				if(err){ return done(); }
				fs.fsync(fd, function(){ fs.close(fd, done); });
			});
		};
		if('undefined' !== typeof setImmediate){ setImmediate(run); } else { setTimeout(run, 0); }
	}

	var gate = mix.gate(function(file, del, val, done){
		var full = safe(file);
		if(!full){ return done('Invalid file name!') }
		if(del){
			if(!fs.unlink){ return done(u, 1) }
			try{
				fs.unlink(full, function(err){
					if(err && 'ENOENT' === err.code){ err = u; }
					if(!err){ return sync(function(){ done(u, 1); }); }
					done(err);
				});
			}catch(e){ done(e); }
			return;
		}
		var tag = (++seq).toString(36) + Math.random().toString(36).slice(2, 6);
		var near = (same || (path.basename(base).length + file.length > 220));
		var tmp = near ? (full + '.' + tag + '.tmp') : path.join(path.dirname(base), path.basename(base) + '-' + file + '-' + tag + '.tmp');
		try{
			write(tmp, val, function(err){
				if(err){ return done(err); }
				move(tmp, full, tag, val, function(merr, ok){ done(merr, merr ? u : (ok || 1)); });
			});
		}catch(e){
			drop(tmp, function(){ done(e); });
		}
	});

	// TODO!!! ADD ZLIB INFLATE / DEFLATE COMPRESSION!
	store.put = function(file, data, cb){
		cb = cb || noop;
		if(!safe(file)){ return cb('Invalid file name!') }
		gate(file, false, data, cb);
	};
	store.get = function(file, cb){ var tmp; // this took 3s+?
		cb = cb || noop;
		var full = safe(file);
		if(!full){ return cb('Invalid file name!') }
		if(u !== (tmp = gate.hit(file))){ cb(u, gate.del === tmp ? u : tmp); return }
		try{ fs.readFile(full, function(err, data){
			if(err){
				var code = (err.code||'').toUpperCase();
				if('ENOENT' === code || 'EISDIR' === code){
					return cb();
				}
				opt.log("ERROR:", err);
			}
			cb(err, data);
		});
		}catch(e){ cb(e) }
	};

	if(!fs.existsSync(opt.file)){ try{ fs.mkdirSync(opt.file, { recursive: true }); }catch(e){ try{ fs.mkdirSync(opt.file) }catch(e2){} } }

	function exdev(from, to, tag, data, cb){
		same = true;
		var near = to + '.' + tag + '.tmp';
		write(near, data, function(err){
			if(err){ return drop(from, function(){ cb(err); }); }
			fs.rename(near, to, function(err){
				if(err){
					return drop(near, function(){ drop(from, function(){ cb(err); }); });
				}
				drop(from, function(){ sync(cb); });
			});
		});
	}

	function move(from, to, tag, data, cb){
		fs.rename(from, to, function(err){
			if(!err){ return sync(cb); }
			if(err.code === 'EXDEV' && from.slice(0, prefix.length) !== prefix){
				return exdev(from, to, tag, data, cb);
			}
			drop(from, function(){ cb(err); });
		});
	}

	store.list = function(cb, match, params, cbs){
		bind();
		var dir; try{ dir = fs.readdirSync(opt.file); }catch(e){ dir = []; }
		dir.forEach(function(file){
			if(!file || '.' === file[0] || '.tmp' === file.slice(-4)){ return }
			try{
				var st = (fs.lstatSync ? fs.lstatSync : fs.statSync)(path.join(base, file));
				if(!st || (st.isSymbolicLink && st.isSymbolicLink()) || st.isDirectory()){ return }
			}catch(e){ return }
			cb(file);
		});
		cb();
	};
	store.del = function(file, cb){
		cb = cb || noop;
		if(!safe(file)){ return cb('Invalid file name!') }
		gate(file, true, u, cb);
	};
	store.move = function(from, to, cb){
		cb = cb || noop;
		var src = safe(from), dst = safe(to);
		if(!src || !dst || src === dst){ return cb('Invalid file name!') }
		if(!fs.link){ return cb('Unsupported') }
		gate.lock(from, to, function(rel){
			var s = safe(from), d = safe(to);
			function done(err){
				if(!err){ gate.mv(from, to); }
				if(!err){ return sync(function(){ rel(); cb(); }); }
				rel();
				cb(err);
			}
			fs.link(s, d, function(err){
				if(!err){
					if(!fs.unlink){ return done() }
					return fs.unlink(s, function(uerr){
						if(uerr && 'ENOENT' !== uerr.code){ return done(uerr) }
						done();
					});
				}
				if(('EPERM' === err.code || 'ENOSYS' === err.code || 'EXDEV' === err.code) && fs.rename){
					try{ if(fs.existsSync(d)){ rel(); return cb('EEXIST') } }catch(e){}
					return fs.rename(s, d, done);
				}
				done(err);
			});
		});
	};
	
	return store;
}

var Gun = (typeof window !== "undefined" && window.Gun) ? window.Gun : require('../gun');
Gun.on('create', function(root){
	this.to.next(root);
	var opt = root.opt;
	if(opt.rfs === false){ return }
	opt.store = opt.store || ((!Gun.window || opt.rfs === true) && Store(opt));
});

module.exports = Store;