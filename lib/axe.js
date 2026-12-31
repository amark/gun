// I don't quite know where this should go yet, so putting it here
// what will probably wind up happening is that minimal AXE logic added to end of gun.js
// and then rest of AXE logic (here) will be moved back to gun/axe.js
// but for now... I gotta rush this out!
var Gun = (typeof window !== "undefined")? window.Gun : require('../gun'), u;
var has = Object.prototype.hasOwnProperty;
var URL_ = ('function' === typeof URL) ? URL : (function(){ try{ return require('url').URL }catch(e){} }());
Gun.on('opt', function(at){ start(at); this.to.next(at) }); // make sure to call the "next" middleware adapter.
// TODO: BUG: panic test/panic/1 & test/panic/3 fail when AXE is on.
function start(root){
	if(root.axe){ return }
	var opt = root.opt, peers = opt.peers;
	if(false === opt.axe){ return }
	if((typeof process !== "undefined") && 'false' === ''+(opt.env=process.env||'').AXE){ return }
	Gun.log.once("AXE", "AXE relay enabled!");
	var axe = root.axe = {}, tmp, id;
	var mesh = opt.mesh = opt.mesh || Gun.Mesh(root); // DAM!
	var dup = root.dup;

	mesh.way = function(msg){
		if(!msg){ return }
		//relayUp(msg); // TEMPORARY!!!
		if(msg.get){ return GET(msg) }
		if(msg.put){ return }
		fall(msg);
	}

	function GET(msg){
		if(!msg){ return }
		var via = (msg._||'').via, soul, has, tmp, ref;
		if(!via || !via.id){ return fall(msg) }
		// SUBSCRIPTION LOGIC MOVED TO GET'S ACK REPLY.
		if(!(ref = REF(msg)._)){ return fall(msg) }
		ref.asked = +new Date;
		GET.turn(msg, ref.route, 0);
	}
	GET.turn = function(msg, route, turn){
		var tmp = msg['#'], tag = dup.s[tmp], next; 
		if(!tmp || !tag){ return } // message timed out, GUN may require us to relay, tho AXE does not like that. Rethink?
		// TOOD: BUG! Handle edge case where live updates occur while these turn hashes are being checked (they'll never be consistent), but we don't want to degrade to O(N), if we know the via asking peer got an update, then we should do something like cancel these turns asking for data.
		// Ideas: Save a random seed that sorts the route, store it and the index. // Or indexing on lowest latency is probably better.
		clearTimeout(tag.lack);
		if(tag.ack && (tmp = tag['##']) && msg['##'] === tmp){ return } // hashes match, stop asking other peers!
		next = (Object.maps(route||opt.peers)).slice(turn = turn || 0);
		if(!next.length){
			if(!route){ return } // asked all peers, stop asking!
			GET.turn(msg, u, 0); // asked all subs, now now ask any peers. (not always the best idea, but stays )
			return;
		}
		setTimeout.each(next, function(id){
			var peer = opt.peers[id]; turn++;
			if(!peer || !peer.wire){ route && route.delete(id); return } // bye! // TODO: CHECK IF 0 OTHER PEERS & UNSUBSCRIBE
			if(mesh.say(msg, peer) === false){ return } // was self
			if(0 == (turn % 3)){ return 1 }
		}, function(){
			tag['##'] = msg['##']; // should probably set this in a more clever manner, do live `in` checks ++ --, etc. but being lazy for now. // TODO: Yes, see `in` TODO, currently this might match against only in-mem cause no other peers reply, which is "fine", but could cause a false positive.
			tag.lack = setTimeout(function(){ GET.turn(msg, route, turn) }, 25);
		}, 3);
	}
	function fall(msg){ mesh.say(msg, opt.peers) }
	function REF(msg){
		var ref = '', soul, has, tmp;
		if(!msg || !msg.get){ return ref }
		if('string' == typeof (soul = msg.get['#'])){ ref = root.$.get(soul) }
		if('string' == typeof (tmp = msg.get['.'])){ has = tmp } else { has = '' }

		var via = (msg._||'').via, sub = (via.sub || (via.sub = new Object.Map)); (sub.get(soul) || (sub.set(soul, tmp = new Object.Map) && tmp)).set(has, 1); // {soul: {'':1, has: 1}} // TEMPORARILY REVERT AXE TOWER TYING TO SUBSCRIBING TO EVERYTHING. UNDO THIS!
		via.id && ref._ && (ref._.route || (ref._.route = new Object.Map)).set(via.id, via); // SAME AS ^

		return ref;
	}
	function LEX(lex){ return (lex = lex || '')['='] || lex['*'] || lex['>'] || lex }
	
	root.on('in', function(msg){ var to = this.to, tmp;
		if((tmp = msg['@']) && (tmp = dup.s[tmp])){
			tmp.ack = (tmp.ack || 0) + 1; // count remote ACKs to GET. // TODO: If mismatch, should trigger next asks.
			if(tmp.it && tmp.it.get && msg.put){ // WHEN SEEING A PUT REPLY TO A GET...
				var get = tmp.it.get||'', ref = REF(tmp.it)._, via = (tmp.it._||'').via||'', sub;
				if(via && ref){ // SUBSCRIBE THE PEER WHO ASKED VIA FOR IT:
					//console.log("SUBSCRIBING", Object.maps(ref.route||''), "to", LEX(get['#']));
					via.id && (ref.route || (ref.route = new Object.Map)).set(via.id, via);
					sub = (via.sub || (via.sub = new Object.Map));
					ref && (sub.get(LEX(get['#'])) || (sub.set(LEX(get['#']), sub = new Object.Map) && sub)).set(LEX(get['.']), 1); // {soul: {'':1, has: 1}}

					via = (msg._||'').via||'';
					if(via){ // BIDIRECTIONAL SUBSCRIBE: REPLIER IS NOW SUBSCRIBED. DO WE WANT THIS?
						via.id && (ref.route || (ref.route = new Object.Map)).set(via.id, via);
						sub = (via.sub || (via.sub = new Object.Map));
						if(ref){
							var soul = LEX(get['#']), sift = sub.get(soul), has = LEX(get['.']);
							if(has){
								(sift || (sub.set(soul, sift = new Object.Map) && sift)).set(has, 1);
							} else
							if(!sift){
								sub.set(soul, sift = new Object.Map);
								sift.set('', 1);
							}
						}
					}
				}
			}
			if((tmp = tmp.back)){ // backtrack OKs since AXE splits PUTs up.
				setTimeout.each(Object.keys(tmp), function(id){
					to.next({'#': msg['#'], '@': id, ok: msg.ok});
				});
				return;
			}
		}
		to.next(msg);
	});

	root.on('create', function(root){
		this.to.next(root);
		var Q = {};
		root.on('put', function(msg){
			var eve = this, at = eve.as, put = msg.put, soul = put['#'], has = put['.'], val = put[':'], state = put['>'], q, tmp;
			eve.to.next(msg);
			if(msg['@']){ return } // acks send existing data, not updates, so no need to resend to others.
			if(!soul || !has){ return }
			var ref = root.$.get(soul)._, route = (ref||'').route;
			if(!route){ return }
			var skips = ref.skip || (ref.skip = Object.create(null));
			if(skips[has]){ skips[has].now = msg['#']; return }
			var entry = skips[has] = {now: msg['#'], has: has};
			entry.to = setTimeout(function(){
				delete skips[has];
				setTimeout.each(Object.maps(route), function(pid){ var peer, tmp, s = state, v = val;
					if(!(peer = route.get(pid))){ return }
					if(!peer.wire){ route.delete(pid); return } // bye!
					var sub = (peer.sub || (peer.sub = new Object.Map)).get(soul);
					if(!sub){ return }
					if(!sub.get(has) && !sub.get('')){ return }
					var put = peer.put || (peer.put = Object.create(null));
					var node = root.graph[soul];
					if(node && u !== (tmp = node[has])){
						s = state_is(node, has);
						v = tmp;
					}
					put[soul] = state_ify(put[soul], has, s, v, soul);
					tmp = dup.track(peer.next = peer.next || String.random(9));
					(tmp.back || (tmp.back = Object.create(null)))[''+(entry.now||msg['#'])] = 1;
					if(peer.to){ return }
					peer.to = setTimeout(function(){ flush(peer) }, opt.gap);
				});
			}, 9);
		});
	});

	function flush(peer){
		var msg = {'#': peer.next, put: peer.put, ok: {'@': 3, '/': mesh.near}}; // BUG: TODO: sub count!
		// TODO: what about DAM's >< dedup? Current thinking is, don't use it, however, you could store first msg# & latest msg#, and if here... latest === first then likely it is the same >< thing, so if(firstMsg['><'][peer.id]){ return } don't send.
		peer.next = peer.put = peer.to = null;
		mesh.say(msg, peer);
	}
	var state_ify = Gun.state.ify, state_is = Gun.state.is;

	function relayUp(msg){
		mesh.say(msg, axe.up);
	}

	;(function(){ // THIS IS THE UP MODULE;
		axe.up = Object.create(null);
		var hi = mesh.hear['?']; // lower-level integration with DAM! This is abnormal but helps performance.
		mesh.hear['?'] = function(msg, peer){ var p; // deduplicate unnecessary connections:
			hi(msg, peer);
			if(!peer.pid || 'string' !== typeof peer.pid){ peer.pid = u; return }
			if(peer.pid === opt.pid){ mesh.bye(peer); return } // if I connected to myself, drop.
			if(p = axe.up[peer.pid]){ // if we both connected to each other...
				if(p === peer){ return } // do nothing if no conflict,
				if(opt.pid > peer.pid){ // else deterministically sort
					p = peer; // so we will wind up choosing the same to keep
					peer = axe.up[p.pid]; // and the same to drop.
				}
				p.url = p.url || peer.url; // copy if not
				mesh.bye(peer); // drop
				axe.up[p.pid] = p; // update same to be same.
				return;
			}
			if(!peer.url){ return }
			axe.up[peer.pid] = peer;
			if(axe.stay){ axe.stay() }
		};

		// Note: AXE relies on opt.fence (from lib/fence) rather than DNS lookup/pinning (which came from earlier stash@{0} SSRF experiments), so local/LAN/mesh peers work by default while metadata/bad schemes are fenced.
		mesh.hear['opt'] = function(msg, peer){
			if(!msg || msg.ok){ return }
			if(!has.call(msg, 'opt') || !Object.plain(msg.opt) || !has.call(msg.opt, 'peers')){ return }
			var tmp = msg.opt.peers;
			if(!tmp || 'string' !== typeof tmp){ return }
			if(opt.fence && opt.fence({ url: tmp })){ return }
			if(has.call(opt.peers, tmp) || 99 <= Object.keys(axe.up).length){ return } // 99 TEMPORARILY UNTIL BENCHMARKED!
			mesh.hi({id: tmp, url: tmp, retry: 9});
			if(peer){ mesh.say({dam: 'opt', ok: 1, '@': msg['#']}, peer) }
		}

		axe.stay = function(){
			clearTimeout(axe.stay.to);
			axe.stay.to = setTimeout(function(tmp, urls){
				if(!(tmp = root.stats && root.stats.stay)){ return }
				urls = {}; Object.keys(axe.up||'').forEach(function(p){
					p = (axe.up||'')[p]; if(p.url){ urls[p.url] = {} }
				});
				(tmp.axe = tmp.axe || {}).up = urls;
			}, 1000 * 9);//1000 * 60);
		};
		setTimeout(function(tmp){
			if(!(tmp = root.stats && root.stats.stay && root.stats.stay.axe)){ return }
			if(!(tmp = tmp.up)){ return }
			if(!(tmp instanceof Array)){ tmp = Object.keys(tmp) }
			setTimeout.each(tmp||[], function(url){ mesh.hear.opt({opt: {peers: url}}) });
		},1000);
	}());

	setTimeout(function(){ require('./service')(root) },9);

	;(function(){ // THIS IS THE MOB MODULE;
		//return; // WORK IN PROGRESS, TEST FINALIZED, NEED TO MAKE STABLE.
		/*
			AXE should have a couple of threshold items...
			let's pretend there is a variable max peers connected
			mob = 10000
			if we get more peers than that...
			we should start sending those peers a remote command
			that they should connect to this or that other peer
			and then once they (or before they do?) drop them from us.
			sake of the test... gonna set that peer number to 1.
			The mob threshold might be determined by other factors,
			like how much RAM or CPU stress we have.
		*/
		opt.mob = opt.mob || parseFloat((opt.env||'').MOB) || 999999; // should be based on ulimit, some clouds as low as 10K.

		// TODO: REMINDER! lib/fence mutates mob (or axe/dam/mesh), make sure changes become abstracted so in case any code in either changes, neither has to know about each other.
		// DO: try to do the above todo, if possible, but still leave TODO for me to review.

		// handle rebalancing a mob of peers:
		root.on('hi', function(peer){
			this.to.next(peer);
			if(peer.url){ return } // I am assuming that if we are wanting to make an outbound connection to them, that we don't ever want to drop them unless our actual config settings change.
			var count = /*Object.keys(opt.peers).length ||*/ mesh.near; // TODO: BUG! This is slow, use .near, but near is buggy right now, fix in DAM.
			//console.log("are we mobbed?", opt.mob, Object.keys(opt.peers).length, mesh.near);
			if(opt.mob >= count){ return }  // TODO: Make dynamic based on RAM/CPU also. Or possibly even weird stuff like opt.mob / axe.up length?
			var peers = Object.create(null), any = 0;
			Object.keys(axe.up).forEach(function(p){
				p = axe.up[p];
				if(p && p.url && !(opt.fence && opt.fence(p))){
					peers[p.url] = {};
					any = 1;
				}
			});
			if(!any){ return }
			// TODO: BUG!!! Infinite reconnection loop happens if not enough relays, or if some are missing. For instance, :8766 says to connect to :8767 which then says to connect to :8766. To not DDoS when system overload, figure clever way to tell peers to retry later, that network does not have enough capacity?
			mesh.say({dam: 'mob', mob: count, peers: peers}, peer);
			setTimeout(function(){ mesh.bye(peer) }, 9); // something with better perf?
		});
		root.on('bye', function(peer){
			this.to.next(peer);
		});

	}());

	;(function(){ // THIS IS THE UNIVERSAL NOTIFICATION MODULE
		var email = require('./email');
		if(!email || email.err){ return } // email not installed: skip allocating state or registering tag handler
		var to = Object.create(null), key = Object.create(null);
		mesh.hear['tag'] = function(msg, peer, who){
			if(!msg){ return }
			if('string' === typeof msg.key && has.call(key, msg.key) && (who = key[msg.key])){
				var rate = ('number' === typeof msg.rate && isFinite(msg.rate) && msg.rate > 0) ? msg.rate : 1000*60*15;
				who.rate = Math.max(rate, 1000*60);
				return;
			}
			if('string' !== typeof msg.src || 'string' !== typeof msg.email || msg.email.length > 254 || msg.src.length > 2048){ return }
			if(!/^[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9.-]{1,253}\.[a-z]{2,63}$/i.test(msg.email)){ return } // safe: ReDoS-safe length <=254, single '@' anchor, no nested quantifiers
			if(peer.emailed && +new Date < peer.emailed + 1000*60*2){ mesh.say({dam:'tag',err:'too fast'},peer); return } // peer can only send notifications > 2min
			if(!URL_){ return }
			var src; try{ src = new URL_(msg.src = msg.src.trim().split(/\s/, 1)[0]); } catch(e){ return } // ReDoS-safe: length <=2048, single \s char class; throws if invalid URL.
			if('http:' !== src.protocol && 'https:' !== src.protocol){ return }
			if(!has.call(to, msg.email)){
				if(Object.keys(to).length >= 1000){ return }
				to[msg.email] = {go: Object.create(null)};
			}
			who = to[msg.email];
			if(Object.keys(who.go).length >= 100 && !has.call(who.go, '' + src)){ return }
			who.go[''+src] = 1; // we're keeping in-memory for now, maybe will "stay" to disk in future.
			peer.emailed = +new Date;
			if(who.batch){ return }
			key[who.key = Math.random().toString(36).slice(2)] = who;
			who.batch = setTimeout(function(){
				email.send({
					from: (typeof process !== 'undefined' && process.env && has.call(process.env, 'EMAIL')) ? process.env.EMAIL : undefined,
					to: msg.email,
					subject: "Notification:",
					text: 'Someone or a bot tagged you at: (⚠️ only click link if you recognize & trust it ⚠️)\n'+
						'[use #'+who.key+' to unsubscribe please mute this thread by tapping the top most "⋮" button and clicking mute]\n\n' +
						Object.keys(who.go).join('\n'), // TODO: NEEDS TO BE CPU SCHEDULED
					headers: {'message-id': '<123456789.8765@example.com>'} // hardcode id so all batches also group into the same email thread to reduce clutter.
				}, function(err, r){
					who.batch = null; who.go = Object.create(null);
					err && console.log("email TAG:", err);
				});
			}, who.rate || (1000*60*60*24)); // default to 1 day
		};
	}());
};

;(function(){
	var from = Array.from;
	Object.maps = function(o){
		if(from && o instanceof Map){ return from(o.keys()) }
		if(o instanceof Object.Map){ o = o.s }
		return Object.keys(o);
	}
	if(from){ return Object.Map = Map }
	(Object.Map = function(){ this.s = Object.create(null) }).prototype = {set:function(k,v){this.s[k]=v;return this},get:function(k){return this.s[k]},delete:function(k){delete this.s[k]}};
}());
