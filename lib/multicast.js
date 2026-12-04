var Gun = (typeof window !== "undefined")? window.Gun : require('../gun'), env;
try{ env = require('./env') }catch(e){}
var get = env ? function(k){ return env[k] } : function(){};

Gun.on('create', function(root){
	this.to.next(root);
	var opt = root.opt;
	if(false === opt.multicast){ return }
	if('false' === '' + get('MULTICAST')){ return }

	var udp = opt.multicast = ('object' === typeof opt.multicast && opt.multicast) ? opt.multicast : {};
	udp.address = udp.address || '233.255.255.255';
	udp.pack = udp.pack || 50000; // UDP messages limited to 65KB.

	var noop = function(){}, dgram, socket, timer, done, tmp;
	var pid = '2' + Math.random().toString().slice(-8);
	var mesh = opt.mesh = opt.mesh || Gun.Mesh(root);

	try{ dgram = require('dgram') }catch(e){ return }
	udp.close = function(){ done = 1; if(timer){ clearInterval(timer); timer = 0 } try{ socket && socket.close() }catch(e){} };
	if(opt.web && 'function' === typeof opt.web.once){ opt.web.once('close', udp.close) }

	var tmpAddr;
	if(udp.port){ bind() }
	else if(opt.web && opt.web.address && (tmpAddr = opt.web.address()) && (tmp = tmpAddr.port)){ udp.port = tmp; bind() }
	else if(opt.web && 'function' === typeof opt.web.once && !opt.web.listening){ opt.web.once('listening', bind) }
	else { bind() }
	return;

	function bind(){
		if(done){ return } done = 1;
		var a = opt.web && opt.web.address && opt.web.address();
		udp.port = +(udp.port || (a && a.port) || opt.port || get('PORT') || 0) || 8765;
		socket = dgram.createSocket({type: 'udp4', reuseAddr: true});
		socket.on('error', noop);
		socket.bind({port: udp.port, exclusive: true}, function(){ try{
			socket.setBroadcast(true);
			socket.setMulticastTTL(128);
		}catch(e){} });

		socket.on('listening', function(){
			try{ socket.addMembership(udp.address) }catch(e){ console.error(e); return }
			udp.peer = {id: udp.address + ':' + udp.port, wire: socket};
			udp.peer.say = function(raw){
				var buf = Buffer.from(raw, 'utf8');
				if(udp.pack <= buf.length){ return } // message too big!!!
				socket.send(buf, 0, buf.length, udp.port, udp.address, noop);
			};
			Gun.log.once('multi', 'Multicast on ' + udp.peer.id);
		});

		socket.on('message', function(raw, info){ try{
			if(!raw){ return }
			raw = raw.toString('utf8');
			if('2' === raw[0]){ return check(raw, info) } // '2' prefix marks a peer discovery beacon (line 16), not JSON DAM data ('{'/'[').
			opt.mesh.hear(raw, udp.peer);
		}catch(e){} });

		timer = setInterval(check, 1000);
		timer && timer.unref && timer.unref();
	}

	function say(msg){
		this.to.next(msg);
		if(!udp.peer){ return }
		mesh.say(msg, udp.peer);
	}

	function check(id, info){ var tmp;
		if(!udp.peer){ return }
		if(!id){
			id = check.id = check.id || Buffer.from(pid, 'utf8');
			socket.send(id, 0, id.length, udp.port, udp.address, noop);
			return;
		}
		if((tmp = root.stats) && (tmp = tmp.gap) && info){ (tmp.near || (tmp.near = Object.create(null)))[info.address] = info.port || 1 } // STATS!
		if(check.on || id === pid){ return }
		root.on('out', check.on = say);
	}
});
