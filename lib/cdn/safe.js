var fs = require('fs'), path = require('path'), sep = path.sep;
var safe = module.exports = Object.create(null);

safe.strip = function(uri){
	var s = '' + (uri || '');
	if(0 > s.indexOf('?') && 0 > s.indexOf('#')){ return s }
	var q = s.indexOf('?'), h;
	if(0 <= q){ s = s.slice(0, q); }
	return (0 <= (h = s.indexOf('#'))) ? s.slice(0, h) : s;
};
safe.into = function(at, file){
	return file === at.base || file.slice(0, at.pre.length) === at.pre;
};
safe.path = function(at, raw, clean){
	var c = clean ? raw : safe.strip(raw), i = 0, file;
	if(0 > c.indexOf('%') && 0 > c.indexOf('\0') && 0 > c.indexOf('\\') && 0 > c.indexOf('..') && 0 > c.indexOf('//') && 0 > c.indexOf('/.')){
		if('/' === c || '' === c){ return at.base }
		if('/' === c[0]){ c = c.slice(1); }
		if(c.length && '/' === c[c.length - 1]){ c = c.slice(0, -1); }
		if('.' !== c[0]){
			if(!c){ return at.base }
			file = at.pre + ('/' === sep ? c : c.split('/').join(sep));
			return safe.into(at, file) ? file : null;
		}
	}
	if(0 <= c.indexOf('%')){ try{ c = decodeURIComponent(c); }catch(e){ return null } }
	if(0 <= c.indexOf('\0')){ return null }
	if(0 <= c.indexOf('\\')){ c = c.replace(/\\/g, '/'); }
	while('/' === c[i]){ i++; }
	file = path.resolve(at.base, i ? c.slice(i) : c);
	return safe.into(at, file) ? file : null;
};
safe.ok = function(at, file, rule, sudo){
	return safe.into(at, file) && (sudo || !(rule && (rule.has(at, file) || rule.has(at, fold(at, file)))));
};
function fold(at, file){ // case-insensitive disks open 'pa\u017f\u017f' (macOS APFS) or 'pass.' / 'pass::$DATA' (Windows NTFS) as 'pass'.
	var rel = file.slice(at.pre.length), win = '\\' === sep;
	if(!win && !/[^\x00-\x7f]/.test(rel)){ return file }
	if(rel.normalize){ rel = rel.normalize('NFC') }
	rel = rel.toUpperCase().toLowerCase();
	if(win){ rel = rel.split(sep).map(function(s){
		var i = s.indexOf(':'); if(0 <= i){ s = s.slice(0, i) }
		i = s.length; while(i && ('.' === s[i - 1] || ' ' === s[i - 1])){ i-- }
		return s.slice(0, i) || s;
	}).join(sep) }
	return at.pre + rel;
}
safe.real = function(at, file, rule, sudo, cb){
	fs.realpath(file, function(err, tru){
		if(err){ return cb(err) }
		cb(null, safe.ok(at, tru, rule, sudo) ? tru : null, safe.into(at, tru));
	});
};
