var send = module.exports = Object.create(null);
var fs = require('fs'), path = require('path'), sep = path.sep, noop = function(){}, is = require('../env').is;
var con = fs.constants || {}, rd = con.O_RDONLY || 0, nf = con.O_NOFOLLOW || 0;
var safe = require('./safe'), etag = require('./etag'), type = require('./mime'), auth = require('./auth');
var range; try{ range = require('./range') }catch(e){}

var pre = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
	'Access-Control-Allow-Headers': 'Authorization, X-Pass, Content-Type, Range, If-None-Match',
	'Access-Control-Max-Age': '86400',
	'Content-Length': 0
};
send.err = Object.assign(Object.create(null), {
	401: make({'WWW-Authenticate': 'Basic realm="GUN"', 'Cache-Control': 'no-store'}),
	403: make(), 404: make(), 405: make({'Allow': 'GET, HEAD'}), 500: make()
});
send.txt = Object.assign(Object.create(null), {401: '401', 403: '403', 404: '404', 405: '405', 500: '500'});
send.ctx = function(at, req, res, file, uri, rule, stat){ return new ctx(at, req, res, file, uri, rule, stat) };
send.cors = function(res){
	if(res && !res.headersSent && res.setHeader){ res.setHeader('Access-Control-Allow-Origin', '*') }
};
send.pre = function(res){
	if(!res || res.writableEnded || res.finished){ return }
	if(!res.headersSent && res.writeHead){ res.writeHead(204, pre) }
	res.end();
};
send.code = function(err){
	var c = err && err.code;
	if('ENOENT' === c || 'ENOTDIR' === c || 'EISDIR' === c){ return 404 }
	return ('EACCES' === c || 'EPERM' === c || 'ELOOP' === c) ? 403 : 500;
};
send.fail = function(res, code, add){
	if(!res || res.writableEnded || res.finished){ return }
	if(!res.headersSent && res.writeHead){
		res.writeHead(code, (!add && send.err[code]) || make(add));
	}
	res.end(send.txt[code] || ('' + code));
};
send.go = function(res, url, sudo){
	if(!res || res.writableEnded || res.finished){ return }
	var to = ('' + (url || '/')).replace(/[^\x20-\x7e]/g, '');
	if('/' !== to[0] || '/' === to[1] || '\\' === to[1]){ to = '/' }
	var head = {'Location': to, 'Access-Control-Allow-Origin': '*', 'Content-Length': 0};
	if(sudo){ head['Cache-Control'] = 'no-store' }
	if(!res.headersSent && res.writeHead){ res.writeHead(302, head) }
	res.end();
};
send.file = function(ctx){
	var at = ctx.at;
	if(ctx.file === at.base && ctx.miss){ return ctx.miss(ctx) }
	if(nf && 0 > ctx.file.slice(at.pre.length).indexOf(sep)){
		return fs.open(ctx.file, rd | nf, function(err, fd){
			if(err){
				if('ELOOP' === err.code){ return send.real(ctx) }
				if(('ENOENT' === err.code || 'ENOTDIR' === err.code) && ctx.miss){ return ctx.miss(ctx) }
				return send.fail(ctx.res, send.code(err));
			}
			fs.fstat(fd, function(err, info){
				if(err){
					fs.close(fd, noop);
					return (ctx.miss && ('ENOENT' === err.code || 'ENOTDIR' === err.code)) ? ctx.miss(ctx) : send.fail(ctx.res, send.code(err));
				}
				send.open(fd, ctx.file, info, ctx);
			});
		});
	}
	send.real(ctx);
};
send.real = function(ctx){
	var at = ctx.at;
	safe.real(at, ctx.file, ctx.rule, ctx.sudo, function(err, tru, jail){
		if(err){ return (ctx.miss && ('ENOENT' === err.code || 'ENOTDIR' === err.code)) ? ctx.miss(ctx) : send.fail(ctx.res, send.code(err)) }
		if(!tru){
			if(!ctx.sudo && jail && auth.key(ctx.req)){
				return auth.ok(ctx.req, function(ok){
					if(!ok){ return auth.fail(ctx.req, ctx.res, jail) }
					ctx.sudo = true;
					ctx.raw = true;
					send.real(ctx);
				});
			}
			return auth.fail(ctx.req, ctx.res, jail);
		}
		fs.open(tru, rd | nf, function(err, fd){
			if(err){ return (ctx.miss && ('ENOENT' === err.code || 'ENOTDIR' === err.code)) ? ctx.miss(ctx) : send.fail(ctx.res, send.code(err)) }
			fs.fstat(fd, function(err, info){
				if(err){
					fs.close(fd, noop);
					return (ctx.miss && ('ENOENT' === err.code || 'ENOTDIR' === err.code)) ? ctx.miss(ctx) : send.fail(ctx.res, send.code(err));
				}
				send.open(fd, tru, info, ctx);
			});
		});
	});
};
send.open = function(fd, tru, info, ctx){
	var res = ctx.res, req = ctx.req;
	if(info.isDirectory()){
		fs.close(fd, noop);
		return ctx.miss ? ctx.miss(ctx, true) : send.fail(res, 404);
	}
	if(!info.isFile()){
		fs.close(fd, noop);
		return send.fail(res, 404);
	}
	if(res.writableEnded || res.finished){
		fs.close(fd, noop);
		return;
	}
	var S = ctx.stat ? +new Date : 0, code = ctx.code || 200;
	var plain = ctx.raw || (ctx.sudo && ctx.at && ctx.rule && !safe.ok(ctx.at, tru, ctx.rule, false));
	var head = {
		'Content-Type': plain ? 'text/plain; charset=utf-8' : type.web(tru),
		'X-Content-Type-Options': 'nosniff',
		'Access-Control-Allow-Origin': '*',
		'Content-Length': info.size
	};
	var inm;
	if(ctx.sudo){ head['Cache-Control'] = 'no-store' }
	if(!ctx.sudo && !ctx.code){
		var tag = etag.make(info), cc = etag.rule(tru);
		head['ETag'] = tag;
		if(cc){ head['Cache-Control'] = cc }
		if('string' === typeof (inm = is(req, 'headers', 'if-none-match')) && etag.hit(inm, tag)){
			fs.close(fd, noop);
			var hit = {'ETag': tag, 'Access-Control-Allow-Origin': '*'};
			if(cc){ hit['Cache-Control'] = cc }
			if(!res.headersSent && res.writeHead){ res.writeHead(304, hit) }
			return res.end();
		}
	}
	if(range){ head['Accept-Ranges'] = 'bytes' }
	if(ctx.stat && console.STAT){ console.STAT(S, +new Date - S, 'serve file open') }
	if(!ctx.code && range && is(req, 'headers', 'range') && range(fd, info.size, head, ctx)){ return }
	if(('HEAD' === is(req, 'method')) || 0 === info.size){
		fs.close(fd, noop);
		if(!res.headersSent && res.writeHead){ res.writeHead(code, head) }
		if(ctx.stat && console.STAT){ console.STAT(S, +new Date - S, 'serve file end') }
		return res.end();
	}
	if(info.size <= 131072){ return send.read(fd, info.size, head, S, ctx) }
	send.pipe(fd, head, S, ctx);
};
send.read = function(fd, size, head, S, ctx){
	var res = ctx.res, buf = Buffer.allocUnsafe(size), off = 0;
	return more();

	function more(){
		if(res.writableEnded || res.finished){ fs.close(fd, noop); return }
		fs.read(fd, buf, off, size - off, off, function(err, got){
			if(err){ fs.close(fd, noop); return send.fail(res, send.code(err)) }
			if(!got){ return end() }
			off += got;
			if(off < size){ return more() }
			end();
		});
	}
	function end(){
		fs.close(fd, noop);
		if(res.writableEnded || res.finished){ return }
		if(off !== size){ head['Content-Length'] = off }
		if(!res.headersSent && res.writeHead){ res.writeHead(ctx.code || 200, head) }
		res.end(off === size ? buf : buf.slice(0, off));
		if(ctx.stat && console.STAT){ console.STAT(S, +new Date - S, 'serve file end') }
	}
};
send.pipe = function(fd, head, S, ctx){
	var res = ctx.res, sent = false;
	var rs = fs.createReadStream(null, {fd: fd, start: 0, end: Infinity, encoding: null, highWaterMark: 262144});
	res.on && res.on('close', close); res.on && res.on('error', close);
	if(!res.headersSent && res.writeHead){ sent = true; res.writeHead(ctx.code || 200, head) }
	rs.on('error', function(err){ free();
		if(sent || res.headersSent){ if(!res.writableEnded && !res.finished){ try{ res.end() }catch(e){} } return }
		send.fail(res, send.code(err));
	});
	rs.on('end', function(){ free(); if(ctx.stat && console.STAT){ console.STAT(S, +new Date - S, 'serve file end') } });
	rs.on('close', free);
	return rs.pipe(res);

	function close(){ if(!rs.destroyed){ rs.destroy() } }
	function free(){ res.removeListener && res.removeListener('close', close); res.removeListener && res.removeListener('error', close) }
};
send.dir = function(ctx){
	var at = ctx.at;
	if(!ctx.sudo && !ctx.seen && auth.key(ctx.req)){
		ctx.seen = 1;
		return auth.ok(ctx.req, function(ok){
			if(ok){ ctx.sudo = true }
			send.dir(ctx);
		});
	}
	if(ctx.fast){ return send.list(ctx.file, ctx) }
	safe.real(at, ctx.file, ctx.rule, ctx.sudo, function(err, tru, jail){
		if(err){ return send.fail(ctx.res, send.code(err)) }
		if(!tru){
			if(!ctx.sudo && jail && auth.key(ctx.req)){
				return auth.ok(ctx.req, function(ok){
					if(!ok){ return auth.fail(ctx.req, ctx.res, jail) }
					ctx.sudo = true;
					send.dir(ctx);
				});
			}
			return auth.fail(ctx.req, ctx.res, jail);
		}
		send.list(tru, ctx);
	});
};
var list = Object.create(null);
send.list = function(tru, ctx){
	var peek = 'HEAD' === is(ctx, 'req', 'method');
	var sub = (!ctx.sudo && ctx.rule && ctx.at) ? ctx.rule.pre(ctx.at, tru) : '';
	var head = {'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*'};
	if(ctx.sudo){ head['Cache-Control'] = 'no-store' }
	if('function' === typeof fs.opendir){ return list.open(tru, head, peek, sub, ctx) }
	list.scan(tru, head, peek, sub, ctx);
};
list.open = function(tru, head, peek, sub, ctx){
	var res = ctx.res;
	fs.opendir(tru, {bufferSize: 256}, function(err, dir){
		if(err){ return send.fail(res, send.code(err)) }
		if(res.writableEnded || res.finished){ dir.close(noop); return }
		if(!res.headersSent && res.writeHead){ res.writeHead(200, head) }
		if(peek){ dir.close(noop); return res.end() }
		var done = false, busy = false, shut = false, first = true, out = '', tick = 0;
		res.on && res.on('close', stop); res.on && res.on('error', stop);
		return next();

		function on(err, ent){
			busy = false;
			if(done){ return drop() }
			if(err){ stop(); if(!res.writableEnded && !res.finished){ try{ res.end() }catch(e){} } return }
			if(!ent){ stop(); if(!res.writableEnded && !res.finished){ res.end(out) } return }
			var item = ent.name;
			if(item && (ctx.sudo || !(ctx.rule && ctx.rule.item(item, sub)))){
				out += (first ? '' : ',') + item;
				first = false;
			}
			if(++tick < 128 && out.length < 32768){ return next() }
			tick = 0;
			if(out){
				var ok = res.write(out); out = '';
				if(!ok && res.once){ return res.once('drain', next) }
			}
			setImmediate(next);
		}
		function next(){
			if(done || res.writableEnded || res.finished){ return stop() }
			busy = true;
			dir.read(on);
		}
		function stop(){
			if(done){ return }
			done = true;
			res.removeListener && res.removeListener('close', stop); res.removeListener && res.removeListener('error', stop); res.removeListener && res.removeListener('drain', next);
			drop();
		}
		function drop(){ if(!shut && !busy){ shut = true; try{ dir.close(noop) }catch(e){} } }
	});
};
list.scan = function(tru, head, peek, sub, ctx){
	var res = ctx.res;
	fs.readdir(tru, function(err, items){
		if(err){ return send.fail(res, send.code(err)) }
		if(res.writableEnded || res.finished){ return }
		if(!res.headersSent && res.writeHead){ res.writeHead(200, head) }
		if(peek || !items.length){ return res.end() }
		var i = 0, first = true, done = false;
		res.on && res.on('close', stop); res.on && res.on('error', stop);
		return step();

		function step(){
			if(done || res.writableEnded || res.finished){ return stop() }
			var out = '', tick = 0, item;
			while(i < items.length && tick < 128 && out.length < 32768){
				item = items[i++]; tick++;
				if(!item || (!ctx.sudo && ctx.rule && ctx.rule.item(item, sub))){ continue }
				out += (first ? '' : ',') + item;
				first = false;
			}
			if(i >= items.length){ stop(); return res.end(out) }
			if(out && !res.write(out) && res.once){ return res.once('drain', step) }
			setImmediate(step);
		}
		function stop(){ done = true; res.removeListener && res.removeListener('close', stop); res.removeListener && res.removeListener('error', stop); res.removeListener && res.removeListener('drain', step) }
	});
};

function ctx(at, req, res, file, uri, rule, stat){
	this.at = at; this.req = req; this.res = res; this.file = file; this.base = file; this.uri = uri; this.rule = rule;
	this.sudo = false; this.raw = false; this.seen = 0; this.stat = !!stat; this.code = 0; this.fast = false; this.miss = null;
	this.cur = ''; this.up = ''; this.hops = 0; this.dead = false; this.wait = null; this.drop = null; this.time = 0;
}
ctx.prototype = Object.freeze(Object.create(null));

function make(add){
	return Object.assign({
		'Content-Type': 'text/plain; charset=utf-8',
		'X-Content-Type-Options': 'nosniff',
		'Access-Control-Allow-Origin': '*',
		'Content-Length': 3
	}, add || {});
}
