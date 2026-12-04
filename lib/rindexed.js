;(function(){
/* // from @jabis
if (navigator.storage && navigator.storage.estimate) {
  const quota = await navigator.storage.estimate();
  // quota.usage -> Number of bytes used.
  // quota.quota -> Maximum number of bytes available.
  const percentageUsed = (quota.usage / quota.quota) * 100;
  console.log(`You've used ${percentageUsed}% of the available storage.`);
  const remaining = quota.quota - quota.usage;
  console.log(`You can write up to ${remaining} more bytes.`);
}
*/
  function Store(opt){
    opt = opt || {};
    opt.file = String(opt.file || 'radata');
    var stores = Store.stores || (Store.stores = Object.create(null));
    var store = stores[opt.file], db = null, u;

    if(store){
      console.log("Warning: reusing same IndexedDB store and options as 1st.");
      return stores[opt.file];
    }
    store = stores[opt.file] = function(){};

    try{opt.indexedDB = opt.indexedDB || Store.indexedDB || indexedDB}catch(e){}
    try{if(!opt.indexedDB || ('undefined' !== typeof location && 'file:' == location.protocol)){
      var s = store.d || (store.d = Object.create(null));
      store.put = function(f, d, cb){ s[f] = d; setTimeout(function(){ cb && cb(null, 1) },0) };
      store.get = function(f, cb){ setTimeout(function(){ cb && cb(null, s[f]) },5) };
      store.del = function(f, cb){ delete s[''+f]; setTimeout(function(){ cb && cb(null, 1) },0) };
      console.log('Warning: No indexedDB exists to persist data to!');
      return store;
    }}catch(e){}
    
    var dead = null, wait = null, opening = 0, timer = null, gen = 0;
    function flush(err){
      if(timer){ clearTimeout(timer); timer = null; }
      var q = wait; wait = null;
      if(!q){ return; }
      for(var i = 0; i < q.length; i++){ q[i](err); }
    }
    function queue(fn, end){
      if(dead){ return end(dead); }
      (wait || (wait = [])).push(function(err){ if(err){ return end(err); } fn(); });
      if(!opening){ store.start(); }
      if(wait && !timer){
        timer = setTimeout(function(){
          timer = null;
          opening = 0;
          flush(dead || 'indexedDB.unavailable');
        }, 4000);
        if(timer && timer.unref){ timer.unref(); }
      }
    }
    store.start = function(){
      if(opening){ return; }
      opening = 1;
      dead = null;
      var my = ++gen;
      try{
        var o = opt.indexedDB.open(opt.file, 1);
        o.onupgradeneeded = function(eve){ (eve.target.result).createObjectStore(opt.file) }
        o.onsuccess = function(){
          if(my !== gen){ try{ o.result && o.result.close(); }catch(e){} return; }
          opening = 0;
          db = o.result;
          dead = null;
          if(db){ db.onclose = db.onabort = function(){ db = null; }; }
          flush(null);
        }
        o.onerror = function(eve){
          if(my !== gen){ return; }
          opening = 0;
          db = null;
          dead = eve || 'open.error';
          console.log(dead);
          flush(dead);
        }
      }catch(e){
        opening = 0;
        db = null;
        dead = e;
        flush(dead);
      }
    }; store.start();

    function once(cb){
      var done;
      return function(e, d){ if(done){ return } done = 1; cb && cb(e, d); };
    }
    function fail(e, end){ db = null; store.start(); end(e); }

    store.put = function(key, data, cb){
      var end = once(cb);
      if(!db || wait){
        return queue(function(){ store.put(key, data, end); }, end);
      }
      try{
        var tx = db.transaction([opt.file], 'readwrite');
        var obj = tx.objectStore(opt.file);
        var req = obj.put(data, ''+key);
        req.onsuccess = obj.onsuccess = tx.onsuccess = function(){ end(null, 1) }
        req.onabort = obj.onabort = tx.onabort = function(eve){ end(eve||'put.tx.abort') }
        req.onerror = obj.onerror = tx.onerror = function(eve){ end(eve||'put.tx.error') }
      }catch(e){ fail(e, end); }
    }

    store.get = function(key, cb){
      var end = once(cb);
      if(!db || wait){
        return queue(function(){ store.get(key, end); }, end);
      }
      try{
        var tx = db.transaction([opt.file], 'readonly');
        var obj = tx.objectStore(opt.file);
        var req = obj.get(''+key);
        req.onsuccess = function(){ end(null, req.result) }
        req.onabort = function(eve){ end(eve||4) }
        req.onerror = function(eve){ end(eve||5) }
      }catch(e){ fail(e, end); }
    }
    store.del = function(key, cb){
      var end = once(cb);
      if(!db || wait){
        return queue(function(){ store.del(key, end); }, end);
      }
      try{
        var tx = db.transaction([opt.file], 'readwrite');
        var obj = tx.objectStore(opt.file);
        var req = obj.delete(''+key);
        req.onsuccess = obj.onsuccess = tx.onsuccess = function(){ end(null, 1) }
        req.onabort = obj.onabort = tx.onabort = function(eve){ end(eve||'del.tx.abort') }
        req.onerror = obj.onerror = tx.onerror = function(eve){ end(eve||'del.tx.error') }
      }catch(e){ fail(e, end); }
    }
    var tick = setInterval(function(){ if(db){ try{ db.close(); }catch(e){} db = null; store.start(); } }, 1000 * 15); // reset webkit bug?
    if(tick && tick.unref){ tick.unref(); }
    return store;
  }

  if(typeof window !== "undefined"){
    (Store.window = window).RindexedDB = Store;
    Store.indexedDB = window.indexedDB; // safari bug
  } else {
    try{ module.exports = Store }catch(e){}
  }

  try{
    var Gun = Store.window.Gun || require('../gun');
    Gun.on('create', function(root){
      this.to.next(root);
      if(false === root.opt.indexedDB){ return }
      root.opt.store = root.opt.store || Store(root.opt);
    });
  }catch(e){}

}());
// REMINDER (pre-publish): Do a final embedded bundle of lib/radmigtmp.js into the bottom of lib/rindexed.js before publishing. // NOTE: THIS IS A COPY!!!! ONLY UPDATE lib/radmigtmp directly and then replace the below entirely:
;(function(){
  // REMINDER (pre-publish): Do a final embedded bundle of lib/radmigtmp.js into the bottom of lib/rindexed.js.
  var SEP = String.fromCharCode(31), u;
  var win = ('undefined' !== typeof window && window.document) ? window : ('undefined' !== typeof window ? window : null);
  var mix = (win && win.RadMix) || (function(){ try{ return require('./rfsmix'); }catch(e){} }());
  var safe = (mix && mix.safe) || function(k){ return ('string' === typeof k && k && '.' !== k && '..' !== k && k.indexOf('/') < 0 && k.indexOf('\\') < 0 && k.indexOf('\0') < 0); };

  function attach(fn){
    var targets = [], i, rd;
    if(win && win.Radisk){ targets.push(win.Radisk); }
    try{
      if('undefined' !== typeof require && require.resolve && require.cache){
        var p = require.resolve('./radisk');
        if(p && require.cache[p] && require.cache[p].exports){ targets.push(require.cache[p].exports); }
      }
    }catch(e){}
    for(i = 0; i < targets.length; i++){
      rd = targets[i];
      if(!rd){ continue }
      if(!rd.migrate){ rd.migrate = fn; }
      if(!rd.encode && fn.encode){ rd.encode = fn.encode; }
      if(!rd.decode && fn.decode){ rd.decode = fn.decode; }
      if(!rd.radec && fn.radec){ rd.radec = fn.radec; }
      if(!rd.radfirst && fn.radfirst){ rd.radfirst = fn.radfirst; }
    }
  }

  if(win && win.RadiskMigrate && win.RadiskMigrate._loaded){
    attach(win.RadiskMigrate);
    return;
  }

  function enc(d, o, s){ s = s || SEP;
    var t = s;
    if('string' === typeof d){
      var i = d.indexOf(s);
      while(i != -1){ t += s; i = d.indexOf(s, i+1) }
      return t + '"' + d + s;
    } else
    if(d && d['#'] && 1 == Object.keys(d).length){
      return t + '#' + u + t;
    } else
    if('number' === typeof d){
      return t + '+' + (d||0) + t;
    } else
    if(null === d){
      return t + ' ' + t;
    } else
    if(true === d){
      return t + '+' + t;
    } else
    if(false === d){
      return t + '-' + t;
    }
  }

  function dec(t, o, s, at){ s = s || SEP; at = at || 0;
    if(!t || 'string' !== typeof t || s !== t[at]){ return }
    var d = '', i = at - 1, n = 0, c, p;
    while(s === t[++i]){ ++n }
    p = t[c = at + n] || true;
    while(--n >= 0){
      i = t.indexOf(s, i+1);
      if(i == -1){ break }
    }
    if(i == -1){
      if(o){ o.unclosed = true; }
      i = t.length;
    }
    d = t.slice(c+1, i);
    if(o){ o.i = (i+1) - at }
    if('"' === p){ return d }
    if('#' === p){ return {'#':d} }
    if('+' === p){ return (0 === d.length) ? true : parseFloat(d); }
    if(' ' === p){ return null }
    if('-' === p){ return false }
  }

  function cut(t, at){
    if(!t){ return }
    at = at || 0;
    var o = {}, i = t.indexOf(SEP, at), l;
    if(i < 0 || !t[i]){ return }
    l = [t.slice(at, i), dec(t, o, SEP, i)];
    if(o.unclosed){ l.unclosed = true; }
    if(!o.i || (i + o.i) <= at){ return }
    l[2] = i + o.i;
    return l;
  }

  function rest(t, at){
    if(!t || u === at){ return false }
    for(var i = at || 0, c; i < t.length; i++){
      c = t.charCodeAt(i);
      if(32 !== c && 9 !== c && 10 !== c && 13 !== c && 11 !== c && 12 !== c && 160 !== c){ return true }
    }
    return false;
  }

  function radfirst(txt){
    var tmp = cut(txt, 0), pre = [], best = u, i, k, v, pos, full;
    if(!tmp || 0 !== tmp[1] || tmp.unclosed){ return u }
    while(tmp){
      pos = tmp[2]; i = tmp[1];
      if('number' !== typeof i || !isFinite(i) || i < 0 || i !== (i | 0)){ break }
      tmp = cut(txt, pos) || '';
      if(!tmp || tmp.unclosed || '#' !== tmp[0] || 'string' !== typeof tmp[1]){ break }
      k = tmp[1]; pre = pre.slice(0, i);
      if(i <= pre.length){ pre.push(k); }
      tmp = cut(txt, tmp[2]) || '';
      if(tmp && tmp.unclosed){ break }
      if('\n' === tmp[0]){
        if(tmp[2] <= pos){ break }
        continue;
      }
      if('=' === tmp[0] || ':' === tmp[0]){ v = tmp[1]; } else { break }
      if(u !== v){ full = pre.join(''); if(u === best || full < best){ best = full; } }
      tmp = cut(txt, tmp[2]);
      if(tmp && (tmp.unclosed || tmp[2] <= pos)){ break }
    }
    return best;
  }

  function radec(file, data, p, info, mig){
    function bad(msg){
      p.err = msg;
      info.corrupt = true;
      info.bytes = data ? data.length : 0;
      info.sample = 'string' === typeof data ? data.slice(0, 120) : '';
    }
    try{
      var tmp = cut(data, 0), pre = [], i, k, v, pos;
      if(!tmp || 0 !== tmp[1] || tmp.unclosed){
        bad("File '"+file+"' does not have root radix! ");
        p.done();
        return;
      }
      while(tmp){
        pos = tmp[2];
        k = v = u;
        i = tmp[1];
        if('number' !== typeof i || !isFinite(i) || i < 0 || i !== (i|0)){
          bad("Corrupt RAD depth in '"+file+"'");
          break;
        }
        var a = tmp[2];
        tmp = cut(data, a)||'';
        if(!tmp || tmp.unclosed || '#' != tmp[0] || 'string' !== typeof tmp[1]){
          bad("Corrupt RAD key in '"+file+"'");
          break;
        }
        k = tmp[1];
        pre = pre.slice(0,i);
        if(i <= pre.length){
          pre.push(k);
        }
        var b = tmp[2];
        tmp = cut(data, b)||'';
        if(tmp && tmp.unclosed){
          bad("Corrupt RAD token in '"+file+"'");
          break;
        }
        if('\n' == tmp[0]){
          if(tmp[2] <= pos){
            bad("Corrupt RAD loop in '"+file+"'");
            break;
          }
          continue;
        }
        if('=' == tmp[0] || ':' == tmp[0]){
          v = tmp[1];
        } else if(rest(data, b)){
          bad("Truncated RAD record in '"+file+"'");
          break;
        }
        if(u !== k && u !== v){ p.disk(pre.join(''), v) }
        var c = tmp[2];
        tmp = (u !== c) ? cut(data, c) : u;
        if(tmp && tmp.unclosed){
          bad("Corrupt RAD record in '"+file+"'");
          break;
        }
        if(!tmp && rest(data, c)){
          bad("Trailing corrupt RAD bytes in '"+file+"'");
          break;
        }
        if(tmp && tmp[2] <= pos){
          bad("Corrupt RAD loop in '"+file+"'");
          break;
        }
      }
    }catch(e){
      bad(e || "RAD parse error!");
    }
    if(!p.err && mig && mig.check && mig.parse){ mig.parse(file, p.disk.$); }
    p.disk.size = data ? data.length : 0;
    if(!p.err){ p.check(data); return; }
    p.done();
  }

  function Radmig(r, opt, api){
    if(!r){ return }
    opt = opt || {};
    api = api || {};

    var has = Object.prototype.hasOwnProperty;
    function map(src){
      var dst = Object.create(null);
      if(src && 'object' === typeof src && !Array.isArray(src)){
        var keys = Object.keys(src);
        for(var i = 0; i < keys.length; i++){ dst[keys[i]] = src[keys[i]]; }
      }
      return dst;
    }
    var scrub = api.scrub || String, fname = api.enc || String, fkey = api.dec || String, ban = api.ban;
    // safe: single literal match, O(n)
    function oldname0(t){ return encodeURIComponent(scrub(t)).replace(/\*/g, '%2A'); }
    // safe: anchored single literals, O(n)
    function oldname1(t){ return oldname0(t).replace(/^\./, '%2E').replace(/\.tmp$/i, '%2Etmp'); }
    var oldname = oldname0;
    function oldnames(t){
      var cur = fname(t), a = oldname1(t), b = oldname0(t), out = [];
      if(a !== cur){ out.push(a); }
      if(b !== cur && b !== a){ out.push(b); }
      return out;
    }
    var diskNames = null;
    var Radix = api.Radix;
    var Gun = api.Gun;
    try{
      if(!Radix){
        Radix = ('undefined' !== typeof window && window.Radix) || require('./radix');
      }
    }catch(e){}
    try{
      if(!Gun){
        Gun = ('undefined' !== typeof window && window.Gun) || require('../gun');
      }
    }catch(e){}

    var fs, path;
    try{
      if(!(Gun && Gun.window) && ''+u !== typeof require){
        fs = require('fs');
        path = require('path');
      }
    }catch(e){}

    var ls = null;
    try{
      ls = (Gun && Gun.window && Gun.window.localStorage) || (('undefined' !== typeof localStorage) ? localStorage : null);
    }catch(e){}

    var f = String.fromCharCode(28);
    var MAX = 200;
    var report = null, counted = false;

    function cpath(){
      if(false === opt.corruptedFile){ return null }
      if('string' === typeof opt.corruptedFile){ return opt.corruptedFile }
      if(fs && path){
        try{
          if(fs.existsSync(opt.file)){
            var resolved = path.resolve(opt.file);
            return path.join(path.dirname(resolved), 'old_' + path.basename(resolved) + '_corrupted');
          }
        }catch(e){}
      }
      return null;
    }

    function load(){
      if(report){ return report }
      var now = +new Date, data = null, cp = cpath();
      if(cp && fs){
        try{
          if(fs.existsSync(cp)){
            data = JSON.parse(fs.readFileSync(cp, 'utf8'));
          }
        }catch(e){ data = null; }
      } else if(ls){
        try{
          var raw = ls.getItem('old_' + opt.file + '_corrupted');
          if(raw){ data = JSON.parse(raw); }
        }catch(e){ data = null; }
      }
      if(!data || 'object' !== typeof data || Array.isArray(data)){
        data = {};
      }
      report = {
        file: opt.file,
        firstSeen: data.firstSeen || now,
        lastSeen: data.lastSeen || now,
        restarts: data.restarts || 0,
        totalCorrupted: data.totalCorrupted || 0,
        totalRepaired: data.totalRepaired || 0,
        corrupted: map(data.corrupted),
        repaired: map(data.repaired)
      };
      return report;
    }

    var last = 0, to = null;
    function save(rep, persist, defer){
      r.corrupted = rep;
      if(opt.store){ opt.store.corrupted = rep; }
      if(defer && (+new Date - last) < 1000){
        if(!to){
          to = setTimeout(function(){
            to = null;
            save(report, true, false);
          }, 1000);
          to.unref && to.unref();
        }
        return;
      }
      if(to){ clearTimeout(to); to = null; }
      var cp = cpath();
      var any = !!(persist || (rep && rep.totalCorrupted > 0));
      if(!any){
        if(cp && fs){
          try{ any = fs.existsSync(cp); }catch(e){}
        } else if(ls && false !== opt.corruptedFile){
          try{ any = !!ls.getItem('old_' + opt.file + '_corrupted'); }catch(e){}
        }
      }
      if(!any){ return }
      last = +new Date;
      var raw;
      try{ raw = JSON.stringify(rep, null, 2); }catch(e){ return }
      if(cp && fs){
        var tmp = cp + '.tmp';
        try{
          fs.writeFileSync(tmp, raw);
          fs.renameSync(tmp, cp);
        }catch(e){
          try{ fs.writeFileSync(cp, raw); }catch(e2){}
          try{ if(fs.existsSync(tmp)){ fs.unlinkSync(tmp); } }catch(e3){}
        }
      } else if(ls && false !== opt.corruptedFile){
        try{ ls.setItem('old_' + opt.file + '_corrupted', raw); }catch(e){}
      }
    }

    function quarantine(file, now, info){
      if(false === opt.corruptQuarantine || !fs || !path){ return }
      var cp = cpath();
      if(!cp){ return }
      try{
        var base = path.resolve(opt.file);
        var prefix = (base === path.sep) ? path.sep : base + path.sep;
        function ok(cand){
          if(!safe(cand)){ return '' }
          var full = path.resolve(base, cand);
          if(full.slice(0, prefix.length) !== prefix){ return '' }
          try{
            var st = (fs.lstatSync ? fs.lstatSync : fs.statSync)(full);
            if(!st || (st.isSymbolicLink && st.isSymbolicLink()) || !st.isFile()){ return '' }
            if(opt.max && st.size > opt.max){ return '' }
            return full;
          }catch(e){ return '' }
        }
        var enc = fname(file);
        var src = ok(enc);
        if(!src){
          var list = [], ai;
          if(info && 'string' === typeof info.old){ list.push(info.old); }
          list = list.concat(oldnames(file));
          for(ai = 0; ai < list.length; ai++){
            src = ok(list[ai]);
            if(src){ break }
          }
          if(!src){ return }
        }
        var dir = cp + '.files';
        try{ fs.mkdirSync(dir, { recursive: true }); }catch(e){
          try{ fs.mkdirSync(dir); }catch(e2){}
        }
        var qmax = ('number' === typeof opt.quarantineMax) ? opt.quarantineMax : (10 * 1024 * 1024);
        var qcap = 20, used = 0, hits = 0;
        try{
          var old = fs.readdirSync(dir);
          for(var oi = 0; oi < old.length; oi++){
            var ost = null;
            try{ ost = fs.statSync(path.join(dir, old[oi])); }catch(e){}
            if(ost && ost.isFile && ost.isFile()){ hits++; used += ost.size || 0; }
          }
          var sst = fs.statSync(src);
          if(hits >= qcap || (used + (sst && sst.size ? sst.size : 0)) > qmax){ return '' }
        }catch(e){}
        var dst = path.join(dir, enc + '.' + now);
        if(fs.copyFileSync){
          fs.copyFileSync(src, dst);
        } else {
          fs.writeFileSync(dst, fs.readFileSync(src));
        }
        return dst;
      }catch(e){}
    }

    function clean(root){
      var stripped = 0;
      if(!root || 'object' !== typeof root || Array.isArray(root)){ return 0 }
      var stack = [root];
      while(stack.length){
        var cur = stack.pop();
        var keys = Object.keys(cur);
        for(var i = 0; i < keys.length; i++){
          var k = keys[i];
          if('' === k){
            var leaf = cur[k];
            if(leaf && 'object' === typeof leaf && !Array.isArray(leaf) && has.call(leaf, 'undefined')){
              if(has.call(leaf, ':') && u !== leaf[':'] && (!has.call(leaf, '>') || u === leaf['>']) && 'number' === typeof leaf['undefined'] && isFinite(leaf['undefined'])){
                leaf['>'] = leaf['undefined'];
              } else if((!has.call(leaf, ':') || u === leaf[':']) && has.call(leaf, '>') && 'number' === typeof leaf['>'] && isFinite(leaf['>'])){
                leaf[':'] = leaf['undefined'];
              }
              delete leaf['undefined'];
              stripped++;
            }
            continue;
          }
          var child = cur[k];
          if(!child || 'object' !== typeof child || Array.isArray(child)){
            delete cur[k];
            stripped++;
            continue;
          }
          stack.push(child);
        }
      }
      return stripped;
    }

    var files = null;
    var parsed = Object.create(null);
    var flushed = Object.create(null);
    var pleft = 0;
    var fleft = 0;

    var mig = {};
    mig.check = true;

    function finish(){
      if(files && pleft <= 0 && fleft <= 0){
        mig.check = false;
      }
    }

    mig.corrupt = function(file, reason, info){
      var now = +new Date;
      var rep = load();
      if(!counted){
        counted = true;
        rep.restarts = (rep.restarts || 0) + 1;
      }
      rep.lastSeen = now;
      rep.totalCorrupted = (rep.totalCorrupted || 0) + 1;
      var key = String(file || '?');
      var entry = rep.corrupted[key];
      var fresh = !entry, moved = false, q = '';
      if(entry || Object.keys(rep.corrupted).length < MAX){
        if(!entry){
          entry = rep.corrupted[key] = {
            file: key,
            encoded: fname(key),
            reason: String(reason || 'corrupt'),
            count: 0,
            firstSeen: now,
            lastSeen: now
          };
        }
        entry.count = (entry.count || 0) + 1;
        entry.lastSeen = now;
        entry.reason = String(reason || entry.reason || 'corrupt');
        if(info && 'number' === typeof info.bytes){ entry.bytes = info.bytes; }
        if(info && 'string' === typeof info.sample){ entry.sample = info.sample.slice(0, 120); }
        q = entry.quarantined || '';
        if(q && (!fs || !fs.existsSync(q))){ q = ''; }
        if(!q && !(info && info.keep)){
          q = quarantine(key, now, info) || '';
          if(q){ entry.quarantined = q; moved = true; }
        }
      }
      save(rep, true, !(fresh || moved));
      console.STAT && console.STAT(now, rep.totalCorrupted, 'rad corrupt');
      return q;
    };

    mig.fix = mig.repaired = function(file, reason, count){
      var now = +new Date;
      var rep = load();
      if(!counted){
        counted = true;
        rep.restarts = (rep.restarts || 0) + 1;
      }
      rep.lastSeen = now;
      rep.totalRepaired = (rep.totalRepaired || 0) + (count || 1);
      var key = String(file || '?');
      var entry = rep.repaired[key];
      if(entry || Object.keys(rep.repaired).length < MAX){
        if(!entry){
          entry = rep.repaired[key] = { reason: String(reason || 'repaired'), count: 0, lastSeen: now };
        }
        entry.reason = String(reason || entry.reason || 'repaired');
        entry.count = (entry.count || 0) + (count || 1);
        entry.lastSeen = now;
      }
      save(rep, false);
    };

    mig.miss = function(file, p, info){
      if(p.err && info.old && ('.' === info.old || '..' === info.old)){
        p.err = u;
        p.not = true;
      }
      if(p.err){ return }
      if(!info.olds){
        var raw = oldnames(file), keep = [], enc = fname(file), i, alt;
        for(i = 0; i < raw.length; i++){
          alt = raw[i];
          if(!alt || alt === enc){ continue }
          if(diskNames && '.' !== alt[0] && '.tmp' !== alt.slice(-4).toLowerCase() && !diskNames[alt]){ continue }
          keep.push(alt);
        }
        info.olds = keep; info.oldi = 0;
      }
      if(info.oldi < info.olds.length){
        info.old = info.olds[info.oldi++];
        p.not = false;
        opt.store.get(info.old, p.read);
        return true;
      }
    };

    mig.save = function(file, raw, info, p){
      if(!info.old || info.stale || (r.disk && r.disk[file])){ return }
      var enc = fname(file), prev = info.old;
      if('string' === typeof raw && '{' !== raw[0] && p && p.disk && p.disk.$){
        try{ raw = JSON.stringify(p.disk.$); p.disk.size = raw.length; }catch(e){}
      }
      opt.store.put(enc, raw, function(err){
        if(!err){
          if(diskNames){ diskNames[enc] = 1; }
          mig.fix(file, 'Migrated legacy chunk to ' + enc, 1);
          if(opt.store.del && prev && prev.toLowerCase() !== enc.toLowerCase() && '.' !== prev && '..' !== prev){
            opt.store.del(prev, function(){
              if(diskNames){ delete diskNames[prev]; }
              p.done();
            });
            return;
          }
        }
        p.done();
      });
      return true;
    };

    function scan(cut){
      var list = [];
      if(!fs || !path){ return list }
      try{
        if(!fs.existsSync(opt.file)){ return list }
        var base = path.resolve(opt.file);
        var parent = path.dirname(base);
        var bname = path.basename(base);
        var pre = bname + '-';
        var ctmp = 'old_' + bname + '_corrupted.tmp';
        var i, fn, full, st, mtime, bdir, pdir;
        try{ bdir = fs.readdirSync(base); }catch(e){ bdir = []; }
        for(i = 0; i < bdir.length; i++){
          fn = bdir[i];
          if(!fn || '.tmp' !== fn.slice(-4)){ continue }
          full = path.join(base, fn);
          st = null; mtime = 0;
          try{ st = (fs.lstatSync ? fs.lstatSync : fs.statSync)(full); }catch(e){}
          if(!st || (st.isSymbolicLink && st.isSymbolicLink()) || ('function' === typeof st.isDirectory && st.isDirectory())){ continue }
          if(st && 'number' === typeof st.mtimeMs && isFinite(st.mtimeMs)){ mtime = st.mtimeMs; }
          else if(st && st.mtime){ mtime = +st.mtime || 0; }
          if(cut && mtime > cut){ continue }
          list.push({ full: full, name: fn, base: base, pre: pre, ctmp: ctmp, mtime: mtime, loc: true });
        }
        try{ pdir = fs.readdirSync(parent); }catch(e){ pdir = []; }
        for(i = 0; i < pdir.length; i++){
          fn = pdir[i];
          if(!fn || '.tmp' !== fn.slice(-4)){ continue }
          if(0 !== fn.indexOf(pre) && fn !== ctmp){ continue }
          full = path.join(parent, fn);
          st = null; mtime = 0;
          try{ st = (fs.lstatSync ? fs.lstatSync : fs.statSync)(full); }catch(e){}
          if(!st || (st.isSymbolicLink && st.isSymbolicLink()) || ('function' === typeof st.isDirectory && st.isDirectory())){ continue }
          if(st && 'number' === typeof st.mtimeMs && isFinite(st.mtimeMs)){ mtime = st.mtimeMs; }
          else if(st && st.mtime){ mtime = +st.mtime || 0; }
          if(cut && mtime > cut){ continue }
          list.push({ full: full, name: fn, base: base, pre: pre, ctmp: ctmp, mtime: mtime, loc: false });
        }
        if(list.length > 1){
          list.sort(function(a, b){ return (b.mtime || 0) - (a.mtime || 0); });
        }
      }catch(e){}
      return list;
    }

    var cut = +new Date;
    var boot = scan();

    function tmps(dir, after, init){
      after = after || function(){};
      var list = init ? (boot || scan(cut)) : scan(cut);
      if(init){ boot = null; }
      if(!list.length){ after(0); return }
      var i = 0, healed = 0, ef = fname(f);
      function next(){
        if(i >= list.length){ after(healed); return }
        if((!init && r.batch && r.batch.count) || ((setTimeout.turn || '').s || '').length){
          setTimeout(next, 10);
          return;
        }
        var item = list[i++];
        if(item.loc && dir && dir(item.name)){
          next();
          return;
        }
        function rm(){
          try{ if(fs.existsSync(item.full)){ fs.unlinkSync(item.full); } }catch(e){}
        }
        if(item.name === item.ctmp){
          rm();
          next();
          return;
        }
        var raw;
        try{ raw = fs.readFileSync(item.full, 'utf8'); }catch(e){ next(); return; }
        if(!raw || !raw.length || !r.parse || !Radix){
          rm();
          next();
          return;
        }
        var sub = (0 === item.name.indexOf(item.pre)) ? item.name.slice(item.pre.length) : item.name;
        var body = sub.slice(0, -4), tenc = body, dash = body.lastIndexOf('-'), dot = body.lastIndexOf('.');
        var sep = (dash > dot) ? dash : dot;
        if(sep > 0 && sep + 1 < body.length){
          var ok = true;
          for(var ti = sep + 1; ti < body.length; ti++){
            var cc = body.charCodeAt(ti);
            if(!((cc >= 48 && cc <= 57) || (cc >= 97 && cc <= 122))){ ok = false; break }
          }
          if(ok){ tenc = body.slice(0, sep); }
        }
        r.parse('~tmp', function(err, disk){
          if(err || !disk){
            rm();
            next();
            return;
          }
          if(dir && (tenc === ef || tenc === f)){
            var dadd = 0;
            Radix.map(disk, function(v, ck){
              if(1 !== v || ck === f){ return }
              try{
                var found = fs.existsSync(path.join(item.base, fname(ck)));
                if(!found){
                  var ckOlds = oldnames(ck), cki;
                  for(cki = 0; cki < ckOlds.length; cki++){
                    if(fs.existsSync(path.join(item.base, ckOlds[cki]))){ found = true; break }
                  }
                }
                if(found){
                  if(u === dir(ck) || !dir.unit){
                    dir(ck, 1);
                    dadd++;
                  }
                }
              }catch(e){}
            });
            if(!dadd){
              rm();
              next();
              return;
            }
            healed += dadd;
            mig.fix(f, 'Healed directory entries from ' + item.name, dadd);
            if(r.write){
              r.write(f, dir, function(werr){
                if(!werr){ rm(); }
                next();
              }, true);
            } else {
              rm();
              next();
            }
            return;
          }
          var items = [];
          Radix.map(disk, function(v, k){
            if(u !== v){ items.push([k, v]); }
          });
          if(!items.length){
            rm();
            next();
            return;
          }
          mig.heal(items, u, function(herr, count){
            if(!herr){
              if(count > 0){
                healed += count;
                mig.fix(item.name, 'Healed data from temporary file', count);
              }
              rm();
            }
            next();
          });
        }, raw, u, true);
      }
      next();
    }
    mig.tmps = tmps;

    mig.init = function(dir, old, done){
      done = done || function(){};
      if(!dir){
        mig.check = false;
        done();
        return;
      }
      var dirDirty = 0;
      if(old){
        // Migrate old v0.2019.x %1B directory entries safely (merged from legacy radmigtmp.js)
        var l = [];
        Radix && Radix.map(dir, function(v, fk){
          if(!v){ return }
          if(!(fk.indexOf('%1B') + 1)){ return }
          l.push([fk, v]);
        });
        if(l.length){
          (opt.log || console.log)("\n! ! ! WARNING ! ! !\nRAD v0.2020.x has detected OLD v0.2019.x data & automatically migrating. Automatic migration will be turned OFF in future versions! If you are just developing/testing, we recommend you reset your data. Please contact us if you have any concerns.\nThis message should only log once.");
          for(var i = 0; i < l.length; i++){
            var fk = l[i][0], fv = l[i][1];
            try{
              dir(decodeURIComponent(fk), fv);
              dir(fk, 0);
              dirDirty++;
            }catch(e){
              mig.corrupt(fk, 'Invalid URI encoding in directory entry', { keep: true });
            }
          }
        }
      }
      function ready(healed){
        if(!old && !healed){
          mig.check = false;
          done();
          return;
        }
        files = Object.create(null);
        pleft = 0;
        fleft = 0;
        Radix && Radix.map(dir, function(v, k){
          if(!v){ return }
          files[k] = 1;
          if(!parsed[k]){ pleft++; }
          if(!flushed[k]){ fleft++; }
        });
        finish();
        done();
      }
      var YIELD = ('undefined' !== typeof setImmediate) ? setImmediate : setTimeout;
      var from = (opt.code && opt.code.from) || '!';
      function dots(after){
        if(!r.parse || !Radix){ tmps(dir, after, true); return }
        var list = [], lows = [], canMove = !!(opt.store && 'function' === typeof opt.store.move && diskNames);
        Radix.map(dir, function(v, fk){
          if(!v){ return }
          if(fk < from && fk !== f){ lows.push(fk); return }
          var alts = oldnames(fk);
          if(!alts.length){ return }
          var unsafe = ('.' === fk[0] || '.' === fk.slice(-1) || '.tmp' === fk.slice(-4).toLowerCase() || ban.test(fk));
          if(unsafe){ list.push({ fk: fk, move: false }); return }
          if(canMove){
            var enc = fname(fk), alt = '';
            for(var ai = 0; ai < alts.length; ai++){
              if(diskNames[alts[ai]]){ alt = alts[ai]; break }
            }
            if(alt && !diskNames[enc]){ list.push({ fk: fk, move: true, alt: alt, enc: enc }); }
          }
        });
        function fold(cb){
          if(!lows.length){ tmps(dir, cb, true); return }
          var li = 0, healed = 0;
          function delOld(fk, fin){
            if(!opt.store || 'function' !== typeof opt.store.del){ fin(); return }
            var alts = [fname(fk)].concat(oldnames(fk)), di = 0;
            (function nextDel(){
              if(di >= alts.length){ fin(); return }
              var nm = alts[di++];
              if(!nm || '.' === nm || '..' === nm){ nextDel(); return }
              opt.store.del(nm, function(){
                if(diskNames){ delete diskNames[nm]; }
                nextDel();
              });
            }());
          }
          function step(){
            if(li >= lows.length){ tmps(dir, function(th){ cb(healed + (th || 0)); }, true); return }
            var fk = lows[li++];
            r.parse(fk, function(err, disk, info){
              if(err && info && info.corrupt){
                mig.corrupt(fk, err, info);
                if(r.find && r.find.bad){ r.find.bad(fk, function(){ YIELD(step, 0); }); return }
                YIELD(step, 0); return;
              }
              if(err){ YIELD(step, 0); return }
              var items = [];
              if(disk){
                Radix.map(disk, function(v, k){ if(u !== v){ items.push([k, v]); } });
              }
              function retire(count){
                healed += (count || 0);
                if(items.length){ mig.fix(fk, 'Folded legacy sub-root chunk into ' + from, count || items.length); }
                if(r.find && r.find.bad){
                  r.find.bad(fk, function(){ delOld(fk, function(){ YIELD(step, 0); }); });
                } else {
                  delOld(fk, function(){ YIELD(step, 0); });
                }
              }
              if(!items.length){ retire(0); return }
              mig.heal(items, u, function(herr, count){
                if(herr){ YIELD(step, 0); return }
                retire(count);
              });
            }, u, u, true);
          }
          step();
        }
        if(!list.length){ fold(after); return }
        var i = 0, busy = 0;
        function pump(){
          if(busy){ busy = 2; return }
          do {
            busy = 1;
            if(i >= list.length){ busy = 0; fold(after); return }
            var job = list[i++];
            if(job.move){
              opt.store.move(job.alt, job.enc, (function(j){
                return function(merr){
                  if(!merr){
                    if(diskNames){ diskNames[j.enc] = 1; delete diskNames[j.alt]; }
                    mig.fix(j.fk, 'Migrated legacy chunk to ' + j.enc, 1);
                  }
                  next();
                };
              }(job)));
            } else {
              r.parse(job.fk, (function(j){
                return function(err, disk, info){
                  if(err && info && info.corrupt){
                    mig.corrupt(j.fk, err, info);
                    if(r.find && r.find.bad){
                      r.find.bad(j.fk, next);
                      return;
                    }
                  }
                  next();
                };
              }(job)), u, u, true);
            }
          } while(busy === 2);
          busy = 0;
        }
        function next(){
          if(busy === 1){ busy = 2; return }
          pump();
        }
        pump();
      }
      if(!old){
        tmps(dir, ready, true);
        return;
      }
      function start(){
        if(dirDirty && r.write){
          dirDirty = 0;
          r.write(f, dir, function(){ dots(ready); }, true);
          return;
        }
        dots(ready);
      }
      if(opt.store && opt.store.list && Radix){
        var reconciled = 0, listed = false, ef = fname(f), lto = null;
        var wait = opt.store.list.wait;
        function arm(){
          if(!wait){ return }
          if(lto){ clearTimeout(lto); }
          lto = setTimeout(function(){
            if(listed){ return }
            listed = true;
            start();
          }, wait);
        }
        arm();
        var names = [];
        function finishrec(){
          if(reconciled){
            mig.fix(f, 'Reconciled directory entries from store.list', reconciled);
            dirDirty += reconciled;
          }
          start();
        }
        function addKey(key){
          if(key === f){ return }
          var existing = dir(key);
          // Never resurrect tombstoned entries (existing === 0 && dir.unit).
          if(u === existing || !dir.unit){ dir(key, 1); reconciled++; }
        }
        function reconcile(){
          try{
            var hashed = [], hi = 0, file, key;
            for(var ni = 0; ni < names.length; ni++){
              file = names[ni];
              if(file.indexOf(',~') >= 0){ hashed.push(file); continue }
              key = fkey(file);
              if(u === key){
                mig.corrupt(file, 'Invalid URI encoding in directory filename', { keep: true });
              } else {
                addKey(key);
              }
            }
            if(!hashed.length){ finishrec(); return }
            function step(){
              if(hi >= hashed.length){ finishrec(); return }
              var hf = hashed[hi++];
              if(r.boundary){
                r.boundary(hf, function(hkey){
                  if(u === hkey){
                    mig.corrupt(hf, 'Could not derive boundary from hashed chunk', { keep: true });
                  } else {
                    addKey(hkey);
                  }
                  YIELD(step, 0);
                });
                return;
              }
              mig.corrupt(hf, 'Could not derive boundary from hashed chunk', { keep: true });
              YIELD(step, 0);
            }
            step();
          }catch(e){ finishrec(); }
        }
        function each(file, err){
          if(listed){ return }
          if(err && (!file || 'number' !== typeof err)){
            listed = true;
            if(lto){ clearTimeout(lto); }
            start();
            return;
          }
          if(!file){
            listed = true;
            if(lto){ clearTimeout(lto); }
            diskNames = diskNames || Object.create(null);
            reconcile();
            return;
          }
          arm();
          if('.' !== file[0] && '.tmp' !== file.slice(-4)){
            (diskNames || (diskNames = Object.create(null)))[file] = 1;
          }
          if(file === f || file === ef || file === oldname(f)){ return }
          if('.' === file[0] || '.tmp' === file.slice(-4)){ return }
          names.push(file);
        }
        try{
          opt.store.list(each);
        }catch(e){
          if(!listed){
            listed = true;
            if(lto){ clearTimeout(lto); }
            start();
          }
        }
        return;
      }
      start();
    };

    mig.wrote = function(file){
      if(file === f){ return }
      if(files && files[file]){
        if(!parsed[file]){
          parsed[file] = 1;
          pleft--;
        }
        finish();
        return;
      }
      parsed[file] = 1;
      flushed[file] = 1;
      finish();
    };

    mig.parse = function(file, tree){
      if('~tmp' === file){
        clean(tree);
        return;
      }
      if(!mig.check || parsed[file]){ return }
      var stripped = clean(tree);
      if(stripped){
        mig.fix(file, 'Sanitized invalid/undefined radix branches', stripped);
      }
      if(file === f){ return }
      parsed[file] = 1;
      if(files && files[file]){
        pleft--;
        finish();
      }
    };

    mig.flush = function(file, disk, end){
      if(!mig.check || flushed[file]){ return null }
      flushed[file] = 1;
      if(files && files[file]){
        fleft--;
        finish();
      }
      if(!disk || u === end || !Radix){ return null }
      var stray = [];
      Radix.map(disk, function(v, k){
        stray.push([k, v]);
      }, {start: end});
      if(!stray.length){ return null }
      var clean = Radix();
      clean.file = file;
      Radix.map(disk, function(v, k){
        if(k >= end){ return true }
        clean(k, v);
      });
      mig.fix(file, 'Evicted legacy mislocated keys >= ' + end, stray.length);
      return { disk: clean, items: stray };
    };

    function state(v){
      if('function' === typeof opt.state){ return opt.state(v) }
      if(v && 'object' === typeof v && 'number' === typeof v['>'] && isFinite(v['>']) && has.call(v, '>')){
        return v['>'];
      }
      var fn = api.decode || dec;
      if('string' === typeof v && fn){
        var idx = v.lastIndexOf('>');
        if(idx >= 0){
          var st = fn(v.slice(idx + 1), null, String.fromCharCode(27));
          if('number' === typeof st && isFinite(st)){
            return st;
          }
        }
      }
      return u;
    }

    function pick(existing, incoming, key, file){
      if('function' === typeof opt.compare){
        return opt.compare(existing, incoming, key, file);
      }
      if(u === existing){ return incoming }
      var vs = state(incoming), es = state(existing);
      if(u !== vs && (u === es || vs > es)){ return incoming }
      return u;
    }

    mig.heal = function(items, DBG, done){
      if(!items || !items.length || !Radix){ done(u, 0); return }
      var queue = items.slice(0);
      var idx = 0, guards = 0, cascades = 0, total = 0, berr;
      var from = (opt.code && opt.code.from) || '!';
      (function step(){
        if(idx >= queue.length){ done(berr, total); return }
        var start = idx;
        var range = r.find.range(queue[idx][0]);
        var tf = range.file, end = range.next;
        var group = [];
        while(idx < queue.length && (tf === from || queue[idx][0] >= tf) && (u === end || queue[idx][0] < end)){
          group.push(queue[idx++]);
        }
        function apply(err, disk, info){
          if(err && info && info.corrupt){
            mig.corrupt(tf, err, info);
            if(tf !== from && guards < 8){
              guards++;
              idx = start;
              r.find.bad(tf, step);
              return;
            }
            disk = Radix();
            disk.file = tf;
            err = u;
          }
          if(err){
            if(!berr){ berr = err; }
            step();
            return;
          }
          disk = disk || Radix();
          disk.file = tf;
          var stray = (mig.check && mig.flush && u !== end) ? mig.flush(tf, disk, end) : null;
          if(stray){
            disk = stray.disk;
            if(r.disk && r.disk[tf]){ r.disk[tf] = disk; }
            if(stray.items && stray.items.length && cascades < 256){
              cascades++;
              for(var si = 0; si < stray.items.length; si++){
                queue.push(stray.items[si]);
              }
            }
          }
          var changed = 0;
          for(var gi = 0; gi < group.length; gi++){
            var sk = group[gi][0], sv = group[gi][1];
            if(u === sv){ continue }
            var existing = disk(sk);
            if(!disk.unit && u !== existing){ existing = u; }
            var chosen = pick(existing, sv, sk, tf);
            if(u !== chosen && chosen !== existing){
              disk(sk, chosen);
              changed++;
            }
          }
          total += changed;
          if(!changed && !stray){
            step();
            return;
          }
          r.write(tf, disk, function(werr){
            if(werr && !berr){ berr = werr; }
            step();
          }, u, DBG);
        }
        if(r.disk && r.disk[tf]){
          apply(u, r.disk[tf]);
          return;
        }
        r.parse(tf, apply, u, DBG, true);
      }());
    };

    mig.radfirst = radfirst;
    mig.match = function(key, file){ return oldname1(key) === file || oldname0(key) === file; };
    mig.decode = function(file, data, p, info){ return radec(file, data, p, info, mig); };

    return mig;
  }

  Radmig._loaded = true;
  Radmig.encode = enc;
  Radmig.decode = dec;
  Radmig.radec = radec;
  Radmig.radfirst = radfirst;

  try{ if('function' !== typeof module.exports){ module.exports = Radmig; } }catch(e){}
  if(win){
    win.RadiskMigrate = win.RadiskMigrate || Radmig;
  }
  attach(Radmig);

}());
