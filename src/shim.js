;(function(){

// Shim for generic javascript utilities.
String.random = function(l, c){
	var s = '';
	l = l || 24; // you are not going to make a 0 length random number, so no need to check type
	c = c || '0123456789ABCDEFGHIJKLMNOPQRSTUVWXZabcdefghijklmnopqrstuvwxyz';
	while(l-- > 0){ s += c.charAt(Math.floor(Math.random() * c.length)) }
	return s;
}
var has = Object.prototype.hasOwnProperty;
String.match = function(t, o){ var tmp, u;
	if('string' !== typeof t){ return false }
	if('string' == typeof o){ return t === o }
	if(!o || 'object' !== typeof o){ return false }
	if(u !== (tmp = o['=']) && has.call(o, '=')){ return t === tmp }
	if(u !== (tmp = o['*']) && has.call(o, '*')){ return 'string' === typeof tmp && t.slice(0, tmp.length) === tmp }
	var gt = (u !== (tmp = o['>']) && has.call(o, '>')) ? tmp : u;
	var lt = (u !== (tmp = o['<']) && has.call(o, '<')) ? tmp : u;
	if(u !== gt && u !== lt){
		return (t >= gt && t <= lt)? true : false;
	}
	if(u !== gt){ return t >= gt }
	if(u !== lt){ return t <= lt }
	return false;
}
String.hash = function(s, c){ // via SO
	if(typeof s !== 'string'){ return }
	    c = c || 0; // CPU schedule hashing by
	    if(!s.length){ return c }
	    for(var i=0,l=s.length,n; i<l; ++i){
	      n = s.charCodeAt(i);
	      c = ((c<<5)-c)+n;
	      c |= 0;
	    }
	    return c;
	  }
Object.plain = function(o){ return o? ('object' == typeof o && Object.prototype.toString.call(o) === '[object Object]') : false }
Object.empty = function(o, n){
	for(var k in o){ if(has.call(o, k) && (!n || -1==n.indexOf(k))){ return false } }
	return true;
}
Object.keys||(Object.keys = function(o){ var l = []; for(var k in o){ if(has.call(o, k)){ l.push(k) } } return l });
Object.create||(Object.create = function(){return {}});
Object.assign||(Object.assign = function(t){ for(var i = 1, o, k; i < arguments.length; i++){ if(o = arguments[i]){ for(k in o){ if(has.call(o, k)){ t[k] = o[k] } } } } return t });
Object.has = function(o, k){ return o && has.call(o, k) };
;(function(){
	var u, sT = setTimeout, l = 0, c = 0
	, sI = (typeof setImmediate !== ''+u && setImmediate) || (function(c,f){
		if(typeof MessageChannel == ''+u){ return sT }
		(c = new MessageChannel()).port1.onmessage = function(e){ ''==e.data && f() }
		return function(q){ f=q;c.port2.postMessage('') }
	}()), check = sT.check = sT.check || (typeof performance !== ''+u && performance)
	|| {now: function(){ return +new Date }};
	sT.hold = sT.hold || 9; // half a frame benchmarks faster than < 1ms?
	sT.poll = sT.poll || function(f){
		if((sT.hold >= (check.now() - l)) && c++ < 3333){ f(); return }
		sI(function(){ l = check.now(); f() },c=0)
	}
}());
;(function(){ // Too many polls block, this "threads" them in turns over a single thread in time.
	var sT = setTimeout, t = sT.turn = sT.turn || function(f){ 1 == s.push(f) && p(T) }
	, s = t.s = [], p = sT.poll, i = 0, f, T = function(){
		if(f = s[i++]){ f() }
		if(i == s.length || 99 == i){
			s = t.s = s.slice(i);
			i = 0;
		}
		if(s.length){ p(T) }
	}
}());
;(function(){
	var u, sT = setTimeout, T = sT.turn;
	(sT.each = sT.each || function(l,f,e,S){ S = S || 9; (function t(s,L,r){
	  if(L = (s = (l||[]).splice(0,S)).length){
	  	for(var i = 0; i < L; i++){
	  		if(u !== (r = f(s[i]))){ break }
	  	}
	  	if(u === r){ T(t); return }
	  } e && e(r);
	}())})();
}());
	
}());