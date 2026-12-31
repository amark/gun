;(function(){

// request / response module, for asking and acking messages.
var onto = require('./onto'); // depends upon onto!
module.exports = function Ask(){ var on = { on: onto, tag: Object.create(null) }; return function ask(cb, as){
	if(!('function' == typeof cb)){
		if(!cb){ return }
		var id = ('string' == typeof cb)? cb : ('object' == typeof cb && 'string' == typeof cb['#'] && has.call(cb, '#') && cb['#']);
		if(!id){ return }
		var tmp = on.tag[id];
		if(!tmp){ return }
		if(as){
			tmp = on.on(id, as);
			clearTimeout(tmp.err);
			if(on.tag[id]){ tmp.err = setTimeout(function(){ tmp.off() }, (this && this.opt && this.opt.lack) || 9000); }
		}
		return true;
	}
	var id = (as && 'string' == typeof as['#'] && as['#'] && has.call(as, '#') && as['#']) || random(9);
	if(!cb){ return id }
	var to = on.on(id, cb, as);
	to.err = to.err || setTimeout(function(){
		var fn = to.next; if(to.off()){ return }
		fn.call(to, {err: "Error: No ACK yet.", lack: true});
	}, (this && this.opt && this.opt.lack) || 9000);
	return id;
}}
var has = Object.prototype.hasOwnProperty, random = String.random || function(){ return Math.random().toString(36).slice(2) }
	
}());