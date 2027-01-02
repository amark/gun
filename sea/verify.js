;(function(){

    var SEA = require('./root');
    var shim = require('./shim');
    var S = require('./settings');
    var sha = require('./sha256');
    var has = shim.has, get = shim.get, u;

    SEA.verify = SEA.verify || (async (data, pair, cb, opt) => { try {
      var json = await S.parse(data);
      if(false === pair){ // don't verify!
        var raw = (json && 'object' === typeof json && u !== json.m && has.call(json, 'm')) ? await S.parse(json.m) : u;
        if(cb){ try{ cb(raw) }catch(e){console.log(e)} }
        return raw;
      }
      opt = (opt && 'object' === typeof opt) ? opt : {};
      var needPQ = !!(get(opt, 'pq') || (SEA.opt.pq && has.call(SEA.opt, 'pq')));
      if(json && 'object' === typeof json && get(json, 'c')){
        if(SEA.pq && SEA.pq.verify){ return await SEA.pq.verify(json, pair, cb, opt) }
        throw "Unsupported SEA curve: " + get(json, 'c');
      }
      if(needPQ){ throw "Post-quantum signature required." }
      // SEA.I // verify is free! Requires no user permission.
      var pub = ('string' === typeof pair) ? pair : get(pair, 'pub');
      if(!json || 'object' !== typeof json || u === json.m || 'string' !== typeof json.s || !has.call(json, 'm') || !has.call(json, 's')){
        if(SEA.opt.fallback && has.call(SEA.opt, 'fallback')){
          return await SEA.opt.fall_verify(data, pair, cb, opt);
        }
        if(cb){ try{ cb() }catch(e){console.log(e)} }
        return;
      }
      var c = S.ecc(pub);
      if(!c){ throw "Unsupported SEA curve or invalid public key." }
      if(c.alg && c.alg+'.' !== json.s.slice(0, c.alg.length+1)){ throw "Signature algorithm does not match key." }
      var key = SEA.opt.slow_leak? await SEA.opt.slow_leak(pub, c) : await S.vkey(pub, c);
      if(!key){ throw "Invalid public key." }
      var buf, sig, check, tmp; try{
        var hash = c.alg? S.enc(('string' == typeof json.m)? json.m : await shim.stringify(json.m)) : await sha(json.m);
        buf = shim.Buffer.from(c.alg? json.s.slice(c.alg.length+1) : json.s, opt.encode || 'base64'); // NEW DEFAULT!
        sig = new Uint8Array(buf);
        check = await S.sub(c).verify(c.ver || {name: 'ECDSA', hash: {name: 'SHA-256'}}, key, sig, new Uint8Array(hash));
        if(!check){ throw "Signature did not match." }
      }catch(e){
        if(c.alg){ throw e } // tagged algs have no legacy fallback, runtime error is a clean SEA.err.
        if( SEA.opt.fallback && has.call(SEA.opt, 'fallback')){
          return await SEA.opt.fall_verify(data, pair, cb, opt);
        }
      }
      var r = check? await S.parse(json.m) : u;

      if(cb){ try{ cb(r) }catch(e){console.log(e)} }
      return r;
    } catch(e) {
      console.log(e); // mismatched owner FOR MARTTI
      SEA.err = e;
      if(SEA.throw){ throw e }
      if(cb){ cb() }
      return;
    }});

    module.exports = SEA.verify;
    // legacy & ossl memory leak mitigation:

    var knownKeys = new Map();
    var keyForPair = SEA.opt.slow_leak = (pair, c) => {
      if ('string' !== typeof pair) return;
      var hit = knownKeys.get(pair);
      if (hit) return hit;
      c = c || S.ecc(pair);
      if (!c) return;
      if (knownKeys.size >= 64) knownKeys.delete(knownKeys.keys().next().value);
      var p = Promise.resolve().then(() => S.vkey(pair, c));
      knownKeys.set(pair, p);
      p.catch(() => { if (knownKeys.get(pair) === p) knownKeys.delete(pair); });
      return p;
    };

    var O = SEA.opt;
    SEA.opt.fall_verify = async function(data, pair, cb, opt, f){
      if(f === SEA.opt.fallback){ throw "Signature did not match" } f = f || 1;
      var tmp = data||'';
      if(tmp && 'object' === typeof tmp && has.call(tmp, ':') && !SEA.opt.check(tmp[':'])){ throw "Signature did not match." } // Thanks @OisinHick - don't shuffle via stripped SEA fallback.
      data = SEA.opt.unpack(data) || data;
      var json = await S.parse(data), pub = ('string' === typeof pair) ? pair : get(pair, 'pub');
      if(!json || 'object' !== typeof json || u === json.m || 'string' !== typeof json.s || !has.call(json, 'm') || !has.call(json, 's')){ throw "Signature did not match." }
      var key = await SEA.opt.slow_leak(pub);
      if(!key){ throw "Invalid public key." }
      var hash = (f <= SEA.opt.fallback)? shim.Buffer.from(await shim.subtle.digest({name: 'SHA-256'}, new shim.TextEncoder().encode(await S.parse(json.m)))) : await sha(json.m); // this line is old bad buggy code but necessary for old compatibility.
      var buf; var sig; var check; try{
        buf = shim.Buffer.from(json.s, opt.encode || 'base64') // NEW DEFAULT!
        sig = new Uint8Array(buf)
        check = await (shim.ossl || shim.subtle).verify({name: 'ECDSA', hash: {name: 'SHA-256'}}, key, sig, new Uint8Array(hash))
        if(!check){ throw "Signature did not match." }
      }catch(e){ try{
        buf = shim.Buffer.from(json.s, 'utf8') // AUTO BACKWARD OLD UTF8 DATA!
        sig = new Uint8Array(buf)
        check = await (shim.ossl || shim.subtle).verify({name: 'ECDSA', hash: {name: 'SHA-256'}}, key, sig, new Uint8Array(hash))
        }catch(e){
        if(!check){ throw "Signature did not match." }
        }
      }
      var r = check? await S.parse(json.m) : u;
      O.fall_soul = tmp['#']; O.fall_key = tmp['.']; O.fall_val = data; O.fall_state = tmp['>'];
      if(cb){ try{ cb(r) }catch(e){console.log(e)} }
      return r;
    }
    SEA.opt.fallback = 2;

  
}());