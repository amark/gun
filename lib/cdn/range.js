var fs = require('fs'), noop = function(){}, is = require('../env').is;

function range(fd, size, head, ctx){
	var req = is(ctx, 'req'), res = is(ctx, 'res'), raw = is(req, 'headers', 'range') || '';
	if(!raw){ return false }
	var part = parse(raw, size);
	if(false === part){ return fail(fd, size, head, ctx) }
	if(!part){ return false }
	head['Accept-Ranges'] = 'bytes';
	head['Content-Range'] = 'bytes ' + part.from + '-' + part.to + '/' + size;
	head['Content-Length'] = part.len;
	head['Access-Control-Expose-Headers'] = 'Content-Range, Accept-Ranges, Content-Length';
	if('HEAD' === is(req, 'method')){
		fs.close(fd, noop);
		if(!res.headersSent && res.writeHead){ res.writeHead(206, head) }
		res.end();
		return true;
	}
	var rs = fs.createReadStream(null, {fd: fd, start: part.from, end: part.to, encoding: null, highWaterMark: 262144});
	res.on && res.on('close', stop); res.on && res.on('error', stop);
	if(!res.headersSent && res.writeHead){ res.writeHead(206, head) }
	rs.on('error', function(){
		free();
		if(!res.writableEnded && !res.finished){ try{ res.end() }catch(e){} }
	});
	rs.on('end', free);
	rs.on('close', free);
	rs.pipe(res);
	return true;

	function stop(){ if(!rs.destroyed){ rs.destroy() } }
	function free(){ res.removeListener && res.removeListener('close', stop); res.removeListener && res.removeListener('error', stop) }
}
range.parse = parse;
module.exports = range;

function fail(fd, size, head, ctx){
	fs.close(fd, noop);
	var res = ctx.res, req = ctx.req;
	if(!res || res.writableEnded || res.finished){ return true }
	var meta = {
		'Content-Type': 'text/plain; charset=utf-8',
		'Content-Range': 'bytes */' + size,
		'X-Content-Type-Options': 'nosniff',
		'Access-Control-Allow-Origin': '*',
		'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
		'Content-Length': 3
	};
	if(head && head['Cache-Control']){ meta['Cache-Control'] = head['Cache-Control']; }
	if(!res.headersSent && res.writeHead){ res.writeHead(416, meta) }
	res.end(('HEAD' === is(req, 'method')) ? undefined : '416');
	return true;
}

function parse(raw, size){
	if('string' !== typeof raw || 0 !== raw.slice(0, 6).toLowerCase().indexOf('bytes=')){ return null }
	var spec = raw.slice(6).trim();
	if(!spec || spec.length > 64 || 0 <= spec.indexOf(',')){ return null }
	var m = /^(\d*)-(\d*)$/.exec(spec);
	if(!m || (!m[1] && !m[2])){ return null }
	if(size <= 0){ return false }
	var from, to;
	if(!m[1]){
		var tail = +m[2];
		if(!tail || tail <= 0){ return false }
		from = Math.max(0, size - tail);
		to = size - 1;
	} else {
		from = +m[1];
		to = m[2] ? Math.min(+m[2], size - 1) : (size - 1);
	}
	if(isNaN(from) || isNaN(to) || from < 0 || from >= size || from > to){ return false }
	return {from: from, to: to, len: to - from + 1};
}
