/*
kit's pen is similar to markdown, an html file with this structure:

```
<script src="../gun/kit/web.js" pen></script>
1. Title

paragraph

2. Title
```

and upgrades the plain text into beautifully rendered HTML based on the user's theme.

Many differences from markdown exist though. `*bold*`, `/italics/`, `_underline_`, `-strike-`, `:emoji:`.

Annotation, styling, linking, etc. does not happen inline but as footnotes, though footnotes can exist between any sections.

```
1. Title
Try the demo* or read the docs*.

*1) ://./demo.html 2) 

2. Title
```

`*` postfix is used to denote annotation, while bold needs to prefix and go to a postfix, due to ambiguity (like many other features in this description) they cannot be mixed, the author must use something more explicit. `Try [the demo]*!` hard brackets denotes annotation range.

Annotation footnote must start with `*` but can be in various styles `* 1) a, 2) b, 3) c` with or without leading space or commas between, `*1: a 2: b` or `*(1) a (2) b` or `*[1] a [2] b` etc. even be newline separated. `*) a, *) b\n*) c` should also be possible. Links are picked up from `://` prefix, tho full paths allowed, but relative path is the example here.

```
[cool]

*) `<button></button>`
```

If possible, bracketed ranges don't need the `*` postfix, tho the annotation footnote does need its prefix. Annotations with backtick returns to actual code, so `[cool]` becomes `<button>cool</button>` this is helpful for legacy control but also unlocks some powerful features. It is assumed the inner most tag is where the text goes, but if author needs more explicit control then

```
[cool]

*:`<button>`+`</button>`
```

the backtick + backtick indicates the wrapping join. Tho it could be JS or other languages in the backtick, try to auto detect. Triple backtick newline allows for multiline code and author can specify the language extension after the triple backtick before the newline.

```
[try] [cool] [tool]

*`this.onclick = function(){ console.log("hello world") }`
*`color: white; background: black`
* https://gun.eco/
```

should inline the css style and link. If absolutely necessary, annotation can be inline `click here*[https://gun.eco/]!` or `[]*[]` pattern. So in that since, each annotation finds the earliest unhandled `*` (don't confuse with bold, search forward from prior handled annotation to find postfix for example) as in the onclick goes to [try], the css to [cool], link to [tool], had there been an inline `[try] wow*[://./wow.html] [cool] [tool]` the pair matching would still be same as before since wow was handled.

`*` should not be used as a bullet point, only `-` or `+` at trimmed line start. Numbered lists maybe the author put the first line item is `1` or so and the next lines are `-` etc. and they fill in.

```
I have a list
 - bananas
 - apples
 -- green
 -- red
 - oranges
 - kiwi
```

```
1. Title #

paragraph

2. Title #tag
```

`#` at end of chapter headings or numbered lists or whatever indicate URL slug, if slug not given then it should be the lower case hyphenated join of the URL safe letters, if that fails then maybe have it fallback to some JS code which intercepts & attempts various pruning or variations to match closest slug - make sure this does not interfere with gun/kit router.

```
`<iframe src="./nav.html">`

1. Try

<iframe src="./demo.html"></iframe>

2. Cool

<kit="./cool.html">
```

the page is still HTML even if there are code sections with HTML (idk if this is safe to mix in the annotations?), kit tag is shorthand for the iframe (is it possible to be self-closing like an image tag even if it needs an ending slash?).

Since most everything can be handled via the annotation decorators, I'm tempted to restrict it to only these features so that way ambiguity still cleanly handled. Though I have probably missed several other basic word processing or common document styling, so suggest some that are worthy of lazy shorthands rather than needing to use the annotation system.

This whole comment MUST stay in this file at top.
*/
;(function(W, D){
var pen = W.kit ? (W.kit.pen = {}) : (W.pen = {});
var tag = D.createElement.bind(D), txt = D.createTextNode.bind(D);
var has = Object.prototype.hasOwnProperty;
// code annotations only run if their exact text was in the page when it loaded; later or injected text never runs.
var trust = Object.create(null), ran;
function trusted(c){ return has.call(trust, c.trim()) }

pen.emo = Object.assign(Object.create(null), {
smile:'\uD83D\uDE04',grin:'\uD83D\uDE01',laugh:'\uD83D\uDE02',wink:'\uD83D\uDE09',
heart:'\u2764\uFE0F',love:'\u2764\uFE0F',fire:'\uD83D\uDD25',star:'\u2B50',
check:'\u2705',ok:'\uD83D\uDC4C',yes:'\u2705',no:'\u274C',x:'\u274C',
warn:'\u26A0\uFE0F',info:'\u2139\uFE0F',tip:'\uD83D\uDCA1',bulb:'\uD83D\uDCA1',
rocket:'\uD83D\uDE80',zap:'\u26A1',boom:'\uD83D\uDCA5',party:'\uD83C\uDF89',
clap:'\uD83D\uDC4F',wave:'\uD83D\uDC4B',hi:'\uD83D\uDC4B',eyes:'\uD83D\uDC40',
think:'\uD83E\uDD14',cry:'\uD83D\uDE22',sad:'\uD83D\uDE1E',cool:'\uD83D\uDE0E',
sun:'\u2600\uFE0F',moon:'\uD83C\uDF19',rain:'\uD83C\uDF27\uFE0F',snow:'\u2744\uFE0F',
book:'\uD83D\uDCD6',pen:'\u2712\uFE0F',note:'\uD83D\uDCDD',pin:'\uD83D\uDCCC',
link:'\uD83D\uDD17',lock:'\uD83D\uDD12',key:'\uD83D\uDD11',bug:'\uD83D\uDC1B',
code:'\uD83D\uDCBB',bell:'\uD83D\uDD14',clock:'\u23F0',gem:'\uD83D\uDC8E',
up:'\uD83D\uDC4D',down:'\uD83D\uDC4E',plus:'\u2795',minus:'\u2796',
'100':'\uD83D\uDCAF',sparkles:'\u2728',tada:'\uD83C\uDF89',coffee:'\u2615'
});

pen.bad = Object.assign(Object.create(null), {
script:1,style:1,meta:1,link:1,base:1,object:1,embed:1
});

pen.skip = Object.assign(Object.create(null), {
SCRIPT:1,STYLE:1,LINK:1,META:1,NOSCRIPT:1
});

pen.slug = function(s, seen){
var r = (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'part';
if(!seen){ return r }
var k = r, n = 1;
while(seen[k]){ n += 1; k = r + '-' + n }
seen[k] = 1;
return k;
};

pen.url = function(u){
u = (u || '').trim();
if(!u){ return '' }
if(u.slice(0, 3) === '://'){
  var r = u.slice(3);
  if(r[0] === '.' || r[0] === '/' || r[0] === '#'){ return r }
  return 'https://' + r;
}
if(/^(https?:|mailto:|\/|\.\.?\/|#)/i.test(u)){ return u }
return '';
};

pen.css = function(){
if(D.getElementById('pencss')){ return }
var s = tag('style'); s.id = 'pencss';
s.textContent =
  'pre.pen{overflow-x:auto;padding:var(--gap);border-radius:var(--sap);background:color-mix(in srgb,var(--ink) 8%,var(--base));font-family:ui-monospace,SFMono-Regular,Menlo,monospace}'+
  'code.pen{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}'+
  '.pena{text-decoration:underline;text-underline-offset:.18em}'+
  '.penm{padding-left:1.5em}';
(D.head || D.documentElement).appendChild(s);
};

pen.run = function(root){
root = root || D.body;
if(!root || root.penDone){ return }
root.penDone = 1;
pen.css();
var ctx = {
  root: root, seen: Object.create(null), ids: [],
  marks: [], notes: [], nodes: [], sec: 0
};
pen.scan(ctx);
pen.apply(ctx);
pen.swap(ctx);
if(root === D.body){ pen.watch(ctx) }
return ctx;
};

pen.scan = function(ctx){
var kids = Array.prototype.slice.call(ctx.root.childNodes), i = 0, n, t;
for(; i < kids.length; i++){
  n = kids[i];
  if(n.nodeType === 3){
    if(n.nodeValue && n.nodeValue.trim()){ pen.text(ctx, n.nodeValue) }
    continue;
  }
  if(n.nodeType !== 1 || pen.skip[n.tagName]){ continue }
  t = pen.kit(n);
  if(t){ ctx.nodes.push(t); continue }
  ctx.nodes.push(n);
}
};

pen.kit = function(el){
var nm = (el.localName || el.tagName || '').toLowerCase(), src;
if(nm === 'kit'){ src = el.getAttribute('src') || el.getAttribute('href') || '' }
else if(nm.slice(0, 4) === 'kit='){
  src = el.localName.slice(4).replace(/^["']|["']$/g, '');
  if(!src){
    var at = el.attributes;
    if(at && at[0]){ src = (at[0].value || at[0].name || '').replace(/^["']|["']$/g, '') }
  }
}
if(!src){ return }
var fr = tag('iframe');
fr.src = src;
var w = el.getAttribute('name');
if(w){ fr.name = w }
return fr;
};

pen.text = function(ctx, raw){
var lines = raw.replace(/\r\n?/g, '\n').split('\n');
var i = 0, n = lines.length, buf = [], ln, tr, m;
function flush(){
  if(!buf.length){ return }
  var p = tag('p');
  pen.inline(ctx, p, buf.join('\n'));
  ctx.nodes.push(p);
  buf.length = 0;
}
while(i < n){
  ln = lines[i]; tr = ln.trim();
  if(!tr){ flush(); i += 1; continue }
  if(tr.slice(0, 3) === '```'){
    flush(); i = pen.code(ctx, lines, i); continue;
  }
  if(pen.isNote(tr)){
    flush(); i = pen.note(ctx, lines, i); continue;
  }
  if(m = pen.isKit(tr)){
    flush(); var fr = tag('iframe'); fr.src = m; ctx.nodes.push(fr); i += 1; continue;
  }
  if(pen.isBullet(tr) || pen.isOrdList(lines, i)){
    flush(); i = pen.list(ctx, lines, i); continue;
  }
  if(m = tr.match(/^(\d+)\.\s+(.*)$/)){
    flush(); pen.head(ctx, m[2]); i += 1; continue;
  }
  buf.push(tr); i += 1;
}
flush();
};

pen.isKit = function(tr){
var m = tr.match(/^<kit\s*=\s*["']?([^"'>\s]+)["']?\s*\/?>$/i);
if(m){ return m[1] }
m = tr.match(/^<kit\s+src\s*=\s*["']?([^"'>\s]+)["']?\s*\/?>(?:<\/kit>)?$/i);
return m ? m[1] : '';
};

pen.isBullet = function(tr){ return /^[-+]+\s+\S/.test(tr) };

pen.isOrdList = function(lines, i){
var tr = lines[i].trim(), nx = lines[i + 1] ? lines[i + 1].trim() : '';
if(!nx || !/^\d+[.)]?\s+\S/.test(tr)){ return 0 }
if(pen.isBullet(nx)){ return 1 }
return /^\d+[.)]?\s+\S/.test(nx) ? 1 : 0;
};

pen.isNote = function(tr){
if(tr[0] !== '*'){ return 0 }
if(tr.length > 1 && tr[1] !== ' ' && tr[1] !== ')' && tr[1] !== ':' && tr[1] !== '(' && tr[1] !== '[' && tr[1] !== '`' && !/\d/.test(tr[1])){
  if(tr.slice(1).indexOf('*') > 0){ return 0 }
}
if(tr[1] === ' ' && /^[^\s]/.test(tr[2] || '')){ return 1 }
if(/^[*](?:\s*(?:\d+[.):]|\(\d+\)|\[\d+\]|\)|:|`|\s))/.test(tr)){ return 1 }
return 0;
};

pen.code = function(ctx, lines, i){
var lang = lines[i].trim().slice(3).trim(), out = [];
i += 1;
while(i < lines.length && lines[i].trim().slice(0, 3) !== '```'){
  out.push(lines[i]); i += 1;
}
var pre = tag('pre'), cd = tag('code');
pre.className = 'pen'; cd.className = 'pen';
if(lang){ cd.classList.add('lang-' + lang.replace(/[^a-z0-9]/gi, '')) }
cd.textContent = out.join('\n');
pre.appendChild(cd);
ctx.nodes.push(pre);
return i + 1;
};

pen.head = function(ctx, raw){
var slug = '', m = raw.match(/\s+#([a-z0-9_-]*)$/i);
if(m){ raw = raw.slice(0, m.index).trim(); slug = m[1] }
var h = tag('h2');
pen.inline(ctx, h, raw);
if(m){
  var id = pen.slug(slug || h.textContent, ctx.seen);
  h.id = id; ctx.ids.push({id: id, el: h});
}
ctx.sec += 1;
ctx.nodes.push(h);
};

pen.list = function(ctx, lines, i){
var first = lines[i].trim(), ord = /^\d/.test(first);
var root = tag(ord ? 'ol' : 'ul'); root.className = 'penm';
var stack = [{el: root, d: 1}], tr, d, body, m, slug, li, par;
while(i < lines.length){
  tr = lines[i].trim();
  if(!tr){ break }
  if(m = tr.match(/^([-+]+)\s+(.*)$/)){ d = m[1].length; body = m[2] }
  else if(ord && (m = tr.match(/^\d+[.)]?\s+(.*)$/))){ d = 1; body = m[1] }
  else { break }
  li = tag('li');
  slug = body.match(/\s+#([a-z0-9_-]*)$/i);
  if(slug){ body = body.slice(0, slug.index).trim() }
  pen.inline(ctx, li, body);
  if(slug){
    var id = pen.slug(slug[1] || li.textContent, ctx.seen);
    li.id = id; ctx.ids.push({id: id, el: li});
  }
  while(stack.length > 1 && stack[stack.length - 1].d > d){ stack.pop() }
  par = stack[stack.length - 1];
  if(d > par.d){
    var sub = tag('ul'), prev = par.el.lastElementChild || par.el;
    sub.className = 'penm'; prev.appendChild(sub);
    stack.push({el: sub, d: d}); par = stack[stack.length - 1];
  }
  par.el.appendChild(li);
  i += 1;
}
ctx.nodes.push(root);
return i;
};

pen.note = function(ctx, lines, i){
var line, s, parts, j;
while(i < lines.length){
  line = lines[i].trim();
  if(!line){ break }
  if(line[0] === '*'){ s = line.replace(/^\*\s*/, '') }
  else { s = line }
  parts = pen.splitNote(s);
  for(j = 0; j < parts.length; j++){
    parts[j].sec = ctx.sec;
    ctx.notes.push(parts[j]);
  }
  i += 1;
}
return i;
};

pen.splitNote = function(s){
var out = [], re = /(?:^|[\s,\n])(?:(\d+)[.):]|\((\d+)\)|\[(\d+)\]|\)|:(?!\/\/)|(?=`))/g;
var toks = [], m, i, num, val;
re.lastIndex = 0;
if(/^`/.test(s) || /^:(?!\/\/)/.test(s) || /^\)/.test(s) || /^\d+[.):]/.test(s) || /^\(\d+\)/.test(s) || /^\[\d+\]/.test(s)){
  s = ' ' + s;
}
if(!/(?:^|[\s,\n])(?:\d+[.):]|\(\d+\)|\[\d+\]|\)|:(?!\/\/))/.test(s)){
  var t = s.trim();
  return t ? [{n: 0, v: t}] : [];
}
while(m = re.exec(s)){
  if(m[0].trim() === '' && s[m.index + m[0].length] !== '`'){ continue }
  var at = m.index + m[0].length;
  num = +(m[1] || m[2] || m[3] || 0);
  if(toks.length){ toks[toks.length - 1].e = m.index }
  toks.push({n: num, s: at, e: s.length});
}
for(i = 0; i < toks.length; i++){
  val = s.slice(toks[i].s, toks[i].e).trim().replace(/^,\s*|\s*,\s*$/g, '');
  if(val || toks[i].n){ out.push({n: toks[i].n, v: val}) }
}
return out;
};

pen.inline = function(ctx, el, s){
var i = 0, n = s.length, buf = '', ch, r;
function put(){ if(buf){ el.appendChild(txt(buf)); buf = '' } }
while(i < n){
  ch = s[i];
  if(ch === '['){
    r = pen.brack(ctx, el, s, i);
    if(r){ put(); el.appendChild(r.el); if(r.deco){ pen.deco(r.el, r.deco) } i = r.i; continue }
  }
  if(ch === '*' && s[i + 1] && !/\s/.test(s[i + 1])){
    r = pen.pair(s, i, '*', 1);
    if(r){ put(); var b = tag('strong'); b.textContent = r.t; el.appendChild(b); i = r.i; continue }
  }
  if(ch === '/' && !pen.isWord(s[i - 1]) && s[i - 1] !== ':' && s[i - 1] !== '.'){
    r = pen.pair(s, i, '/', 0);
    if(r && s[r.i] !== '/'){ put(); var em = tag('em'); em.textContent = r.t; el.appendChild(em); i = r.i; continue }
  }
  if(ch === '_' && !pen.isWord(s[i - 1])){
    r = pen.pair(s, i, '_', 0);
    if(r){ put(); var u = tag('u'); u.textContent = r.t; el.appendChild(u); i = r.i; continue }
  }
  if(ch === '-' && !pen.isWord(s[i - 1])){
    r = pen.pair(s, i, '-', 0);
    if(r){ put(); var d = tag('del'); d.textContent = r.t; el.appendChild(d); i = r.i; continue }
  }
  if(ch === ':'){
    r = pen.emoji(s, i);
    if(r){ put(); buf = r.t; put(); i = r.i; continue }
  }
  if(ch === '*' && s[i + 1] === '['){
    r = pen.post(ctx, el, buf, s, i);
    if(r){ buf = r.buf; i = r.i; continue }
  }
  if(ch === '*' && buf && pen.isWord(buf[buf.length - 1])){
    var wm = buf.match(/^(.*?)([A-Za-z0-9']+)$/);
    if(wm){
      buf = wm[1]; put();
      var sp = tag('span'); sp.textContent = wm[2];
      el.appendChild(sp);
      ctx.marks.push({el: sp, sec: ctx.sec, star: 1});
      i += 1; continue;
    }
  }
  buf += ch; i += 1;
}
put();
};

pen.isWord = function(c){ return !!c && /[A-Za-z0-9]/.test(c) };

pen.pair = function(s, i, ch, isStar){
if(isStar && pen.isWord(s[i - 1])){ return }
var j = s.indexOf(ch, i + 1);
if(j < 0 || j === i + 1){ return }
var t = s.slice(i + 1, j);
if(!t || /\n/.test(t) || /\s/.test(t[0]) || /\s/.test(t[t.length - 1])){ return }
if(pen.isWord(s[j + 1])){ return }
return {t: t, i: j + 1};
};

pen.emoji = function(s, i){
var j = s.indexOf(':', i + 1);
if(j < 0 || j - i > 20 || j === i + 1){ return }
var k = s.slice(i + 1, j).toLowerCase();
if(!pen.emo[k]){ return }
return {t: pen.emo[k], i: j + 1};
};

pen.brack = function(ctx, el, s, i){
var j = s.indexOf(']', i + 1);
if(j < 0){ return }
var inner = s.slice(i + 1, j), sp = tag('span');
sp.textContent = inner;
var k = j + 1;
if(s[k] === '*' && s[k + 1] === '['){
  var e = s.indexOf(']', k + 2);
  if(e > k + 2){
    return {el: sp, deco: s.slice(k + 2, e), i: e + 1};
  }
}
if(s[k] === '*'){ k += 1; ctx.marks.push({el: sp, sec: ctx.sec, star: 1}) }
else { ctx.marks.push({el: sp, sec: ctx.sec, star: 0}) }
return {el: sp, i: k};
};

pen.post = function(ctx, el, buf, s, i){
var e = s.indexOf(']', i + 2);
if(e < 0){ return }
var wm = buf.match(/^(.*?)([A-Za-z0-9']+)$/);
if(!wm){ return }
if(wm[1]){ el.appendChild(txt(wm[1])) }
var sp = tag('span'); sp.textContent = wm[2];
el.appendChild(sp);
pen.deco(sp, s.slice(i + 2, e));
return {buf: '', i: e + 1};
};

pen.apply = function(ctx){
var notes = ctx.notes, marks = ctx.marks, used = [], i, n, m, q = 0, secMarks, num;
for(i = 0; i < marks.length; i++){ used[i] = 0 }
for(i = 0; i < notes.length; i++){
  n = notes[i];
  if(n.n > 0){
    secMarks = [];
    for(var k = 0; k < marks.length; k++){
      if(marks[k].sec === n.sec){ secMarks.push(k) }
    }
    num = secMarks[n.n - 1];
    if(num !== undefined && !used[num]){
      used[num] = 1;
      if(n.v){ pen.deco(marks[num].el, n.v) }
      continue;
    }
  }
  while(q < marks.length && used[q]){ q += 1 }
  if(q >= marks.length){ break }
  m = marks[q]; used[q] = 1;
  if(n.v){ pen.deco(m.el, n.v) }
}
for(i = 0; i < marks.length; i++){
  if(!used[i] && !marks[i].star){
    marks[i].el.textContent = '[' + marks[i].el.textContent + ']';
  }
}
};

pen.deco = function(el, raw){
raw = (raw || '').trim();
if(!raw){ return }
var u = pen.url(raw);
if(u){
  var a = tag('a'); a.className = 'pena'; a.href = u;
  pen.wrap(el, a); return;
}
var bt = raw.match(/^`([\s\S]*?)`\s*\+\s*`([\s\S]*?)`$/);
if(bt){
  var o = pen.mkEl(bt[1]);
  if(o){ pen.wrap(el, o); return }
}
bt = raw.match(/^`([\s\S]*?)`$/);
if(bt){ pen.codeDeco(el, bt[1].trim()); return }
el.title = raw;
};

pen.codeDeco = function(el, c){
if(/^<[a-z]/i.test(c)){
  var o = pen.mkEl(c);
  if(o){ pen.wrap(el, o); return }
}
if(/^\s*this\.on[a-z]+\s*=/i.test(c)){
  var m = c.match(/^this\.(on[a-z]+)\s*=\s*([\s\S]+)$/i);
  if(m){
    try{
      if(!trusted(c)){ el.title = c; return }
      var fn = new Function('return (' + m[2].replace(/;?\s*$/, '') + ')')();
      if(typeof fn === 'function'){ el[m[1].toLowerCase()] = fn }
    }catch(e){}
    el.style.cursor = 'pointer';
    return;
  }
}
if(/^[a-z-]+\s*:/i.test(c) && !/https?:/i.test(c)){
  var parts = c.split(';'), i = 0, kv;
  for(; i < parts.length; i++){
    kv = parts[i].indexOf(':');
    if(kv > 0){
      el.style.setProperty(parts[i].slice(0, kv).trim(), parts[i].slice(kv + 1).trim());
    }
  }
  return;
}
el.title = c;
};

pen.mkEl = function(s){
var re = /<(\/?)([a-z][a-z0-9-]*)([^>]*)>/gi, m, root, cur, el, attrs, are, a, k, v;
while(m = re.exec(s)){
  if(m[1]){ break }
  if(pen.bad[m[2].toLowerCase()]){ return }
  el = tag(m[2].toLowerCase()); attrs = m[3] || '';
  are = /([a-z][a-z0-9:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/gi;
  while(a = are.exec(attrs)){
    k = a[1].toLowerCase(); v = a[2] !== undefined ? a[2] : (a[3] !== undefined ? a[3] : (a[4] || ''));
    if(k.slice(0, 2) === 'on' || (k === 'href' && /^\s*javascript:/i.test(v))){ continue }
    el.setAttribute(k, v);
  }
  if(!root){ root = cur = el } else { cur.appendChild(el); cur = el }
}
return root;
};

pen.wrap = function(el, outer){
var par = el.parentNode, deep = outer;
while(deep.firstElementChild){ deep = deep.firstElementChild }
while(el.firstChild){ deep.appendChild(el.firstChild) }
if(par){ par.replaceChild(outer, el) }
else { el.appendChild(outer) }
};

pen.swap = function(ctx){
var root = ctx.root, kids = Array.prototype.slice.call(root.childNodes), i = 0;
for(; i < kids.length; i++){
  if(pen.skip[kids[i].tagName]){ continue }
  root.removeChild(kids[i]);
}
for(i = 0; i < ctx.nodes.length; i++){
  root.appendChild(ctx.nodes[i]);
}
};

pen.find = function(ctx, h){
if(!h || h[0] === '.' || h[0] === '/' || h.indexOf('/') >= 0 || /\.html?$/i.test(h)){ return }
if(D.getElementById(h)){ return }
var norm = pen.slug(decodeURIComponent(h)), i = 0, best, score = 0, id, sc;
for(; i < ctx.ids.length; i++){
  id = ctx.ids[i].id;
  if(id === norm){ return ctx.ids[i].el }
  sc = 0;
  if(id.indexOf(norm) >= 0 || norm.indexOf(id) >= 0){ sc = 2 }
  else {
    var a = norm.split('-'), b = id.split('-'), j = 0;
    for(; j < a.length; j++){ if(a[j] && b.indexOf(a[j]) >= 0){ sc += 1 } }
  }
  if(sc > score){ score = sc; best = ctx.ids[i].el }
}
return best;
};

pen.watch = function(ctx){
function go(){
  var h = (W.location.hash || '').slice(1);
  var el = pen.find(ctx, h);
  if(el && el.scrollIntoView){ el.scrollIntoView() }
}
W.addEventListener('hashchange', go);
if(W.location.hash){ setTimeout(go, 0) }
};

function boot(){
if(!ran){ ran = 1;
  var all = (D.body && D.body.textContent) || '', re = /`\s*(this\.on[a-z]+\s*=[\s\S]*?)`/gi, m;
  while(m = re.exec(all)){ trust[m[1].trim()] = 1 }
}
pen.run(D.body);
}
if(D.readyState === 'loading'){ D.addEventListener('DOMContentLoaded', boot, {once: true}) }
else { boot() }
}(window, document));