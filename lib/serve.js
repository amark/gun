/* historically I wanted to keep this file super simple to not maintain it
but now I want to make sure it is rock solid reliable secure &
highly performant production-ready static file CDN as possible.
But I still don't want to maintain it lol, so if you find bugs/problems
please just fix it & send a PR, or configure GUN to use a real CDN dependency.

a few main rules: it's API must comply with how lib/http.js calls it.
`module.exports = function(WWW){` WWW PUBLIC_DIR must be read-only served as the app frontend using real content types for valid web file types etc. as a static file host, it is assumed anything in it is fair game for public viewing so app owners are responsible for encrypting data if they want something private. Non-web file types should be plain text and treated as public also, however if app owner provides a `ban` list of types it will be respected. (For practical purposes & to mitigate security during migration we might implement with only serving from an allowed type list but app owners must consier it (a) already deprecated and could switch to the real behavior at any moment (b) no API for it.)
it must not conflict with WebSocket wire path, default /gun
it must serve /gun.js as cache of gun/gun.js and /gun/* repo files using the same content-type rules as WWW. it does not have to serve any file not original to the gun repo (however ideally it does serve them), tho it may (and should) use allow & ban checks to make sure security sensitive data does not leak.
Both may reply to requests that ends in / with the file names in that folder. (TBD if 'banned' filenames must be absent or not)
Outside of above, no other files or folders can be served.
it must async stream everything to prevent CPU thread blocking time. be fast.
anything else?
DEBUGGING: if our reply to data is that we don't have it, check if the request securely provided matching password token, recurse to send (needed to download v8 log etc. by admin).
*/
var fs = require('fs'), os = require('os'), path = require('path'), pj = path.join, sep = path.sep;
var env = require('./env'), is = env.is, ign = require('./ignore'), tag = {};
var send = require('./cdn/send'), auth = require('./cdn/auth'), safe = require('./cdn/safe'), type = require('./cdn/mime'), js = require('./cdn/js');

function serve(req, res, next){
	var tmp, uri = arguments[3], own = (next === tag), pass = (!own && 'function' === typeof next) ? next : null;
	if(!own){
		if('string' === typeof req){ return cdn(req, res) }
		if(!req || !res){ return false }
		if(is(req, 'headers', 'upgrade')){ return pass ? pass() : false }
		if(!req.url){
			if(!pass){
				if('OPTIONS' === req.method){ send.pre(res); return true }
				send.cors(res);
			}
			return pass ? pass() : false;
		}
		uri = safe.strip(req.url);
	}
	var opt = !own && ('OPTIONS' === req.method), read = !req.method || 'GET' === req.method || 'HEAD' === req.method;
	if((read || opt) && ('/gun.js' === uri || 'gun.js' === uri || '/gun.js' === uri.slice(-7))){
		if(opt){ send.pre(res); return true }
		return js.get(serve, root, repo, res, req);
	}
	var i = (read || opt) ? uri.indexOf('/gun/') : -1;
	if(0 <= i){
		if(opt){ send.pre(res); return true }
		var r = root(), a = base(), sub = uri.slice(i + 5), at = r, file, crash;
		if(a !== r){ // embedded app (node_modules/gun): stats.* & .crash/* live in app base, not gun pkg
			if(0 === sub.indexOf('stats.')){ at = a; }
			else if(0 === sub.indexOf('.crash') && (!sub[6] || '/' === sub[6] || '%' === sub[6] || '\\' === sub[6])){ at = a; crash = 1; }
		}
		file = safe.path(at, sub, 1);
		if(!file){ send.fail(res, 403); return true }
		if(a !== r && at === a){
			var box = pj(a.base, '.crash');
			if(crash ? (file !== box && 0 !== file.indexOf(box + sep)) : (path.dirname(file) !== a.base || 0 !== path.basename(file).indexOf('stats.'))){
				send.fail(res, 403); return true;
			}
		}
		serve.gun(send.ctx(at, req, res, file, uri, repo.get(), true));
		return true;
	}
	if(!own && !pass && opt){ send.pre(res); return true }
	if((tmp = is(req, 'socket', 'server', 'route'))){
		var seg = uri.slice(1), s = seg.indexOf('/'), d, fn;
		if(0 <= s){ seg = seg.slice(0, s); }
		if(0 <= (d = seg.indexOf('.'))){ seg = seg.slice(0, d); }
		if(seg && 'function' === typeof (fn = is(tmp, seg))){
			send.cors(res);
			try{ return fn.call(tmp, req, res, pass || serve) }
			catch(e){ console.log(req.url + ' crashed with ' + e); send.fail(res, 500); return true }
		}
	}
	if(!own && !pass){ send.cors(res); }
	return pass ? pass() : false;
}
serve.gun = function(ctx){
	var bad = !safe.ok(ctx.at, ctx.file, ctx.rule, ctx.sudo);
	if(bad || (!ctx.seen && !ctx.sudo && (auth.key(ctx.req) || auth.ask(ctx.req)))){
		return auth.gate(ctx, bad, serve.gun);
	}
	ctx.seen = 1;
	if('/' === ctx.uri.slice(-1)){ return send.dir(ctx) }
	send.file(ctx);
};
module.exports = serve;

