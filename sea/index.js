;(function(){

    var SEA = require('./sea'), shim = require('./shim'), S = require('./settings'), noop = function() {}, has = shim.has, get = shim.get, u;
    var Gun = (SEA.window||'').GUN || require((''+u === typeof MODULE?'.':'')+'./gun', 1);
    // After we have a GUN extension to make user registration/login easy, we then need to handle everything else.

    function matchPath(target, pat){
      if('string' !== typeof target){ return false }
      if(pat && 'object' === typeof pat){
        var pre = pat['*'];
        if('string' === typeof pre && has.call(pat, '*') && !has.call(pat, '=')){
          if(!pre.length){ return true }
          if(target.slice(0, pre.length) !== pre){ return false }
          return pre[pre.length - 1] === '/' || target.length === pre.length || target[pre.length] === '/';
        }
      }
      return String.match(target, pat);
    }

    // We do this with a GUN adapter, we first listen to when a gun instance is created (and when its options change)
    Gun.on('opt', function(at){
      if(!at.sea){ // only add SEA once per instance, on the "at" context.
        at.sea = {own: Object.create(null)};
        at.on('put', check, at); // SEA now runs its firewall on HAM diffs, not all i/o.
      }
      this.to.next(at); // make sure to call the "next" middleware adapter.
    });

    // Alright, this next adapter gets run at the per node level in the graph database.
    // correction: 2020 it gets run on each key/value pair in a node upon a HAM diff.
    // This will let us verify that every property on a node has a value signed by a public key we trust.
    // If the signature does not match, the data is just `undefined` so it doesn't get passed on.
    // If it does match, then we transform the in-memory "view" of the data into its plain value (without the signature).
    // Now NOTE! Some data is "system" data, not user data. Example: List of public keys, aliases, etc.
    // This data is self-enforced (the value can only match its ID), but that is handled in the `security` function.
    // From the self-enforced data, we can see all the edges in the graph that belong to a public key.
    // Example: ~ASDF is the ID of a node with ASDF as its public key, signed alias and salt, and
    // its encrypted private key, but it might also have other signed values on it like `profile = <ID>` edge.
    // Using that directed edge's ID, we can then track (in memory) which IDs belong to which keys.
    // Here is a problem: Multiple public keys can "claim" any node's ID, so this is dangerous!
    // This means we should ONLY trust our "friends" (our key ring) public keys, not any ones.
    // I have not yet added that to SEA yet in this alpha release. That is coming soon, but beware in the meanwhile!

    function check(msg){ // REVISE / IMPROVE, NO NEED TO PASS MSG/EVE EACH SUB?
      var eve = this, at = eve.as, put = msg.put, soul = put['#'], key = put['.'], val = put[':'], state = put['>'], id = msg['#'], tmp;
      if(!soul || !key){ return }
      if(msg._ && msg._.faith && at.opt && at.opt.faith && 'function' == typeof msg._ && has.call(msg._, 'faith') && has.call(at.opt, 'faith')){
        SEA.opt.pack(put, function(raw){
        SEA.verify(raw, false, function(data){ // this is synchronous if false
          put['='] = SEA.opt.unpack(data, key, put, true);
          eve.to.next(msg);
        })})
        return 
      }
      var no = function(why){ at.on('in', {'@': id, err: msg.err = why}) }; // exploit internal relay stun for now, maybe violates spec, but testing for now. // Note: this may be only the sharded message, not original batch.
      //var no = function(why){ msg.ack(why) };
      (msg._||'').DBG && ((msg._||'').DBG.c = +new Date);
      if(0 <= soul.indexOf('<?')){ // special case for "do not sync data X old" forget
        // 'a~pub.key/b<?9'
        tmp = parseFloat(soul.split('<?')[1]||'');
        if(tmp > 0 && isFinite(tmp) && (state < (Gun.state() - (tmp * 1000)))){ // sec to ms
          (tmp = msg._) && (tmp.stun) && (tmp.stun--); // THIS IS BAD CODE! It assumes GUN internals do something that will probably change in future, but hacking in now.
          return; // omit!
        }
      }
      
      if('~@' === soul){  // special case for shared system data, the list of aliases.
        check.alias(eve, msg, val, key, soul, at, no); return;
      }
      if('~@' === soul.slice(0,2)){ // special case for shared system data, the list of public keys for an alias.
        check.pubs(eve, msg, val, key, soul, at, no); return;
      }
      if(0 <= soul.indexOf('#')){ // special case for content addressing immutable hashed data.
        check.hash(eve, msg, val, key, soul, at, no); return;
      }
      //if('~' === soul.slice(0,1) && 2 === (tmp = soul.slice(1)).split('.').length){ // special case, account data for a public key.
      if(tmp = SEA.opt.pub(soul)){ // special case, account data for a public key.
        check.pub(eve, msg, val, key, soul, at, no, at.user||'', tmp); return;
      }
      if(0 <= soul.indexOf('~')){ return no("Invalid public key soul.") } // FAIL CLOSED: never let malformed/stripped/oversized '~' souls bypass SEA into check.any
      check.any(eve, msg, val, key, soul, at, no, at.user||''); return;
      eve.to.next(msg); // not handled
    }
    check.hash = function(eve, msg, val, key, soul, at, no){ // mark unbuilt @i001962 's epic hex contrib!
      if('string' !== typeof val){ return no("Data hash only works on strings!") }
      var target = key.split('#').slice(-1)[0];
      SEA.work(val, null, function(data){
        function hexToBase64(hexStr) {
          let base64 = "";
          for(let i = 0; i < hexStr.length; i++) {
            base64 += !(i - 1 & 1) ? String.fromCharCode(parseInt(hexStr.substring(i - 1, i + 1), 16)) : ""}
          return btoa(base64);}  
        if(data && (data === target || (64 === target.length && /^[0-9a-fA-F]{64}$/.test(target) && data === hexToBase64(target)))){
          var pub = SEA.opt.pub(soul);
          if(pub){ return check.pub(eve, msg, val, key, soul, at, no, at.user||'', pub) }
          if(0 <= soul.indexOf('~')){ return no("Invalid public key soul.") }
          return eve.to.next(msg);
        }
        no("Data hash not same as hash!");
      }, {name: 'SHA-256', encode: 'base64'});
    }
    check.alias = function(eve, msg, val, key, soul, at, no){ // Example: {_:#~@, ~@alice: {#~@alice}}
      if(!val){ return no("Data must exist!") } // data MUST exist
      if('~@'+key === link_is(val)){ return eve.to.next(msg) } // in fact, it must be EXACTLY equal to itself
      no("Alias not same!"); // if it isn't, reject.
    };
    check.pubs = function(eve, msg, val, key, soul, at, no){ // Example: {_:#~@alice, ~asdf: {#~asdf}}
      if(!val){ return no("Alias must exist!") } // data MUST exist
      var link = link_is(val), p = link && SEA.opt.pub(link);
      if(link && key === link && p && link === '~' + p){ return eve.to.next(msg) } // and the ID must be EXACTLY equal to its property and a valid user soul
      no("Alias not same!"); // that way nobody can tamper with the list of public keys.
    };
    check.pub = async function(eve, msg, val, key, soul, at, no, user, pub){ var tmp // Example: {_:#~asdf, hello:'world'~fdsa}}
      const raw = await S.parse(val) || {}
      const verify = (certificate, certificant, plainVal, cb) => {
        var certM = get(certificate, 'm'), certS = get(certificate, 's');
        if (u !== certM && 'string' === typeof certS && certS && certificant && 'string' == typeof certificant && pub && (soul === '~' + pub || soul.slice(0, pub.length + 2) === '~' + pub + '/')){
          // now verify certificate
          return SEA.verify({ m: certM, s: certS }, pub, data => { // check if "pub" (of the graph owner) really issued this cert
            if (!data || 'object' !== typeof data) return no("Certificate verification fail.")
            var expRaw = get(data, 'e');
            if (u !== expRaw) {
              const exp = parseFloat(expRaw);
              if (!isFinite(exp) || msg.put['>'] > exp || Gun.state() > exp) return no("Certificate expired.") // certificate expired
            }
            var c = get(data, 'c'), wRaw = get(data, 'w');
            const cOk = ('string' === typeof c) ? (c === '*' || c === certificant) : (Array.isArray(c) && (c.indexOf('*') > -1 || c.indexOf(certificant) > -1));
            // "data.c" = a list of certificants/certified users
            // "data.w" = lex WRITE permission, in the future, there will be "data.r" which means lex READ permission
            if (wRaw && cOk) {
              // ok, now "certificant" is in the "certificants" list, but is "path" allowed? Check path
              let path = soul.length > pub.length + 2 ? soul.slice(pub.length + 2) : ''
              let fullPath = path ? path + '/' + key : key
              String.match = String.match || Gun.text.match
              const w = Array.isArray(wRaw) ? wRaw : typeof wRaw === 'object' || typeof wRaw === 'string' ? [wRaw] : []
              const isChildLink = link_is(plainVal) === soul + '/' + key
              for (const lex of w) {
                var lexHash = get(lex, '#'), lexDot = get(lex, '.'), matched = false, enteredSubtree = false;
                if (u !== lexHash && u !== lexDot) {
                  matched = matchPath(path, lexHash) && matchPath(key, lexDot);
                  enteredSubtree = true;
                } else if (u !== lexHash) {
                  matched = matchPath(path, lexHash);
                  enteredSubtree = true;
                } else if (u !== lexDot) {
                  matched = matchPath(key, lexDot);
                  enteredSubtree = true;
                } else {
                  matched = matchPath(fullPath, lex);
                  enteredSubtree = Boolean(path && matchPath(path, lex));
                }
                if (matched) {
                  // is Certificant forced to present in Path
                  var plus = get(lex, '+');
                  if (u !== plus) {
                    if ('string' !== typeof plus && !Array.isArray(plus)) { return no("Certificate invalid.") }
                    if (plus.indexOf('*') > -1 && path.indexOf(certificant) === -1 && key.indexOf(certificant) === -1 && !(isChildLink && !enteredSubtree)) {
                      return no(`Path "${path}" or key "${key}" must contain string "${certificant}".`)
                    }
                  }
                  if (!isCertShape(data, lex)) return no("Certificate invalid.");
                  // path is allowed, but is there any WRITE block? Check it out (DEPRECATED: fail-closed with strict bounds)
                  var wb = get(data, 'wb'), wbHash = get(wb, '#');
                  if (wb && ('string' === typeof wb || 'string' === typeof wbHash)) { // "data.wb" = path to the WRITE block
                    if (false === SEA.opt.wb) return no("Write blocklist (wb) deprecated.");
                    var graph = eve.as.root.graph;
                    var wbStatus = checkWbInGraph(graph, pub, wb, wbHash, certificant);
                    if (-1 === wbStatus) return no(`Certificant ${certificant} blocked.`);
                    if (1 === wbStatus) return cb(data);
                    if (wbPending >= 64) return no("Write blocklist (wb) busy or deprecated.");
                    wbPending++;
                    var root = eve.as.root.$.back(-1);
                    var wbTarget = ('string' === typeof wb) ? wb : wbHash;
                    var wbChain = ('string' === typeof wb && '~' !== wb.slice(0, 1)) ? root.get('~' + pub).get(wbTarget) : root.get(wbTarget);
                    var settled = false, to = setTimeout(function(){
                      if (settled) return; settled = true; wbPending--;
                      var st = checkWbInGraph(graph, pub, wb, wbHash, certificant);
                      if (-1 === st) return no(`Certificant ${certificant} blocked.`);
                      if (1 === st) return cb(data);
                      no("Write blocklist (wb) unavailable or deprecated.");
                    }, 99);
                    if (to && to.unref) to.unref();
                    return wbChain.once(function(node){
                      if (settled) return; settled = true;
                      clearTimeout(to); wbPending--;
                      var st = checkWbInGraph(graph, pub, wb, wbHash, certificant);
                      if (-1 === st) return no(`Certificant ${certificant} blocked.`);
                      if (1 === st) return cb(data);
                      if (!node || 'object' !== typeof node || !get(get(node, '_'), '#')) {
                        return no("Write blocklist (wb) unavailable or deprecated.");
                      }
                      var value = unpackGraphVal(get(node, certificant));
                      if (value === 1 || value === true) return no(`Certificant ${certificant} blocked.`);
                      return cb(data);
                    }, { wait: 40 });
                  }
                  return cb(data)
                }
              }
            }
            return no("Certificate verification fail.")
          })
        }
        return no("Certificate invalid.");
      }
      
      if ('pub' === key && '~' + pub === soul) {
        if (val === pub) return eve.to.next(msg) // the account MUST match `pub` property that equals the ID of the public key.
        return no("Account not same!")
      }

      var rot = ('rot' === key && '~' + pub === soul);
      var rawStar = get(raw, '*'), rawPlus = get(raw, '+');
      var myIs = get(user, 'is'), myPub = get(myIs, 'pub'), myPair = get(get(user, '_'), 'sea');
      var m = msg._||0, myOpt = get(m.msg && has.call(m, 'msg') && m.msg, 'opt'), myCertOpt = get(myOpt, 'cert');
      if (!(m.via && has.call(m, 'via')) && myPub && myPair && !rawStar && !rawPlus && (pub === myPub || (pub !== myPub && myCertOpt))){
        if (rot && (pub !== myPub || !(await SEA.opt.rot(val, pub)))) return no("Invalid rotation public key!");
        SEA.opt.pack(msg.put, packed => {
          SEA.sign(packed, myPair, async function(data) {
            if (u === data) return no(SEA.err || 'Signature fail.')
            msg.put[':'] = {':': tmp = SEA.opt.unpack(data.m, key, msg.put, true), '~': data.s}
            msg.put['='] = tmp
  
            // if writing to own graph, just allow it
            if (pub === myPub) {
              if (tmp = link_is(val)) (at.sea.own[tmp] = at.sea.own[tmp] || Object.create(null))[myPub] = 1
              JSON.stringifyAsync(msg.put[':'], function(err,s){
                if(err){ return no(err || "Stringify error.") }
                msg.put[':'] = s;
                return eve.to.next(msg);
              })
              return
            }
  
            // if writing to other's graph, check if cert exists then try to inject cert into put, also inject self pub so that everyone can verify the put
            if (pub !== myPub && myCertOpt) {
              const cert = await S.parse(myCertOpt)
              // even if cert exists, we must verify it
              if (cert && u !== get(cert, 'm') && get(cert, 's')) {
                verify(cert, myPub, tmp, _ => {
                  msg.put[':']['+'] = cert // '+' is a certificate
                  msg.put[':']['*'] = myPub // '*' is pub of the user who puts
                  JSON.stringifyAsync(msg.put[':'], function(err,s){
                    if(err){ return no(err || "Stringify error.") }
                    msg.put[':'] = s;
                    return eve.to.next(msg);
                  })
                  return
                })
              } else {
                no("Certificate invalid.")
              }
            }
          }, {raw: 1})
        })
        return;
      }

      const verifyMsg = (keyPub, cert) => {
        var mctx = msg._;
        var allowLegacy = Boolean(('function' == typeof mctx && mctx.faith && has.call(mctx, 'faith') && !(mctx.via && has.call(mctx, 'via'))) || (SEA.opt.legacy && has.call(SEA.opt, 'legacy')));
        SEA.opt.pack(msg.put, packed => {
          SEA.verify(packed, keyPub, async function(data){ var tmp;
            data = SEA.opt.unpack(data, key, msg.put, allowLegacy);
            if (u === data) return no("Unverified data.") // make sure the signature matches the account it claims to be on. // reject any updates that are signed with a mismatched account.
            if (rot && (cert || !(await SEA.opt.rot(data, pub)))) return no("Invalid rotation public key!");
            if ((tmp = link_is(data)) && pub === SEA.opt.pub(tmp)) (at.sea.own[tmp] = at.sea.own[tmp] || Object.create(null))[pub] = 1
            msg.put['='] = data;
            SEA.opt.canon(msg.put, cert, function(){ eve.to.next(msg) }); // drop unsigned outer junk keys (junk-field attack)
          });
        })
      }

      if(rawStar){ // check if cert ('+') and putter's pub ('*') exist
        // verify cert with graph owner's pub before permitting putter's pub ('*')
        verify(rawPlus||'', rawStar, get(raw, ':'), _ => { // Thanks @MiniTurtle - verify cert first & don't rely on any && combos.
          verifyMsg(rawStar, 1);
        });
        return;
      }
      verifyMsg(pub);
      return
    };
    check.any = function(eve, msg, val, key, soul, at, no, user){ var tmp, pub;
      if(at.opt.secure){ return no("Soul missing public key at '" + key + "'.") }
      // TODO: Ask community if should auto-sign non user-graph data.
      at.on('secure', function(msg){ this.off();
        if(!at.opt.secure){ return eve.to.next(msg) }
        no("Data cannot be changed.");
      }).on.on('secure', msg);
      return;
    }

    var valid = Gun.valid, link_is = function(d,l){ return 'string' == typeof (l = valid(d)) && l }, state_ify = (Gun.state||'').ify;

    var pubend = /[^A-Za-z0-9_-]/g;
    SEA.opt.pub = function(s){
      if('string' !== typeof s || !s){ return }
      var i = s.indexOf('~');
      if(0 > i || i + 1 >= s.length || 64 === s.charCodeAt(i + 1)){ return } // O(1) bail if no '~' or '~@' alias
      var cap = SEA.opt.len || 0, j = i + 1, l = s.length, lim = cap ? Math.min(l, j + cap) : l;
      var parts = [], n = 2, st = j, c;
      while(j <= lim){
        c = j < l ? s.charCodeAt(j) : 0;
        if((c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || 95 === c || 45 === c){
          if(j >= lim || (0 === parts.length && j - st >= 48)){ return } // O(1) fail-closed on oversized/no-dot/huge-tag (zero truncation)
          j++; continue;
        }
        if(j === st){ return } // empty segment
        parts.push(s.slice(st, j));
        if(1 === parts.length && parts[0].length <= 32 && /^P-\d+$/.test(parts[0])){ n = 3; lim = Math.min(lim, i + 1 + 512) }
        else if(1 === parts.length && parts[0].length >= 33){ lim = Math.min(lim, i + 1 + 128) }
        if(parts.length === n){ return parts.join('.') }
        if(46 !== c){ return } // must be '.' between key segments
        st = ++j;
        if(!cap && 1 === parts.length && 2 === n && parts[0].length < 33){ // C++ scan for unbounded raw PQ bodies
          pubend.lastIndex = st;
          var m = pubend.exec(s), e = m ? m.index : l;
          return e > st ? parts[0] + '.' + s.slice(st, e) : u;
        }
      }
    }
    SEA.opt.canon = function(put, cert, cb){ var v = put[':']; // async YSON (<9ms non-blocking on 5MB junk attacks); zero re-stringify on honest writes.
      if('string' !== typeof v || 123 !== v.charCodeAt(0)){ return cb() }
      JSON.parseAsync(v, function(err, j){
        if(err || !j || 'object' !== typeof j || Array.isArray(j) || !has.call(j, ':') || u === j[':'] || 'string' !== typeof j['~']){ return cb() }
        var ks = Object.keys(j), ok = 1, c = j['+'], star = j['*'], w = {}, i, k;
        for(i = 0; i < ks.length; i++){
          k = ks[i];
          if(':' === k || '~' === k){ continue }
          if(cert && ('+' === k || '*' === k) && c && 'object' === typeof c && !Array.isArray(c) && 'string' === typeof star && star){ continue }
          ok = 0; break;
        }
        if(ok && cert && c && 'object' === typeof c && !Array.isArray(c)){
          var ck = Object.keys(c);
          for(i = 0; i < ck.length; i++){ if('m' !== ck[i] && 's' !== ck[i]){ ok = 0; break } }
        }
        if(ok){ return cb() } // 99.99% fast path: no junk keys, preserve wire bytes verbatim
        if(!cert || !c || 'object' !== typeof c || Array.isArray(c) || 'string' !== typeof star || !star){
          return JSON.stringifyAsync({':': j[':'], '~': j['~']}, function(e, s){
            if(!e && 'string' === typeof s && s !== v){ put[':'] = s }
            cb();
          });
        }
        Object.keys(c).forEach(function(ck2){ if(('m' === ck2 || 's' === ck2) && has.call(c, ck2)){ w[ck2] = c[ck2] } });
        if('*+:~' === ks.filter(function(k2){ return ':' === k2 || '~' === k2 || '+' === k2 || '*' === k2 }).join('')){
          return JSON.stringifyAsync({'*': star, '+': w, ':': j[':'], '~': j['~']}, function(e, s){
            if(!e && 'string' === typeof s && s !== v){ put[':'] = s }
            cb();
          });
        }
        // Preserve ':~+*' cert order asynchronously via YSON (never sync JSON.stringify)
        var out = {}, left = 4, fail;
        function part(tag, val){
          JSON.stringifyAsync(val, function(e, s){
            if(fail){ return }
            if(e || 'string' !== typeof s){ fail = 1; return cb() }
            out[tag] = s;
            if(--left){ return }
            var full = '{":":' + out[':'] + ',"~":' + out['~'] + ',"+":' + out['+'] + ',"*":' + out['*'] + '}';
            if(full !== v){ put[':'] = full }
            cb();
          });
        }
        part(':', j[':']); part('~', j['~']); part('+', w); part('*', star);
      });
    }
    SEA.opt.stringy = function(t){
      // TODO: encrypt etc. need to check string primitive. Make as breaking change.
    }
    SEA.opt.pack = function(d,cb,k, n,s){ var tmp, f; // pack for verifying
      if(SEA.opt.check(d)){ return cb(d) }
      if(d && 'object' === typeof d && d['#'] && d['.'] && u !== d['>'] && has.call(d, '#') && has.call(d, '.') && has.call(d, '>')){ tmp = get(d, ':'); f = 1 }
      JSON.parseAsync(f? tmp : d, function(err, meta){
        var sig = (meta && 'object' === typeof meta && u !== meta[':'] && has.call(meta, ':') && has.call(meta, '~')) ? meta['~'] : u;
        if(!sig){ cb(d); return }
        cb({m: {'#':s||get(d, '#'),'.':k||get(d, '.'),':':meta[':'],'>':get(d, '>')||Gun.state.is(n, k)}, s: sig});
      });
    }
    var O = SEA.opt;
    SEA.opt.unpack = function(d, k, n, legacy){ var tmp;
      if(u === d){ return }
      if(d && 'object' === typeof d && u !== (tmp = d[':']) && has.call(d, ':')){ return tmp }
      if(n && 'object' === typeof n && n['#'] && n['.'] && u !== n['>'] && u !== n[':'] && has.call(n, '#') && has.call(n, '.') && has.call(n, '>') && has.call(n, ':')){
        var soul = n['#'], key = n['.'], state = n['>'], raw = n[':'];
        if(d === raw){ return d }
        if(!SEA.opt.check(raw)){ return d }
        if(Array.isArray(d) && 4 === d.length && soul === d[0] && key === d[1] && fl(state) === fl(d[3])){
          return d[2];
        }
        if(state < SEA.opt.shuffle_attack && (legacy || (SEA.opt.legacy && has.call(SEA.opt, 'legacy')))){
          return d;
        }
        return;
      }
      k = k || O.fall_key; if(!n && O.fall_val){ n = Object.create(null); n[k] = O.fall_val }
      if(!k || !n){ return }
      if(d === n[k]){ return d }
      if(!SEA.opt.check(n[k])){ return d }
      var soul = (n && n._ && n._['#']) || O.fall_soul, s = Gun.state.is(n, k) || O.fall_state;
      if(Array.isArray(d) && 4 === d.length && soul === d[0] && k === d[1] && fl(s) === fl(d[3])){
        return d[2];
      }
      if(s < SEA.opt.shuffle_attack && (legacy || (SEA.opt.legacy && has.call(SEA.opt, 'legacy')))){
        return d;
      }
    }
    SEA.opt.shuffle_attack = 1546329600000; // Jan 1, 2019
    var fl = Math.floor; // TODO: Still need to fix inconsistent state issue.
    // TODO: Potential bug? If pub/priv key starts with `-`? IDK how possible.

    var certKeys = Object.assign(Object.create(null), { c: 1, e: 1, r: 1, w: 1, rb: 1, wb: 1 });
    var lexKeys = Object.assign(Object.create(null), { '+': 1, '#': 1, '.': 1, '=': 1, '*': 1, '>': 1, '<': 1 });
    var subLexKeys = Object.assign(Object.create(null), { '=': 1, '*': 1, '>': 1, '<': 1 });
    var toStr = Object.prototype.toString;
    function onlyKeys(o, allow){
      if (!o || 'object' !== typeof o || '[object Object]' !== toStr.call(o)) return false;
      for (var k in o) {
        if (has.call(o, k) && !allow[k]) return false;
      }
      return true;
    }
    function isCertShape(data, lex){
      if (!onlyKeys(data, certKeys)) return false;
      if ('string' === typeof lex) return true;
      if (!onlyKeys(lex, lexKeys)) return false;
      var lh = get(lex, '#'), ld = get(lex, '.');
      if (u !== lh && 'string' !== typeof lh && !onlyKeys(lh, subLexKeys)) return false;
      if (u !== ld && 'string' !== typeof ld && !onlyKeys(ld, subLexKeys)) return false;
      return true;
    }
    var wbPending = 0;
    function unpackGraphVal(v){
      if ('string' === typeof v && '{' === v[0]) {
        try {
          var p = JSON.parse(v);
          if (p && 'object' === typeof p && has.call(p, ':')) return p[':'];
        } catch (e) {}
      }
      return v;
    }
    function checkWbInGraph(graph, pub, wb, wbHash, certificant){
      if (!graph || 'object' !== typeof graph) return 0;
      var targetSoul;
      if ('string' === typeof wb && '~' !== wb.slice(0, 1)) {
        var pubNode = get(graph, '~' + pub);
        var rawLink = pubNode && get(pubNode, wb);
        if (u !== rawLink) {
          targetSoul = link_is(unpackGraphVal(rawLink));
        }
        if (!targetSoul) {
          targetSoul = '~' + pub + '/' + wb;
        }
      } else {
        targetSoul = ('string' === typeof wb) ? wb : wbHash;
      }
      var wbNode = targetSoul && get(graph, targetSoul);
      if (!wbNode || 'object' !== typeof wbNode || !get(get(wbNode, '_'), '#')) return 0;
      var rawEntry = get(wbNode, certificant);
      if (u === rawEntry) return 1;
      var val = unpackGraphVal(rawEntry);
      return (val === 1 || val === true) ? -1 : 1;
    }

  
}());