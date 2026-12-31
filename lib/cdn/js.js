var cry = require('crypto'), fs = require('fs'), pj = require('path').join, is = require('../env').is;
var auth = require('./auth'), etag = require('./etag'), send = require('./send');

var js = module.exports = Object.assign(Object.create(null), {wait: null, buf: null, head: null, tag: ''});
js.get = function(serve, root, repo, res, req){
	if(auth.key(req) || auth.ask(req)){
		auth.ok(req, function(ok){
			if(ok){
				var r = root(), c = send.ctx(r, req, res, pj(r.base, 'gun.js'), '/gun.js', repo.get(), false);
				c.sudo = true; c.seen = 1;
				return send.file(c);
			}
			if(auth.ask(req)){ return send.fail(res, 401) }
			if(serve.js){ js.put(res, req, serve.js); return }
			js.load(serve, root, res, req);
		});
		return true;
	}
	if(serve.js){ js.put(res, req, serve.js); return true }
	js.load(serve, root, res, req);
	return true;
};
js.load = function(serve, root, res, req){
	if(js.wait){ js.wait.push([res, req]); return; }
	js.wait = [[res, req]];
	fs.readFile(pj(root().base, 'gun.js'), function(err, data){
		var q = js.wait; js.wait = null;
		if(!err){ serve.js = data; }
		for(var i = 0; i < q.length; i++){
			if(err){ send.fail(q[i][0], 404); } else { js.put(q[i][0], q[i][1], data) }
		}
	});
};
js.put = function(res, req, buf){
	if(js.buf !== buf){
		js.buf = buf;
		js.tag = 'W/"' + buf.length.toString(16) + '-' + cry.createHash('sha1').update(buf).digest('hex').slice(0, 12) + '"';
		js.head = {
			'Content-Type': 'text/javascript; charset=utf-8',
			'X-Content-Type-Options': 'nosniff',
			'Access-Control-Allow-Origin': '*',
			'ETag': js.tag,
			'Content-Length': buf.length
		};
	}
	var inm = is(req, 'headers', 'if-none-match');
	if(inm && etag.hit(inm, js.tag)){
		if(!res.headersSent && res.writeHead){ res.writeHead(304, {'ETag': js.tag, 'Access-Control-Allow-Origin': '*'}) }
		return res.end();
	}
	if(!res.headersSent && res.writeHead){ res.writeHead(200, js.head) }
	if('HEAD' === is(req, 'method')){ res.end() } else { res.end(buf) }
};
