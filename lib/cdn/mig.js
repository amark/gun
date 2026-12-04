var fs = require('fs'), path = require('path'), pj = path.join;
var mig = module.exports = Object.create(null); // never moves or deletes anything: only lists sensitive or CDN hidden app files into .migrate for the admin.

mig.hard = 'pass\n.pass\n*.pem\n*.key\n*.p12\n*.pfx\n*.jks\n*.crt\n*.der\n*.ppk\n*.kdbx\n.env\n.env.*\n.npmrc\n.netrc\nid_rsa*\nid_ecdsa*\nid_ed25519*';
mig.cap = 1000 * 60 * 60 * 6; // give up waiting for low load after 6 hours.
mig.max = 1000; // list at most this many paths (file stays small, no disk filling).
mig.wait = 9999; // first look ~10s after start.
mig.on = Object.create(null);
mig.run = function(dir, cb){ // async & unref'd, never blocks or keeps the relay alive: wait for low load, then list sensitive or CDN ignored files into dir/.migrate. never moves or deletes.
	if(require('../../gun').TESTING){ return } // DO: don't we want a test that makes sure a .migrate report is made?
	if(mig.on[dir]){ return cb && cb('busy') } mig.on[dir] = 1;
	var os = require('os'), n = (os.cpus() || []).length || 1, wait = mig.wait, end = +new Date + mig.cap;
	function done(e){ delete mig.on[dir]; cb && cb(e) }
	function check(){
		if((os.loadavg()[0] || 0) / n < 0.5){ return mig.scan(dir, function(list){ mig.save(dir, list, done) }) }
		if(+new Date > end){ return done('busy') }
		later(wait = Math.min((wait || 999) * 2, 1000 * 60 * 10));
	}
	function later(ms){ var t = setTimeout(check, ms); t.unref && t.unref() }
	later(wait);
};
mig.scan = function(dir, cb){ // bounded depth & entries, async, never follows symlinks, never descends into node_modules or banned folders.
	dir = path.resolve(dir);
	var ign = require('../ignore'), env = require('../env'), at = {base: dir, pre: (dir === path.sep) ? path.sep : dir + path.sep}, list = [], todo = [[dir, 0]], seen = 0;
	var file = env.find('.cdnignore'), rule = ign.file(file ? [file] : [], env.BAN ? [env.BAN] : null), hard = ign(mig.hard);
	(function next(){
		var job = todo.shift();
		if(!job || seen >= 20000 || list.length >= mig.max){ return cb(list) }
		fs.readdir(job[0], function(err, all){
			if(err || !(all && all.length)){ return setImmediate(next) }
			var i = 0, run = 0;
			function stat(name){
				var full = pj(job[0], name);
				run++;
				fs.lstat(full, function(err, st){
					var rel = full.slice(at.pre.length), box = !err && st.isDirectory();
					if(!err && ++seen <= 20000 && list.length < mig.max && '.migrate' !== rel && 0 !== rel.indexOf('.migrate.') && 'node_modules' !== name){
						if(hard.has(at, full) || rule.has(at, full)){ list.push(rel + (box ? '/' : '')) }
						else if(box && job[1] < 8){ todo.push([full, job[1] + 1]) }
					}
					if(!--run && (i >= all.length || seen >= 20000 || list.length >= mig.max)){ return setImmediate(next) }
					pump();
				});
			}
			function pump(){
				while(run < 16 && i < all.length && seen < 20000 && list.length < mig.max){ stat(all[i++]) }
				if(!run){ setImmediate(next) }
			}
			pump();
		});
	}());
};
mig.save = function(dir, list, cb){ // atomic: write a fresh 0600 tmp then rename over .migrate.
	var tmp = pj(dir, '.migrate.' + process.pid + '.tmp'), text = '# ' + new Date().toISOString() + ' files the CDN hides from the public in ' + dir + ' (nothing was moved; move secrets out of the app folder; the admin pass only works from ~/.pass or $PASS).\n';
	text += list.sort().join('\n').slice(0, 262144) + (list.length >= mig.max ? '\n# list cut at ' + mig.max + ' paths' : '') + '\n';
	fs.writeFile(tmp, text, {flag: 'wx', mode: 0o600}, function(err){
		if(err){ return cb && cb(err) }
		fs.rename(tmp, pj(dir, '.migrate'), function(err){ if(err){ fs.unlink(tmp, function(){}) } cb && cb(err) });
	});
};
