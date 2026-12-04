var auth = module.exports = Object.create(null);
var env = require('../env'), is = env.is, safe = require('./safe'), send = require('./send');

auth.gate = function(ctx, bad, next){ // ctx is proto immune already!
	var req = ctx.req, res = ctx.res;
	if(bad){
		var jail = safe.into(ctx.at, ctx.file);
		if(ctx.sudo || ctx.seen || !auth.key(req)){ // ctx is proto immune already!
			return auth.fail(req, res, jail);
		}
		return auth.ok(req, function(ok){
			if(!ok){ return auth.fail(req, res, jail) }
			ctx.sudo = true; ctx.raw = true; ctx.seen = 1;
			next(ctx);
		});
	}
	return auth.ok(req, function(ok){
		ctx.raw = false; ctx.seen = 1;
		if(ok){ ctx.sudo = ok; return next(ctx) }
		if(auth.ask(req)){ return send.fail(res, 401) }
		ctx.sudo = false;
		next(ctx);
	});
};
auth.ok = function(req, cb){ env.pass(auth.key(req), cb) };
auth.fail = function(req, res, jail){
	return send.fail(res, (jail && (auth.ask(req) || auth.basic(req))) ? 401 : 403);
};
auth.key = function(req){
	var a = is(req, 'headers', 'authorization'), x, b, c, i;
	if('string' === typeof a){
		if(a.length > 4096){ return '' }
		c = a.charCodeAt(6);
		if((32 === c || 9 === c) && 'bearer' === a.slice(0, 6).toLowerCase()){ return a.slice(7).trim() }
		c = a.charCodeAt(5);
		if((32 === c || 9 === c) && 'basic' === a.slice(0, 5).toLowerCase()){
			b = a.slice(6).trim();
			if(!b){ return '' }
			try{ b = Buffer.from(b, 'base64').toString('utf8'); }catch(e){ return '' }
			i = b.indexOf(':');
			return (0 <= i ? (b.slice(i + 1) || b.slice(0, i)) : b).trim();
		}
	}
	return ('string' === typeof (x = is(req, 'headers', 'x-pass')) && x.length <= 4096) ? x.trim() : '';
};
auth.basic = function(req){
	var a = is(req, 'headers', 'authorization'), c;
	if('string' !== typeof a || a.length > 4096){ return false }
	c = a.charCodeAt(5);
	return (32 === c || 9 === c) && 'basic' === a.slice(0, 5).toLowerCase();
};
auth.ask = function(req){
	var u = is(req, 'url'), q, i, n;
	if('string' !== typeof u || 0 > (q = u.indexOf('?'))){ return false }
	if(u.length - q > 4096){ return false }
	i = q;
	while(0 <= i){
		n = i + 5;
		if((u.length === n || '&' === u[n]) && 'pass' === u.slice(i + 1, n).toLowerCase()){ return true }
		i = u.indexOf('&', i + 1);
	}
	return false;
};