;(function(){
// Keep isMaster dependencies minimal (`cluster`, `child_process`, `path` only) so master never blocks or crashes. Ideally the code is just `cluster.fork() && report()` but we have to A) handle CTRL+C quits intention & handle collisions where we should exit B) kicking off the crash reporting sub processes.
var cl = require('cluster'), cp = require('child_process'), path = require('path'), has = Object.prototype.hasOwnProperty;
var root = path.join(__dirname, '..'), mod = path.sep + 'node_modules' + path.sep;
var entry = '', ok = false, dead = false, raw = false, fin = null;
var extra = process.argv.slice(2);
var ep = (process.env && has.call(process.env, 'PORT')) ? process.env.PORT : '';
var port = /^\d+$/.test(extra[0] || '') ? extra[0] : (/^\d+$/.test(ep || '') ? '' + ep : '');

try{ entry = (cl.settings && cl.settings.exec) || (require.main && require.main.filename) || '';
if(entry){ entry = path.resolve(entry); }
ok = !!(entry && (entry === path.join(root, 'examples', 'http.js') || 0 > entry.indexOf(mod)));
}catch(e){}

if(cl.isMaster && ok){
	process.env.NODE_RETRY = '1';
	process.env.NODE_ENTRY = entry;
	cl.once('fork', function(){
		hook();
		go(path.join(root, 'lib', 'service.js'), ['' + process.pid].concat(port ? [port] : [])); // service handles the real system restarting logic, beyond what we can do in node alone.
	});
}

function exit(w, c, s){try{
	if(dead){
		if(fin && !Object.keys(cl.workers || {}).length){ fin() }
		return;
	}
	if(98 === c){ // worker exited with 98 (EADDRINUSE from lib/service.js): port already taken by another relay, so stop cleanly.
		dead = true;
		drop();
		return process.exit(0);
	}
	cl.fork(); // by default, keep alive by always reforking!
	if(w && !c && !s){ return }
	var pid = (w && w.process && w.process.pid) || ('number' === typeof w ? w : 0);
	go(path.join(root, 'lib', 'exit.js'), ['crash', '' + pid, '' + (c || ''), '' + (s || '')]);
}catch(e){console.log(e)}}
exit.tty = tty;
module.exports = exit;

function hook(){try{
	process.on('exit', drop);
	process.on('SIGTERM', function(){ stop(false) });
	process.on('SIGHUP', function(){ stop(false) });
	var key = tty({stop: function(){ stop(true) }, keep: keep});
	if(process.stdin && process.stdin.isTTY && process.stdout && process.stdout.isTTY && 'function' === typeof process.stdin.setRawMode && fg()){try{
		process.stdin.setRawMode(true);
		raw = true;
		process.stdin.resume();
		process.stdin.on('data', key);
	}catch(e){ drop() }}
	process.on('SIGINT', function(){ if(raw){ return }
		if(process.stdin && process.stdin.isTTY){ key('\x03') } else { stop(false) }
	});
}catch(e){console.log(e)}}

function tty(opt){
	var arm = false, wait = null, say = (opt && opt.say) || console.log, ms = (opt && opt.ms) || 10000;
	return function key(buf){
		var s = '' + (buf || '');
		if('\x03' === s || '\x04' === s || '\x1c' === s){
			if(arm){ arm = false; clearTimeout(wait); opt.stop(); return 'stop' }
			arm = true;
			clearTimeout(wait);
			wait = setTimeout(function(){ arm = false }, ms);
			wait && wait.unref && wait.unref();
			say("\nCTRL+C again to stop GUN relay & exit.\nOr press 'q' to quit shell & keep relay alive.");
			return 'arm';
		}
		if(!arm){ return '' }
		arm = false;
		clearTimeout(wait);
		if('q' === s || 'Q' === s){ opt.keep(); return 'keep' }
		say('resuming');
		return 'drop';
	};
}

function stop(live){ halt(function(){
	if(live){ go(path.join(root, 'lib', 'exit.js'), ['pause']) }
	process.exit(0);
})}

function keep(){try{
	console.log('stop it later: npx gun stop' + (port ? ' ' + port : ''));
	halt(function(){
		var args = ['up'].concat(extra.length ? extra : (port ? [port] : []));
		var env = Object.assign(Object.create(null), process.env, port ? {PORT: port} : null);
		go(path.join(root, 'lib', 'service.js'), args, env);
		process.exit(0);
	});
}catch(e){console.log(e)}}

function halt(cb){
	dead = true;
	drop();
	var ids = Object.keys(cl.workers || {}), i, t;
	if(!ids.length){ return cb && cb() }
	t = setTimeout(fin = function(){
		fin = null;
		clearTimeout(t);
		cb && cb();
	}, 1500);
	t && t.unref && t.unref();
	for(i = 0; i < ids.length; i++){
		try{ cl.workers[ids[i]].kill('SIGTERM') }catch(e){}
	}
}

function drop(){
	if(!raw){ return }
	raw = false;
	try{ process.stdin.setRawMode(false) }catch(e){}
	try{ process.stdin.pause() }catch(e){}
}

function go(file, args, env){try{
	cp.spawn(process.execPath, [file].concat(args || []), {
		detached: true,
		stdio: 'ignore',
		env: Object.assign(Object.create(null), env || process.env)
	}).unref();
}catch(e){console.log(e)}}

function fg(){try{
	if('win32' === process.platform){ return true }
	var st = cp.execFileSync('ps', ['-o', 'stat=', '-p', '' + process.pid], {encoding: 'utf8', env: Object.assign(Object.create(null), process.env), stdio: ['ignore', 'pipe', 'ignore'], timeout: 1000}).trim();
	return !st || 0 <= st.indexOf('+');
}catch(e){ return true }}
}());
