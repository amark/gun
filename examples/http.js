;(function(){
	if(require('cluster').isMaster){
	  return require('cluster').on('exit', require('./restart')).fork();
	}

	var GUN = require('../'); // require('gun')
	var fs = require('fs'), env = process.env, opt = {};
	opt.WWW = env.WWW || env.PUBLIC_DIR || __dirname;
	if(env.HTTPS_KEY && env.HTTPS_CERT){
		opt.key = fs.readFileSync(env.HTTPS_KEY);
		opt.cert = fs.readFileSync(env.HTTPS_CERT);
		opt.minVersion = env.TLS_MIN || 'TLSv1.2';
		var curve = env.TLS_CURVE || 'X25519MLKEM768:X25519:P-384:P-256'; // default post quantum >
		try{ require('tls').createSecureContext({ ecdhCurve: curve }); opt.ecdhCurve = curve }catch(e){}
		opt.server = require('https').createServer(opt, GUN.serve(opt.WWW));
		require('http').createServer(function(req, res){
			res.writeHead(301, {Location:'https://'+req.headers.host+req.url}).end();
		}).listen(80).on('error',function(){});
		opt.port = 443;
	} else {
		opt.server = require('http').createServer(GUN.serve(opt.WWW));
	}
	var gun = GUN({
		peers: (env.PEERS||'').split(','),
		web: opt.server.listen(opt.port = opt.port||env.PORT||process.argv[2]||80).once('error',function(){ opt.server.listen(opt.port = 8765) })
	});

	console.log('Relay peer started! Open browser to your URL/IP.\nlocalhost:'+opt.port+'/gun');
	module.exports = gun;
}());
