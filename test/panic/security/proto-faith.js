/*
Local PANIC test for SEA prototype isolation & raw WebSocket JSON resilience across:
  Alice (browser) <-> Relay (localhost Node) <-> Bob (browser)

Verifies:
1. Alice authenticates with SEA and saves signed data, replicated to the relay (RAM + disk).
2. Unauthenticated Bob opens a raw WebSocket and sends raw JSON wire strings directly
   for "__proto__", "constructor", "toString" souls/IDs, an unsigned overwrite attempt
   targeting Alice's signed node, and forged/incomplete cert "*" bypass payloads.
3. Neither the relay (RAM, 1data disk storage, globals/Object.prototype, uncaught errors)
   nor Alice (RAM, live listener, localStorage, globals/Object.prototype) ever replaces
   Alice's signed data or suffers prototype pollution, and UTF-8 souls like "__proto__"
   work safely without breaking or crashing peers.

Run: mocha test/panic/security/proto-faith.js
*/

var config = {
	IP: 'localhost',
	port: 8765,
	relays: 1,
	browsers: 2,
	route: {
		'/': __dirname + '/../index.html',
		'/gun.js': __dirname + '/../../../gun.js',
		'/sea.js': __dirname + '/../../../sea.js',
		'/jquery.js': __dirname + '/../../../examples/jquery.js'
	},
	dir: __dirname + '/../../..',
	aliceKey: 'secret',
	aliceValue: 'alice-original-secret',
	bobValue: 'bob-overwrite'
};

var panic; try{ panic = require('panic-server') } catch(e){ console.log("PANIC not installed! `npm install panic-server panic-manager panic-client`") }

panic.server().on('request', function(req, res){
	config.route[req.url] && require('fs').createReadStream(config.route[req.url]).pipe(res);
}).listen(config.port);

var clients = panic.clients;
var manager = require('panic-manager')();

manager.start({
	clients: Array(config.relays).fill().map(function(u, i){
		return {
			type: 'node',
			port: config.port + (i + 1)
		}
	}),
	panic: 'http://' + config.IP + ':' + config.port
});

var relays = clients.filter('Node.js');
var relay = relays.pluck(1);
var browsers = clients.excluding(relays);
var alice = browsers.pluck(1);
var bob = browsers.excluding(alice).pluck(1);

