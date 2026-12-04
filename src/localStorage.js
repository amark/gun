;(function(){

var Gun = require('./root');

var noop = function(){}, no = Object.create(null), cache = Object.create(null), has = Object.prototype.hasOwnProperty, u;

Gun.on('create', function lg(root){
	this.to.next(root);
	var opt = root.opt, graph = root.graph, acks = [], disk, to, size, stop, lS, tmp;
	if(false === opt.localStorage){ return }
	try{lS = localStorage}catch(e){};
	var store = ((tmp=opt.localStorage) && tmp.setItem && tmp) || lS || (Gun.window && (function(){ Gun.log("Warning: No localStorage exists to persist data to!"); return {setItem: function(k,v){this[k]=v}, removeItem: function(k){delete this[k]}, getItem: function(k){return this[k]}} }()));
	if(!store){ return }
	var parse = opt.parseAsync || JSON.parseAsync || function(t,cb,r){ var u; try{ cb(u, JSON.parse(t,r)) }catch(e){ cb(e) } }, json = opt.stringifyAsync || JSON.stringifyAsync || function(v,cb,r,s){ var u; try{ cb(u, JSON.stringify(v,r,s)) }catch(e){ cb(e) } };

	opt.prefix = opt.file || 'gun/';
	try{
		tmp = cache[opt.prefix];
		if(!tmp){
			tmp = Object.create(null);
			var loaded = JSON.parse(size = store.getItem(opt.prefix));
			if(loaded && 'object' == typeof loaded){
				Object.keys(loaded).forEach(function(k){ tmp[k] = loaded[k] });
			}
			cache[opt.prefix] = tmp;
		}
		disk = tmp;
	}catch(e){ disk = cache[opt.prefix] = Object.create(null); }
	size = (size||'').length;

	root.on('get', function(msg){
		this.to.next(msg);
		var lex = msg.get, soul, data, tmp, u;
		if(!lex || 'string' != typeof (soul = lex['#'])){ return }
		data = disk[soul] || u;
		if(data && 'string' == typeof (tmp = lex['.'])){ // pluck!
			data = (u !== data[tmp] && has.call(data, tmp)) ? Gun.state.ify({}, tmp, Gun.state.is(data, tmp), data[tmp], soul) : u;
		}
		//if(data){ (tmp = {})[soul] = data } // back into a graph.
		//setTimeout(function(){
		Gun.on.get.ack(msg, data); //root.on('in', {'@': msg['#'], put: tmp, lS:1});// || root.$});
		//}, Math.random() * 10); // FOR TESTING PURPOSES!
	});

	root.on('put', function(msg){
		this.to.next(msg); // remember to call next middleware adapter
		var put = msg.put, soul = put['#'], key = put['.'], id = msg['#'], ok = msg.ok||'', tmp; // pull data off wire envelope
		if (!(root.next || no)[soul]){ return } // fix https://github.com/amark/gun/issues/1377
		disk[soul] = Gun.state.ify(disk[soul], key, put['>'], put[':'], soul); // merge into disk object
		if(stop && size > (4999880)){ root.on('in', {'@': id, err: "localStorage max!"}); return; }
		//if(!msg['@']){ acks.push(id) } // then ack any non-ack write. // TODO: use batch id.
		if(!msg['@'] && (!msg._.via || Math.random() < (ok['@'] / ok['/']))){ acks.push(id) } // then ack any non-ack write. // TODO: use batch id.
		if(to){ return }
		to = setTimeout(flush, 9+(size / 333)); // 0.1MB = 0.3s, 5MB = 15s 
	});
	function flush(){
		if(!acks.length && ((setTimeout.turn||'').s||'').length){ setTimeout(flush,99); return; } // defer if "busy" && no saves.
		var err, ack = acks; clearTimeout(to); to = false; acks = [];
		json(disk, function(err, tmp){
			try{!err && store.setItem(opt.prefix, tmp);
			}catch(e){ err = stop = e || "localStorage failure" }
			if(err){
				Gun.log(err + " Consider using GUN's IndexedDB plugin for RAD for more storage space, https://gun.eco/docs/RAD#install");
				root.on('localStorage:error', {err: err, get: opt.prefix, put: disk});
			}
			size = tmp.length;

			//if(!err && !Object.empty(opt.peers)){ return } // only ack if there are no peers. // Switch this to probabilistic mode
			setTimeout.each(ack, function(id){
				root.on('in', {'@': id, err: err, ok: 0}); // localStorage isn't reliable, so make its `ok` code be a low number.
			},0,99);
		})
	}

});
	
}());