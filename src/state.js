;(function(){

require('./shim');
function State(){
	var t = +new Date;
	if(last < t){
		return N = 0, last = t + State.drift;
	}
	return last = t + ((N += 1) / D) + State.drift;
}
State.drift = 0;
var NI = -Infinity, N = 0, D = 999, last = NI, u; // WARNING! In the future, on machines that are D times faster than 2016AD machines, you will want to increase D by another several orders of magnitude so the processing speed never out paces the decimal resolution (increasing an integer effects the state accuracy).
var has = Object.prototype.hasOwnProperty, P = '__proto__', T = true;
function set(o, k, v){ if(P === k){ Object.defineProperty(o,k, {value:v, writable:T, enumerable:T, configurable: T}) } else { o[k] = v } };
State.is = function(n, k, o){ // convenience function to get the state on a key on a node and return it.
	var tmp = (k && n && n._ && n._['>']) || o, s;
	if(!tmp){ return }
	return (num(s = tmp[k]) && has.call(tmp, k))? s : NI;
}
State.ify = function(n, k, s, v, soul){ // put a key's state on a node.
	n = n || {};
	var meta = (n._ && has.call(n, '_')) ? n._ : (n._ = {}); // safety check or init.
	if(soul){ meta['#'] = soul } // set a soul if specified.
	var tmp = (meta['>'] && has.call(meta, '>')) ? meta['>'] : (meta['>'] = {}); // grab the states data.
	if(u !== k && k !== '_'){
		/*FAST PATH*/if(P === k){ num(s) && set(tmp, k, s); (u !== v) && set(n, k, v) }else{
		if(num(s)){ tmp[k] = s }
		if(u !== v){ n[k] = v }}
	}
	return n;
}
function num(s){ return 'number' == typeof s && (s - s === 0) }
module.exports = State;
	
}());