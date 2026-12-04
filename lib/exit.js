#!/usr/bin/env node
;(function(){
var cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), pj = path.join;
var env = require('./env'), is = env.is;
var keys = '123456789abcdefghijklmnopqrstuvwxyz';
var units = ['/etc/systemd/system/relay.service', '/lib/systemd/system/relay.service', '/usr/lib/systemd/system/relay.service'];

function boot(args, opt){
	var g = gun(), a = app(), list = [pj(g, 'examples', 'http.js')].concat(args || []);
	var p = (args && /^\d+$/.test(args[0] || '')) ? args[0] : '';
	var envp = env.copy((a !== g) ? {BASE: a} : null, p ? {PORT: p} : null);
	var cfg = {cwd: a, stdio: 'inherit', env: envp};
	var fn = is(opt, 'run');
	if(fn){ return fn(process.execPath, list, cfg) }
	var kid = cp.spawn(process.execPath, list, cfg);
	process.on('SIGINT', noop);
	process.on('SIGTERM', function(){ try{ kid.kill('SIGTERM') }catch(e){} });
	process.on('SIGHUP', function(){ try{ kid.kill('SIGHUP') }catch(e){} });
	kid.on('exit', (code, sig) => process.exit('number' === typeof code ? code : (sig ? 1 : 0)));
	return kid;
}

function run(dir, pid, code, sig){
	var now = new Date(), id = stamp(now), box = pj(dir, '.crash');
	var log = find(dir, pid), dump = '', src, dst, rep;
	try{ fs.mkdirSync(box, {recursive: true, mode: 0o700}) }catch(e){ try{ fs.mkdirSync(box, 0o700) }catch(e2){} }
	if(log){
		src = pj(dir, log);
		dst = pj(box, id + '.v8.log');
		try{ fs.renameSync(src, dst); dump = '/gun/.crash/' + id + '.v8.log' }
		catch(e){ try{ if(fs.copyFileSync){ fs.copyFileSync(src, dst) } else { fs.writeFileSync(dst, fs.readFileSync(src)) } fs.unlinkSync(src); dump = '/gun/.crash/' + id + '.v8.log' }catch(e2){} }
	}
	rep = {
		id: id,
		at: now.toISOString(),
		pid: pid || 0,
		code: code || '',
		sig: sig || '',
		host: os.hostname(),
		node: process.version,
		os: process.platform + '/' + process.arch,
		up: os.uptime(),
		load: os.loadavg(),
		mem: {total: os.totalmem(), free: os.freemem()},
		stats: stat(dir),
		report: '/gun/.crash/' + id + '.json',
		dump: dump
	};
	try{ fs.writeFileSync(pj(box, id + '.json'), JSON.stringify(rep, null, 2), {mode: 0o600}) }catch(e){}
	trim(box);
	mail(dir, box, rep);
	return rep;
}

function check(w, code, sig){ try{
	if(w && !code && !sig){ return }
	var pid = is(w, 'process', 'pid') || ('number' === typeof w ? w : 0);
	cp.spawn(process.execPath, [__filename, 'crash', '' + pid, '' + (code || ''), '' + (sig || '')], {
		detached: true,
		stdio: 'ignore',
		env: env.copy()
	}).unref();
}catch(e){} }

function stop(arg, dir, opt){
	var box = dir || app(), full = pj(dir ? box : gun(), 'examples', 'http.js'), n = 0, kids, i, p;
	var done = is(opt, 'done'), force = is(opt, 'force');
	if('all' === arg){
		kids = list();
		for(i = 0; i < kids.length; i++){ if(kill(kids[i].pid)){ n++ } }
		try{ fs.unlinkSync(pj(box, '.relay.pid')) }catch(e){}
		pause('all', force, function(){ done && done(n) }, opt);
		return n;
	}
	if(arg && /^\d+$/.test(arg)){
		var num = +arg, hit;
		kids = list();
		hit = kids.find(r => r.pid === num) || kids.find(r => r.port === num);
		n = kill(hit ? hit.pid : num) ? 1 : 0;
		if(n){ try{
			p = +fs.readFileSync(pj(box, '.relay.pid'), 'utf8').trim();
			if(p && p === (hit ? hit.pid : num)){ fs.unlinkSync(pj(box, '.relay.pid')) }
		}catch(e){} }
		done && done(n);
		return n;
	}
	kids = list();
	if(kids.length > 1){
		pick(kids, Object.assign({}, opt, {all: function(cnt){
			try{ fs.unlinkSync(pj(box, '.relay.pid')) }catch(e){}
			pause('all', force, function(){ done && done(cnt) }, opt);
		}}));
		return 0;
	}
	if(1 === kids.length && kill(kids[0].pid)){ n++ }
	try{
		p = +fs.readFileSync(pj(box, '.relay.pid'), 'utf8').trim();
		if(p && (!kids.length || p !== kids[0].pid) && kill(p)){ n++ }
	}catch(e){}
	try{ fs.unlinkSync(pj(box, '.relay.pid')) }catch(e){}
	if(!n){
		for(i = 0; i < kids.length; i++){
			if(0 <= kids[i].cmd.indexOf(full) || cwd(kids[i].pid) === path.resolve(box)){
				if(kill(kids[i].pid)){ n++ }
			}
		}
	}
	pause(box, force, function(){ done && done(n) }, opt);
	return n;
}

function pause(dir, force, cb, opt){
	var a = app(), box = ('all' === dir) ? a : (dir || a), cert = live(box), say = is(opt, 'say') || console.log;
	var tmp = is(opt, 'tty'), tty = (undefined !== tmp) ? tmp : !!(process.stdin && process.stdin.isTTY);
	if(!cert || force){ return apply() }
	say('WARNING: HTTPS cert (' + cert + ') detected — this relay is likely connected to a live production server!\nDisabling systemd/cron will stop automatic restarts on reboot or crash.');
	var tmp = is(opt, 'ask'), get = ('function' === typeof tmp) ? tmp : (cb && tty ? ask : null);
	if(!get){
		say('Refusing to disable systemd/cron automatically because HTTPS certs exist.');
		cb && cb(false);
		return false;
	}
	get('Disable systemd/cron keep-alive anyway? [y/N]: ', function(ans){
		var y = ('' + ans).toLowerCase();
		if('y' === y || 'yes' === y){ return apply() }
		say('Kept systemd/cron keep-alive active.');
		cb && cb(false);
	});
	return false;

	function apply(){
		var hit = cron.drop(('all' === dir) ? ['lib/tune.sh', 'examples/tune.sh'] : ((box === a) ? a : [pj(box, 'lib', 'tune.sh'), pj(box, 'examples', 'tune.sh')]));
		var sy = sys('all' === dir ? '' : box);
		if(sy.act && ('all' === dir || sy.same)){
			try{ cp.execFileSync('systemctl', ['stop', 'relay'], {env: env.copy(), stdio: 'ignore', timeout: 3000}); hit = true }catch(e){}
		}
		cb && cb(true);
		return hit;
	}
}

function pick(items, opt){
	var say = is(opt, 'say') || console.log, hit = is(opt, 'kill') || kill, done = is(opt, 'done'), all = is(opt, 'all'), cask = is(opt, 'ask');
	var lines = ['which? press:'], i, k, r, extra;
	for(i = 0; i < items.length && i < keys.length; i++){
		k = keys[i]; r = items[i];
		extra = (r.up ? 'up ' + r.up : '') + (r.kid ? (r.up ? ', ' : '') + 'worker ' + r.kid : '');
		lines.push(k + ' = ' + r.pid + (r.port ? ' :' + r.port : '') + (r.dir ? ' ' + r.dir : '') + (extra ? ' (' + extra + ')' : ''));
	}
	lines.push('0 = all');
	say(lines.join('\n'));
	(cask || ask)('Choice: ', function(ans){
		var raw = ('' + (ans || '')).trim().toLowerCase();
		if('0' === raw || 'all' === raw){
			var n = 0;
			for(i = 0; i < items.length; i++){ if(hit(items[i].pid)){ n++ } }
			if(all){ return all(n) }
			say(n + ' GUN relay(s) stopped.');
			done && done(items);
			return;
		}
		var idx = keys.indexOf(raw);
		if(0 > idx || idx >= items.length){
			say('Cancelled.');
			done && done(null);
			return;
		}
		var ch = items[idx], ok = hit(ch.pid);
		say((ok ? 'Stopped ' : 'Could not stop ') + ch.pid + '. Keep-alive (systemd/cron) left active for other relays.');
		done && done(ch);
	});
}

function show(){
	var kids = list(), cr = cron.list(), sy = sys(app()), i, r, extra;
	if(!kids.length && !cr.length && !sy.act){ return console.log('No GUN relays running.') }
	if(kids.length){
		console.log('Running GUN relays:');
		for(i = 0; i < kids.length; i++){
			r = kids[i];
			extra = (r.up ? 'up ' + r.up : '') + (r.kid ? (r.up ? ', ' : '') + 'worker ' + r.kid : '');
			console.log('  ' + r.pid + (r.port ? '  :' + r.port : '') + (r.dir ? '  ' + r.dir : '') + (extra ? '  (' + extra + ')' : ''));
		}
	}
	if(cr.length){
		console.log('Cron keep-alive:');
		cr.forEach(c => console.log('  ' + c));
	}
	if(sy.act){ console.log('Systemd relay.service: active (' + sy.file + ')') }
	console.log('Start: npx gun [port] | List: npx gun ls | Stop: npx gun stop [pid|port|all]');
}

function list(){
	var rows = [], by = Object.create(null), out = [], need = [], raw = '', i, lines, line, m, pm, pid, r;
	var psOpt = {encoding: 'utf8', env: env.copy(), stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000, maxBuffer: 1e7};
	try{ raw = cp.execFileSync('ps', ['-ww', '-eo', 'pid=,ppid=,etime=,args='], psOpt) }
	catch(e){ try{ raw = cp.execFileSync('ps', ['-eo', 'pid=,ppid=,etime=,args='], psOpt) }
	catch(e2){ try{ raw = cp.execFileSync('ps', ['w'], psOpt) }catch(e3){ raw = '' } } }
	lines = raw.split(/\r?\n/);
	for(i = 0; i < lines.length; i++){
		line = lines[i].trim();
		if(!line || (0 > line.indexOf('examples/http.js') && 0 > line.indexOf('examples\\http.js'))){ continue }
		m = /^(\d+)\s+(\d+)\s+(\S+)\s+(.+)$/.exec(line);
		if(m){
			pid = +m[1];
			if(!pid || pid === process.pid){ continue }
			if(!/^(?:\S*[/\\])?(?:node|nodejs|bun|deno)(?:\.exe)?\s+(?!-e\b|--eval\b)/i.test(m[4])){ continue }
			r = {pid: pid, ppid: +m[2], up: m[3], cmd: m[4], kid: 0, port: 0, dir: ''};
		} else if((m = /^(\d+)\s+(.+)$/.exec(line))){
			pid = +m[1];
			if(!pid || pid === process.pid){ continue }
			if(!/(?:^|\s)(?:\S*[/\\])?(?:node|nodejs|bun|deno)(?:\.exe)?\s+(?!-e\b|--eval\b)/i.test(m[2])){ continue }
			r = {pid: pid, ppid: 0, up: '', cmd: m[2], kid: 0, port: 0, dir: ''};
		} else { continue }
		rows.push(r);
		by[pid] = r;
	}
	for(i = 0; i < rows.length; i++){
		r = rows[i];
		if(r.ppid && by[r.ppid]){ by[r.ppid].kid = r.pid; continue }
		m = /([^\s'"]+)[/\\]examples[/\\]http\.js/.exec(r.cmd);
		r.dir = (m && m[1]) || cwd(r.pid) || '';
		pm = /examples[/\\]http\.js\s+(\d+)\b/.exec(r.cmd);
		if(pm && +pm[1]){ r.port = +pm[1] } else { need.push(r) }
		out.push(r);
	}
	if(need.length){ ports(need) }
	return out;
}

var cron = Object.create(null);
cron.list = function(){ try{
	var raw = cp.execFileSync('crontab', ['-l'], {encoding: 'utf8', env: env.copy(), stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000});
	return raw.split(/\r?\n/).filter(l => 0 <= l.indexOf('lib/tune.sh') || 0 <= l.indexOf('examples/tune.sh'));
}catch(e){ return [] }};
cron.drop = function(match){ try{
	var a = app(), g = gun(), opt = {encoding: 'utf8', env: env.copy(), stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000};
	var list = Array.isArray(match) ? match : ((!match || match === a) ? [pj(g, 'lib', 'tune.sh'), pj(g, 'examples', 'tune.sh'), "BASE='" + a + "'"] : [match]);
	var cur = cp.execFileSync('crontab', ['-l'], opt);
	if(!cur){ return false }
	var rows = cur.split(/\r?\n/).filter(Boolean);
	var keep = rows.filter(line => !list.some(k => k && 0 <= line.indexOf(k)));
	if(keep.length === rows.length){ return false }
	if(!keep.length){ cp.execFileSync('crontab', ['-r'], {env: env.copy(), stdio: 'ignore', timeout: 2000}) }
	else { cp.execFileSync('crontab', ['-'], {input: keep.join('\n') + '\n', env: env.copy(), stdio: ['pipe', 'ignore', 'ignore'], timeout: 2000}) }
	return true;
}catch(e){ return false }};

function sys(dir){
	var info = {act: false, dir: '', file: '', same: false}, txt, m;
	var f = units.find(u => { try{ return fs.existsSync(u) }catch(e){ return false } });
	if(f){ try{
		info.file = f;
		txt = fs.readFileSync(f, 'utf8');
		m = /^\s*WorkingDirectory\s*=\s*(.+)$/m.exec(txt);
		if(m){ info.dir = m[1].trim() }
	}catch(e){} }
	try{ cp.execFileSync('systemctl', ['is-active', '--quiet', 'relay'], {env: env.copy(), stdio: 'ignore', timeout: 1500}); info.act = true }catch(e){}
	if(dir){ info.same = !info.dir || path.resolve(info.dir) === path.resolve(dir) }
	return info;
}

var exit = {run: run, check: check, list: list, stop: stop, drop: cron.drop, live: live, pick: pick, pause: pause, keys: keys, boot: boot};
module.exports = exit;

if(require.main === module){
	var cmd = process.argv[2] || '';
	if(!cmd || 'start' === cmd || /^\d+$/.test(cmd)){
		boot('start' === cmd ? process.argv.slice(3) : process.argv.slice(2));
	} else if('crash' === cmd){
		setTimeout(() => process.exit(0), 30000).unref();
		try{ run(app(), +(process.argv[3] || 0), process.argv[4] || '', process.argv[5] || '') }catch(e){}
	} else if('stop' === cmd){
		stop(process.argv[3] || '', app(), {done: n => ('number' === typeof n) && console.log(n + ' GUN relay(s) stopped.')});
	} else if('pause' === cmd){
		pause(app(), false);
	} else if('drop' === cmd || 'uncron' === cmd){
		cron.drop();
	} else {
		show();
	}
}

function find(dir, pid){ try{
	var list = fs.readdirSync(dir), i, f, hit = '', best = '', top = -1, mt, st;
	for(i = 0; i < list.length; i++){
		f = list[i];
		if(0 !== f.indexOf('isolate-') || '.log' !== f.slice(-4)){ continue }
		if(pid && 0 <= f.indexOf('-' + pid + '-v8')){ hit = f }
		try{ st = fs.statSync(pj(dir, f)); mt = +st.mtimeMs || +st.mtime || 0 }catch(e){ mt = 0 }
		if(mt >= top){ top = mt; best = f }
	}
	return hit || best;
}catch(e){ return '' }}

function stat(dir){
	var file = pj(dir, 'stats.radata'), info, raw, data, out, i, k;
	try{
		info = fs.statSync(file);
		if(!info.isFile() || info.size > 262144){ return null }
		raw = fs.readFileSync(file, 'utf8');
		data = JSON.parse(raw);
	}catch(e){ return null }
	if(!data || 'object' !== typeof data){ return null }
	out = Object.create(null);
	var cols = ['up', 'memory', 'cpu', 'peers', 'node', 'dam', 'rad'];
	for(i = 0; i < cols.length; i++){
		k = cols[i];
		if(undefined !== is(data, k)){ out[k] = data[k] }
	}
	return out;
}

function trim(box){ try{
	var list = fs.readdirSync(box), files = list.filter(f => /^\d{4}-\d{2}-\d{2}-/.test(f) && '.json' === f.slice(-5)).sort(), old;
	while(files.length > 20){
		old = files.shift();
		try{ fs.unlinkSync(pj(box, old)) }catch(e){}
		try{ fs.unlinkSync(pj(box, old.slice(0, -5) + '.v8.log')) }catch(e){}
	}
}catch(e){} }

function addr(dir){
	var a = ('string' === typeof env.EMAIL) ? env.EMAIL.trim() : '';
	if(!a){ try{
		var f = pj(dir, 'email'), st = fs.lstatSync(f);
		if(st && !st.isSymbolicLink() && st.isFile() && st.size <= 512){
			a = fs.readFileSync(f, 'utf8').trim();
		}
	}catch(e){ a = '' } }
	return valid.email(a) ? a : '';
}

function mail(dir, box, rep){
	var to = addr(dir), mark = pj(box, '.last'), now = Date.now(), last = 0, prev;
	if(!to){ return false }
	try{ last = +fs.readFileSync(mark, 'utf8').trim() || 0 }catch(e){}
	if(last && (now - last) < 300000){ return false }
	try{ fs.writeFileSync(mark, '' + now, {mode: 0o600}) }catch(e){}
	prev = env.EMAIL;
	process.env.EMAIL = to;
	try{ require('./email').send({
		from: to,
		to: to,
		subject: 'GUN crashed (restarted): ' + rep.id,
		text: 'Relay crashed and restarted.\nReport: ' + rep.report + (rep.dump ? '\nDump: ' + rep.dump : '') + '\nHost: ' + rep.host + ' | exit=' + rep.code + ' | sig=' + rep.sig
	}, noop) }catch(e){}
	if(undefined === prev){ delete process.env.EMAIL } else { process.env.EMAIL = prev }
	return true;
}

function live(dir){
	return [env.HTTPS_CERT, env.pki && pj(env.pki, 'cert.pem'), env.HOME && pj(env.HOME, 'cert.pem'), dir && pj(dir, '.pki', 'cert.pem'), dir && pj(dir, 'cert.pem')].find(f => {
		try{ return f && fs.existsSync(f) }catch(e){ return false }
	}) || '';
}

function cwd(pid){
	try{ return fs.readlinkSync('/proc/' + pid + '/cwd') }catch(e){}
	try{
		var out = cp.execFileSync('lsof', ['-a', '-p', '' + pid, '-d', 'cwd', '-Fn'], {encoding: 'utf8', env: env.copy(), stdio: ['ignore', 'pipe', 'ignore'], timeout: 1000});
		var m = /\nn(.+)/.exec(out);
		if(m){ return m[1].trim() }
	}catch(e){}
	return '';
}

function ports(list){ try{
	var pids = [], map = Object.create(null), i, r, out, lines, line, cur = null, m, p;
	for(i = 0; i < list.length; i++){
		r = list[i];
		if(r.pid){ pids.push(r.pid); map[r.pid] = r }
		if(r.kid){ pids.push(r.kid); map[r.kid] = r }
	}
	if(!pids.length){ return }
	out = cp.execFileSync('lsof', ['-nP', '-a', '-p', pids.join(','), '-iTCP', '-sTCP:LISTEN', '-Fpn'], {encoding: 'utf8', env: env.copy(), stdio: ['ignore', 'pipe', 'ignore'], timeout: 1500});
	lines = out.split(/\r?\n/);
	for(i = 0; i < lines.length; i++){
		line = lines[i];
		if('p' === line[0]){ cur = map[+line.slice(1)] || null }
		else if(cur && 'n' === line[0] && (m = /:(\d+)$/.exec(line))){
			p = +m[1];
			if(p && (!cur.port || (80 === cur.port && 443 === p))){ cur.port = p }
		}
	}
}catch(e){} }

function ask(msg, cb){
	if(!(process.stdin && process.stdin.isTTY)){ return cb('') }
	if(msg){ process.stdout.write(msg) }
	var was = process.stdin.isRaw;
	try{ process.stdin.setRawMode && process.stdin.setRawMode(true) }catch(e){}
	process.stdin.resume();
	process.stdin.once('data', function(buf){
		try{ process.stdin.setRawMode && process.stdin.setRawMode(!!was) }catch(e){}
		process.stdin.pause();
		var s = ('' + (buf || '')).trim();
		console.log('');
		cb(s);
	});
}

function kill(pid){
	if(!pid || pid === process.pid){ return false }
	try{ process.kill(pid, 'SIGTERM'); return true }catch(e){ return false }
}

function stamp(d){
	return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) +
		'-' + pad(d.getUTCHours()) + '-' + pad(d.getUTCMinutes()) + '-' + pad(d.getUTCSeconds()) + '-' + pad(d.getUTCMilliseconds(), 3);
}
function pad(n, w){ var s = '' + n; while(s.length < (w || 2)){ s = '0' + s } return s }
var valid = {email: function(e){ return 'string' === typeof e && e.length <= 254 && /^[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9.-]{1,253}\.[a-z]{2,63}$/i.test(e) }}
function gun(){ return env.gun || pj(__dirname, '..') }
function app(){ return env.app || gun() }
function noop(){}
}());