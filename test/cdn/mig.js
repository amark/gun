// lib/cdn/mig.js: the CDN "migrate" report must list sensitive/hidden app files (never move them),
// write atomically at 0600, honor caps and the busy guard, and be gated OFF under Gun.TESTING.
var assert = require('assert');
var fs = require('fs'), os = require('os'), path = require('path');
var Gun = require('../../gun');
Gun.TESTING = true; // match the other suites; mig.run must bail while this is on.
var mig = require('../../lib/cdn/mig');

function tmp(){ return fs.mkdtempSync(path.join(os.tmpdir(), 'migtest-')); }
function rm(d){ try{ fs.rmSync(d, { recursive: true, force: true }); }catch(e){} }
function app(extra){ // build a fake app dir with secrets, a normal file, node_modules, and a BAN'd file.
	var dir = tmp();
	fs.writeFileSync(path.join(dir, 'pass'), 'x');
	fs.writeFileSync(path.join(dir, 'server.key'), 'x');
	fs.writeFileSync(path.join(dir, '.env'), 'x');
	fs.writeFileSync(path.join(dir, 'id_rsa'), 'x');
	fs.writeFileSync(path.join(dir, 'index.html'), 'ok'); // normal, must NOT be listed
	fs.writeFileSync(path.join(dir, 'note.txt'), 'x');     // listed only via BAN (-)
	fs.mkdirSync(path.join(dir, 'sub'));
	fs.writeFileSync(path.join(dir, 'sub', 'deep.key'), 'x');
	fs.mkdirSync(path.join(dir, 'node_modules'));
	fs.writeFileSync(path.join(dir, 'node_modules', 'evil.key'), 'x'); // must be skipped
	if(extra){ for(var i = 0; i < extra; i++){ fs.writeFileSync(path.join(dir, 's' + i + '.pem'), 'x'); } }
	return dir;
}

describe('CDN migrate report (lib/cdn/mig)', function(){
	this.timeout(20000);

	it('scan lists secrets and .cdnignore/BAN hits without prefixes, skips normal files and node_modules', function(done){ // handles lib/cdn/mig.js#36
		var dir = app(), prevBan = process.env.BAN;
		process.env.BAN = 'note.txt';
		mig.scan(dir, function(list){
			process.env.BAN = prevBan;
			var j = list.join('\n');
			assert.ok(/^pass$/m.test(j), 'pass not listed: ' + j);
			assert.ok(/^server\.key$/m.test(j), 'server.key not listed');
			assert.ok(/^\.env$/m.test(j), '.env not listed');
			assert.ok(/^id_rsa$/m.test(j), 'id_rsa not listed');
			assert.ok(/^sub[\/\\]deep\.key$/m.test(j), 'nested key not found');
			assert.ok(/^note\.txt$/m.test(j), 'BAN file not listed: ' + j);
			assert.ok(!/index\.html/.test(j), 'normal file must not be listed');
			assert.ok(!/evil\.key|node_modules/.test(j), 'node_modules must be skipped');
			rm(dir); done();
		});
	});

	it('save writes .migrate atomically at mode 0600 with a dated header and sorted entries', function(done){ // handles lib/cdn/mig.js#48
		var dir = tmp();
		mig.save(dir, ['b.txt', 'a.key'], function(err){
			assert.ok(!err, 'save error: ' + err);
			var f = path.join(dir, '.migrate');
			var st = fs.statSync(f);
			assert.strictEqual(st.mode & 0o777, 0o600, 'permissions must be 0600, got ' + (st.mode & 0o777).toString(8));
			var txt = fs.readFileSync(f, 'utf8');
			assert.ok(/^# /.test(txt), 'missing header');
			assert.ok(txt.indexOf('a.key') < txt.indexOf('b.txt'), 'entries must be sorted');
			assert.ok(!fs.existsSync(path.join(dir, '.migrate.' + process.pid + '.tmp')), 'tmp must be renamed away');
			rm(dir); done();
		});
	});

	it('save caps the list at mig.max and notes the cut', function(done){ // handles lib/cdn/mig.js#47
		var dir = tmp(), prev = mig.max; mig.max = 2;
		var list = ['! a', '! b', '! c', '! d'];
		mig.save(dir, list, function(err){
			mig.max = prev;
			var txt = fs.readFileSync(path.join(dir, '.migrate'), 'utf8');
			assert.ok(/list cut at 2 paths/.test(txt), 'missing cut note: ' + txt);
			rm(dir); done();
		});
	});

	it('scan honors mig.max (stops listing past the cap)', function(done){ // handles lib/cdn/mig.js#27
		var dir = app(6), prev = mig.max; mig.max = 3;
		mig.scan(dir, function(list){
			mig.max = prev;
			assert.ok(list.length <= 3, 'scan exceeded cap: ' + list.length);
			rm(dir); done();
		});
	});

	it('mig.run is gated OFF by Gun.TESTING: no .migrate is produced', function(done){ // handles lib/cdn/mig.js#10
		var dir = app();
		assert.strictEqual(Gun.TESTING, true);
		mig.run(dir, function(){ /* should not be called with work under TESTING */ });
		setTimeout(function(){
			assert.ok(!fs.existsSync(path.join(dir, '.migrate')), 'TESTING must suppress the report');
			rm(dir); done();
		}, 60);
	});

	it('mig.run (gate overridden) waits for low load then writes the report', function(done){ // handles lib/cdn/mig.js#9
		var dir = app(), prevT = Gun.TESTING, prevWait = mig.wait, osm = require('os'), prevLoad = osm.loadavg;
		Gun.TESTING = false; mig.wait = 1; osm.loadavg = function(){ return [0, 0, 0]; }; // force "low load"
		function restore(){ Gun.TESTING = prevT; mig.wait = prevWait; osm.loadavg = prevLoad; }
		mig.run(dir, function(err){
			try{
				assert.ok(!err, 'run error: ' + err);
				var txt = fs.readFileSync(path.join(dir, '.migrate'), 'utf8');
				assert.ok(/^pass$/m.test(txt), 'run report missing secrets: ' + txt);
				assert.strictEqual(fs.statSync(path.join(dir, '.migrate')).mode & 0o777, 0o600);
				restore(); rm(dir); done();
			}catch(e){ restore(); rm(dir); done(e); }
		});
	});

	it('mig.run busy guard: a second run while one is in flight returns "busy"', function(done){ // handles lib/cdn/mig.js#11
		var dir = app(), prevT = Gun.TESTING;
		Gun.TESTING = false; mig.on[dir] = 1; // simulate an in-flight run
		mig.run(dir, function(e){
			delete mig.on[dir]; Gun.TESTING = prevT; rm(dir);
			assert.strictEqual(e, 'busy', 'expected busy, got ' + e);
			done();
		});
	});

	it('scan normalizes a trailing slash on dir without corrupting paths or misclassifying files', function(done){ // handles lib/cdn/mig.js#23
		var dir = app();
		mig.scan(dir + path.sep, function(list){
			var j = list.join('\n');
			assert.ok(/^pass$/m.test(j), 'pass not listed with trailing slash: ' + j);
			assert.ok(!/index\.html|ndex\.html/.test(j), 'normal file leaked on trailing slash: ' + j);
			rm(dir); done();
		});
	});
});
