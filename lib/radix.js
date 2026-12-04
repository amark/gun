;(function(){

	function Radix(){
		var radix = function(key, val, t){
			radix.unit = 0;
			var first = !t, i, l, k, at, tmp;
			if(first && u !== val){ 
				radix.last = (''+key < radix.last)? radix.last : ''+key;
				drop(radix.$);
			}
			t = t || radix.$ || (radix.$ = Object.create(null));
			while(true){
				if(!key && Object.keys(t).length){ return t }
				key = ''+key;
				i = 0; l = key.length-1; k = key[i]; at = u; tmp = u;
				while((!(hasOwn.call(t, k) && (at = t[k])) || 'object' !== typeof at || at === proto) && i < l){
					k += key[++i];
				}
				if(at && (!hasOwn.call(t, k) || 'object' !== typeof at || at === proto)){ at = u; }
				if(!at){
					if(!each(t, function(r, s){
						var ii = 0, kk = '';
						if((s||'').length){ while(ii < s.length && s[ii] == key[ii]){
							kk += s[ii++];
						} }
						if(kk){
							if(u === val){
								if(ii <= l){ return }
								set(tmp || (tmp = Object.create(null)), s.slice(ii), r);
								return r;
							}
							var __ = Object.create(null);
							set(__, s.slice(ii), r);
							ii = key.slice(ii);
							('' === ii)? (__[''] = val) : (set(__, ii, Object.create(null))[''] = val);
							set(t, kk, __);
							if(Radix.debug && 'undefined' === ''+kk){ console.log(0, kk); debugger }
							delete t[s];
							drop(t);
							return true;
						}
					})){
						if(u === val){ return; }
						var nxt = (hasOwn.call(t, k) && t[k] && 'object' === typeof t[k] && t[k] !== proto) ? t[k] : (drop(t), set(t, k, Object.create(null)));
						nxt[''] = val;
						if(Radix.debug && 'undefined' === ''+k){ console.log(1, k); debugger }
					}
					if(u === val){
						return tmp;
					}
					return;
				}
				if(i == l){
					if(u === val){ return (u === (tmp = at['']))? at : ((radix.unit = 1) && tmp) }
					at[''] = val;
					return;
				}
				if(u !== val){ drop(at); }
				key = key.slice(++i);
				t = at;
			}
		}
		return radix;
	};

	function keys(t, rev){
		var s = sort ? sort.get(t) : (sym ? t[sym] : null);
		if(!s){
			s = Object.keys(t).sort();
			if(sort){ sort.set(t, s); }
			else if(sym){ Object.defineProperty(t, sym, { value: s, configurable: true, writable: true }); }
		}
		return rev ? s.slice(0).reverse() : s;
	}

	Radix.map = function rap(radix, cb, opt, pre){
		var t = ('function' == typeof radix)? radix.$ || Object.create(null) : radix;
		if(!t){ return }
		if('string' == typeof t || 'number' == typeof t || 'boolean' == typeof t){ if(Radix.debug){ throw ['BUG:', radix, cb, opt, pre] } return; }
		pre = pre || [];
		opt = (true === opt)? {branch: true} : (opt || {});
		var rev = opt.reverse, start = opt.start, end = opt.end, END = '\uffff';
		var hs = u !== start, he = u !== end, br = opt.branch;
		var st = [{ t: t, k: keys(t, rev), i: 0, b: pre.length ? pre.join('') : '', m: 0 }];
		while(st.length){
			var f = st[st.length - 1], key, tree, pt, tmp, yes;
			if(f.m){
				key = f.k[f.i - 1]; tree = f.t[key]; pt = f.b + key;
				f.m = 0;
				pre.pop();
				if(u !== (tmp = tree[''])){
					yes = 1;
					if(hs && pt < (start||'')){ yes = 0 }
					if(he && pt > (end || END)){ yes = 0 }
					if(yes && u !== (tmp = cb(tmp, pt, key, pre))){ return tmp }
				} else
				if(br && u !== (tmp = cb(u, pt, key, pre))){ return tmp }
				continue;
			}
			if(f.i >= f.k.length){
				st.pop();
				if(st.length && !rev){ pre.pop(); }
				continue;
			}
			key = f.k[f.i++]; tree = f.t[key];
			if(!tree || '' === key || tree === proto){ continue }
			pt = f.b + key;
			if(hs && pt < (start||'').slice(0, pt.length)){ continue }
			if(he && (end || END) < pt){ continue }
			if(rev){ // children must be checked first when going in reverse.
				f.m = 1;
				pre.push(key);
				if('object' === typeof tree){ st.push({ t: tree, k: keys(tree, rev), i: 0, b: pt, m: 0 }); }
				continue;
			}
			if(u !== (tmp = tree[''])){
				yes = 1;
				if(hs && pt < (start||'')){ yes = 0 }
				if(he && pt > (end || END)){ yes = 0 }
				if(yes && u !== (tmp = cb(tmp, pt, key, pre))){ return tmp }
			} else
			if(br && u !== (tmp = cb(u, pt, key, pre))){ return tmp }
			if('object' === typeof tree){
				pre.push(key);
				st.push({ t: tree, k: keys(tree, rev), i: 0, b: pt, m: 0 });
			}
		}
	};

	(function(name, exports){
		if(typeof window !== "undefined"){
			window[name] = window[name]||exports;
		} 
		try{ module.exports = exports }catch(e){}
	})("Radix",Radix);
	var proto = Object.prototype, hasOwn = proto.hasOwnProperty;
	var sort = ('undefined' !== typeof WeakMap) ? new WeakMap() : null;
	var sym = (!sort && 'function' === typeof Symbol) ? Symbol('sort') : null;
	function drop(o){ if(!o){ return } if(sort){ sort.delete(o) } else if(sym && o[sym]){ delete o[sym] } }
	function set(o, k, v){ if('__proto__' === k){ Object.defineProperty(o, k, {value: v, writable: true, enumerable: true, configurable: true}) } else { o[k] = v } return v }
	var each = Radix.object = function(o, f, r){
		for(var k in o){
			if(!(o.hasOwnProperty === hasOwn ? o.hasOwnProperty(k) : hasOwn.call(o, k))){ continue }
			if((r = f(o[k], k)) !== u){ return r }
		}
	}, u;
	
}());
