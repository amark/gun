;(function(){
// JSON: JavaScript Object Notation
// YSON: Yielding javaScript Object Notation
var yson = {}, u, sI = setTimeout.turn || (typeof setImmediate != ''+u && setImmediate) || setTimeout;

var ctrl = /[\x00-\x1f]/; // safe: single char class, O(n)
yson.parseAsync = function(text, done, revive, M){
	if('string' != typeof text){ var raw; try{ raw = JSON.parse(text) }catch(e){ return done(e) } return done(u, raw) }
	var ctx = Object.create(null); ctx.i = 0; ctx.text = text; ctx.done = done; ctx.l = text.length; ctx.up = [];
	//M = 1024 * 1024 * 100;
	//M = M || 1024 * 64;
	M = M || 1024 * 32;
	parse();
	function parse(){
		//var S = +new Date;
		var s = ctx.text;
		var i = ctx.i, l = ctx.l, j = 0;
		var w = ctx.w, b, tmp, err;
		try{
		while(j++ < M){
			var c = s[i++];
			if(i > l){
				ctx.end = true;
				break;
			}
			if(w){
				i = s.indexOf('"', i-1);
				if(i < 0){ throw new SyntaxError('Unterminated string in JSON') }
				c = s[i];
				tmp = 0; while('\\' == s[i-(++tmp)]){}; tmp = !(tmp % 2);//tmp = ('\\' == s[i-1]); // json is stupid
				b = b || tmp;
				if('"' == c && !tmp){
					w = u;
					tmp = ctx.s;
					if(ctx.a){
						tmp = s.slice(ctx.sl, i);
						if(ctrl.test(tmp)){ throw new SyntaxError('Bad control character in string literal') }
						if(b || (1+tmp.indexOf('\\'))){ tmp = JSON.parse('"'+tmp+'"') } // escape + unicode :( handling
						if(ctx.at instanceof Array){
							ctx.at.push(ctx.s = tmp);
						} else {
							if(!ctx.at){ ctx.end = j = M; tmp = u }
							set(ctx.at||{}, ctx.s, tmp);
						}
						ctx.s = u;
						ctx.cm = 2;
					} else {
						ctx.s = s.slice(ctx.sl, i);
						if(ctrl.test(ctx.s)){ throw new SyntaxError('Bad control character in string literal') }
						if(b || (1+ctx.s.indexOf('\\'))){ ctx.s = JSON.parse('"'+ctx.s+'"'); } // escape + unicode :( handling
					}
					ctx.a = b = u;
				}
				++i;
			} else {
				switch(c){
				case '"':
					if(ctx.at && (!ctx.up.length || (!ctx.a && (u !== ctx.s || 2 === ctx.cm || ctx.at instanceof Array)))){ throw new SyntaxError('Unexpected string in JSON') } // no comma or colon before it.
					if(ctx.a && ctx.ai < i-1 && s.slice(ctx.ai, i-1).trim()){ throw new SyntaxError('Unexpected string in JSON') }
					ctx.sl = i;
					w = true;
					break;
				case ':':
					if(u === ctx.s || ctx.a || ctx.at instanceof Array){ throw new SyntaxError('Unexpected token :') }
					ctx.ai = i;
					ctx.a = true;
					ctx.cm = 0;
					break;
				case ',':
					if(!ctx.up.length){ throw new SyntaxError('Unexpected token ,') }
					if(ctx.a){
						if(tmp = s.slice(ctx.ai, i-1)){
							if(u !== (tmp = val(tmp))){
								if(ctx.at instanceof Array){
									ctx.at.push(tmp);
								} else {
									set(ctx.at, ctx.s, tmp); ctx.s = u;
								}
								ctx.cm = 2;
							} else if(!(ctx.at instanceof Array)){
								throw new SyntaxError('Unexpected token ,');
							}
						} else if(!(ctx.at instanceof Array)){
							throw new SyntaxError('Unexpected token ,');
						}
					}
					if(2 !== ctx.cm){ throw new SyntaxError('Unexpected token ,') }
					ctx.cm = 1;
					ctx.a = u;
					if(ctx.at instanceof Array){
						ctx.a = true;
						ctx.ai = i;
					}
					break;
				case '{':
					if(ctx.at && (!ctx.a || !ctx.up.length)){ throw new SyntaxError('Unexpected token {') }
					if((tmp = ctx.at? ctx.ai : 0) < i-1 && s.slice(tmp, i-1).trim()){ throw new SyntaxError('Unexpected token {') } // text before it is not JSON.
					ctx.up.push(ctx.at||(ctx.at = {}));
					if(ctx.at instanceof Array){
						ctx.at.push(ctx.at = {});
					} else
					if(u !== (tmp = ctx.s)){
						ctx.at = set(ctx.at, tmp, {});
						ctx.s = u;
					}
					ctx.a = u;
					ctx.cm = 0;
					break;
				case '}':
					if(!ctx.up.length || ctx.at instanceof Array || (u !== ctx.s && !ctx.a)){ throw new SyntaxError('Unexpected token }') }
					if(ctx.a){
						if(tmp = s.slice(ctx.ai, i-1)){
							if(u !== (tmp = val(tmp))){
								if(!ctx.at){ ctx.end = j = M; tmp = u }
								set(ctx.at||{}, ctx.s, tmp); ctx.s = u;
								ctx.cm = 2;
							} else {
								throw new SyntaxError('Unexpected token }');
							}
						} else {
							throw new SyntaxError('Unexpected token }');
						}
					}
					if(1 === ctx.cm){ throw new SyntaxError('Unexpected token }') }
					ctx.a = u;
					ctx.cm = 2;
					ctx.at = ctx.up.pop();
					break;
				case '[':
					if(ctx.at && (!ctx.a || !ctx.up.length)){ throw new SyntaxError('Unexpected token [') }
					if((tmp = ctx.at? ctx.ai : 0) < i-1 && s.slice(tmp, i-1).trim()){ throw new SyntaxError('Unexpected token [') } // text before it is not JSON.
					if(ctx.at instanceof Array){
						ctx.up.push(ctx.at);
						ctx.at.push(ctx.at = []);
					} else
					if(u !== (tmp = ctx.s)){
						ctx.up.push(ctx.at);
						ctx.at = set(ctx.at, tmp, []);
						ctx.s = u;
					} else
					if(!ctx.at){
						ctx.up.push(ctx.at = []);
					}
					ctx.a = true;
					ctx.ai = i;
					ctx.cm = 0;
					break;
				case ']':
					if(!ctx.up.length || !(ctx.at instanceof Array)){ throw new SyntaxError('Unexpected token ]') }
					if(ctx.a){
						if(tmp = s.slice(ctx.ai, i-1)){
							if(u !== (tmp = val(tmp))){
								if(ctx.at instanceof Array){
									ctx.at.push(tmp);
								} else {
									set(ctx.at, ctx.s, tmp); ctx.s = u;
								}
								ctx.cm = 2;
							}
						}
					}
					if(1 === ctx.cm){ throw new SyntaxError('Unexpected token ]') }
					ctx.a = u;
					ctx.cm = 2;
					ctx.at = ctx.up.pop();
					break;
				default:
					if(ctx.at && (!ctx.a || !ctx.up.length) && ' ' !== c && '\t' !== c && '\r' !== c && '\n' !== c){
						throw new SyntaxError('Unexpected token ' + c);
					}
				}
			}
		}
		}catch(e){ err = e; }
		if(err){ ctx.end = true; return ctx.done(err); }
		ctx.i = i;
		ctx.w = w;
		if(ctx.end){
			if(w || ctx.up.length){ return ctx.done(new SyntaxError('Unexpected end of JSON input')) }
			tmp = ctx.at;
			if(u === tmp){
				try{ tmp = JSON.parse(text)
				}catch(e){ return ctx.done(e) }
			}
			ctx.done(u, tmp);
		} else {
			(setTimeout.turn || sI)(parse);
		}
	}
}
var num = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/; // safe: disjoint optional parts, O(n)
function val(s){
	s = s.trim();
	if(!s){ return }
	if('true' == s){
		return true;
	}
	if('false' == s){
		return false;
	}
	if('null' == s){
		return null;
	}
	if(num.test(s)){
		var n = +s;
		if(isFinite(n)){ return n }
	}
	throw new SyntaxError('Invalid JSON value: ' + s.slice(0, 32));
}
function set(o, k, v){ if('__proto__' === k){ Object.defineProperty(o, k, {value: v, writable: true, enumerable: true, configurable: true}) } else { o[k] = v; } return v }

yson.stringifyAsync = function(data, done, replacer, space, ctx){
	//try{done(u, JSON.stringify(data, replacer, space))}catch(e){done(e)}return;
	ctx = ctx || Object.create(null);
	ctx.text = ctx.text || "";
	var at = Object.create(null); at.d = data; ctx.at = at;
	ctx.done = done;
	ctx.i = 0;
	ify();
	function ify(){
		var err, j = 0;
		try{
		while(1){
			var at = ctx.at, data = at.d, add = '', tmp, p;
			if(at.i && (at.i - at.j) > 0){ add += ',' }
			if(u !== (tmp = at.k)){ add += JSON.stringify(tmp) + ':' } //'"'+tmp+'":' } // only if backslash
			if(data && ('object' === typeof data || 'function' === typeof data) && 'function' === typeof data.toJSON){
				data = data.toJSON(at.k);
			}
			switch(typeof data){
			case 'boolean':
				add += ''+data;
				break;
			case 'string':
				add += JSON.stringify(data); //ctx.text += '"'+data+'"';//JSON.stringify(data); // only if backslash
				break;
			case 'number':
				add += (isFinite(data)? data : 'null');
				break;
			case 'object':
				if(!data){
					add += 'null';
					break;
				}
				if(data instanceof Array){
					for(p = at; p; p = p.up){ if(p.as === data){ throw new TypeError('Circular JSON') } }
					add += '[';
					tmp = Object.create(null); tmp.i = -1; tmp.as = data; tmp.up = at; tmp.j = 0;
					tmp.l = data.length;
					ctx.at = at = tmp;
					break;
				}
				for(p = at; p; p = p.up){ if(p.as === data){ throw new TypeError('Circular JSON') } }
				add += '{';
				tmp = Object.create(null); tmp.i = -1; tmp.ok = Object.keys(data).sort(); tmp.as = data; tmp.up = at; tmp.j = 0;
				tmp.l = tmp.ok.length;
				ctx.at = at = tmp;
				break;
			case 'function':
			case 'undefined':
			case 'symbol':
				if(at.as instanceof Array){
					add += 'null';
					break;
				}
			default: // handle wrongly added leading `,` if previous item not JSON-able.
				add = '';
				at.j++;
			}
			ctx.text += add;
			while(1+at.i >= at.l){
				ctx.text += (at.ok? '}' : ']');
				at = ctx.at = at.up;
			}
			if(++at.i < at.l){
				if(tmp = at.ok){
					at.d = at.as[at.k = tmp[at.i]];
				} else {
					at.d = at.as[at.i];
				}
				if(++j < 9){ continue }
				(setTimeout.turn || sI)(ify);
				return;
			}
			break;
		}
		}catch(e){ err = e; }
		if(err){ return ctx.done(err); }
		ctx.done(u, ctx.text);
	}
}
if(typeof window != ''+u){ window.YSON = yson }
try{ if(typeof module != ''+u){ module.exports = yson } }catch(e){}
if(typeof JSON != ''+u){
	JSON.parseAsync = yson.parseAsync;
	JSON.stringifyAsync = yson.stringifyAsync;
}

}());