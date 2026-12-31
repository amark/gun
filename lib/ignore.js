;(function(){
var fs = require('fs'), path = require('path'), has = Object.prototype.hasOwnProperty;
var sep = path.sep, cache = Object.create(null), used = 0;

function ignore(text, extra){
	var rules = parse(text);
	norm(extra, rules);
	var ends = Object.create(null), name = Object.create(null);
	var extn = false, any = false, ops = [], rest = [], neg = -1, dot = true, tail = true, i, r, s;
	var memo = Object.create(null), size = 0;
	for(i = 0; i < rules.length; i++){ if(rules[i].neg){ neg = i } }
	for(i = 0; i < rules.length; i++){
		r = rules[i];
		if(i <= neg){
			ops.push(r);
			if(!r.neg && '.' !== r.raw[0]){ dot = false }
			continue;
		}
		s = r.raw;
		if(r.seg && '*.' === s.slice(0, 2) && s.length > 2 && 0 > s.indexOf('*', 1) && 0 > s.indexOf('?') && 0 > s.indexOf('.', 2)){
			ends[s.slice(1).toLowerCase()] = 1;
			extn = true;
			continue;
		}
		if(r.seg && 0 > s.indexOf('*') && 0 > s.indexOf('?')){
			name[s.toLowerCase()] = 1;
			any = true;
			continue;
		}
		rest.push(r);
		if('.' !== r.raw[0]){ tail = false }
	}
	var need = !!(ops.length || rest.length);
	return Object.assign(Object.create(null), {
		has: function(at, file){
			if(!file || file === at.base){ return false }
			if(0 !== file.indexOf(at.pre)){ return true }
			var raw = file.slice(at.pre.length);
			return check(('/' === sep) ? raw : raw.split(sep).join('/'));
		},
		pre: function(at, tru){
			if(!tru || tru === at.base){ return '' }
			var sub = tru.slice(at.pre.length);
			return ('/' === sep) ? sub : sub.split(sep).join('/');
		},
		item: function(text, sub){
			var s = '' + (text || '');
			return check(sub ? sub + '/' + s : s);
		}
	});

	function check(rel){
		var lo = rel.toLowerCase(), v = memo[lo], j, segs;
		if(undefined !== v){ return v }
		if(!lo){ return put(lo, false) }
		if(0 > lo.indexOf('/')){
			if((extn && ends[ext(lo)]) || (any && name[lo])){ return put(lo, true) }
			return put(lo, need ? match(lo, [lo]) : false);
		}
		segs = lo.split('/');
		if(extn || any){
			for(j = 0; j < segs.length; j++){
				if((any && name[segs[j]]) || (extn && ends[ext(segs[j])])){ return put(lo, true) }
			}
		}
		return put(lo, need ? match(lo, segs) : false);
	}
	function match(rel, segs){
		var on = false, plain = ('.' !== rel[0] && 0 > rel.indexOf('/.')), j, r;
		if(ops.length && (!dot || !plain)){
			for(j = 0; j < ops.length; j++){
				r = ops[j];
				if(hit(segs, r)){ on = !r.neg }
			}
			if(on){ return true }
		}
		if(rest.length && (!tail || !plain)){
			for(j = 0; j < rest.length; j++){
				if(hit(segs, rest[j])){ return true }
			}
		}
		return false;
	}
	function put(rel, val){
		if(rel.length > 256){ return val }
		if(size >= 2048){ memo = Object.create(null); size = 0 }
		size++;
		return (memo[rel] = val);
	}
}

ignore.file = function(files, extra){
	var list = Array.isArray(files) ? files : [files], hit = '', mt = 0, sz = 0, i, st, key, txt = '', out;
	for(i = 0; i < list.length; i++){
		if(!list[i]){ continue }
		try{
			st = fs.statSync(list[i]);
			if(st && st.isFile()){ hit = list[i]; mt = +st.mtimeMs || +st.mtime || 0; sz = +st.size || 0; break }
		}catch(e){}
	}
	key = hit + '|' + mt + '|' + sz + '|' + sig(extra);
	if(cache[key]){ return cache[key] }
	if(hit){ try{ txt = fs.readFileSync(hit, 'utf8') }catch(e){ txt = '' } }
	out = ignore(txt, extra);
	if(used >= 64){ cache = Object.create(null); used = 0 }
	used++;
	return (cache[key] = out);
};

ignore.parse = parse;
ignore.glob = seg;
module.exports = ignore;

function parse(text){
	var lines = ('' + (text || '')).split('\n'), list = [], i, line, neg, dir, isSeg, r;
	for(i = 0; i < lines.length; i++){
		line = lines[i].trim();
		if(!line || '#' === line[0]){ continue }
		neg = ('!' === line[0]);
		if(neg){ line = line.slice(1) }
		if(!line){ continue }
		dir = ('/' === line.slice(-1));
		if(dir){ line = line.slice(0, -1) }
		if(0 === line.indexOf('./')){ line = line.slice(2); isSeg = false }
		else if('/' === line[0]){ line = line.slice(1); isSeg = false }
		else { isSeg = (0 > line.indexOf('/')) }
		if(!line){ continue }
		if((r = make(line, neg, isSeg, dir))){ list.push(r) }
	}
	return list;
}

function norm(extra, rules){
	if(extra){ add(extra) }
	return;

	function add(val){
		if(!val){ return }
		if('string' === typeof val){
			var list = val.split(',');
			for(var j = 0; j < list.length; j++){ one(list[j]) }
			return;
		}
		if(Array.isArray(val)){ for(var j = 0; j < val.length; j++){ add(val[j]) } return }
		if('object' === typeof val){ for(var k in val){ if(has.call(val, k) && val[k]){ one(k) } } return }
		one(val);
	}
	function one(raw){
		var s = ('' + (raw || '')).trim().toLowerCase(), r, d, p, top;
		if(!s){ return }
		if('.' === s[0] && '/' !== s[1]){
			if((r = make('*' + s, false, true, false))){ rules.push(r) }
			return;
		}
		if(0 <= s.indexOf('/') || 0 <= s.indexOf('*') || 0 <= s.indexOf('?')){
			d = ('/' === s.slice(-1));
			p = d ? s.slice(0, -1) : s;
			top = (0 === p.indexOf('./') || '/' === p[0]);
			if(0 === p.indexOf('./')){ p = p.slice(2) }
			else if('/' === p[0]){ p = p.slice(1) }
			if(p && (r = make(p, false, !top && 0 > p.indexOf('/'), d))){ rules.push(r) }
			return;
		}
		if(0 <= s.indexOf('.')){
			if((r = make(s, false, true, false))){ rules.push(r) }
			return;
		}
		if((r = make('*.' + s, false, true, false))){ rules.push(r) }
		if((r = make(s, false, true, false))){ rules.push(r) }
	}
}

function make(raw, neg, isSeg, dir){
	var s = '' + raw; if(s.normalize){ s = s.normalize('NFC') }
	s = s.toLowerCase(); var parts, pats, i, p;
	if(isSeg){
		p = pack(s);
		return p ? {raw: raw, neg: !!neg, seg: true, dir: !!dir, pat: p, pats: null} : null;
	}
	parts = s.split('/');
	pats = [];
	for(i = 0; i < parts.length; i++){
		p = parts[i];
		if(!p){ continue }
		p = ('**' === p) ? '**' : pack(p);
		if('**' === p && '**' === pats[pats.length - 1]){ continue }
		pats.push(p);
	}
	if(!pats.length){ return null }
	if('**' === pats[pats.length - 1] && pats.length > 1){
		pats[pats.length - 1] = '*';
		pats.push('**');
	} else if((dir || (!neg && 0 > s.indexOf('*') && 0 > s.indexOf('?'))) && '**' !== pats[pats.length - 1]){
		pats.push('**');
	}
	return {raw: raw, neg: !!neg, seg: false, dir: !!dir, pat: '', pats: pats};
}

function pack(s){
	var out = '', i, c, star = 0;
	for(i = 0; i < s.length; i++){
		c = s[i];
		if('*' === c){ if(!star){ out += c; star = 1 } }
		else { out += c; star = 0 }
	}
	return out;
}

function hit(segs, r){
	if(!r.seg){ return walk(r.pats, segs) }
	for(var j = 0; j < segs.length; j++){
		if(seg(r.pat, segs[j])){ return true }
	}
	return false;
}

function seg(pat, str){
	var p = 0, s = 0, pn = pat.length, sn = str.length, star = -1, mark = 0;
	while(s < sn){
		if(p < pn && ('?' === pat[p] || pat[p] === str[s])){ p++; s++ }
		else if(p < pn && '*' === pat[p]){ star = p++; mark = s }
		else if(0 <= star){ p = star + 1; s = ++mark }
		else { return false }
	}
	while(p < pn && '*' === pat[p]){ p++ }
	return p === pn;
}

function walk(pats, segs){
	var p = 0, s = 0, pn = pats.length, sn = segs.length, star = -1, mark = 0;
	while(s < sn){
		if(p < pn && '**' === pats[p]){ star = p++; mark = s }
		else if(p < pn && seg(pats[p], segs[s])){ p++; s++ }
		else if(0 <= star){ p = star + 1; s = ++mark }
		else { return false }
	}
	while(p < pn && '**' === pats[p]){ p++ }
	return p === pn;
}

function ext(s){
	var i = s.lastIndexOf('.');
	return (0 > i) ? '' : s.slice(i);
}

function sig(v){
	if(!v){ return '' }
	if('string' === typeof v){ return v }
	if(Array.isArray(v)){
		var a = [], i;
		for(i = 0; i < v.length; i++){ a.push(sig(v[i])) }
		return '[' + a.join(',') + ']';
	}
	if('object' === typeof v){
		var k = Object.keys(v).sort(), out = [], i;
		for(i = 0; i < k.length; i++){ if(v[k[i]]){ out.push(k[i] + ':' + sig(v[k[i]])) } }
		return '{' + out.join(',') + '}';
	}
	return '' + v;
}
}());