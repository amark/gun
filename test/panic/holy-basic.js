// <-- PANIC template (based on test/panic/holy-grail.js), no relay wipe
var ip; try{ ip = require('ip').address() }catch(e){}
var config = {
	dir: __dirname + '/../..',
	IP: ip || 'localhost',
	port: 8765,
	relays: 1,
	browsers: 2,
	route: {
		'/': __dirname + '/index.html',
		'/gun.js': __dirname + '/../../gun.js',
		'/jquery.js': __dirname + '/../../examples/jquery.js'
	}
}

var panic; try{ panic = require('panic-server') } catch(e){ console.log("PANIC not installed! `npm install panic-server panic-manager panic-client`") }

panic.server().on('request', function(req, res){
	if('/404' === req.url){
		res.writeHead(404, {'Content-Type': 'text/html'});
		res.end('<!doctype html><h1>404 Not Found</h1><script>setTimeout(function(){ history.back(); }, 1200);</script>');
		return;
	}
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
var again = {};

describe("The Holy Basic Test! (404+Back, Refresh, Offline+Reconnect, no relay wipe)", function(){
	this.timeout(10 * 60 * 1000);

	it("relays have joined!", function(){
		return relays.atLeast(config.relays);
	});

	it("GUN relay started!", function(){
		return relay.run(function(test){
			var env = test.props;
			var port = env.config.port + env.i;
			test.async();

			try{ require('fs').unlinkSync(env.i+'data') }catch(e){}
			try{ require(env.config.dir+'/lib/fsrm')(env.i+'data') }catch(e){}
			var server = require('http').createServer(function(req, res){
				res.end("I am "+ env.i +"!");
			});
			var Gun; try{ Gun = require(env.config.dir) }catch(e){ try{ Gun = require('gun') }catch(e){ console.log("GUN not found!") } }
			var gun = Gun({file: env.i+'data', web: server});
			server.listen(port, function(){
				test.done();
			});
		}, {i: 1, config: config});
	});

	it(config.browsers +" browser(s) have joined!", function(){
		require('./util/open').web(config.browsers, "http://"+ config.IP +":"+ config.port);
		return browsers.atLeast(config.browsers);
	});

	it("Browsers initialized clean localStorage!", function(){
		var tests = [], i = 0;
		browsers.each(function(client, id){
			tests.push(client.run(function(test){
				window.ENV = test.props;
				localStorage.clear();
			}, {i: i += 1, config: config}));
		});
		return Promise.all(tests);
	});
// end PANIC template -->

	it("Alice opens holy/basic and writes Alice 1", function(){
		return alice.run(function(test){
			var env = window.ENV;
			window.gun = Gun({peers: ['http://'+ env.config.IP + ':' + (env.config.port + 1) + '/gun'], file: 'alicedata'});
			window.ref = gun.get('holy').get('basic');
			window.val = '';
			ref.on(function(data){ window.val = data; });
			ref.put("Alice 1");
			setTimeout(test.async(), 1000);
		});
	});

	it("Bob opens holy/basic, reads Alice 1, and writes Bob 1", function(){
		return bob.run(function(test){
			var env = window.ENV;
			window.gun = Gun({peers: ['http://'+ env.config.IP + ':' + (env.config.port + 1) + '/gun'], file: 'bobdata'});
			window.ref = gun.get('holy').get('basic');
			window.val = '';
			var done = test.async();
			var wrote = false;
			var timer = setTimeout(function(){
				test.fail("Bob never received 'Alice 1' (got: " + JSON.stringify(window.val) + ")");
			}, 10000);
			ref.on(function(data){
				window.val = data;
				if("Alice 1" === data && !wrote){
					wrote = true;
					ref.put("Bob 1");
				}
				if("Bob 1" === data && wrote){
					clearTimeout(timer);
					setTimeout(done, 500);
				}
			});
		});
	});

	it("Alice receives Bob 1", function(){
		return alice.run(function(test){
			if("Bob 1" === window.val){ return }
			var done = test.async();
			var timer = setTimeout(function(){
				test.fail("Alice never received 'Bob 1' (got: " + JSON.stringify(window.val) + ")");
			}, 10000);
			(function wait(){
				if("Bob 1" === window.val){ clearTimeout(timer); return done(); }
				setTimeout(wait, 50);
			}());
		});
	});

	// --- Scenario 1: Bob goes to /404 (< 2s) while Alice updates, then Back button (BFCache or reload) ---
	it("Scenario 1: Bob navigates to 404 page", function(){
		return bob.run(function(test){
			window.addEventListener('pageshow', function(e){
				if(!e.persisted){ return }
				try{ panic.server(location.origin); }catch(err){}
			});
			setTimeout(function(){
				location.href = '/404';
			}, 50);
		});
	});

	it("Scenario 1: Wait for Bob to leave to 404...", function(done){
		setTimeout(done, 350);
	});

	it("Scenario 1: Alice updates to Alice 2 while Bob is on 404", function(){
		return alice.run(function(test){
			ref.put("Alice 2");
			setTimeout(test.async(), 350);
		});
	});

	it("Scenario 1: Wait for Bob to return via history.back...", function(done){
		setTimeout(done, 1500);
	});

	it("Scenario 1: Bob returns via Back button (history.back from 404)", function(){
		again.bob = browsers.excluding(alice).pluck(1);
		return again.bob.atLeast(1);
	});

	it("Scenario 1: Bob converges to Alice 2 after Back button (without re-calling ref.on)", function(){
		return again.bob.run(function(test){
			var env = test.props;
			var done = test.async();
			var finished = false;
			var timer = setTimeout(function(){
				if(!finished){
					finished = true;
					test.fail("Bob stayed stuck on cached value after 404+Back: " + JSON.stringify(window.val));
				}
			}, 10000);
			// If BFCache restored the page, window.ref already exists — do NOT call ref.on() again!
			// Only if the browser did a full reload instead of BFCache do we re-init Gun & ref.on() once.
			if(!window.ref){
				window.gun = Gun({peers: ['http://'+ env.config.IP + ':' + (env.config.port + 1) + '/gun'], file: 'bobdata'});
				window.ref = gun.get('holy').get('basic');
				window.val = '';
				ref.on(function(data){ window.val = data; });
			}
			(function wait(){
				if(finished){ return }
				if("Alice 2" === window.val){
					finished = true;
					clearTimeout(timer);
					return setTimeout(done, 300);
				}
				setTimeout(wait, 50);
			}());
		}, {config: config});
	});

	// --- Scenario 2: Bob writes Bob 2, refreshes while Alice writes Alice 3 (keeping Bob's localStorage) ---
	it("Scenario 2: Bob writes Bob 2 before reloading", function(){
		return again.bob.run(function(test){
			var env = test.props;
			if(!window.ref){
				window.gun = Gun({peers: ['http://'+ env.config.IP + ':' + (env.config.port + 1) + '/gun'], file: 'bobdata'});
				window.ref = gun.get('holy').get('basic');
				ref.on(function(data){ window.val = data; });
			}
			ref.put("Bob 2");
			setTimeout(test.async(), 500);
		}, {config: config});
	});

	it("Scenario 2: Alice receives Bob 2", function(){
		return alice.run(function(test){
			if("Bob 2" === window.val){ return }
			var done = test.async();
			var timer = setTimeout(function(){
				test.fail("Alice never received 'Bob 2' (got: " + JSON.stringify(window.val) + ")");
			}, 10000);
			(function wait(){
				if("Bob 2" === window.val){ clearTimeout(timer); return done(); }
				setTimeout(wait, 50);
			}());
		});
	});

	it("Scenario 2: Bob reloads page", function(){
		return again.bob.run(function(test){
			window.__reloading = true;
			setTimeout(function(){
				location.reload();
			}, 50);
		});
	});

	it("Scenario 2: Wait for reloaded Bob...", function(done){
		setTimeout(done, 1200);
	});

	it("Scenario 2: Got reloaded Bob (before Bob re-initializes Gun)", function(){
		again.bob2 = browsers.excluding(alice).pluck(1);
		return again.bob2.atLeast(1);
	});

	it("Scenario 2: Alice updates to Alice 3 while reloaded Bob has stale Bob 2 in bobdata", function(){
		return alice.run(function(test){
			ref.put("Alice 3");
			setTimeout(test.async(), 500);
		});
	});

	it("Scenario 2: Reloaded Bob initializes Gun (keeping bobdata localStorage) and converges to Alice 3", function(){
		return again.bob2.run(function(test){
			var env = test.props;
			if(window.__reloading){ test.fail("Bob did not reload!"); return }
			// Verify bobdata has Bob's own cached "Bob 2" and NOT Alice's "Alice 3" (separate from alicedata)
			var raw = localStorage.getItem('bobdata') || '';
			if(raw.indexOf('Bob 2') === -1 || raw.indexOf('Alice 3') !== -1){
				test.fail("Unexpected bobdata localStorage before boot: " + raw);
				return;
			}
			// NOTE: WE DO NOT CLEAR localStorage!
			window.gun = Gun({peers: ['http://'+ env.config.IP + ':' + (env.config.port + 1) + '/gun'], file: 'bobdata'});
			window.ref = gun.get('holy').get('basic');
			window.val = '';
			var done = test.async();
			var finished = false;
			var timer = setTimeout(function(){
				if(!finished){
					finished = true;
					test.fail("Reloaded Bob stayed stuck on cached localStorage value: " + JSON.stringify(window.val));
				}
			}, 10000);
			ref.on(function(data){
				window.val = data;
				if("Alice 3" === data && !finished){
					finished = true;
					clearTimeout(timer);
					setTimeout(done, 300);
				}
			});
		}, {config: config});
	});

	// --- Scenario 3: Bob goes offline & reconnects (no refresh, without re-calling ref.on) ---
	it("Scenario 3: Bob writes Bob 3", function(){
		return again.bob2.run(function(test){
			ref.put("Bob 3");
			setTimeout(test.async(), 500);
		});
	});

	it("Scenario 3: Alice receives Bob 3", function(){
		return alice.run(function(test){
			if("Bob 3" === window.val){ return }
			var done = test.async();
			var timer = setTimeout(function(){
				test.fail("Alice never received 'Bob 3' (got: " + JSON.stringify(window.val) + ")");
			}, 10000);
			(function wait(){
				if("Bob 3" === window.val){ clearTimeout(timer); return done(); }
				setTimeout(wait, 50);
			}());
		});
	});

	it("Scenario 3: Bob goes offline (closes GUN WebSocket without refreshing)", function(){
		return again.bob2.run(function(test){
			var peers = gun._.opt.peers || {};
			window._RealWS = window.WebSocket;
			// Block new GUN relay sockets while leaving PANIC's Socket.IO untouched
			window.WebSocket = function(url, protocols){
				if(url && url.indexOf('/gun') !== -1){
					throw new Error("Offline simulated");
				}
				return protocols ? new window._RealWS(url, protocols) : new window._RealWS(url);
			};
			Object.keys(peers).forEach(function(id){
				var p = peers[id];
				if(p && p.wire && p.wire.close){
					try{ p.wire.close(); }catch(e){}
				}
			});
			setTimeout(test.async(), 500);
		});
	});

	it("Scenario 3: Alice updates to Alice 4 while Bob is offline", function(){
		return alice.run(function(test){
			ref.put("Alice 4");
			setTimeout(test.async(), 500);
		});
	});

	it("Scenario 3: Bob comes back online (no refresh, no new ref.on) and converges to Alice 4", function(){
		return again.bob2.run(function(test){
			var done = test.async();
			var finished = false;
			var timer = setTimeout(function(){
				if(!finished){
					finished = true;
					test.fail("Offline Bob stayed stuck after reconnect: " + JSON.stringify(window.val));
				}
			}, 10000);
			if(window._RealWS){
				window.WebSocket = window._RealWS;
				delete window._RealWS;
			}
			// Do NOT call ref.on() again — verify the original subscription receives Alice 4!
			try{ window.dispatchEvent(new Event('online')); }catch(e){}
			(function wait(){
				if(finished){ return }
				if("Alice 4" === window.val){
					finished = true;
					clearTimeout(timer);
					return setTimeout(done, 300);
				}
				setTimeout(wait, 50);
			}());
		});
	});

	it("All finished!", function(done){
		console.log("Done! Cleaning things up...");
		setTimeout(function(){
			done();
		}, 1000);
	});

	after("Everything shut down.", function(){
		require('./util/open').cleanup();
		return relays.run(function(){
			process.exit();
		});
	});
});
