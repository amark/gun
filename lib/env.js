// lol so much code just to normalize folders, this is stupid.
var raw = process.env || {}, fs = require('fs'), path = require('path'), has = Object.prototype.hasOwnProperty, root = Object.prototype;
var sep = path.sep, mod = sep + 'node_modules' + sep;
function is(o, k){
	for(var i = 1, p; i < arguments.length; i++){
		if(!o || ('object' !== typeof o && 'function' !== typeof o)){ return }
		k = arguments[i];
		if(!has.call(o, k)){
			p = Object.getPrototypeOf(o);
			while(p && p !== root && !has.call(p, k)){ p = Object.getPrototypeOf(p); }
			if(!p || p === root){ return }
		}
		o = o[k];
	}
	return o;
}
function get(k){ return has.call(raw, k) ? raw[k] : undefined }
function copy(){
	var out = Object.assign(Object.create(null), raw), i;
	for(i = 0; i < arguments.length; i++){ if(arguments[i]){ Object.assign(out, arguments[i]) } }
	return out;
}

function real(p){
	p = path.resolve(p);
	try{ return fs.realpathSync(p); }catch(e){}
	var tail = [], cur = p, prev;
	while(cur && cur !== prev){
		tail.unshift(path.basename(cur));
		prev = cur; cur = path.dirname(cur);
		try{ return path.join(fs.realpathSync(cur), tail.join(sep)); }catch(e2){}
	}
	return p;
}
function into(a, b){
	return b === a || 0 === b.indexOf(a === sep ? sep : a + sep);
}
function have(file, dir){
	try{ var s = fs.statSync(file); return !!(s && (dir ? s.isDirectory() : s.isFile())); }catch(e){ return false }
}
function pack(dir, stop, home){
	var cur = dir, prev;
	while(cur && cur !== prev){
		if(stop && !into(stop, cur)){ break; }
		if(0 <= (cur + sep).indexOf(mod)){ break; }
		if(!stop && home && cur === home && dir !== home){ break; }
		if(have(path.join(cur, 'package.json'))){ return cur; }
		prev = cur; cur = path.dirname(cur);
	}
	return '';
}
function swap(val, from, to){
	if(!val || !from || !to){ return val || ''; }
	if(val === from){ return to; }
	var pre = (from === sep) ? sep : from + sep;
	if(0 === val.indexOf(pre)){ return ((to === sep) ? sep : to + sep) + val.slice(pre.length); }
	return val;
}

var gun = real(path.join(__dirname, '..')), cwd = real(process.cwd()), entry = '', app = '';
;(function ENV(){ // polyfill common ENV paths:
	if(!get('HOME')){ try{ raw.HOME = require('os').homedir() }catch(e){} }
	if(!get('HOME')){
		var m = /^(\/(?:home|Users)\/[^/]+)/.exec(process.cwd());
		raw.HOME = get('USERPROFILE') || (m && m[1]) || process.cwd();
	}
	var home = get('HOME') ? real(get('HOME')) : '';
	var at = gun.indexOf(mod), host = (at > 0) ? real(gun.slice(0, at)) : '';
	var mf = (require.main && require.main.filename) ? real(require.main.filename) : '';
	if(get('NODE_ENTRY')){
		entry = real(get('NODE_ENTRY'));
	} else if(mf && (mf === path.join(gun, 'examples', 'http.js') || (!into(gun, mf) && 0 > (path.dirname(mf) + sep).indexOf(mod)))){
		entry = mf;
	}
	if(get('BASE') && path.isAbsolute(get('BASE')) && have(get('BASE'), 1)){
		app = real(get('BASE'));
	} else if(entry){
		if(into(gun, entry)){
			app = host ? ((have(path.join(host, 'package.json')) || into(host, cwd)) ? host : cwd) : gun;
		} else {
			var dir = path.dirname(entry), stop = (host && into(host, dir)) ? host : '';
			var hit = pack(dir, stop, home);
			app = hit || (stop ? host : dir);
		}
	} else if(host){
		app = (have(path.join(host, 'package.json')) || into(host, cwd)) ? host : cwd;
	} else {
		app = gun;
	}
}());

var own = Object.assign(Object.create(null), {app: app, gun: gun, entry: entry, find: find, pass: pass, copy: copy, is: is});

