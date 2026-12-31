;(function(){
var GUN, env = require('./env'), is = env.is, ign = require('./ignore');
try{ GUN = require('../gun') }catch(e){}
var URL_ = ('function' === typeof URL) ? URL : (function(){ try{ return require('url').URL }catch(e){} }());

var META = [
	'169.254.*', '192.0.0.*', '192.0.2.*', '198.18.*', '198.19.*', '198.51.100.*', '203.0.113.*',
	'metadata.google.internal', 'metadata.goog',
	'fe8*', 'fe9*', 'fea*', 'feb*', 'fec*', 'fed*', 'fee*', 'fef*',
	'0100:0000:0000:0000:*', '2001:0db8:*', '0064:ff9b:0001:*'
].join('\n');

var PUB = (function(){
	var list = [
		'0.*', '10.*', '127.*', '192.168.*',
		'localhost', '*.localhost', '*.local', '*.internal', '*.home.arpa',
		'fc*', 'fd*', 'ff*',
		'0000:0000:0000:0000:0000:0000:0000:0000',
		'0000:0000:0000:0000:0000:0000:0000:0001'
	], i;
	for(i = 16; i <= 31; i++){ list.push('172.' + i + '.*') }
	for(i = 64; i <= 127; i++){ list.push('100.' + i + '.*') }
	for(i = 224; i <= 255; i++){ list.push(i + '.*') }
	return list.join('\n');
}());

function parseUrl(url){
	if('string' !== typeof url || url.length > 2048 || /[\s\0]/.test(url) || !URL_){ return null }
	try{
		var u = new URL_(url);
		if('http:' !== u.protocol && 'https:' !== u.protocol && 'ws:' !== u.protocol && 'wss:' !== u.protocol){ return null }
		if(u.username || u.password){ return null }
		return u;
	}catch(e){ return null }
}
function ipv4Bytes(s){
	if(!/^\d+\.\d+\.\d+\.\d+$/.test(s)){ return null }
	var p = s.split('.'), i = 0, out = [], v;
	for(; i < 4; i++){
		v = +p[i];
		if(v < 0 || v > 255 || '' + v !== p[i]){ return null }
		out.push(v);
	}
	return out;
}
function ipv6Words(s){
	var h = s.indexOf('::'), left, right, parts, miss, w = [], i, tail, v4, lc;
	if(0 <= h && 0 <= s.indexOf('::', h + 2)){ return null }
	lc = s.lastIndexOf(':');
	if(0 <= lc && 0 <= s.indexOf('.', lc)){
		tail = s.slice(lc + 1);
		v4 = ipv4Bytes(tail);
		if(!v4){ return null }
		s = s.slice(0, lc + 1) + (((v4[0] << 8) | v4[1]).toString(16)) + ':' + (((v4[2] << 8) | v4[3]).toString(16));
		h = s.indexOf('::');
	}
	if(0 <= h){
		left = s.slice(0, h) ? s.slice(0, h).split(':') : [];
		right = s.slice(h + 2) ? s.slice(h + 2).split(':') : [];
		miss = 8 - left.length - right.length;
		if(miss < 1){ return null }
		for(i = 0; i < left.length; i++){ if(!/^[0-9a-f]{1,4}$/i.test(left[i])){ return null } w.push(parseInt(left[i], 16)) }
		for(i = 0; i < miss; i++){ w.push(0) }
		for(i = 0; i < right.length; i++){ if(!/^[0-9a-f]{1,4}$/i.test(right[i])){ return null } w.push(parseInt(right[i], 16)) }
	} else {
		parts = s.split(':');
		if(parts.length !== 8){ return null }
		for(i = 0; i < 8; i++){ if(!/^[0-9a-f]{1,4}$/i.test(parts[i])){ return null } w.push(parseInt(parts[i], 16)) }
	}
	return (w.length === 8) ? w : null;
}
function hex4(n){ return ('000' + (n & 0xffff).toString(16)).slice(-4) }
function dot4(hi, lo){ return ((hi >> 8) & 255) + '.' + (hi & 255) + '.' + ((lo >> 8) & 255) + '.' + (lo & 255) }
function unmap(w){
	var z = (w[0] | w[1] | w[2] | w[3] | w[4]) === 0, z6 = z && w[5] === 0;
	if(z && w[5] === 0xffff){ return dot4(w[6], w[7]) }
	if(z6 && !(w[6] === 0 && (w[7] === 0 || w[7] === 1))){ return dot4(w[6], w[7]) }
	if((w[0] | w[1] | w[2] | w[3]) === 0 && w[4] === 0xffff && w[5] === 0){ return dot4(w[6], w[7]) }
	if(w[0] === 0x0064 && w[1] === 0xff9b && (w[2] | w[3] | w[4] | w[5]) === 0){ return dot4(w[6], w[7]) }
	if(w[0] === 0x2002){ return dot4(w[1], w[2]) }
	return hex4(w[0]) + ':' + hex4(w[1]) + ':' + hex4(w[2]) + ':' + hex4(w[3]) + ':' + hex4(w[4]) + ':' + hex4(w[5]) + ':' + hex4(w[6]) + ':' + hex4(w[7]);
}
function normIp(ip){
	if('string' !== typeof ip || !ip || ip.length > 128){ return null }
	var s = ip.trim(), z;
	if('[' === s[0] && ']' === s[s.length - 1]){ s = s.slice(1, -1) }
	if(0 <= (z = s.indexOf('%'))){ s = s.slice(0, z) }
	var v4 = ipv4Bytes(s);
	if(v4){ return v4.join('.') }
	if(0 <= s.indexOf(':')){
		var w = ipv6Words(s);
		return w ? unmap(w) : null;
	}
	return null;
}
function normHost(url){
	var u = parseUrl(url);
	if(!u){ return null }
	var h = (u.hostname || '').toLowerCase();
	if('[' === h[0] && ']' === h[h.length - 1]){ h = h.slice(1, -1) }
	while('.' === h[h.length - 1]){ h = h.slice(0, -1) }
	if(!h){ return null }
	if(0 <= h.indexOf(':') || /^(?:0x[0-9a-f]+|\d+)(?:\.(?:0x[0-9a-f]+|\d+))*$/i.test(h)){
		h = normIp(h);
		return h ? {host: h, bare: false} : null;
	}
	return {host: h, bare: 0 > h.indexOf('.')};
}

function compile(spec){
	var raw = ('string' === typeof spec) ? spec : (Array.isArray(spec) ? spec.join('\n') : '');
	var lines = raw ? raw.split('\n') : [], out = [META], bareNeg = [], pub = false, i, line;
	for(i = 0; i < lines.length; i++){
		line = lines[i].trim();
		if(!line || '#' === line[0]){ continue }
		if('public' === line.toLowerCase()){
			out.push(PUB);
			pub = true;
			continue;
		}
		out.push(line);
		if(pub && '!' === line[0]){ bareNeg.push(line) }
	}
	var rule = ign(out.join('\n')), bareRule = pub ? ign('*\n' + bareNeg.join('\n')) : null;
	function allow(url){
		var info = normHost(url);
		if(!info){ return false }
		if(rule.item(info.host)){ return false }
		if(bareRule && info.bare && bareRule.item(info.host)){ return false }
		return true;
	}
	allow.ip = function(ip){
		var h = normIp(ip);
		return !!(h && !rule.item(h));
	};
	return allow;
}

var DEF = compile();
function check(url, spec){
	if(false === spec){ return !!normHost(url) }
	return (('string' === typeof spec || Array.isArray(spec)) ? compile(spec) : DEF)(url);
}
function checkIp(ip, spec){
	if(false === spec){ return !!normIp(ip) }
	return (('string' === typeof spec || Array.isArray(spec)) ? compile(spec) : DEF).ip(ip);
}

var fence = Object.assign(Object.create(null), {check: check, ip: checkIp, rule: compile});
try{ module.exports = fence }catch(e){}

if(!GUN){ return }
GUN.on('opt', function(root){
	this.to.next(root);
	var opt = root.opt || {}, f = is(opt, 'fence');
	if(false === f){ return }
	if('0' === env.GUN_FENCE){ return }
	var allow;
	if('function' === typeof f){
		opt.fence = f;
		allow = function(u){ return !f({url: u}) };
	} else {
		allow = ('string' === typeof f || Array.isArray(f)) ? compile(f) : DEF;
		opt.fence = function(peer){
			return !peer || ('string' !== typeof peer.url) || !allow(peer.url);
		};
		opt.fence.ip = allow.ip;
	}
	var mesh = opt.mesh;
	if(!mesh){ return }
	mesh.safe = function(u){ return allow(u) };
	var origMob = mesh.hear && mesh.hear['mob'];
	if(origMob && !origMob._ssrfWrapped){
		var wrapped = function(msg, peer){
			if(!msg || !Object.plain(msg.peers)){ return }
			var peers = Object.keys(msg.peers).filter(function(u){ return allow(u) });
			var one = peers[(Math.random() * peers.length) >> 0];
			if(!one){ return }
			mesh.bye(peer);
			mesh.hi(one);
		};
		wrapped._ssrfWrapped = true;
		mesh.hear['mob'] = wrapped;
	}
});
}());