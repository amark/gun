;(function(){

    var SEA = require('./root');
    var shim = require('./shim');
    var S = require('./settings');
    var sha = require('./sha256');
    var get = shim.get, u;

    SEA.sign = SEA.sign || (async (data, pair, cb, opt) => { try {
      opt = (opt && 'object' === typeof opt) ? opt : {};
      var priv = get(pair, 'priv') || get(opt, 'priv');
      if(!priv){
        if(!SEA.I){ throw 'No signing key.' }
        pair = await SEA.I(null, {what: data, how: 'sign', why: opt.why});
        priv = get(pair, 'priv');
      }
      if(u === data){ throw '`undefined` not allowed.' }
      var json = await S.parse(data);
      var check = get(opt, 'check');
      if(u === check){ opt.check = check = json }
      if(SEA.verify && (SEA.opt.check(check) || (get(check, 's') && u !== get(check, 'm')))
      && u !== await SEA.verify(check, pair)){ // don't sign if we already signed it.
        var r = await S.parse(check);
        if(!opt.raw){ r = 'SEA' + await shim.stringify(r) }
        if(cb){ try{ cb(r) }catch(e){console.log(e)} }
        return r;
      }
      var pub = get(pair, 'pub');
      var c = S.ecc(pub) || {}, jwk = S.jwk(pub, priv, c);
      if(!c.alg){ var hash = await sha(json) } // legacy P-256 signs SHA-256 hash, others sign message with their own hash.
      else { hash = S.enc(('string' == typeof json)? json : await shim.stringify(json)) }
      if(c.raw){ jwk.d = priv; delete jwk.key_ops } // raw named keys: try OKP JWK (Ed25519/Ed448), fallback to pkcs8 (ML-DSA-*, etc.)
      var sub = S.sub(c), imp = c.imp || {name: 'ECDSA', namedCurve: 'P-256'}, sk;
      try{ sk = await sub.importKey('jwk', jwk, imp, false, ['sign']) }
      catch(e){
        if(!c.raw){ throw e }
        sk = await sub.importKey('pkcs8', S.raw(priv), imp, false, ['sign']);
      }
      var sig = await sub.sign(c.ver || {name: 'ECDSA', hash: {name: 'SHA-256'}}, sk, new Uint8Array(hash)); // privateKey scope doesn't leak out from here!
      var r = {m: json, s: (c.alg? c.alg+'.' : '') + shim.Buffer.from(sig, 'binary').toString(opt.encode || 'base64')}
      if(!opt.raw){ r = 'SEA' + await shim.stringify(r) }

      if(cb){ try{ cb(r) }catch(e){console.log(e)} }
      return r;
    } catch(e) {
      console.log(e);
      SEA.err = e;
      if(SEA.throw){ throw e }
      if(cb){ cb() }
      return;
    }});

    module.exports = SEA.sign;
  
}());