;(function CERT(){
	var h = get('HOME') || '', home = h ? real(h) : '', pki = [];
	if(own.app && own.app !== home && own.app !== h){ pki.push(path.join(own.app, '.pki'), own.app) }
	if(h){ pki.push(path.join(h, '.pki'), h) }
	var dir = path.dirname(own.app || cwd), prev;
	while(dir && dir !== prev){
		if(dir !== home && dir !== h){ pki.push(path.join(dir, '.pki'), dir) }
		prev = dir; dir = path.dirname(dir);
	}
	if(!get('HTTPS_KEY')){ raw.HTTPS_KEY = find('key.pem', pki) }
	if(!get('HTTPS_CERT')){ raw.HTTPS_CERT = find('cert.pem', pki) }
}());

function find(name, dirs){
	if(!name){ return '' }
	var list = dirs || (own.app !== own.gun ? [own.app, own.gun, path.join(own.gun, 'examples')] : [own.gun, path.join(own.gun, 'examples')]), i, file;
	for(i = 0; i < list.length; i++){
		if(!list[i]){ continue }
		file = path.join(list[i], name);
		if(have(file)){ return file }
	}
	return '';
}

function pass(got, cb){
	var f = pass.look();
	if(!arguments.length){ return f }
	got = ('string' === typeof got) ? got.trim() : '';
	if(!got || pass.none){ return cb ? cb(false) : false } // no admin pass set (the usual case): fail fast, zero disk reads.
	function ok(d){
		d = ('string' === typeof d) ? d.trim() : '';
		if(!d){ return false }
		var c = require('crypto');
		return c.timingSafeEqual(c.createHash('sha256').update(got).digest(), c.createHash('sha256').update(d).digest());
	}
	if(cb){ return fs.readFile(f, 'utf8', function(e, d){ if(e){ pass.gone(e) } cb(!e && ok(d)) }) }
	try{ return ok('' + fs.readFileSync(f)) }catch(e){ pass.gone(e); return false }
}
pass.look = function(){ // only touches disk when the pass path changes, else trusts the cached state.
	var home = get('HOME') || '', k = get('PASS') || path.join(home, '.pass'), f = k, old;
	if(k === pass.k){ return pass.f }
	if(!get('PASS') && home && !have(f)){
		old = have(path.join(home, 'pass')) ? path.join(home, 'pass') : (have(path.join(home, '.pki', '.pass')) ? path.join(home, '.pki', '.pass') : '');
		if(old){ try{ if(!fs.lstatSync(old).isFile()){ throw 0 } fs.linkSync(old, f); fs.unlinkSync(old); fs.chmodSync(f, 0o600) }catch(e){ if(!have(f)){ f = old } } } // link never overwrites an existing ~/.pass, symlinks stay put.
	}
	pass.k = k; pass.f = f; pass.none = !have(f);
	return f;
};
pass.gone = function(e){ if('ENOENT' === e.code || 'ENOTDIR' === e.code){ pass.none = true } };
pass.reset = function(){ pass.k = ''; return pass.look() }; // the service poller calls this once it sees a new pass, env never polls. // DO: i don't like that a special call has to be made and look keeping cache could be bad, let's review this after cdn review finished tho.

function move(info){
	if(!info || !info.to){ return }
	var from = info.from ? real(info.from) : '', to = real(info.to);
	var ne = info.entry ? real(info.entry) : (from ? swap(own.entry, from, to) : '');
	var na = info.app ? real(info.app) : (from ? swap(own.app, from, to) : '');
	var ng = info.gun ? real(info.gun) : (from ? swap(own.gun, from, to) : '');
	if(ne){ own.entry = ne; raw.NODE_ENTRY = ne; }
	if(na){ own.app = na; raw.BASE = na; }
	if(ng){ own.gun = ng; }
	var hk = get('HTTPS_KEY'), hc = get('HTTPS_CERT');
	if(from && hk){ raw.HTTPS_KEY = swap(hk, from, to) }
	if(from && hc){ raw.HTTPS_CERT = swap(hc, from, to) }
}
if(process && process.on){
	process.on('shunt', move);
	process.on('message', function(msg){
		if(msg && msg.shunt){ process.emit('shunt', msg.shunt); }
	});
}

module.exports = ('function' === typeof Proxy) ? new Proxy(raw, {
	get: function(t, k){
		if('live' === k){ return '1' === get('NODE_RETRY') }
		if('pki' === k){ return path.join(get('HOME') || '', '.pki') }
		if('cert' === k){ return get('HTTPS_CERT') || path.join(get('HOME') || '', '.pki', 'cert.pem') }
		if('key' === k){ return get('HTTPS_KEY') || path.join(get('HOME') || '', '.pki', 'key.pem') }
		return (k in own) ? own[k] : get(k);
	},
	set: function(t, k, v){ t[k] = v; return true }
}) : Object.assign(Object.create(null), raw, own);
