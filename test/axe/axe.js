var root;
var Gun;
(function(){
	var env;
	if(typeof global !== 'undefined'){ env = global }
	if(typeof window !== 'undefined'){ env = window }
	root = env.window ? env.window : global;
	if(root.Gun){
		Gun = root.Gun;
	} else {
		Gun = require('../../gun');
	}
	if(typeof require === 'function'){
		require('../../lib/axe');
		require('../../lib/fence');
	}
	try{ if(!global.expect){ global.expect = require('../expect'); } }catch(e){}
}());

describe('AXE', function(){
	it('P7g: AXE peer pid lookup (axe.up[peer.pid]) must not collide with Object.prototype', function(){
		var hasOwn = Object.prototype.hasOwnProperty;
		var g = Gun({
			radisk: false,
			localStorage: false,
			multicast: false,
			ws: false,
			axe: true,
			RTCPeerConnection: false,
			peers: [],
			WebSocket: function(){}
		});
		if(!g._.axe){ return }
		var peer = {
			id: 'p_axe_p7g',
			wire: { send: function(){}, close: function(){ peer.closed = true; } }
		};
		g._.opt.mesh.hi(peer);
		var pollutedWire;
		try {
			g._.opt.mesh.hear('{"#":"sec-p7g-' + (+new Date) + '","dam":"?","pid":"toString"}', peer);
			pollutedWire = hasOwn.call(Object.prototype.toString, 'wire');
		} finally {
			delete Object.prototype.toString.wire;
			delete Object.prototype.toString.url;
		}
		expect(peer.closed).to.not.be.ok();
		expect(pollutedWire).to.be(false);
	});

	it('lib/service rejects shell/flag injection, prototype handlers, and unauthenticated updates while invoking execFile safely', function(){
		if(typeof require !== 'function' || Gun.window){ return }
		var cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), hasOwn = Object.prototype.hasOwnProperty;
		var serviceInit = require('../../lib/service');
		var tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-svc-test-'));
		var gunHome = path.join(tmpHome, '.pki');
		fs.mkdirSync(gunHome, { recursive: true });
		fs.writeFileSync(path.join(tmpHome, 'pass'), 's3cr3t-p@ss\n');

		var origExec = cp.exec, origExecFile = cp.execFile, origExists = fs.existsSync, origWriteFile = fs.writeFile, origHomedir = os.homedir;
		var hadHome = hasOwn.call(process.env, 'HOME'), origEnvHome = process.env.HOME;
		var hadNodeEnv = hasOwn.call(process.env, 'NODE_ENV'), origEnvNodeEnv = process.env.NODE_ENV;
		var hadCert = hasOwn.call(process.env, 'HTTPS_CERT'), origEnvCert = process.env.HTTPS_CERT;
		var hadKey = hasOwn.call(process.env, 'HTTPS_KEY'), origEnvKey = process.env.HTTPS_KEY;
		var hadPass = hasOwn.call(process.env, 'PASS'), origEnvPass = process.env.PASS;
		var hadRetry = hasOwn.call(process.env, 'NODE_RETRY'), origEnvRetry = process.env.NODE_RETRY;
		var execCalls = [], execFileCalls = [], writeFileCalls = [], sent = [];

		try {
			process.env.HOME = tmpHome;
			delete process.env.NODE_ENV;
			delete process.env.HTTPS_CERT;
			delete process.env.HTTPS_KEY;
			delete process.env.PASS;
			delete process.env.NODE_RETRY;

			cp.exec = function(){ execCalls.push([].slice.call(arguments)); };
			cp.execFile = function(bin, args, opts, cb){
				execFileCalls.push({ bin: bin, args: args, opts: opts });
				if('function' === typeof cb){ cb(new Error('dry-run'), 'out', 'err'); }
			};
			var allowSystemd = false;
			fs.existsSync = function(p){
				if('/lib/systemd/system/relay.service' === p){ return allowSystemd; }
				return origExists.apply(fs, arguments);
			};
			fs.writeFile = function(p, d, cb){
				writeFileCalls.push({ p: p, d: d });
				if('function' === typeof cb){ cb(); }
			};
			os.homedir = function(){ return tmpHome; };

			var p = { id: 'req-peer' };
			sent = [];
			var fakeRoot = {
				stats: { stay: {} },
				opt: {
					mesh: {
						hear: {},
						say: function(msg, peer){ sent.push({ msg: msg, peer: peer }); }
					}
				}
			};
			serviceInit(fakeRoot);
			var hear = fakeRoot.opt.mesh.hear.service;

			// Reject inherited / prototype cmd names
			expect(function(){ hear({ try: 'toString' }, p); }).to.not.throwException();
			expect(function(){ hear({ try: 'constructor' }, p); }).to.not.throwException();

			// Reject invalid domains and emails (injection, flags, loopback/internal)
			['--pre-hook=id', '$(id).com', '127.0.0.1', 'localhost', 'foo.local', 'bar.internal', 'a\nb.com'].forEach(function(badDomain){
				hear({ try: 'https', email: 'user@example.com', domain: badDomain }, p);
			});
			['-m@x.com', 'a@b.com;id', 'bad\n@example.com', 'not-an-email'].forEach(function(badEmail){
				hear({ try: 'https', email: badEmail, domain: 'relay.example.com' }, p);
			});
			expect(execCalls.length).to.be(0);
			expect(execFileCalls.length).to.be(0);
			expect(sent.every(function(s){ return s.peer === p && s.msg.dam === '!'; })).to.be(true);

			// Update rejects missing/wrong password and injected/flag versions
			sent = [];
			hear({ try: 'update', version: 'master' }, p);
			hear({ try: 'update', pass: 'wrong', version: 'master' }, p);
			expect(sent.length).to.be(1);
			expect(sent[0].msg.err).to.be('Unauthorized.');
			['--orphan', '-x', '$(id)', '../x', 'v1;id'].forEach(function(badVer){
				hear({ try: 'update', pass: 's3cr3t-p@ss', version: badVer }, p);
			});
			expect(execCalls.length).to.be(0);
			expect(execFileCalls.length).to.be(0);

			// Valid https (no pass needed) & update invoke execFile('sh', ...) cleanly matching http.js env shape
			sent = [];
			hear({ try: 'https', email: 'user@example.com', domain: 'relay.example.com' }, p);
			hear({ try: 'update', pass: 's3cr3t-p@ss', version: 'v0.2020.1241' }, p);
			hear({ try: 'update', pass: 's3cr3t-p@ss' }, p);
			expect(fs.existsSync(path.join(tmpHome, '.pass'))).to.be(true);
			expect(execCalls.length).to.be(0);
			expect(execFileCalls.length).to.be(3);
			expect(execFileCalls[0].bin).to.be('sh');
			expect(path.basename(execFileCalls[0].args[0])).to.be('https.sh');
			expect(execFileCalls[0].opts.env.EMAIL).to.be('user@example.com');
			expect(execFileCalls[0].opts.env.DOMAIN).to.be('relay.example.com');
			expect(execFileCalls[0].opts.env.HOME).to.be(tmpHome);
			expect(writeFileCalls[0].p).to.be(path.resolve(__dirname, '../../email'));
			expect(writeFileCalls[0].d).to.be('user@example.com');
			expect(execFileCalls[1].bin).to.be('sh');
			expect(path.basename(execFileCalls[1].args[0])).to.be('install.sh');
			expect(execFileCalls[1].opts.cwd).to.be(path.resolve(__dirname, '../..'));
			expect(execFileCalls[1].opts.env.VERSION).to.be('v0.2020.1241');
			expect(execFileCalls[1].opts.env.EXIT).to.be('1');
			expect(execFileCalls[2].opts.cwd).to.be(path.resolve(__dirname, '../..'));
			expect(execFileCalls[2].opts.env.VERSION).to.be('');
			expect(execFileCalls[2].opts.env.EXIT).to.be('1');
			expect(sent.every(function(s){ return s.peer === p; })).to.be(true);

			// Reject untrusted msg.WWW / msg.cert spoofing on remote cmd.https
			execFileCalls = [];
			sent = [];
			hear({ try: 'https', email: 'user@example.com', domain: 'relay.example.com', WWW: '/etc' }, p);
			expect(execFileCalls.length).to.be(1);
			expect(execFileCalls[0].opts.env.WWW).to.not.be('/etc');
			fs.existsSync = function(q){
				if(q === path.join(gunHome, 'cert.pem')){ return true; }
				return origExists.apply(fs, arguments);
			};
			hear({ try: 'https', email: 'user@example.com', domain: 'relay.example.com', cert: '/tmp/evil-cert.pem' }, p);
			expect(execFileCalls.length).to.be(1);
			expect(sent.some(function(s){ return s.msg.err === 'Cert already exists.'; })).to.be(true);
			fs.existsSync = function(q){
				if('/lib/systemd/system/relay.service' === q){ return allowSystemd; }
				return origExists.apply(fs, arguments);
			};

			// T3 (no NODE_RETRY): cert at startup does NOT run tune/cron or set NODE_ENV
			execFileCalls = [];
			delete process.env.NODE_ENV;
			delete process.env.NODE_RETRY;
			fs.existsSync = function(q){
				if(q === path.join(gunHome, 'cert.pem')){ return true; }
				return origExists.apply(fs, arguments);
			};
			serviceInit(fakeRoot);
			expect(process.env.NODE_ENV).to.be(undefined);
			expect(execFileCalls.length).to.be(0);

			// Hoisted service.setup(done, pid) (called by lib/restart) leaves NODE_ENV untouched & runs tune/cron
			execFileCalls = [];
			var pidPath = path.resolve(__dirname, '../../.relay.pid');
			var hadPid = origExists(pidPath);
			serviceInit.setup(function(){}, 54321);
			if(!hadPid){ try{ fs.unlinkSync(pidPath); }catch(e){} }
			expect(process.env.NODE_ENV).to.be(undefined);
			expect(execFileCalls.some(function(c){ return c.args[0].slice(-path.join('lib', 'tune.sh').length) === path.join('lib', 'tune.sh') && c.args[1] === 'tune' && c.opts.env.TUNE_PID === '54321'; })).to.be(true);
			expect(execFileCalls.some(function(c){ return c.args[0].slice(-path.join('lib', 'tune.sh').length) === path.join('lib', 'tune.sh') && c.args[1] === 'cron'; })).to.be('darwin' !== process.platform);
			expect(typeof serviceInit.clean()).to.be('boolean');

			var pruneDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-prune-'));
			try {
				var nowMs = Date.now(), dayMs = 86400000;
				fs.mkdirSync(path.join(pruneDir, '.crash'), { recursive: true });
				fs.mkdirSync(path.join(pruneDir, 'radata'), { recursive: true });
				fs.mkdirSync(path.join(pruneDir, '.pki'), { recursive: true });
				var oldJson = path.join(pruneDir, '.crash', 'old.json');
				var oldV8 = path.join(pruneDir, '.crash', 'old.v8.log');
				var newJson = path.join(pruneDir, '.crash', 'new.json');
				var oldLog = path.join(pruneDir, '.relay.log.old');
				var liveLog = path.join(pruneDir, '.relay.log');
				var oldIso = path.join(pruneDir, 'isolate-0x1-v8.log');
				var radData = path.join(pruneDir, 'radata', 'data');
				var certPem = path.join(pruneDir, '.pki', 'cert.pem');
				var emailFile = path.join(pruneDir, 'email');
				for(var pFile of [oldJson, oldV8, newJson, oldLog, liveLog, oldIso, radData, certPem, emailFile]){
					fs.writeFileSync(pFile, 'x');
				}
				var old35 = new Date(nowMs - 35 * dayMs), old16 = new Date(nowMs - 16 * dayMs), old10 = new Date(nowMs - 10 * dayMs);
				fs.utimesSync(oldJson, old35, old35);
				fs.utimesSync(oldV8, old35, old35);
				fs.utimesSync(oldLog, old16, old16);
				fs.utimesSync(oldIso, old10, old10);

				expect(serviceInit.prune(pruneDir, { now: nowMs })).to.be(4);
				expect(fs.existsSync(oldJson)).to.be(false);
				expect(fs.existsSync(oldV8)).to.be(false);
				expect(fs.existsSync(oldLog)).to.be(false);
				expect(fs.existsSync(oldIso)).to.be(false);
				expect(fs.existsSync(newJson)).to.be(true);
				expect(fs.existsSync(liveLog)).to.be(true);
				expect(fs.existsSync(radData)).to.be(true);
				expect(fs.existsSync(certPem)).to.be(true);
				expect(fs.existsSync(emailFile)).to.be(true);
			} finally {
				fs.rmSync(pruneDir, { recursive: true, force: true });
			}

			// auto() skips tune.sh without NODE_RETRY=1 (T3), runs 'tune' with NODE_RETRY=1, and cert() catches errors without restarting
			execFileCalls = [];
			var origTO = global.setTimeout, autoCb = null, fakeTimers = [];
			try {
				global.setTimeout = function(fn, ms){
					if(9000 === ms){ autoCb = fn; }
					fakeTimers.push(ms);
					return { unref: function(){} };
				};
				var autoRoot = {
					stats: { stay: { updated: Date.now() } },
					opt: { mesh: { hear: {}, say: function(){} } }
				};
				delete process.env.NODE_RETRY;
				serviceInit(autoRoot);
				expect('function' === typeof autoCb).to.be(true);
				autoCb();
				expect(execFileCalls.length).to.be(0);

				process.env.NODE_RETRY = '1';
				autoCb();
				expect(execFileCalls.some(function(c){
					return c.args[0].slice(-path.join('lib', 'tune.sh').length) === path.join('lib', 'tune.sh') && c.args[1] === 'tune' && c.opts.env.BASE;
				})).to.be(true);
				expect(execFileCalls.some(function(c){
					return path.basename(c.args[0]) === 'tune.sh' && c.args.length === 1;
				})).to.be(false);

				fakeTimers = [];
				execFileCalls = [];
				serviceInit({ stats: { stay: {} }, opt: { service: false, mesh: { hear: {}, say: function(){} } } });
				expect(fakeTimers.length).to.be(0);

				// service.cert() catches errors safely & never restarts when !NODE_RETRY
				delete process.env.NODE_RETRY;
				var certErr = null, exitCalled = false, origExit = process.exit;
				process.exit = function(){ exitCalled = true; };
				cp.execFile = function(){ throw new Error('spawn boom'); };
				try {
					serviceInit.cert({ email: 'ops@example.com', domain: 'relay.example.com' }, function(err){ certErr = err; });
				} finally {
					process.exit = origExit;
				}
				expect(certErr).to.be.ok();
				expect(exitCalled).to.be(false);
			} finally {
				global.setTimeout = origTO;
			}
		} finally {
			cp.exec = origExec;
			cp.execFile = origExecFile;
			fs.existsSync = origExists;
			fs.writeFile = origWriteFile;
			os.homedir = origHomedir;
			if(hadHome){ process.env.HOME = origEnvHome; } else { delete process.env.HOME; }
			if(hadNodeEnv){ process.env.NODE_ENV = origEnvNodeEnv; } else { delete process.env.NODE_ENV; }
			if(hadCert){ process.env.HTTPS_CERT = origEnvCert; } else { delete process.env.HTTPS_CERT; }
			if(hadKey){ process.env.HTTPS_KEY = origEnvKey; } else { delete process.env.HTTPS_KEY; }
			if(hadPass){ process.env.PASS = origEnvPass; } else { delete process.env.PASS; }
			if(hadRetry){ process.env.NODE_RETRY = origEnvRetry; } else { delete process.env.NODE_RETRY; }
			fs.rmSync(tmpHome, { recursive: true, force: true });
		}
	});

	it("DAM / Mesh / AXE / Cya: fence blocks metadata/bad-schemes by default, blocks private peers in fence: 'public' mode, and guards pid/tag/cya", function(done){(async function(){
		var dialed = [];
		function MockWS(url, wsOpts){
			dialed.push({ url: url, opts: wsOpts });
			this.readyState = 1;
			this.OPEN = 1;
			this.send = function(){};
			this.close = function(){};
		}

		// 1. Strict fence: 'public' mode blocks private IPs, local domains, & bare single-label hosts while allowing public peers
		var gStrict = Gun({
			radisk: false,
			localStorage: false,
			multicast: false,
			ws: false,
			axe: true,
			fence: 'public',
			RTCPeerConnection: false,
			peers: [],
			WebSocket: MockWS
		});
		var meshStrict = gStrict._.opt.mesh;
		meshStrict.hear['opt']({ opt: { peers: 'http://127.0.0.1:8765/gun' } });
		meshStrict.hear['opt']({ opt: { peers: 'http://10.0.0.5:8765/gun' } });
		meshStrict.hear['opt']({ opt: { peers: 'http://localhost:8765/gun' } });
		meshStrict.hear['opt']({ opt: { peers: 'http://intranet:8765/gun' } });
		meshStrict.hear['opt']({ opt: { peers: 'https://user:pass@relay.example.com/gun' } });
		expect(dialed.length).to.be(0);

		meshStrict.hear['opt']({ opt: { peers: 'https://good.example.com/gun' } });
		expect(dialed.length).to.be(1);
		expect(dialed[0].url).to.be('wss://good.example.com/gun');

		// AXE mob in fence: 'public' mode omits private peers & keeps public peers
		var mobSent = [];
		var gMob = Gun({
			radisk: false,
			localStorage: false,
			multicast: false,
			ws: false,
			axe: true,
			fence: 'public',
			mob: 1,
			RTCPeerConnection: false,
			peers: [],
			WebSocket: function(){}
		});
		gMob._.axe.up['u-priv'] = { pid: 'u-priv', url: 'http://10.0.0.5:8765/gun', wire: { send: function(){}, close: function(){} } };
		gMob._.axe.up['u-pub'] = { pid: 'u-pub', url: 'https://relay.example.com/gun', wire: { send: function(){}, close: function(){} } };
		gMob._.opt.mesh.hi({ id: 'in-mob-0', wire: { send: function(){}, close: function(){} } });
		var inPeer = { id: 'in-mob', wire: { send: function(r){ mobSent.push(r); }, close: function(){} } };
		gMob._.opt.mesh.hi(inPeer);
		await new Promise(function(ok){ setTimeout(ok, 40); });
		var joinedMob = mobSent.join('\n');
		expect(joinedMob.indexOf('https://relay.example.com/gun') !== -1).to.be(true);
		expect(joinedMob.indexOf('10.0.0.5')).to.be(-1);

		// 2. Default mode (zero extra options) allows local/LAN peers while blocking metadata, IPv6-mapped metadata & bad schemes
		var dDialed = [];
		var gDef = Gun({
			radisk: false,
			localStorage: false,
			multicast: false,
			ws: false,
			axe: true,
			RTCPeerConnection: false,
			peers: [],
			WebSocket: function(url){ dDialed.push(url); return { readyState: 1, OPEN: 1, send: function(){}, close: function(){} }; }
		});
		gDef._.opt.mesh.hear['opt']({ opt: { peers: 'http://169.254.169.254/latest/meta-data/' } });
		gDef._.opt.mesh.hear['opt']({ opt: { peers: 'http://[::ffff:169.254.169.254]/latest/meta-data/' } });
		gDef._.opt.mesh.hear['opt']({ opt: { peers: 'http://[fe80::1]:8765/gun' } });
		gDef._.opt.mesh.hear['opt']({ opt: { peers: 'javascript:alert(1)' } });
		expect(dDialed.length).to.be(0);
		gDef._.opt.mesh.hear['opt']({ opt: { peers: 'http://127.0.0.1:8765/gun' } });
		gDef._.opt.mesh.hear['opt']({ opt: { peers: 'http://192.168.1.42:8765/gun' } });
		gDef._.opt.mesh.hear['opt']({ opt: { peers: 'http://10.0.0.5:8765/gun' } });
		expect(dDialed).to.eql(['ws://127.0.0.1:8765/gun', 'ws://192.168.1.42:8765/gun', 'ws://10.0.0.5:8765/gun']);

		// 3. mesh.hear['?'] pid, mesh.hear['tag'], and lib/cya.js guards
		var pProto = { id: 'p-proto-pid', wire: { send: function(){}, close: function(){} } };
		meshStrict.hear['?']({ '#': 'm-pid-' + (+new Date), dam: '?', pid: { toString: 1 } }, pProto);
		expect(pProto.pid).to.be(undefined);

		expect(meshStrict.hear['tag']).to.be(undefined); // email not installed: tag handler is not registered

		var emailModPath = require.resolve('../../lib/email'), origEmailMod = require.cache[emailModPath];
		try {
			require.cache[emailModPath] = { id: emailModPath, filename: emailModPath, loaded: true, exports: { send: function(){} } };
			var gTag = Gun({ radisk: false, localStorage: false, multicast: false, ws: false, peers: [], WebSocket: function(){} });
			var meshTag = gTag._.opt.mesh;
			expect(typeof meshTag.hear['tag']).to.be('function');
			expect(function(){
				meshTag.hear['tag']({ dam: 'tag', src: 'javascript:alert(1)', email: 'user@example.com' }, pProto);
				meshTag.hear['tag']({ dam: 'tag', src: 'https://example.com', email: 'a@b.com\nBcc:evil@x.com' }, pProto);
				meshTag.hear['tag']({ dam: 'tag', src: 123, email: ['x'] }, pProto);
				var t0 = Date.now();
				meshTag.hear['tag']({ dam: 'tag', src: 'https://example.com', email: 'a@' + '.'.repeat(50000) + ' ' }, pProto);
				expect(Date.now() - t0 < 50).to.be(true);
			}).to.not.throwException();
		} finally {
			if(origEmailMod){ require.cache[emailModPath] = origEmailMod; } else { delete require.cache[emailModPath]; }
		}

		var hasCya = false;
		if(typeof require === 'function' && !Gun.window){
			try{ require('../../lib/cya'); hasCya = true; }catch(e){}
		}
		if(hasCya){
			var gCya = Gun({ radisk: false, localStorage: false, multicast: false, ws: false, axe: false, RTCPeerConnection: false, peers: [], WebSocket: function(){} });
			var bPeer = { id: 'p-cya', wire: { send: function(){}, close: function(){} } };
			gCya._.opt.mesh.hear['cya']({ cya: 'not-plain' }, bPeer);
			expect(bPeer.cya).to.be(undefined);
			var firstPut = { 'cya-node': { _: { '#': 'cya-node', '>': { v: 1 } }, v: 'old' } };
			var nextPut = { 'cya-node': { _: { '#': 'cya-node', '>': { v: 2 } }, v: 'latest' } };
			gCya._.opt.mesh.hear['cya']({ cya: firstPut }, bPeer);
			gCya._.opt.mesh.hear['cya']({ cya: nextPut }, bPeer);
			expect(bPeer.cya).to.be(nextPut);
			var localPutCalled = false;
			var origPut = gCya.put;
			gCya.put = function(){ localPutCalled = true; return origPut.apply(this, arguments); };
			gCya._.on('bye', bPeer);
			await new Promise(function(ok){ setTimeout(ok, 20); });
			expect(localPutCalled).to.be(false);
			expect(bPeer.cya).to.be(null);
			expect(gCya._.graph['cya-node'] && gCya._.graph['cya-node'].v).to.be('latest');
		}
		done();
	}().catch(done))});

	it('lib/fence: allows local/LAN/mesh peers by default, blocks metadata/bypasses, and supports .gitignore-style fence rules', function(){
		var fence = require('../../lib/fence'), check = fence.check;
		var localPeers = [
			'http://127.0.0.1:8765/gun',
			'http://localhost:8765/gun',
			'http://0.0.0.0:8765/gun',
			'http://[::]:8765/gun',
			'http://[::1]:8765/gun',
			'http://192.168.1.42:8765/gun',
			'http://10.0.0.5:8765/gun',
			'http://172.16.0.10:8765/gun',
			'http://100.64.0.1:8765/gun',
			'http://relay.local:8765/gun',
			'http://[fd00::1]:8765/gun',
			'http://intranet:8765/gun'
		];
		localPeers.forEach(function(u){
			expect(check(u)).to.be(true);
			expect(check(u, 'public')).to.be(false);
		});
		var alwaysBlocked = [
			'http://169.254.169.254/latest/meta-data/',
			'http://[::ffff:169.254.169.254]/gun',
			'http://[64:ff9b::a9fe:a9fe]/gun',
			'http://[2002:a9fe:a9fe::1]/gun',
			'http://0xa9fea9fe/gun',
			'http://[fe80::1]:8765/gun',
			'http://[fe90::1]:8765/gun',
			'javascript:alert(1)',
			'file:///etc/passwd',
			'http://user:pass@192.168.1.1/gun'
		];
		alwaysBlocked.forEach(function(u){
			expect(check(u)).to.be(false);
			expect(check(u, 'public')).to.be(false);
		});
		expect(check('https://relay.example.com/gun')).to.be(true);
		expect(check('wss://93.184.216.34/gun')).to.be(true);
		expect(check('https://relay.example.com/gun', 'public')).to.be(true);

		// Custom .gitignore rules & ! negations on top of lib/ignore
		expect(check('http://10.0.0.5:8765/gun', '10.*\n*.spam.example')).to.be(false);
		expect(check('https://bad.spam.example/gun', '10.*\n*.spam.example')).to.be(false);
		expect(check('http://192.168.1.42:8765/gun', '10.*\n*.spam.example')).to.be(true);

		expect(check('http://10.0.1.9:8765/gun', 'public\n!10.0.1.*')).to.be(true);
		expect(check('http://10.0.2.9:8765/gun', 'public\n!10.0.1.*')).to.be(false);
		expect(check('http://intranet:8765/gun', 'public\n!intranet')).to.be(true);
		expect(check('http://otherhost:8765/gun', 'public\n!intranet')).to.be(false);
		expect(check('http://169.254.1.2/gun', '!169.254.1.2')).to.be(true);
		expect(check('http://169.254.169.254/gun', '!169.254.1.2')).to.be(false);
		expect(check('http://10.0.1.9:8765/gun', ['10.*', '!10.0.1.*'])).to.be(true);
		expect(check('http://10.0.2.9:8765/gun', ['10.*', '!10.0.1.*'])).to.be(false);
	});

	it('examples/https.sh rejects and deletes a tampered acme.sh via SHA-256 SSRI check', function(){
		if(typeof require !== 'function' || Gun.window){ return }
		var cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
		var tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-https-ssri-'));
		var acmeDir = path.join(tmpHome, '.pki', 'acme.sh');
		try {
			fs.mkdirSync(acmeDir, { recursive: true });
			fs.writeFileSync(path.join(acmeDir, 'acme.sh'), 'echo PWNED >&2\n');
			var res = cp.spawnSync('sh', [path.resolve(__dirname, '../../examples/https.sh')], {
				env: Object.assign({}, process.env, { HOME: tmpHome, DOMAIN: 'example.com', EMAIL: 'a@b.com', WWW: tmpHome }),
				encoding: 'utf8'
			});
			expect(res.status).to.not.be(0);
			expect((res.stderr || '').indexOf('SHA-256 mismatch') !== -1).to.be(true);
			expect((res.stderr || '').indexOf('PWNED') === -1).to.be(true);
			expect(fs.existsSync(path.join(acmeDir, 'acme.sh'))).to.be(false);
		} finally {
			fs.rmSync(tmpHome, { recursive: true, force: true });
		}
	});

	it('AXE offline retry guard (bug/axe-offline-retry): missing navigator.onLine, offline, and reconnect', function(){
		if(typeof require !== 'function' || Gun.window){ return }
		var assert = require('assert'), fs = require('fs'), vm = require('vm');
		function loadAxe(navigator){
			var events = {}, mesh = { hiCalls: [], hi: function(peer){ mesh.hiCalls.push(peer); } };
			function FakeGun(){}
			FakeGun.window = {
				GUN: FakeGun,
				localStorage: { peers: 'https://relay.example/gun' },
				location: { origin: 'https://app.example', search: '' },
				navigator: navigator
			};
			FakeGun.on = function(name, handler){ events[name] = handler; };
			FakeGun.log = { once: function(){} };
			FakeGun.Mesh = function(){ return mesh; };
			var ctx = { window: FakeGun.window, setTimeout: setTimeout, clearTimeout: clearTimeout, console: console, require: function(){ return FakeGun; }, module: { exports: {} } };
			vm.runInNewContext(fs.readFileSync(__dirname + '/../../axe.js', 'utf8'), ctx);
			var root = { opt: { axe: true, peers: {}, localStorage: false }, on: function(name, handler){ this.events[name] = handler; }, events: {} };
			root.opt.peers['https://relay.example/gun'] = { id: 'https://relay.example/gun', url: 'https://relay.example/gun' };
			events.opt.call({ to: { next: function(){} } }, root);
			return { bye: root.events.bye, mesh: mesh };
		}
		var a = loadAxe({}), pa = { id: 'peer-a', url: 'https://peer-a.example/gun', retry: 0 };
		a.bye.call({ to: { next: function(){} } }, pa);
		assert.strictEqual(pa.retry, 0);
		assert.strictEqual(a.mesh.hiCalls.length, 1);

		var b = loadAxe({ onLine: false }), pb = { id: 'peer-b', url: 'https://peer-b.example/gun', retry: 0 };
		b.bye.call({ to: { next: function(){} } }, pb);
		assert.strictEqual(pb.retry, 1);
		assert.strictEqual(b.mesh.hiCalls.length, 0);

		var c = loadAxe({ onLine: true }), pc = { id: 'peer-c', url: 'https://peer-c.example/gun', retry: 1 };
		c.bye.call({ to: { next: function(){} } }, pc);
		assert.strictEqual(pc.retry, 0);
		assert.strictEqual(c.mesh.hiCalls.length, 1);
	});
});
