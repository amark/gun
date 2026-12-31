;(function(){
var cl = require('cluster'), cp = require('child_process'), env = require('./env'), fs = require('fs'), os = require('os'), path = require('path'), pj = path.join, is = env.is;
var noop = function(){}, tuned = 0, busy = 0, DAY = 1000 * 60 * 60 * 24;
var sysd = ['/etc/systemd/system', '/lib/systemd/system', '/usr/lib/systemd/system'];

function service(root){
	var mesh = root.opt.mesh, cmd = Object.create(null), opt = root.opt || {};

	mesh.hear['service'] = function(msg, peer){
		if(!msg || 'string' !== typeof msg.try || !cmd[msg.try]){ return }
		try{ cmd[msg.try](msg, peer); }catch(err){ mesh.say({dam: '!', err: "service error: " + err}, peer); }
	};

	cmd.https = function(msg, peer){
		cert({email: is(msg, 'email') || '', domain: is(msg, 'domain') || '', WWW: is(opt, 'WWW') || '', peer: peer}, function(e, info){
			if(info && info.run){ return mesh.say({dam: '!', log: "|" + (e || null) + "|" + info.out + "|" + info.err}, peer) }
			mesh.say({dam: '!', err: e}, peer);
		});
	};

	cmd.update = function(msg, peer){
		var pw = is(msg, 'pass') || '', ver = is(msg, 'version') || '';
		if(!pw){ return }
		if(!env.pass(pw)){ return mesh.say({dam: '!', err: 'Unauthorized.'}, peer) }
		if(!valid.version(ver)){ return mesh.say({dam: '!', err: 'Invalid version.'}, peer) }
		if(root.stats && root.stats.stay){ root.stats.stay.updated = +new Date; }
		prune(app());
		pull(ver, function(e, out, err){
			mesh.say({dam: '!', log: e + "|" + out + "|" + err}, peer);
			if(!e && env.live){ setTimeout(function(){ process.exit(0) }, 999) }
		});
	};

	pass();
	if(false === is(opt, 'service')){ return }
	if('darwin' === process.platform && adm()){ console.log('you previously set system admin permissions on') }
	if(false !== is(opt, 'migrate')){ require('./cdn/mig').run(app()) } // lists sensitive app files into app/.migrate (admin only view).
	var t = setTimeout(function auto(){ try{ // shortly after start & daily: tune OS limits (when restart-capable) & safely renew certs.
		var t = setTimeout(auto, DAY); t && t.unref && t.unref();
		var stay = root.stats && root.stats.stay, now = +new Date;
		if(env.live && stay && (now - (stay.tuned || 0) > DAY || stay.tuned < now - os.uptime() * 1000)){
			stay.tuned = now;
			tune();
		}
		renew(stay);
	}catch(e){} }, 1000 * 9); t && t.unref && t.unref();

	;(function poll(){
		var t = setTimeout(poll, DAY); t && t.unref && t.unref();
		var stay = root.stats && root.stats.stay;
		if(!stay){ return }
		if(!stay.updated){ stay.updated = +new Date; return; }
		if(+new Date - stay.updated < DAY * 15){ return }
		if(!can(opt)){ return }
		stay.updated = +new Date;
		prune(app());
		pull('', function(e){
			if(!e){ setTimeout(function(){ process.exit(0); }, 999); }
		});
	}());
}

function pass(){ // while no ~/.pass exists, cheaply recheck about once a minute (deferred under load) if an admin added one.
	if(pass.t){ return } pass.t = setInterval(pass.tick, pass.every); pass.t.unref && pass.t.unref();
} // DO: maybe this should count as a shunt? isn't it watching files & can check immediately & then send a signal to restart everything?
pass.load = 0.8; // skip a recheck while busier than this per cpu.
pass.every = 60000;
pass.tick = function(cb){ var p = env.pass, n = pass.cpu || (pass.cpu = (os.cpus() || []).length || 1);
	if(!p.none || !p.k || (os.loadavg()[0] || 0) / n > pass.load){ return cb && cb() }
	fs.stat(p.k, function(e){ if(!e){ p.reset() } cb && cb() });
};
service.pass = pass;

function tune(done, force){ try{
	var now = +new Date, a = app();
	if(!force && tuned && (now - tuned < DAY) && tuned >= now - os.uptime() * 1000){
		return done && done();
	}
	tuned = now;
	prune(a);
	var arg = env.copy({TUNE_PID: '' + process.pid, BASE: a});
	cp.execFile('sh', [pj(gun(), 'lib', 'tune.sh'), 'tune'], {env: arg, timeout: 60000, maxBuffer: 1e6}, function(){
		done && done();
	});
}catch(e){ done && done() }}

function prune(dir, opt){
	var box = dir || app(), now = (opt && opt.now) || Date.now(), hit = 0;
	try{ var sub = pj(box, '.crash'), list = fs.readdirSync(sub), i, f;
		for(i = 0; i < list.length; i++){ f = list[i];
			if('.json' === f.slice(-5) || '.v8.log' === f.slice(-7)){ old(pj(sub, f), 30) }
		}
	}catch(e){}
	old(pj(box, '.relay.log.old'), 14);
	try{ var top = fs.readdirSync(box), j, name;
		for(j = 0; j < top.length; j++){ name = top[j];
			if(0 === name.indexOf('isolate-') && '.log' === name.slice(-4)){ old(pj(box, name), 7) }
		}
	}catch(e){}
	return hit;

	function old(file, days){ try{
			var st = fs.lstatSync(file);
			if(!st || !st.isFile() || st.isSymbolicLink()){ return false }
			var mt = +st.mtimeMs || +st.mtime || 0;
			if(mt && (now - mt) > days * DAY){
				fs.unlinkSync(file);
				hit++;
				return true;
			}
	}catch(e){} return false }
}

function renew(stay, cb){ try{
	var file = env.cert;
	var was = mtime(file);
	if(!was){ return cb && cb(false); } // no cert yet: daily must not run https.sh (no node/openssl checks on a laptop).
	var sh = pj(demo(), 'https.sh');
	if(!fs.existsSync(sh)){ return cb && cb(false); }
	var now = +new Date;
	if(stay && now - (stay.renewed || 0) < DAY){ return cb && cb(false); }
	if(stay){ stay.renewed = now; }
	cp.execFile('sh', [sh], {env: env.copy({HOME: env.HOME, NODE_BIN: process.execPath}), timeout: 600000, maxBuffer: 1e7}, function(){
		try{ if(mtime(file) === was){ return cb && cb(false) }
			console.log("TLS cert renewed, restart to use it.");
			cb && cb(true);
			if(env.live){ process.exit(0) }
		}catch(e){ cb && cb(false); }
	});
}catch(e){ cb && cb(false) }}

function setup(done, pid, port){
	var a = app(), e = entry(), f = pj(gun(), 'lib', 'tune.sh'), busy = !!(port && live(a, pid));
	if(pid && !busy){ mark(a, pid) }
	var arg = env.copy({BASE: a}, e ? {NODE_ENTRY: e} : null, pid ? {TUNE_PID: '' + pid} : null);
	cp.execFile('sh', [f, 'tune'], {env: arg, timeout: 60000, maxBuffer: 1e6}, function(){
		if(busy || sys() || unit()){ return done && done() }
		if('darwin' === process.platform){
			if(!adm(a)){ return done && done() }
			console.log('you previously set system admin permissions on');
		}
		cp.execFile('sh', [f, 'cron'], {env: arg, timeout: 60000, maxBuffer: 1e6}, function(){
			done && done();
		});
	});
}

function adm(dir, on){ try{
	var f = pj(dir || app(), '.admin');
	if(on){ fs.writeFileSync(f, '1'); return true }
	return fs.existsSync(f);
}catch(e){ return false }}

function mark(dir, pid){ try{
	var id = pid || ((cl.isWorker && process.ppid > 1) ? process.ppid : process.pid);
	fs.writeFileSync(pj(dir || app(), '.relay.pid'), '' + id);
}catch(e){}}

function unit(go){ try{
	if(process.getuid && 0 !== process.getuid()){ return false }
	if(!fs.existsSync('/run/systemd/system')){ return false }
	if(!sys()){
		var run = sysd.find(d => fs.existsSync(d));
		if(!run){ return false }
		var node = process.execPath, npm = '', a = app(), g = gun(), e = entry(), ex = demo();
		try{ npm = cp.execFileSync('which', ['npm'], {encoding: 'utf8', env: env.copy(), stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000}).trim() }catch(er){}
		if(!npm){ npm = pj(path.dirname(node), 'npm'); }
		var src = fs.readFileSync(pj(ex, 'relay.service'), 'utf8'), add = '';
		if(a !== g){ add += '\nEnvironment="BASE=' + a + '"'; }
		if(e){ add += '\nEnvironment="NODE_ENTRY=' + e + '"'; }
		if(add){ src = src.replace('[Service]', '[Service]' + add); }
		src += '\nWorkingDirectory=' + a + '\n\nExecStart=' + start(a, node, npm, e) + '\n';
		fs.writeFileSync(pj(run, 'relay.service'), src, {mode: 0o644});
		cp.execFileSync('systemctl', ['daemon-reload'], {env: env.copy(), stdio: 'ignore', timeout: 5000});
		cp.execFileSync('systemctl', ['enable', 'relay'], {env: env.copy(), stdio: 'ignore', timeout: 5000});
	}
	if(go){ cp.execFileSync('systemctl', ['restart', 'relay'], {env: env.copy(), stdio: 'ignore', timeout: 5000}) }
	return true;
}catch(e){ return false }}

function start(dir, node, npm, file){
	var box = dir || app(), g = gun(), ex = demo(), ent = file || entry(), pkg = null;
	try{ box = fs.realpathSync(path.resolve(box)); }catch(e){ box = path.resolve(box); }
	if(ent){ try{ ent = fs.realpathSync(path.resolve(ent)); }catch(e){ ent = path.resolve(ent); } }
	try{ pkg = JSON.parse(fs.readFileSync(pj(box, 'package.json'), 'utf8')); }catch(e){}
	var raw = (pkg && pkg.scripts && 'string' === typeof pkg.scripts.start) ? pkg.scripts.start : '';
	var use = !!(raw && npm && fs.existsSync(npm));
	var fit = !ent || box === g || ent === pj(ex, 'http.js');
	if(!fit && use){
		fit = (0 <= raw.indexOf(path.basename(ent)) ||
			0 <= raw.indexOf(path.relative(box, ent)) ||
			(pkg && 'string' === typeof pkg.main && pkg.main && path.resolve(box, pkg.main) === ent) ||
			(ent === pj(box, 'index.js') && /\bnode\s+\.(?:\s|$)/.test(raw)));
	}
	if(use && fit){ return node + ' ' + npm + ' start'; }
	if(ent && fs.existsSync(ent)){ return node + ' ' + ent; }
	if(use){ return node + ' ' + npm + ' start'; }
	if(box !== g){
		if(pkg && 'string' === typeof pkg.main && pkg.main){
			var hit = path.resolve(box, pkg.main);
			if(fs.existsSync(hit)){ return node + ' ' + hit; }
		}
		var i, list = ['index.js', 'server.js'], sub;
		for(i = 0; i < list.length; i++){
			sub = pj(box, list[i]);
			if(fs.existsSync(sub)){ return node + ' ' + sub; }
		}
	}
	return node + ' ' + pj(ex, 'http.js');
}

function cert(opt, cb){ try{ opt = opt || {};
	var email = is(opt, 'email') || '', dom = is(opt, 'domain') || '';
	if(!email || !dom){ return cb && cb('Domain/email missing, use `location.hostname`!') }
	if(!valid.email(email) || !valid.domain(dom)){ return cb && cb('Invalid domain or email.') }
	var file = is(opt, 'cert') || env.cert;
	if(fs.existsSync(file) || front(opt.peer)){ return cb && cb('Cert already exists.') } // local cert, or TLS already terminated upstream.
	if(busy){ return cb && cb('Cert generation already in progress.') }
	busy = 1;
	var a = app(), g = gun(), ex = demo();
	try{ fs.writeFile(pj(a, 'email'), email, {flag: 'wx', mode: 0o600}, noop) }catch(e){}
	var www = is(opt, 'WWW') || env.WWW || env.PUBLIC_DIR || (a !== g ? a : ex);
	var arg = env.copy({EMAIL: email, DOMAIN: dom, WWW: www, HOME: env.HOME, NODE_BIN: process.execPath});
	cp.execFile('sh', [pj(ex, 'https.sh')], {env: arg, timeout: 600000, maxBuffer: 1e7}, function(e, out, err){ busy = 0; try{
		if(!e && fs.existsSync(file)){
			env.HTTPS_CERT = file;
			env.HTTPS_KEY = env.key;
			cb && cb(null, {cert: file, key: env.HTTPS_KEY, out: out, err: err, run: 1});
			if('darwin' === process.platform){
				adm(a, 1);
				setup(function(){ if(env.live){ setTimeout(function(){ process.exit(0); }, 999); } });
				if(!env.live){ console.log("TLS cert ready, restart to use it."); }
				return;
			}
			if(env.live){ setTimeout(function(){ process.exit(0); }, 999); }
			else { console.log("TLS cert ready, restart to use it."); }
			return;
		}
	}catch(er){}; cb && cb(e || 'Cert generation failed.', {out: out, err: err, run: 1})});
}catch(e){ busy = 0; cb && cb('' + e); }}

function can(opt){
	if(false === is(opt, 'service') || is(opt, 'version')){ return false }
	if(!env.live){ return false }
	var g = gun(), a = app(), e = entry();
	if(a !== g || e !== pj(g, 'examples', 'http.js')){ return false }
	if(!fs.existsSync(pj(g, '.git'))){ return false }
	return clean(g);
}

function clean(dir){ try{
	var g = dir || gun(), a = app(), st, top;
	if(fs.existsSync(pj(g, '.git'))){
		st = cp.execFileSync('git', ['status', '--porcelain'], {cwd: g, encoding: 'utf8', env: env.copy(), stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000});
		return !st.trim();
	}
	if(a !== g){
		if(fs.existsSync(pj(a, '.git'))){
			top = cp.execFileSync('git', ['status', '--porcelain'], {cwd: a, encoding: 'utf8', env: env.copy(), stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000});
			return !top.trim();
		}
		return true;
	}
	return false;
}catch(e){ return false }}

function pull(ver, cb){
	var arg, g = gun(), a = app();
	if(fs.existsSync(pj(g, '.git')) || a === g){
		arg = env.copy({VERSION: ver || '', EXIT: '1'});
		return cp.execFile('sh', [pj(demo(), 'install.sh')], {cwd: g, env: arg, timeout: 600000, maxBuffer: 1e7}, cb);
	}
	var dir = path.dirname(process.execPath), bin = pj(dir, 'npm');
	if(!fs.existsSync(bin)){ bin = 'npm' }
	var cmd = ver ? ['install', '--no-audit', '--no-fund', 'gun@' + ver] : ['update', '--no-audit', '--no-fund', 'gun'];
	arg = env.copy({PATH: dir + path.delimiter + (env.PATH || '')});
	return cp.execFile(bin, cmd, {cwd: a, env: arg, timeout: 600000, maxBuffer: 1e7}, cb);
}

function up(args){
	var list = Array.isArray(args) ? args.slice() : (args ? ['' + args] : []);
	var port = (/^\d{1,5}$/.test(list[0] || '') ? list[0] : '') || (/^\d{1,5}$/.test(env.PORT || '') ? '' + env.PORT : '');
	setTimeout(function(){
		if(port || list.length){
			up.run(list, port);
			return setTimeout(function(){ process.exit(0) }, 500).unref();
		}
		setup(function(){
			if(unit(true) || sys()){
				try{ cp.execFileSync('systemctl', ['start', 'relay'], {env: env.copy(), stdio: 'ignore', timeout: 5000}) }catch(e){}
				return process.exit(0);
			}
			try{
				var a = app(), e = entry();
				var arg = env.copy({BASE: a}, e ? {NODE_ENTRY: e} : null);
				cp.spawn('sh', [pj(gun(), 'lib', 'tune.sh')], {detached: true, stdio: 'ignore', env: arg}).unref();
			}catch(e){}
			setTimeout(function(){ process.exit(0) }, 500).unref();
		});
	}, 200);
}
up.run = function(list, port){ try{
	var a = app(), e = entry(), file = (e && fs.existsSync(e)) ? e : pj(gun(), 'examples', 'http.js');
	var argv = [file].concat(list.length ? list : (port ? [port] : []));
	var arg = env.copy({BASE: a}, e ? {NODE_ENTRY: e} : null, port ? {PORT: '' + port} : null);
	var fd = 'ignore';
	try{ fd = fs.openSync(pj(a, '.relay.log'), 'a') }catch(er){ fd = 'ignore' }
	cp.spawn(process.execPath, argv, {cwd: a, detached: true, stdio: ['ignore', fd, fd], env: arg}).unref();
	if('number' === typeof fd){ try{ fs.closeSync(fd) }catch(er){} }
}catch(e){} };

service.up = up;
service.prune = prune;
service.setup = setup;
service.clean = clean;
service.start = start;
service.pull = pull;
service.tune = tune;
service.cert = cert;
service.renew = renew;
service.can = can;
service.guard = guard;
module.exports = service;
try{ require('../gun').on('opt', function(root){
	if(root.opt && root.opt.web){ guard(root.opt.web) }
	this.to.next(root);
}) }catch(e){}

function guard(web){
	if(web.gun || 'function' !== typeof web.on || 'function' !== typeof web.listen || web.listening || (web.listenerCount && web.listenerCount('error'))){ return }
	web.gun = 1;
	var kid = cl.isWorker;
	if(kid){ process.on('uncaughtException', boot) }
	web.on('error', fall);
	web.once && web.once('listening', function(){
		web.removeListener && web.removeListener('error', fall);
		if(kid){ process.removeListener && process.removeListener('uncaughtException', boot) }
	});
	return;

	function fall(err){
		if(err && 'EADDRINUSE' === err.code && kid){
			console.log('relay already on ' + (err.port || 'port'));
			return process.exit(98);
		}
		if(err && ('EACCES' === err.code || ('EADDRINUSE' === err.code && !kid)) && err.port && err.port < 1024){
			console.log('Port ' + err.port + ' unavailable (' + err.code + '), falling back to port 8765');
			return web.listen(8765);
		}
		if(web.listenerCount && web.listenerCount('error') > 1){ return }
		throw err;
	}
	function boot(err){
		if(err && 80 === err.port && 'EACCES' === err.code){ return console.log('Port 80 unavailable (EACCES), skipping redirect') }
		if(err && 'EADDRINUSE' === err.code){
			console.log('relay already on ' + (err.port || 'port'));
			return process.exit(98);
		}
		process.removeListener && process.removeListener('uncaughtException', boot);
		throw err;
	}
}

if(require.main === module){
	var lim = setTimeout(function(){ process.exit(0) }, 60000); lim && lim.unref && lim.unref();
	try{ if('up' === process.argv[2]){ up(process.argv.slice(3)) } else {
		var pid = +(process.argv[2] || 0), port = process.argv[3] || '';
		setup(function(){ clearTimeout(lim);
			if(pid > 1 && entry()){
				try{ process.kill(pid, 0); return require('./shunt')(entry(), {pid: pid, exit: 1, ms: 15000}) }catch(e){}
			}
			process.exit(0);
		}, pid, port)}
	}catch(e){}
}

function hdr(peer, name){
	var w = peer && peer.wire, h = (w && (w.headers || (w.upgradeReq && w.upgradeReq.headers))) || null;
	return (h && Object.prototype.hasOwnProperty.call(h, name) && h[name]) || '';
}
function front(peer){ // TLS already handled in front of this relay.
	var w = peer && peer.wire, sock, proto;
	if(!w){ return false }
	proto = ('' + hdr(peer, 'x-forwarded-proto')).toLowerCase();
	if(0 <= proto.indexOf('https')){ return true }
	if(/proto=https/i.test('' + hdr(peer, 'forwarded'))){ return true }
	if(/https/i.test('' + hdr(peer, 'cf-visitor'))){ return true }
	if('on' === ('' + hdr(peer, 'x-forwarded-ssl')).toLowerCase()){ return true }
	if('on' === ('' + hdr(peer, 'front-end-https')).toLowerCase()){ return true }
	sock = w._socket || w.socket || (w.upgradeReq && w.upgradeReq.socket);
	return !!(sock && sock.encrypted);
}

var valid = Object.create(null);
valid.domain = function(d){ return 'string' === typeof d && d.length <= 253 && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(d) && !/^\d+\.\d+\.\d+\.\d+$/.test(d) && !/\.(?:local|internal|localhost)$/i.test(d) };
valid.email = function(e){ return 'string' === typeof e && e.length <= 254 && /^[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9.-]{1,253}\.[a-z]{2,63}$/i.test(e) };
valid.version = function(v){ return 'string' === typeof v && (!v || (v.length <= 64 && /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,63}$/.test(v) && 0 > v.indexOf('..'))) };
function gun(){ return env.gun || path.resolve(__dirname, '..') }
function app(){ return env.app || gun() }
function demo(){ return pj(gun(), 'examples') }
function entry(){ return env.entry || '' }
function live(dir, self){ try{
	var id = +fs.readFileSync(pj(dir, '.relay.pid'), 'utf8').trim();
	if(!id || id === self || id === process.pid){ return false }
	process.kill(id, 0);
	return true;
}catch(e){ return false }}

function sys(){ try{ return sysd.some(d => fs.existsSync(pj(d, 'relay.service'))) }catch(e){ return false }}
function mtime(f){ try{ return +fs.statSync(f).mtime }catch(e){} }
}());