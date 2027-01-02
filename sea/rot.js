;(function(){

    var User = require('./user'), SEA = User.SEA, Gun = User.GUN, S = require('./settings'), get = require('./shim').get, u;
    var has = Object.prototype.hasOwnProperty;
    var SYS = Object.assign(Object.create(null), {_: 1, pub: 1, epub: 1, kpub: 1, alias: 1, auth: 1, rot: 1, seal: 1});
    var valid = Gun.valid, link = function(d, l){ return 'string' == typeof (l = valid(d)) && l };
    // Global cutoff timestamp (< T) for legacy P-256 owner-session healing (explicitly allowed to bypass naming rules here, matching SEA.opt.shuffle_attack)
    if(u === SEA.opt.p256_attack){ SEA.opt.p256_attack = Date.UTC(2029, 0, 1) }
    // Optional migration traversal bounds e.g. {max: N, deep: D} (0 = unlimited by default; explicitly allowed to bypass naming rules here)
    SEA.opt.p256_prune = SEA.opt.p256_prune || 0;

    function yp(txt){ return new Promise(function(ok){ JSON.parseAsync(txt, function(e, d){ ok(e ? u : d) }) }) }
    function ys(obj){ return new Promise(function(ok){ JSON.stringifyAsync(obj, function(e, s){ ok(e ? u : s) }) }) }

    // O(1) zero-alloc P-256 check: untagged x.y has 1 dot at index >= 33 (safe even if P-256 x starts with 'P-')
    SEA.opt.old = function(pub){
      if('string' !== typeof pub || pub.length > 128 || (SEA.opt.len && pub.length > SEA.opt.len)){ return false }
      var i = pub.indexOf('.');
      return i >= 33 && pub.length > i + 1 && 0 > pub.indexOf('.', i + 1);
    };
    function up(pub){ var c = S.ecc(pub); return !!(c && 'P-256' !== c.id) }
    SEA.opt.rot = async function(val, from){
      if('string' !== typeof val || !val || val === from || (SEA.opt.len && val.length > SEA.opt.len)){ return false }
      var vc = S.ecc(val), fc = S.ecc(from);
      if(!vc || 'P-256' === vc.id){ return false }
      if(fc && fc.crv && vc.crv && (vc.bits || 256) < (fc.bits || 256)){ return false } // reject same-family EC curve downgrade (zero hardcoded table)
      try{
        if(!vc.raw && S.native && S.native !== S.sub(vc)){ await S.native.importKey('jwk', S.jwk(val, null, vc), vc.imp, false, ['verify']) }
        return !!(await S.vkey(val, vc));
      }catch(e){ return false }
    };

    // Async YSON unpack for signed envelopes (zero sync JSON.parse in ./rot, <9ms turn-safe)
    async function opena(raw){
      if('string' !== typeof raw){ return raw }
      var s = ('SEA{' === raw.slice(0, 4))? raw.slice(3) : raw;
      if(123 !== s.charCodeAt(0)){ return raw }
      var j = await yp(s);
      if(j && 'object' === typeof j && has.call(j, ':')){ return j[':'] }
      return raw;
    }

    // Zero-alloc root soul peek for O(1) fast bail-out on non-user / non-P-256 chains
    function peek(gun){
      var at = gun && gun._, r = at && at.root;
      if(!r){ return }
      while(at && at.back && at !== r){
        if(at.soul){ return at.soul }
        if(at.get && 126 === at.get.charCodeAt(0) && at.back === r){ return at.get }
        at = at.back;
      }
    }

    // O(depth) chain walk (only called after peek() confirms a user soul that needs mirroring)
    function walk(gun){
      var at = gun && gun._, root = gun && gun.back(-1), soul, keys = [];
      if(!at || !root){ return }
      while(at && at.back && at !== root._){
        if(at.soul){ soul = at.soul; break }
        if(at.get){
          if(126 === at.get.charCodeAt(0) && (!at.back || at.back === root._)){ soul = at.get; break }
          keys.unshift(at.get);
        }
        at = at.back;
      }
      if(!soul || 126 !== soul.charCodeAt(0)){ return }
      return {root: root, soul: soul, keys: keys};
    }

    function hop(root, soul, pub, to, keys){
      var g = root.get('~' + to + soul.slice(1 + pub.length));
      for(var i = 0; i < keys.length; i++){ g = g.get(keys[i]) } // O(depth) to mirror subpath on ~<rot>
      return g;
    }

    function find(root, pub, cb, wait){
      var map = root._.graph, key = '~' + pub, node = map && has.call(map, key) ? map[key] : u;
      if(node && has.call(node, 'rot')){
        opena(node.rot).then(function(r){ cb(up(r)? r : u) });
        return;
      }
      var done, t;
      function fin(r){
        if(done){ return } done = 1;
        if(t){ clearTimeout(t) }
        cb(up(r)? r : u);
      }
      once.call(root.get(key).get('rot'), fin);
      t = setTimeout(function(){ fin(u) }, wait || 150);
    }

    // O(1) check: if ~<pub>/seal.<op> exists, its privNew-signed HAM state timestamp must also be < SEA.opt.p256_attack
    function due(root, pub, op){
      var map = root._.graph, sn = map && has.call(map, '~' + pub + '/seal') ? map['~' + pub + '/seal'] : u;
      var st = sn && sn._ && sn._['>'] && has.call(sn._['>'], op) ? sn._['>'][op] : 0;
      return !st || st < SEA.opt.p256_attack;
    }

    // Owner-session-only < T healing: if logged-in owner misses a key on ~<pubNew>, migrate it and return the newly migrated data
    function heal(gun, t, pub, opt, cb){
      var usr = t.root._.user, sea = usr && usr._ && usr._.sea, p256 = sea && sea.p256;
      if(!p256 || !p256.length || !usr.is || usr.is.pub !== pub || Date.now() >= SEA.opt.p256_attack){ return once.call(gun, cb, opt) }
      if(1 === t.keys.length && SYS[t.keys[0]] && t.soul === '~' + pub){ return once.call(gun, cb, opt) }
      once.call(gun, function(v, k){
        if(u !== v){ return cb.call(gun, v, k) } // present (including null) -> never fall back!
        var idx = 0;
        (function next(){
          if(idx >= p256.length){ return cb.call(gun, u, k) }
          var leg = p256[idx++];
          if(!leg || !leg.pub || !due(t.root, pub, leg.pub)){ return next() }
          var hd, ht;
          function gotOld(ov, ok){
            if(hd){ return } hd = 1; if(ht){ clearTimeout(ht) }
            if(u === ov){ return next() }
            SEA.opt.move(t.root, leg, sea, {force: 1}).then(function(){
              once.call(gun, function(nv, nk){ cb.call(gun, u !== nv ? nv : ov, u !== nv ? nk : ok) }, opt);
            });
          }
          once.call(hop(t.root, t.soul, pub, leg.pub, t.keys), gotOld, opt);
          ht = setTimeout(function(){ gotOld(u) }, (opt && opt.wait) || 200);
        }());
      }, opt);
      return gun;
    }

    // R3: Parallel read lookup on ~<pub256> (INV6 + INV8; zero-alloc fast bail; adds no crypto of its own: signed data is still verified once by SEA.check when it arrives, reads of already-verified local graph do not re-verify)
    var once = Gun.chain.once, on = Gun.chain.on, put = Gun.chain.put;
    Gun.chain.once = function(cb, opt){
      if('function' !== typeof cb){ return once.call(this, cb, opt) }
      var gun = this, s = peek(gun);
      if(!s || 126 !== s.charCodeAt(0) || 64 === s.charCodeAt(1)){ return once.call(gun, cb, opt) }
      var d = s.slice(0, 48).indexOf('.');
      if(0 > d){ return once.call(gun, cb, opt) } // O(1) bail on no-dot/huge-tag '~' souls
      if(34 > d){
        // Non-P-256 account: INV8 strict for all external reads; only logged-in owner < T may heal misses via ek.p256
        var r0 = gun._.root, u0 = r0 && r0.user, sea0 = u0 && u0._ && u0._.sea;
        if(!sea0 || !sea0.p256 || !u0.is || Date.now() >= SEA.opt.p256_attack){ return once.call(gun, cb, opt) }
        var t0 = walk(gun), p0 = t0 && SEA.opt.pub(t0.soul);
        if(p0 && u0.is.pub === p0){ return heal(gun, t0, p0, opt, cb) }
        return once.call(gun, cb, opt);
      }
      var t = walk(gun), pub = t && SEA.opt.pub(t.soul);
      if(!pub || !SEA.opt.old(pub)){ return once.call(gun, cb, opt) } // INV8: O(1) bail for non-P-256
      if(1 === t.keys.length && SYS[t.keys[0]] && t.soul === '~' + pub){ return once.call(gun, cb, opt) }
      var done, a, av, ak, b, bv, bk, rd, rot;
      function end(){
        if(done){ return }
        if(b && u !== bv){ done = 1; return cb.call(gun, bv, bk) }
        if(rd && (!rot || b) && a){ done = 1; return cb.call(gun, av, ak) }
      }
      once.call(gun, function(v, k){ a = 1; av = v; ak = k; end() }, opt);
      find(t.root, pub, function(r){
        rd = 1; rot = r;
        if(r){
          var ht;
          function gotB(v, k){ if(b){ return } b = 1; bv = v; bk = k; if(ht){ clearTimeout(ht) } end() }
          once.call(hop(t.root, t.soul, pub, r, t.keys), gotB, opt);
          ht = setTimeout(function(){ gotB(u) }, (opt && opt.wait) || 200);
        } else {
          end();
        }
      }, (opt && opt.wait) || 150);
      return gun;
    };

    // Owner-session-only < T healing for live .on() subscriptions
    function healOn(gun, t, pub, tag, arg, eas, as){
      var usr = t.root._.user, sea = usr && usr._ && usr._.sea, p256 = sea && sea.p256;
      if(!p256 || !p256.length || !usr.is || usr.is.pub !== pub || Date.now() >= SEA.opt.p256_attack){ return on.call(gun, tag, arg, eas, as) }
      if(1 === t.keys.length && SYS[t.keys[0]] && t.soul === '~' + pub){ return on.call(gun, tag, arg, eas, as) }
      var got = false, ret = on.call(gun, function(v, k, m, e){
        if(u !== v){ got = true }
        tag.call(this, v, k, m, e);
      }, arg, eas, as);
      setTimeout(function(){
        if(got || Date.now() >= SEA.opt.p256_attack){ return }
        p256.forEach(function(leg){
          if(!leg || !leg.pub || !due(t.root, pub, leg.pub)){ return }
          var done, tm;
          function hit(ov){
            if(done){ return } done = 1; if(tm){ clearTimeout(tm) }
            if(u !== ov && !got){ SEA.opt.move(t.root, leg, sea, {force: 1}) }
          }
          once.call(hop(t.root, t.soul, pub, leg.pub, t.keys), hit);
          tm = setTimeout(function(){ hit(u) }, 200);
        });
      }, 60);
      return ret;
    }

    Gun.chain.on = function(tag, arg, eas, as){
      if('function' !== typeof tag){ return on.call(this, tag, arg, eas, as) }
      var gun = this, s = peek(gun);
      if(!s || 126 !== s.charCodeAt(0) || 64 === s.charCodeAt(1)){ return on.call(gun, tag, arg, eas, as) }
      var d = s.slice(0, 48).indexOf('.');
      if(0 > d){ return on.call(gun, tag, arg, eas, as) } // O(1) bail on no-dot/huge-tag '~' souls
      if(34 > d){
        var r0 = gun._.root, u0 = r0 && r0.user, sea0 = u0 && u0._ && u0._.sea;
        if(!sea0 || !sea0.p256 || !u0.is || Date.now() >= SEA.opt.p256_attack){ return on.call(gun, tag, arg, eas, as) }
        var t0 = walk(gun), p0 = t0 && SEA.opt.pub(t0.soul);
        if(p0 && u0.is.pub === p0){ return healOn(gun, t0, p0, tag, arg, eas, as) }
        return on.call(gun, tag, arg, eas, as);
      }
      var t = walk(gun), pub = t && SEA.opt.pub(t.soul);
      if(!pub || !SEA.opt.old(pub)){ return on.call(gun, tag, arg, eas, as) }
      if(1 === t.keys.length && SYS[t.keys[0]] && t.soul === '~' + pub){ return on.call(gun, tag, arg, eas, as) }
      var won = false;
      find(t.root, pub, function(rot){
        if(!rot){ return }
        on.call(hop(t.root, t.soul, pub, rot, t.keys), function(v, k, m, e){
          if(u !== v){ won = true; tag.call(this, v, k, m, e) }
        }, arg, eas, as);
      });
      return on.call(gun, function(v, k, m, e){ if(!won){ tag.call(this, v, k, m, e) } }, arg, eas, as);
    };

    // INV5: O(1) zero-allocation bail unless logged-in user holds ek.p256; redirects owned P-256 writes to ~<pubNew>
    Gun.chain.put = function(data, cb, as){
      var gun = this, root = gun && gun.back(-1), usr = root && root._ && root._.user;
      var sea = usr && usr._ && usr._.sea, p256 = sea && sea.p256;
      if(!p256 || !p256.length || !usr.is || !usr.is.pub){ return put.call(gun, data, cb, as) } // O(1) fast path
      var s = peek(gun);
      if(!s || 126 !== s.charCodeAt(0) || 64 === s.charCodeAt(1) || 34 > s.slice(0, 48).indexOf('.')){ return put.call(gun, data, cb, as) }
      var t = walk(gun), pub = t && SEA.opt.pub(t.soul);
      if(pub && SEA.opt.old(pub) && !(1 === t.keys.length && 'rot' === t.keys[0] && t.soul === '~' + pub)){
        if(p256.some(function(x){ return x && x.pub === pub })){ // O(k) for tiny k legacy keys (typically 1)
          return put.call(hop(t.root, t.soul, pub, usr.is.pub, t.keys), data, cb, as);
        }
      }
      return put.call(gun, data, cb, as);
    };

    // Null-prototype + async YSON signed write helper (never mutates user._.sea, never blocks >9ms)
    async function save(root, soul, key, val, pair){
      if('__proto__' === key || '__proto__' === soul){ return }
      var st = Gun.state();
      var sg = await SEA.sign({'#': soul, '.': key, ':': val, '>': st}, pair, null, {raw: 1});
      if(!sg || !sg.s){ return }
      var enc = await ys({':': val, '~': sg.s});
      if(!enc){ return }
      var msg = Object.create(null), nd = Object.create(null), gt = Object.create(null), meta = Object.create(null);
      gt[key] = st; meta['#'] = soul; meta['>'] = gt; nd._ = meta; nd[key] = enc; msg[soul] = nd;
      root.on('in', {'#': String.random(9), put: msg});
    }

    // R5: Lazy, low-priority, bottom-up, chunked idempotent background traversal (clean .seal; opt-in SEA.opt.p256_prune caps)
    SEA.opt.move = function(root, was, now, opt){
      if(!root || !was || !now || !was.pub || !now.pub){ return Promise.resolve() }
      opt = opt || {};
      var pr = SEA.opt.p256_prune || 0;
      var op = was.pub, np = now.pub, pre = '~' + op, dst = '~' + np, seal = dst + '/seal';
      var map = root._.graph || (root._.graph = Object.create(null));
      var max = opt.max || (pr && pr.max) || 0, deep = opt.deep || (pr && pr.deep) || 0, chunk = opt.chunk || 16, count = 0;
      var seen = Object.create(null);

      async function copy(src, to, d){
        var st = seen[src];
        if(1 === st || 2 === st){ return true } // 1 = active cycle back-edge, 2 = completed
        if(3 === st || (deep && d > deep) || (max && count >= max)){ seen[src] = 3; return false } // 3 = failed/capped (never link as cycle!)
        seen[src] = 1; count++;
        var top = (src === pre);
        if(top && was.priv){
          var pn = has.call(map, pre) ? map[pre] : u;
          var cur = pn && has.call(pn, 'rot') ? await opena(pn.rot) : u;
          if(!up(cur)){ await save(root, pre, 'rot', np, was) }
        }
        // Clean fast-exit on future logins if .seal[op] exists and every listed top-level field is already on ~<dst>
        if(top && !opt.force){
          var sn0 = has.call(map, seal) ? map[seal] : u, dn0 = has.call(map, dst) ? map[dst] : u;
          if(sn0 && has.call(sn0, op) && dn0){
            var fl = await yp(await opena(sn0[op]));
            if(Array.isArray(fl) && fl.every(function(k){ return has.call(dn0, k) && u !== dn0[k] })){ seen[src] = 2; return true }
          }
        }
        var a = has.call(map, src) ? map[src] : u;
        if(!a){
          await new Promise(function(ok){
            var done;
            once.call(root.get(src), function(){ if(!done){ done = 1; ok() } });
            setTimeout(function(){ if(!done){ done = 1; ok() } }, 120);
          });
          a = has.call(map, src) ? map[src] : u;
          if(!a){ seen[src] = 3; return false }
        }
        var b = has.call(map, to) ? map[to] : u, keys = Object.keys(a), have = Object.create(null);
        for(var j = 0; j < keys.length; j++){ have[keys[j]] = 1 } // O(N) once to keep seal merge O(1) per key
        if(top && false !== opt.seal){
          var list = keys.filter(function(k){ return !SYS[k] }).sort();
          var sn = has.call(map, seal) ? map[seal] : u;
          if(!sn || !has.call(sn, op)){
            var raw = await ys(list);
            if(raw){
              await save(root, dst, 'seal', {'#': seal}, now);
              await save(root, seal, op, raw, now);
            }
          } else {
            var prev = await yp(await opena(sn[op]));
            if(Array.isArray(prev)){
              for(var m = 0; m < prev.length; m++){ // O(M) via null-proto set (never O(N^2))
                var pk = prev[m];
                if('string' === typeof pk && !have[pk]){ have[pk] = 1; keys.push(pk) }
              }
            }
          }
        }
        // Bottom-up chunked copy: shallow children finish BEFORE parent link points to upgraded soul
        for(var i = 0; i < keys.length; i++){
          if(i && 0 === (i % chunk)){ await new Promise(function(ok){ setTimeout.turn(ok) }) }
          var k = keys[i];
          if('_' === k || (top && SYS[k]) || !has.call(a, k)){ continue }
          b = has.call(map, to) ? map[to] : u;
          if(b && has.call(b, k) && u !== b[k]){ continue } // never clobber existing value or null
          var v = await opena(a[k]);
          if(u === v){ continue }
          var lk = link(v);
          if(lk){
            if(lk === pre || 0 === lk.indexOf(pre + '/')){
              var nxt = dst + lk.slice(pre.length);
              var cs = seen[lk];
              if(1 === cs || 2 === cs){
                await save(root, to, k, {'#': nxt}, now); // active cycle back-edge or already completed
              } else if(3 !== cs){
                await new Promise(function(ok){ setTimeout.turn(ok) });
                var ok = await copy(lk, nxt, d + 1); // bottom-up: copy children FIRST
                if(ok){ await save(root, to, k, {'#': nxt}, now) } // only link parent after child finishes!
              }
            } else {
              await save(root, to, k, {'#': lk}, now);
            }
          } else {
            await save(root, to, k, v, now);
          }
        }
        seen[src] = 2;
        return true;
      }

      return new Promise(function(ok){
        setTimeout.turn(function(){ copy(pre, dst, 0).then(ok, ok) });
      });
    };

    // R4: S1_MIGRATE reusing user.create(alias, pass, cb, {already: 1, p256: carry, check: false})
    SEA.opt.auto = async function(gun, root, alias, pass, was, data, opt, cb){
      // S1c_CONCURRENT_RACE: if ~<oldPub>.rot already points to a valid upgraded account decryptable with pass, adopt it
      try{
        var map = root._.graph, src = '~' + was.pub, old = map && has.call(map, src) ? map[src] : u;
        var rot = old && has.call(old, 'rot') ? await opena(old.rot) : u;
        if(up(rot) && rot !== was.pub){
          var dst = '~' + rot, got = has.call(map, dst) ? map[dst] : u;
          if(!got || !got.auth || !got.epub){
            await new Promise(function(ok){
              var done, ev;
              on.call(root.get(dst), function(v, k, m, e){
                ev = e;
                var cur = has.call(map, dst) ? map[dst] : u;
                if(!done && cur && cur.auth && cur.epub){ done = 1; ev && ev.off && ev.off(); ok() }
              });
              setTimeout(function(){ if(!done){ done = 1; ev && ev.off && ev.off(); ok() } }, 350);
            });
            got = has.call(map, dst) ? map[dst] : u;
          }
          if(got && got.auth && await opena(got.pub) === rot && got.epub){
            var ra = await yp(await opena(got.auth));
            if(ra && ra.ek && ra.s){
              var rp = await SEA.work(pass, ra.s), ek = await SEA.decrypt(ra.ek, rp);
              if(ek && ek.priv && ek.epriv){
                var own = {pub: rot, epub: await opena(got.epub), priv: ek.priv, epriv: ek.epriv};
                if(got.kpub){ own.kpub = await opena(got.kpub) }
                if(ek.kpriv){ own.kpriv = ek.kpriv }
                if(ek.p256 && ek.p256.length){ own.p256 = ek.p256 }
                var usr = root._.user, upt = usr._ && usr._.opt, at = usr._ = root.get(dst)._;
                at.opt = upt; at.sea = own; at.old = was.pub;
                usr.is = {pub: own.pub, epub: own.epub, alias: alias};
                if(own.kpub){ usr.is.kpub = own.kpub }
                SEA.opt.move(root, was, own);
                if(SEA.window && ((gun.back('user')._).opt || opt).remember){
                  try{ var sS = SEA.window.sessionStorage; sS.recall = true; sS.pair = JSON.stringify(own) }catch(e){}
                }
                cb(at);
                try{
                  if(root._.tag.auth){ (root._).on('auth', at) }
                  else { setTimeout(function(){ (root._).on('auth', at) }, 1) }
                }catch(e){ Gun.log("Your 'auth' callback crashed with:", e) }
                return;
              }
            }
          }
        }
      }catch(e){}
      var carry = (was.p256 && was.p256.length ? was.p256.slice() : []).concat([was]);
      gun.create(alias, pass, async function(ack){
        if(!ack || ack.err){ return cb(ack || {err: 'Migration create failed.'}) }
        var usr = root._.user, now = usr && usr._ && usr._.sea;
        if(!now || !now.pub){ return cb({err: 'Migration key missing.'}) }
        var upt = usr._ && usr._.opt, at = usr._ = root.get('~' + now.pub)._;
        at.opt = upt;
        at.sea = now;
        at.old = was.pub;
        usr.is = {pub: now.pub, epub: now.epub, alias: alias};
        if(get(now, 'kpub')){ usr.is.kpub = get(now, 'kpub') }
        await save(root, '~' + was.pub, 'rot', now.pub, was);
        SEA.opt.move(root, was, now);
        if(SEA.window && ((gun.back('user')._).opt || opt).remember){
          try{
            var sS = SEA.window.sessionStorage;
            sS.recall = true;
            sS.pair = JSON.stringify(now);
          }catch(e){}
        }
        cb(at);
        try{
          if(root._.tag.auth){ (root._).on('auth', at) }
          else { setTimeout(function(){ (root._).on('auth', at) }, 1) }
        }catch(e){ Gun.log("Your 'auth' callback crashed with:", e) }
      }, {already: 1, p256: carry, check: false});
    };
  
}());