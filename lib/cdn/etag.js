var type = require('./mime');
var etag = module.exports = Object.create(null);

etag.make = info => 'W/"' + info.size.toString(16) + '-' + Math.floor(info.mtimeMs || (+info.mtime) || 0).toString(16) + '"';
etag.hit = function(raw, tag){
	if(!raw){ return false }
	var s = '' + raw;
	if(s.length > 2048){ return false }
	if('*' === s.trim() || s === tag){ return true }
	var bare = tag.slice(2), i = 0, j, t;
	while(i <= s.length){
		j = s.indexOf(',', i);
		t = (0 > j ? s.slice(i) : s.slice(i, j)).trim();
		if(t === tag || t === bare || ('W/' === t.slice(0, 2) && t.slice(2) === bare)){ return true }
		if(0 > j){ break }
		i = j + 1;
	}
	return false;
};
etag.rule = function(file){
	var e = type.ext(file);
	return ('.html' === e || '.htm' === e) ? 'no-cache' : '';
};
