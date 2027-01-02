;(function(){

var Gun = require('./root');
Gun.Mesh = require('./mesh');

Gun.on('opt', function(root){
	this.to.next(root);
	if(root.once){ return }
	var opt = root.opt;
	if(false === opt.WebSocket){ return }

	var env = Gun.window || {};
	var websocket = opt.WebSocket || env.WebSocket || env.webkitWebSocket || env.mozWebSocket;
	if(!websocket){ return }
	opt.WebSocket = websocket;

	var mesh = opt.mesh = opt.mesh || Gun.Mesh(root);
	mesh.fix = mesh.fix || function(s, k, w, v, p, at){
		if(!p || !p.url || u === v || 'number' !== typeof w || (at && !root.dup.s[at])){ return }
		var dk = 'h|' + (p.id || p.url) + '|' + s + '|' + k + '|' + w;
		if(root.dup.check(dk)){ return }
		root.dup.track(dk);
		var g = Object.create(null);
		g[s] = Gun.state.ify({}, k, w, v, s);
		mesh.say({put: g}, p);
	};
	mesh.fix.say = mesh.fix.say || function(id, msg, dt){
		if(msg.get && 'string' === typeof msg.get['#']){ dt.ask = msg.get }
	};
	mesh.fix.hear = mesh.fix.hear || function(msg, p){
		var at = msg['@'], ask, s, k, n;
		if(!at || !p || !p.url || u !== msg.put || msg.err || u !== msg.ok || !(ask = (root.dup.s[at] || '').ask) || !(n = root.graph && root.graph[s = ask['#']])){ return }
		if('string' === typeof (k = ask['.'])){ return mesh.fix(s, k, Gun.state.is(n, k), n[k], p, at) }
		Object.keys(n).forEach(function(x){ if('_' !== x){ mesh.fix(s, x, Gun.state.is(n, x), n[x], p, at) } });
	};

	var wired = mesh.wire || opt.wire;
	mesh.wire = opt.wire = open;
	function open(peer){ try{
		if(!peer || !peer.url){ return wired && wired(peer) }
		var url = peer.url.replace(/^http/, 'ws');
		var wire = peer.wire = new opt.WebSocket(url);
		wire.onclose = function(){
			clearTimeout(peer.ping); peer.ping = 0;
			wire.onclose = wire.onerror = wire.onopen = wire.onmessage = null;
			if(peer.wire === wire){ peer.wire = null; }
			reconnect(peer);
			opt.mesh.bye(peer);
		};
		wire.onerror = function(err){
			reconnect(peer);
		};
		wire.onopen = function(){
			clearTimeout(peer.ping); peer.ping = 0;
			delete peer.retry;
			opt.mesh.hi(peer);
		}
		wire.onmessage = function(msg){
			clearTimeout(peer.ping); peer.ping = 0;
			if(!msg){ return }
			opt.mesh.hear(msg.data || msg, peer);
		};
		return wire;
	}catch(e){ opt.mesh.bye(peer) }}

	setTimeout(function(){ !opt.super && root.on('out', {dam:'hi'}) },1); // it can take a while to open a socket, so maybe no longer lazy load for perf reasons?

	var wait = 2 * 999;
	function reconnect(peer){
		clearTimeout(peer.defer);
		if(!opt.peers[peer.url]){ return }
		if(doc && peer.retry <= 0){ return }
		peer.retry = (peer.retry || opt.retry+1 || 60) - ((-peer.tried + (peer.tried = +new Date) < wait*4)?1:0);
		peer.defer = setTimeout(function to(){
			if(doc && peer.retry <= 0){ return }
			if(doc && doc.hidden){ return peer.defer = setTimeout(to,wait) }
			open(peer);
		}, wait);
	}
	var doc = (''+u !== typeof document) && document;
	function drop(p, w){
		clearTimeout(p.ping); p.ping = 0;
		if(w){ w.onclose = w.onerror = w.onopen = w.onmessage = null; try{ w.close() }catch(e){} }
		if(p.wire === w){ p.wire = null }
		opt.mesh.bye(p);
		delete p.retry; clearTimeout(p.defer); open(p);
	}
	function probe(p, w){
		clearTimeout(p.ping);
		p.ping = setTimeout(function(){ if(p.wire === w){ drop(p, w) } }, wait);
		try{ opt.mesh.say({dam: '?', pid: root.opt.pid}, p) }catch(e){ drop(p, w) }
	}
	function wake(eve){
		if(doc && doc.hidden){ return }
		Object.keys(opt.peers || '').forEach(function(id){
			var p = opt.peers[id], w = p && p.wire;
			if(!p || !p.url){ return }
			if(eve && eve.persisted && w){ return drop(p, w) }
			if(w && 1 === w.readyState){ return probe(p, w) }
			if(w && 0 === w.readyState){ return }
			delete p.retry; clearTimeout(p.defer); open(p);
		});
	}
	doc && doc.addEventListener && doc.addEventListener('visibilitychange', wake);
	env && env.addEventListener && (env.addEventListener('focus', wake), env.addEventListener('online', wake), env.addEventListener('pageshow', wake));
});
var noop = function(){}, u;
	
}());