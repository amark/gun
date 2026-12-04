;(function(){

// Valid values are a subset of JSON: null, binary, number (!Infinity), text,
// or a soul relation. Arrays need special algorithms to handle concurrency,
// so they are not supported directly. Use an extension that supports them if
// needed but research their problems first.
require('./shim');
var has = Object.prototype.hasOwnProperty, protoOf = Object.getPrototypeOf, objProto = Object.prototype, tag = (typeof Symbol !== 'undefined') && Symbol.toStringTag, u;
function link(v){ var s = v['#'], k, p;
	if('string' !== typeof s || !s || !has.call(v, '#')){ return false }
	if((u !== v._ && has.call(v, '_')) || (u !== v['>'] && has.call(v, '>'))){ return false }
	if(protoOf ? (((p = protoOf(v)) !== objProto && p !== null) || (tag && v[tag])) && !Object.plain(v) : !Object.plain(v)){ return false }
	for(k in v){ if('#' !== k && has.call(v, k)){ return false }}
	return s;
}
module.exports = function(v){
  // "deletes", nulling out keys.
  return v === null ||
	"string" === typeof v ||
	"boolean" === typeof v ||
	// we want +/- Infinity to be, but JSON does not support it, sad face.
	// can you guess what v === v checks for? ;)
	("number" === typeof v && v != Infinity && v != -Infinity && v === v) ||
	(!!v && "object" === typeof v && link(v));
}
	
}());