function cdn(dir, opt){
	if(warm){ warm() }
	rule.poll();
	var site = prep(dir), fix = 'string' === typeof is(opt, 'ignore');
	var box = Object.assign(Object.create(null), {site: site, rule: rule(opt), app: env.app, gun: env.gun, ver: rule.ver});
	return function(req, res, next){
		if(!req || !res){ return false }
		if(is(req, 'headers', 'upgrade')){ return ('function' === typeof next) ? next() : false }
		var verb = req.method;
		if('OPTIONS' === verb){ send.pre(res); return true }
		var uri = req.url ? safe.strip(req.url) : '';
		if(uri && serve(req, res, tag, uri)){ return true }
		if(verb && 'GET' !== verb && 'HEAD' !== verb){ send.fail(res, 405); return true }
		var file = safe.path(site, uri, 1);
		if(!file){ send.fail(res, 403); return true }
		if(!fix && (box.app !== env.app || box.gun !== env.gun || box.ver !== rule.ver)){
			box.app = env.app; box.gun = env.gun; box.ver = rule.ver; box.rule = rule(opt);
		}
		cdn.go(send.ctx(site, req, res, file, uri, box.rule, false));
		return true;
	};
}
cdn.go = function(ctx){
	var bad = !safe.ok(ctx.at, ctx.file, ctx.rule, ctx.sudo);
	if(bad || (!ctx.seen && !ctx.sudo && (auth.key(ctx.req) || auth.ask(ctx.req)))){
		return auth.gate(ctx, bad, cdn.go);
	}
	if(ctx.base !== ctx.at.base && '/' === ctx.uri.slice(-1)){
		var idx = pj(ctx.base, 'index.html');
		if(!safe.ok(ctx.at, idx, ctx.rule, ctx.sudo)){ return cdn.dir(ctx) }
		ctx.file = idx;
		ctx.miss = cdn.dir;
		return send.file(ctx);
	}
	ctx.miss = cdn.miss;
	send.file(ctx);
};
cdn.dir = function(ctx){
	safe.real(ctx.at, ctx.base, ctx.rule, ctx.sudo, function(err, tru, jail){
		if(err){
			if('ENOENT' === err.code || 'ENOTDIR' === err.code){
				ctx.file = ctx.base; ctx.miss = null;
				return cdn.fall(ctx);
			}
			return send.fail(ctx.res, send.code(err));
		}
		if(!tru){
			if(!ctx.sudo && jail && auth.key(ctx.req)){
				return auth.ok(ctx.req, function(ok){
					if(!ok){ return auth.fail(ctx.req, ctx.res, jail) }
					ctx.file = ctx.base; ctx.sudo = true; ctx.raw = true; ctx.seen = 1;
					cdn.go(ctx);
				});
			}
			return auth.fail(ctx.req, ctx.res, jail);
		}
		fs.stat(tru, function(err, info){
			if(!err && info.isDirectory()){
				ctx.file = tru; ctx.fast = true; ctx.miss = null;
				return send.dir(ctx);
			}
			ctx.file = ctx.base; ctx.miss = null;
			cdn.fall(ctx);
		});
	});
};
cdn.miss = function(ctx, dir){
	if(!dir && type.ext(ctx.uri)){ return send.fail(ctx.res, 404) }
	if(dir && ctx.base !== ctx.at.base){
		return send.go(ctx.res, cdn.url(ctx.at, ctx.base, ctx.base, ctx.uri, is(ctx, 'req', 'url')), ctx.sudo);
	}
	if(!dir && ctx.base !== ctx.at.base){
		var html = ctx.base + '.html';
		if(safe.ok(ctx.at, html, ctx.rule, ctx.sudo)){
			ctx.file = html;
			ctx.miss = cdn.fall;
			return send.file(ctx);
		}
	}
	cdn.fall(ctx);
};
cdn.fall = function(ctx){
	var dir = (ctx.base === ctx.at.base) ? ctx.at.base : path.dirname(ctx.base);
	if(!safe.into(ctx.at, dir)){ return send.fail(ctx.res, 404) }
	ctx.cur = dir; ctx.hops = 0; ctx.dead = false; ctx.wait = null; ctx.time = ctx.time || +new Date;
	ctx.drop = () => fall.drop(ctx);
	ctx.res && ctx.res.on && (ctx.res.on('close', ctx.drop), ctx.res.on('error', ctx.drop));
	fall.step(ctx);
};
var fall = Object.create(null);
fall.max = 9999; // total walk up time budget, so deep fake paths can't hold sockets for long.
serve.fall = fall;
fall.step = function(ctx){
	var res = ctx.res, site = ctx.at, cur = ctx.cur;
	if(ctx.dead || !res || res.writableEnded || res.finished){ return fall.drop(ctx) }
	if(!safe.into(site, cur)){ fall.free(ctx); return send.fail(res, 404) }
	var miss = pj(cur, '404.html');
	if(ctx.base === site.base && cur === site.base){
		fall.free(ctx);
		var home = pj(cur, 'index.html');
		if(!safe.ok(site, home, ctx.rule, ctx.sudo)){ return fall.last(ctx) }
		ctx.file = home;
		ctx.miss = fall.last;
		return send.file(ctx);
	}
	if(!safe.ok(site, miss, ctx.rule, ctx.sudo)){ return fall.idx(ctx) }
	ctx.file = miss;
	ctx.code = 404;
	ctx.miss = fall.idx;
	send.file(ctx);
};
fall.last = function(ctx){
	var miss = pj(ctx.cur, '404.html');
	if(!safe.ok(ctx.at, miss, ctx.rule, ctx.sudo)){ return send.fail(ctx.res, 404) }
	ctx.file = miss;
	ctx.code = 404;
	ctx.miss = null;
	send.file(ctx);
};
fall.idx = function(ctx){
	if(ctx.dead){ return }
	var site = ctx.at, home = pj(ctx.cur, 'index.html');
	if(!safe.ok(site, home, ctx.rule, ctx.sudo)){ return fall.next(ctx) }
	safe.real(site, home, ctx.rule, ctx.sudo, function(err, tru){
		if(ctx.dead){ return }
		if(err || !tru){ return fall.next(ctx) }
		fs.stat(tru, function(err, info){
			if(ctx.dead){ return }
			if(err || !(info && info.isFile())){ return fall.next(ctx) }
			fall.free(ctx);
			send.go(ctx.res, cdn.url(site, ctx.cur, ctx.base, ctx.uri, is(ctx, 'req', 'url')), ctx.sudo);
		});
	});
};
fall.next = function(ctx){
	var res = ctx.res, site = ctx.at, cur = ctx.cur, up = path.dirname(cur);
	if(ctx.dead || !res || res.writableEnded || res.finished){ return fall.drop(ctx) }
	if(cur === site.base || !up || up === cur || !safe.into(site, up) || +new Date - ctx.time > fall.max){ fall.free(ctx); return send.fail(res, 404) }
	ctx.cur = up;
	ctx.hops++;
	if(1 === ctx.hops){ return fall.step(ctx) }
	if(2 === ctx.hops){ return setImmediate(() => !ctx.dead && fall.step(ctx)) }
	// STEP IT BACK NOW!!!!!! (ok, this is just a silly song joke)
	var lag = Math.min(500, (ctx.hops - 2) * (ctx.hops - 2));
	ctx.wait = setTimeout(function(){ ctx.wait = null; if(!ctx.dead){ fall.step(ctx) } }, lag);
};
fall.drop = function(ctx){ ctx.dead = true; fall.free(ctx); };
fall.free = function(ctx){
	if(ctx.wait){ clearTimeout(ctx.wait); ctx.wait = null; }
	if(ctx.res && ctx.res.removeListener && ctx.drop){
		ctx.res.removeListener('close', ctx.drop); ctx.res.removeListener('error', ctx.drop);
	}
};
cdn.url = function(site, dir, file, uri, raw){
	var enc = s => s.split('/').map(encodeURIComponent).join('/');
	var rel = (dir === site.base) ? '' : dir.slice(site.pre.length);
	if('/' !== sep && rel){ rel = rel.split(sep).join('/'); }
	var top = rel ? '/' + enc(rel) + '/' : '/';
	var tail = (file === dir) ? '' : file.slice((dir === site.base ? site.pre : dir + sep).length);
	if('/' !== sep && tail){ tail = tail.split(sep).join('/'); }
	if(tail && '/' === uri.slice(-1)){ tail += '/'; }
	var q = '', i;
	if('string' === typeof raw && 0 <= (i = raw.indexOf('?'))){
		q = raw.slice(i);
		if(0 <= (i = q.indexOf('#'))){ q = q.slice(0, i); }
		q = q.replace(/[\r\n]/g, '');
	}
	return top + q + (tail ? '#' + enc(tail) : '');
};

