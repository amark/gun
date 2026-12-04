;(function(){
/*
	the shunt shuffle: if an app folder gets moved while the code is live all the paths will break, so we need to update & handle everything cleanly.
*/
var cp = require('child_process'), env = require('./env'), is = env.is, fs = require('fs'), path = require('path'), pj = path.join, cl = require('cluster');
var mod = path.sep + 'node_modules' + path.sep, units = ['/etc/systemd/system/relay.service', '/lib/systemd/system/relay.service', '/usr/lib/systemd/system/relay.service'];

function watch(dir, opt){
	var base = path.resolve(dir || env.entry || env.app || pj(__dirname, '..'));
	try{ base = fs.realpathSync(base) }catch(e){}
	var init = stat(base), fd = null;
	if(!init){ return {base: base, stop: function(){}, check: () => ''} }
	var kind = init.isFile() ? 1 : 0;
	try{ fd = fs.openSync(base, 'r') }catch(e){ fd = null }
	var at = {base: base, opt: opt, init: init, kind: kind, box: kind ? root(base) : base, fd: fd, done: false, time: null};
	at.stop = () => watch.stop(at);
	at.check = () => watch.check(at);
	var tmp = is(opt, 'ms'), ms = (undefined !== tmp) ? tmp : 15000;
	if(ms > 0){
		at.time = setInterval(() => watch.tick(at), ms);
		if(!is(opt, 'exit')){ at.time && at.time.unref && at.time.unref() }
	}
	process.once && process.once('exit', at.stop);
	return at;
}
watch.tick = function(at){
	if(at.done){ return }
	var pid = is(at.opt, 'pid');
	if(pid > 1){
		try{ process.kill(pid, 0) }catch(e){ watch.stop(at); is(at.opt, 'exit') && process.exit(0) }
		return;
	}
	fs.stat(at.base, function(err, cur){
		if(at.done){ return }
		if(!err && cur && (at.kind ? cur.isFile() : cur.isDirectory()) && same(cur, at.init)){ return }
		watch.check(at);
	});
};
watch.check = function(at){
	if(at.done){ return '' }
	var cur = stat(at.base);
	if(same(cur, at.init)){ return '' }
	var find = is(at.opt, 'find'), next = ('function' === typeof find) ? find(at.fd, at.init, at.base, at.kind) : scan(at.fd, at.init, at.base, at.kind);
	if(!next && cur && (at.kind ? cur.isFile() : cur.isDirectory())){
		at.init = cur;
		if('number' === typeof at.fd){ try{ fs.closeSync(at.fd) }catch(e){} at.fd = null }
		try{ at.fd = fs.openSync(at.base, 'r') }catch(e){ at.fd = null }
		return '';
	}
	if(!next){
		watch.stop(at);
		var miss = {from: at.base, to: '', app: at.box, next: '', entry: at.kind ? at.base : ''}, on = is(at.opt, 'on');
		emit(miss);
		if(on){ on(at.base, '', miss); return '' }
		drop(at.base, at.box);
		return '';
	}
	var into = at.kind ? root(next) : next;
	return reboot(at, next, into, {from: at.base, to: next, app: at.box, next: into, prev: at.box, entry: at.kind ? next : ''}, true);
};
function reboot(at, next, into, info, move){
	watch.stop(at);
	emit(info);
	var on = is(at.opt, 'on');
	if(on){ on(at.base, next, info); return next }
	if(move){ sys(at.base, next, at.box, into); cron(at.base, next, at.box, into); }
	if(is(at.opt, 'wait')){ return next }
	var pid = is(at.opt, 'pid') || ((cl.isWorker && process.ppid > 1) ? process.ppid : process.pid);
	var sub = [pj(into, 'lib', 'shunt.js'), pj(into, 'node_modules', 'gun', 'lib', 'shunt.js')].find(f => fs.existsSync(f)) || __filename;
	try{ cp.spawn(process.execPath, [sub, 'swap', '' + pid, into, at.kind ? next : ''], {
		cwd: into,
		detached: true,
		stdio: 'ignore',
		env: env.copy({BASE: into}, at.kind ? {NODE_ENTRY: next} : null)
	}).unref() }catch(e){}
	return next;
}
watch.stop = function(at){
	at.done = true;
	if(at.time){ clearInterval(at.time); at.time = null }
	if('number' === typeof at.fd){ try{ fs.closeSync(at.fd) }catch(e){} at.fd = null }
};

function scan(fd, init, base, kind){
	var list = [], i, hit, st;
	if('number' === typeof fd){
		try{ list.push(fs.readlinkSync('/proc/self/fd/' + fd)) }catch(e){}
		if('darwin' === process.platform){ try{
			var out = cp.execFileSync('lsof', ['-a', '-p', '' + process.pid, '-d', '' + fd, '-Fn'], {encoding: 'utf8', env: env.copy(), stdio: ['ignore', 'pipe', 'ignore'], timeout: 1500});
			var m = /\nn(.+)/.exec(out);
			if(m){ list.push(m[1].trim()) }
		}catch(e){} }
	}
	if(kind){
		try{ fs.readdirSync(path.dirname(base)).forEach(r => list.push(pj(path.dirname(base), r))) }catch(e){}
		try{ list.push(pj(process.cwd(), path.basename(base))) }catch(e){}
	} else {
		try{ list.push(process.cwd()) }catch(e){}
	}
	for(i = 0; i < list.length; i++){
		hit = (list[i] || '').trim();
		if(!hit || hit === base || ' (deleted)' === hit.slice(-10)){ continue }
		try{ hit = fs.realpathSync(hit) }catch(e){ continue }
		if(hit === base){ continue }
		st = stat(hit);
		if(same(st, init) && valid(hit, kind)){ return hit }
	}
	return '';
}

function sys(old, next, box, into){ try{
	if(process.getuid && 0 !== process.getuid()){ return false }
	var f = units.find(u => fs.existsSync(u));
	if(!f){ return false }
	var txt = fs.readFileSync(f, 'utf8'), fix = txt;
	if(old && next && 0 <= fix.indexOf(old)){ fix = fix.split(old).join(next) }
	if(box && into && box !== old && 0 <= fix.indexOf(box)){ fix = fix.split(box).join(into) }
	if(fix === txt){ return false }
	fs.writeFileSync(f, fix, {mode: 0o644});
	try{ cp.execFileSync('systemctl', ['daemon-reload'], {env: env.copy(), stdio: 'ignore', timeout: 5000}) }catch(e){}
	return true;
}catch(e){ return false }}

function cron(old, next, box, into){ try{
	if(!cut(keys(old, box || old))){ return false }
	var to = into || next, add = {BASE: to};
	if(next && next !== to){ add.NODE_ENTRY = next }
	cp.execFileSync('sh', [tune(to), 'cron'], {cwd: to, env: env.copy(add), stdio: 'ignore', timeout: 10000});
	return true;
}catch(e){ return false }}

function drop(old, box){
	var hit = cut(keys(old, box));
	try{ if(process.getuid && 0 !== process.getuid()){ return hit }
		var f = units.find(u => fs.existsSync(u));
		if(f){
			var txt = fs.readFileSync(f, 'utf8');
			if((old && 0 <= txt.indexOf(old)) || (box && 0 <= txt.indexOf(box))){
				try{ cp.execFileSync('systemctl', ['stop', 'relay'], {env: env.copy(), stdio: 'ignore', timeout: 5000}) }catch(e){}
				try{ cp.execFileSync('systemctl', ['disable', 'relay'], {env: env.copy(), stdio: 'ignore', timeout: 5000}) }catch(e){}
				hit = true;
			}
		}
	}catch(e){}
	return hit;
}

function swap(pid, dir, file){
	var at = dir || (file ? root(file) : '');
	if(!at || !valid(at, false)){ return }
	if(pid > 1 && pid !== process.pid){
		try{ process.kill(pid, 'SIGTERM') }catch(e){}
	}
	swap.poll({pid: pid, at: at, file: file, wait: 0});
}
swap.poll = function(it){
	if(it.pid > 1 && it.pid !== process.pid && it.wait < 30){
		try{ process.kill(it.pid, 0); it.wait++; return setTimeout(() => swap.poll(it), 100) }catch(e){}
	}
	swap.boot(it);
};
swap.boot = function(it){
	try{
		cp.execFileSync('systemctl', ['is-enabled', '--quiet', 'relay'], {env: env.copy(), stdio: 'ignore', timeout: 1500});
		cp.execFileSync('systemctl', ['restart', 'relay'], {env: env.copy(), stdio: 'ignore', timeout: 5000});
		return process.exit(0);
	}catch(e){}
	try{
		var job = run(it.at, it.file), add = env.copy({BASE: it.at}, it.file ? {NODE_ENTRY: it.file} : null);
		if(job){
			if(job.path){ add.PATH = job.path + path.delimiter + (env.PATH || '') }
			cp.spawn(job.bin, job.args, {cwd: it.at, detached: true, stdio: 'ignore', env: add}).unref();
		}
	}catch(e){}
	setTimeout(() => process.exit(0), 200).unref();
};

function run(dir, file){
	var pkg = null, bin = path.dirname(process.execPath), npm = pj(bin, 'npm');
	if(!fs.existsSync(npm)){ npm = '' }
	try{ pkg = JSON.parse(fs.readFileSync(pj(dir, 'package.json'), 'utf8')) }catch(e){}
	var cmd = is(pkg, 'scripts', 'start'), main = is(pkg, 'main');
	var raw = ('string' === typeof cmd) ? cmd : '';
	var use = !!(raw && npm), fit = !file;
	if(!fit && use){
		fit = (0 <= raw.indexOf(path.basename(file))
		|| 0 <= raw.indexOf(path.relative(dir, file))
		|| ('string' === typeof main && main && path.resolve(dir, main) === file)
		|| (file === pj(dir, 'index.js') && /\bnode\s+\.(?:\s|$)/.test(raw)));
	}
	if(use && fit){ return {bin: npm, args: ['start'], path: bin} }
	if(file && fs.existsSync(file)){ return {bin: process.execPath, args: [file]} }
	if(use){ return {bin: npm, args: ['start'], path: bin} }
	var hit = [pj(dir, 'examples', 'http.js'), pj(dir, 'index.js'), pj(dir, 'server.js'), pj(dir, 'node_modules', 'gun', 'examples', 'http.js')].find(f => fs.existsSync(f));
	return hit ? {bin: process.execPath, args: [hit]} : null;
}

watch.scan = scan;
watch.cron = cron;
watch.sys = sys;
watch.drop = drop;
watch.swap = swap;
watch.root = root;
module.exports = watch;

if(require.main === module){
	if('swap' === process.argv[2]){
		setTimeout(() => process.exit(0), 15000).unref();
		swap(+(process.argv[3] || 0), process.argv[4] || '', process.argv[5] || '');
	} else if('watch' === process.argv[2]){
		var w = watch(process.argv[4] || '', {pid: +(process.argv[3] || 0), exit: 1, ms: 15000});
		process.on('disconnect', function(){ w.stop(); process.exit(0) });
	}
}

function cut(list){ try{
	var opt = {encoding: 'utf8', env: env.copy(), stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000};
	var cur = cp.execFileSync('crontab', ['-l'], opt);
	if(!cur){ return false }
	var rows = cur.split(/\r?\n/).filter(Boolean);
	var keep = rows.filter(line => !list.some(k => k && 0 <= line.indexOf(k)));
	if(keep.length === rows.length){ return false }
	if(!keep.length){ cp.execFileSync('crontab', ['-r'], {env: env.copy(), stdio: 'ignore', timeout: 2000}) }
	else { cp.execFileSync('crontab', ['-'], {input: keep.join('\n') + '\n', env: env.copy(), stdio: ['pipe', 'ignore', 'ignore'], timeout: 2000}) }
	return true;
}catch(e){ return false }}

function root(file){
	if(!file){ return '' }
	var home = env.HOME;
	if(home){ try{ home = fs.realpathSync(path.resolve(home)) }catch(e){ home = path.resolve(home) } }
	var dir = path.dirname(path.resolve(file)), cur = dir, prev;
	while(cur && cur !== prev){
		if(0 <= (cur + path.sep).indexOf(mod)){ break }
		if(home && cur === home && dir !== home){ break }
		if(fs.existsSync(pj(cur, 'package.json'))){ return cur }
		prev = cur; cur = path.dirname(cur);
	}
	return dir;
}

function valid(dir, kind){
	if(!dir){ return false }
	if(kind){ var s = stat(dir); return !!(s && s.isFile()) }
	return fs.existsSync(pj(dir, 'examples', 'http.js')) || fs.existsSync(pj(dir, 'node_modules', 'gun', 'examples', 'http.js')) || fs.existsSync(pj(dir, 'package.json'));
}

function tune(dir){
	var box = dir || '';
	return [box && pj(box, 'lib', 'tune.sh'), box && pj(box, 'node_modules', 'gun', 'lib', 'tune.sh')].find(f => f && fs.existsSync(f)) || pj(__dirname, 'tune.sh');
}

function keys(old, box){
	var out = [];
	if(old){ out.push(old, "NODE_ENTRY='" + old + "'") }
	if(box){ out.push(pj(box, 'lib', 'tune.sh'), pj(box, 'node_modules', 'gun', 'lib', 'tune.sh'), pj(box, 'examples', 'tune.sh'), pj(box, 'node_modules', 'gun', 'examples', 'tune.sh'), "BASE='" + box + "'") }
	return out;
}

function emit(info){
	try{ process.emit('shunt', info) }catch(e){}
	try{ process.send && process.send({shunt: info}) }catch(e){}
}
function stat(file){ try{ var s = fs.statSync(file); return (s && (s.isDirectory() || s.isFile())) ? s : null }catch(e){ return null } }
function same(a, b){ return !!(a && b && a.dev === b.dev && a.ino === b.ino) }
}());