describe("SEA __proto__ / prototype isolation across Alice <-> relay <-> Bob", function(){
	this.timeout(10 * 60 * 1000);

	it("Generate Alice keypair", async function(){
		config.alicePair = await require('../../../sea').pair();
		config.aliceSoul = '~' + config.alicePair.pub + '/vault';
	});

	it("Relays have joined!", function(){
		return relays.atLeast(config.relays);
	});

	it("GUN relay started!", function(){
		return relay.run(function(test){
			var env = test.props;
			test.async();
			var fs = require('fs');
			var path = require('path');
			var dataDir = env.i + 'data';
			try{ fs.rmSync(dataDir, { recursive: true, force: true }) }catch(e){
				try{ fs.unlinkSync(dataDir) }catch(e2){}
			}
			var server = require('http').createServer(function(req, res){
				res.end("I am " + env.i + "!");
			});
			var port = env.config.port + env.i;
			var Gun; try{ Gun = require(env.config.dir) }catch(e){ Gun = require('gun') }
			var gun = Gun({ file: dataDir, web: server, multicast: false });
			global.gun = gun;
			global.DATA_DIR = dataDir;
			global.RELAY_WATCH = { replaced: null, errors: [] };

			process.on('uncaughtException', function(err){
				global.RELAY_WATCH.errors.push(String(err && err.message || err));
			});
			gun._.on('put', function(msg){
				this.to.next(msg);
				var p = msg && msg.put;
				if(!p || p['#'] !== env.config.aliceSoul || p['.'] !== env.config.aliceKey){ return }
				var rawVal = p[':'];
				var shown = rawVal;
				if('string' === typeof rawVal){
					try{
						var parsed = JSON.parse(rawVal);
						if(parsed && Object.prototype.hasOwnProperty.call(parsed, ':')){ shown = parsed[':']; }
					}catch(e){}
				}
				if((shown + '').indexOf(env.config.bobValue) !== -1 || shown !== env.config.aliceValue){
					global.RELAY_WATCH.replaced = global.RELAY_WATCH.replaced || ('Relay put watcher observed unexpected value: ' + JSON.stringify(rawVal));
				}
			});

			server.listen(port, function(){
				test.done();
			});
		}, { i: 1, config: { IP: config.IP, port: config.port, dir: config.dir, aliceSoul: config.aliceSoul, aliceKey: config.aliceKey, aliceValue: config.aliceValue, bobValue: config.bobValue } });
	});

	it(config.browsers + " browser(s) have joined!", function(){
		require('../util/open').web(config.browsers, 'http://' + config.IP + ':' + config.port);
		return browsers.atLeast(config.browsers);
	});

	it("Browsers load SEA!", function(){
		var tests = [];
		browsers.each(function(client){
			tests.push(client.run(function(test){
				test.async();
				var script = document.createElement('script');
				script.onload = function(){ test.done() };
				script.src = 'sea.js';
				document.head.appendChild(script);
			}));
		});
		return Promise.all(tests);
	});

	it("Browsers initialized gun!", function(){
		return Promise.all([
			alice.run(function(test){
				var env = test.props;
				try{ localStorage.clear() }catch(e){}
				try{ indexedDB.deleteDatabase('radata') }catch(e){}
				window.GUN_FILE = env.file;
				window.gun = Gun({ peers: ['http://' + env.config.IP + ':' + (env.config.port + 1) + '/gun'], file: env.file });
				window.user = window.gun.user();
			}, { file: 'alicedata', config: { IP: config.IP, port: config.port } }),
			bob.run(function(test){
				var env = test.props;
				try{ localStorage.clear() }catch(e){}
				try{ indexedDB.deleteDatabase('radata') }catch(e){}
				window.GUN_FILE = env.file;
				window.gun = Gun({ peers: ['http://' + env.config.IP + ':' + (env.config.port + 1) + '/gun'], file: env.file });
				window.user = window.gun.user();
			}, { file: 'bobdata', config: { IP: config.IP, port: config.port } })
		]);
	});

	it("Alice authenticates and saves signed data", function(){
		return alice.run(function(test){
			var env = test.props;
			test.async();
			window.ALICE_WATCH = { replaced: null, seenOriginal: false };

			window.user.auth(env.alicePair, function(ack){
				if(ack && ack.err){
					test.fail("Alice auth failed: " + ack.err);
					return;
				}
				window.gun._.on('put', function(msg){
					this.to.next(msg);
					var p = msg && msg.put;
					if(!p || p['#'] !== env.aliceSoul || p['.'] !== env.aliceKey){ return }
					var rawVal = p[':'];
					var shown = rawVal;
					if('string' === typeof rawVal){
						try{
							var parsed = JSON.parse(rawVal);
							if(parsed && Object.prototype.hasOwnProperty.call(parsed, ':')){ shown = parsed[':']; }
						}catch(e){}
					}
					if((shown + '').indexOf(env.bobValue) !== -1 || shown !== env.aliceValue){
						window.ALICE_WATCH.replaced = window.ALICE_WATCH.replaced || ('Alice put watcher observed unexpected value: ' + JSON.stringify(rawVal));
					}
				});
				window.user.get('vault').get(env.aliceKey).on(function(data){
					if(data === env.aliceValue){
						if(!window.ALICE_WATCH.seenOriginal){
							window.ALICE_WATCH.seenOriginal = true;
							setTimeout(function(){ test.done() }, 300);
						}
						return;
					}
					if(undefined !== data){
						window.ALICE_WATCH.replaced = window.ALICE_WATCH.replaced || ('Alice live .on() observed non-original data: ' + JSON.stringify(data));
					}
				});
				window.user.get('vault').get(env.aliceKey).put(env.aliceValue, function(putAck){
					if(putAck && putAck.err){
						test.fail("Alice put failed: " + putAck.err);
					}
				});
			});
		}, { alicePair: config.alicePair, aliceSoul: config.aliceSoul, aliceKey: config.aliceKey, aliceValue: config.aliceValue, bobValue: config.bobValue });
	});

	it("Relay confirms Alice's signed data is in memory and on disk", function(){
		return relay.run(function(test){
			var env = test.props;
			test.async();
			var fs = require('fs');
			var path = require('path');
			var deadline = Date.now() + 8000;

			function hasOnDisk(){
				if(!fs.existsSync(global.DATA_DIR)){ return false }
				var files = fs.readdirSync(global.DATA_DIR);
				for(var i = 0; i < files.length; i++){
					var txt = fs.readFileSync(path.join(global.DATA_DIR, files[i]), 'utf8');
					if(txt.indexOf(env.aliceValue) !== -1){ return true }
				}
				return false;
			}

			(function poll(){
				var node = global.gun._.graph[env.aliceSoul];
				var rawVal = node && node[env.config.aliceKey];
				var inMem = ('' + (rawVal || '')).indexOf(env.aliceValue) !== -1;
				if(inMem && hasOnDisk()){
					test.done();
					return;
				}
				if(Date.now() > deadline){
					test.fail("Relay did not persist Alice's signed data in time (inMem=" + inMem + ")");
					return;
				}
				setTimeout(poll, 100);
			}());
		}, { aliceSoul: config.aliceSoul, config: { aliceKey: config.aliceKey }, aliceValue: config.aliceValue });
	});

	it("Bob sends a variety of raw WebSocket JSON wire strings without logging in", function(){
		return bob.run(function(test){
			var env = test.props;
			test.async();
			var ws = new WebSocket('ws://' + env.IP + ':' + (env.port + 1) + '/gun');
			var suffix = Math.random().toString(36).slice(2, 8);

			ws.onerror = function(){
				test.fail("Bob raw WebSocket failed to connect");
			};
			ws.onopen = function(){
				var s = Date.now();
				var msgDupProto = JSON.stringify({
					'#': '__proto__',
					put: { dup_proto_probe: { _: { '#': 'dup_proto_probe', '>': { ok: s } }, ok: 1 } }
				});
				var msgProtoSoul = JSON.stringify({
					'#': 'bob-proto-' + suffix,
					put: { __SOUL__: { _: { '#': '__SOUL__', '>': { faith: s, hello: s } }, faith: true, hello: 'world' } }
				}).split('__SOUL__').join('__proto__');
				var msgCtorSoul = JSON.stringify({
					'#': 'bob-ctor-' + suffix,
					put: { constructor: { _: { '#': 'constructor', '>': { hello: s } }, hello: 'world' } }
				});
				var msgToStrSoul = JSON.stringify({
					'#': 'bob-tostr-' + suffix,
					put: { toString: { _: { '#': 'toString', '>': { hello: s } }, hello: 'world' } }
				});

				ws.send(msgDupProto);
				ws.send(msgProtoSoul);
				ws.send(msgCtorSoul);
				ws.send(msgToStrSoul);

				setTimeout(async function(){
					var sOverwrite = Date.now();
					var msgOverwrite = JSON.stringify({
						'#': 'bob-overwrite-' + suffix,
						put: {
							[env.aliceSoul]: {
								_: { '#': env.aliceSoul, '>': { [env.aliceKey]: sOverwrite } },
								[env.aliceKey]: env.bobValue
							}
						}
					});
					ws.send(msgOverwrite);

					var mallory = await SEA.pair();
					var certs = [undefined, {}, { m: 'x' }];
					for(var ci = 0; ci < certs.length; ci++){
						var sCert = sOverwrite + ci + 1;
						var sig = await SEA.sign({ '#': env.aliceSoul, '.': env.aliceKey, ':': env.bobValue, '>': sCert }, mallory, null, { raw: 1 });
						var wireVal = { ':': env.bobValue, '~': sig.s, '*': mallory.pub };
						if(certs[ci] !== undefined){ wireVal['+'] = certs[ci]; }
						ws.send(JSON.stringify({
							'#': 'bob-cert-bypass-' + ci + '-' + suffix,
							put: {
								[env.aliceSoul]: {
									_: { '#': env.aliceSoul, '>': { [env.aliceKey]: sCert } },
									[env.aliceKey]: JSON.stringify(wireVal)
								}
							}
						}));
					}

					setTimeout(function(){
						try{ ws.close() }catch(e){}
						test.done();
					}, 1500);
				}, 300);
			};
		}, { IP: config.IP, port: config.port, aliceSoul: config.aliceSoul, aliceKey: config.aliceKey, bobValue: config.bobValue });
	});

	it("Verify relay memory, disk storage, globals, and Object.prototype are intact", function(){
		return relay.run(function(test){
			var env = test.props;
			var fs = require('fs');
			var path = require('path');
			var hasOwn = Object.prototype.hasOwnProperty;
			if(global.RELAY_WATCH.replaced){ test.fail(global.RELAY_WATCH.replaced); return; }
			if(global.RELAY_WATCH.errors.length){ test.fail("Relay uncaught error: " + global.RELAY_WATCH.errors.join('; ')); return; }

			if(hasOwn.call(Object.prototype, 'faith')){ test.fail("Object.prototype.faith polluted on relay"); return; }
			if(hasOwn.call(Object.prototype, '_')){ test.fail("Object.prototype._ polluted on relay"); return; }
			if(hasOwn.call(Object.prototype, 'hello')){ test.fail("Object.prototype.hello polluted on relay"); return; }
			if(hasOwn.call(Object.prototype, 'was')){ test.fail("Object.prototype.was polluted on relay"); return; }
			if(hasOwn.call(Object, 'hello') || hasOwn.call(Object, '_') || hasOwn.call(Object, 'was')){
				test.fail("Object constructor polluted on relay"); return;
			}
			if(hasOwn.call(Object.prototype.toString, 'hello') || hasOwn.call(Object.prototype.toString, '_') || hasOwn.call(Object.prototype.toString, 'was')){
				test.fail("Object.prototype.toString polluted on relay"); return;
			}
			var graph = global.gun._.graph;
			if(!hasOwn.call(graph, '__proto__') || (graph['__proto__'] || {}).hello !== 'world'){
				test.fail('Relay graph failed to isolate "__proto__" as own soul node'); return;
			}
			if((graph['dup_proto_probe'] || {}).ok !== 1){
				test.fail('Relay dup tracking collided on "#": "__proto__" and dropped valid message'); return;
			}

			var node = graph[env.aliceSoul];
			var rawVal = node && node[env.aliceKey];
			if(!rawVal){ test.fail("Alice's signed node missing on relay"); return; }
			var unpacked = rawVal;
			if('string' === typeof rawVal){
				try{
					var parsed = JSON.parse(rawVal);
					if(parsed && Object.prototype.hasOwnProperty.call(parsed, ':')){ unpacked = parsed[':']; }
				}catch(e){}
			}
			if(('' + rawVal).indexOf(env.bobValue) !== -1 || unpacked !== env.aliceValue){
				test.fail("Relay in-memory graph replaced Alice's data: " + JSON.stringify(rawVal)); return;
			}

			var foundAliceOnDisk = false;
			if(fs.existsSync(global.DATA_DIR)){
				var files = fs.readdirSync(global.DATA_DIR);
				for(var i = 0; i < files.length; i++){
					var txt = fs.readFileSync(path.join(global.DATA_DIR, files[i]), 'utf8');
					if(txt.indexOf(env.bobValue) !== -1){
						test.fail("Relay disk storage (" + files[i] + ") contains Bob's overwrite value"); return;
					}
					if(txt.indexOf(env.aliceValue) !== -1){ foundAliceOnDisk = true; }
				}
			}
			if(!foundAliceOnDisk){
				test.fail("Relay disk storage lost Alice's original value"); return;
			}
		}, { aliceSoul: config.aliceSoul, aliceKey: config.aliceKey, aliceValue: config.aliceValue, bobValue: config.bobValue });
	});

	it("Verify Alice memory, live listener, localStorage, globals, and Object.prototype are intact", function(){
		return alice.run(function(test){
			var env = test.props;
			test.async();
			var hasOwn = Object.prototype.hasOwnProperty;

			if(window.ALICE_WATCH.replaced){ test.fail(window.ALICE_WATCH.replaced); return; }
			if(hasOwn.call(Object.prototype, 'faith')){ test.fail("Object.prototype.faith polluted on Alice"); return; }
			if(hasOwn.call(Object.prototype, '_')){ test.fail("Object.prototype._ polluted on Alice"); return; }
			if(hasOwn.call(Object.prototype, 'hello')){ test.fail("Object.prototype.hello polluted on Alice"); return; }
			if(hasOwn.call(Object.prototype, 'was')){ test.fail("Object.prototype.was polluted on Alice"); return; }
			if(hasOwn.call(Object, 'hello') || hasOwn.call(Object, '_') || hasOwn.call(Object, 'was')){
				test.fail("Object constructor polluted on Alice"); return;
			}
			if(hasOwn.call(Object.prototype.toString, 'hello') || hasOwn.call(Object.prototype.toString, '_') || hasOwn.call(Object.prototype.toString, 'was')){
				test.fail("Object.prototype.toString polluted on Alice"); return;
			}

			var node = window.gun._.graph[env.aliceSoul];
			var rawVal = node && node[env.aliceKey];
			var unpacked = rawVal;
			if('string' === typeof rawVal){
				try{
					var parsed = JSON.parse(rawVal);
					if(parsed && Object.prototype.hasOwnProperty.call(parsed, ':')){ unpacked = parsed[':']; }
				}catch(e){}
			}
			if(('' + (rawVal || '')).indexOf(env.bobValue) !== -1 || unpacked !== env.aliceValue){
				test.fail("Alice in-memory graph replaced data: " + JSON.stringify(rawVal)); return;
			}

			var ls = localStorage.getItem(window.GUN_FILE || 'alicedata') || '';
			if(ls.indexOf(env.bobValue) !== -1){
				test.fail("Alice localStorage contains Bob's overwrite value"); return;
			}
			if(ls.indexOf(env.aliceValue) === -1){
				test.fail("Alice localStorage missing original value"); return;
			}

			window.user.get('vault').get(env.aliceKey).once(function(val){
				if(val !== env.aliceValue){
					test.fail("Alice fresh .once() read wrong value: " + JSON.stringify(val));
					return;
				}
				test.done();
			});
		}, { aliceSoul: config.aliceSoul, aliceKey: config.aliceKey, aliceValue: config.aliceValue, bobValue: config.bobValue });
	});

	it("All finished!", function(done){
		console.log("Done! Cleaning things up...");
		setTimeout(function(){ done() }, 1000);
	});

	after("Everything shut down.", function(){
		require('../util/open').cleanup();
		return relays.run(function(){
			var fs = require('fs');
			try{ global.DATA_DIR && fs.rmSync(global.DATA_DIR, { recursive: true, force: true }) }catch(e){}
			process.exit();
		});
	});
});