var top = {raw: '', box: null}, home = {raw: '', box: null};
function root(){
	var g = env.gun || pj(__dirname, '..');
	if(top.raw !== g || !top.box){
		if(top.box){ serve.js = null; if(js){ js.buf = null; } }
		top.raw = g; top.box = prep(g);
	}
	return top.box;
}
function base(){
	var g = root(), a = env.app || g.base;
	if(a === g.base){ return g }
	if(home.raw !== a || !home.box){ home.raw = a; home.box = prep(a); }
	return home.box;
}
function prep(dir){
	var at = path.resolve(dir); try{ at = fs.realpathSync(at) }catch(e){}
	return {base: at, pre: (at === sep) ? sep : at + sep};
}
function warm(){
	if(!env.live){ if(!warm.t){ warm.t = setTimeout(() => { warm.t = 0; warm && warm(); }, 9999); warm.t && warm.t.unref && warm.t.unref(); } return }
	warm = false;
	try{ var svc = require('./service'); svc && svc.tune && svc.tune() }catch(e){}
}
function rule(opt){
	var obj = !!(opt && 'object' === typeof opt && !Array.isArray(opt)), oi = obj ? is(opt, 'ignore') : undefined, ob = obj ? is(opt, 'ban') : undefined;
	var file = ('string' === typeof oi) ? oi : env.find('.cdnignore');
	var extra = [], sb = is(serve, 'ban');
	if('string' === typeof env.BAN && env.BAN){ extra.push(env.BAN) }
	if(sb){ extra.push(sb) }
	if(ob){ extra.push(ob) }
	else if(opt && (!obj || (undefined === ob && undefined === oi))){ extra.push(opt) }
	return ign.file(file ? [file] : [], extra.length ? extra : null);
}
rule.ver = 0; rule.was = null; rule.t = 0; rule.cpu = 0;
rule.poll = function(){
	if(rule.t){ return }
	rule.tick();
	rule.t = setInterval(rule.tick, rule.tick.every);
	rule.t.unref && rule.t.unref();
};
rule.tick = function(cb){
	var n = rule.cpu || (rule.cpu = (os.cpus() || []).length || 1);
	if((os.loadavg()[0] || 0) / n > rule.tick.load){ return cb && cb() }
	var f = env.find('.cdnignore');
	if(!f){
		if(rule.was){ rule.was = null; rule.ver++; }
		return cb && cb();
	}
	fs.stat(f, function(err, s){
		var cur = (!err && s) ? f + '|' + (+s.mtimeMs || +s.mtime || 0) + '|' + (+s.size || 0) + '|' + s.ino : '';
		if(null !== rule.was && cur !== rule.was){ rule.ver++; }
		rule.was = cur;
		cb && cb();
	});
};
rule.tick.load = 0.8;
rule.tick.every = 60000;
serve.tick = rule.tick;
var repo = Object.assign(Object.create(null), {rule: null, env: undefined, ban: undefined, app: undefined, gun: undefined, ver: -1});
repo.get = function(){
	rule.poll();
	var sb = is(serve, 'ban');
	if(!repo.rule || repo.env !== env.BAN || repo.ban !== sb || repo.app !== env.app || repo.gun !== env.gun || repo.ver !== rule.ver){
		repo.env = env.BAN; repo.ban = sb; repo.app = env.app; repo.gun = env.gun; repo.ver = rule.ver;
		repo.rule = rule();
	}
	return repo.rule;
};