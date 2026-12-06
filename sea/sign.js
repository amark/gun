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
      var jwk = S.jwk(pub, priv), c = S.ecc(pub) || {};
      if(!c.alg){ var hash = await sha(json) } // legacy P-256 signs SHA-256 hash, others sign message with their own hash.
      else { hash = new shim.TextEncoder().encode(('string' == typeof json)? json : await shim.stringify(json)) }
      if(c.raw){ jwk.d = priv; delete jwk.key_ops } // raw named keys are OKP, this is Ed25519/Ed448, others fail cleanly.
      var sig = await S.sub(c).importKey('jwk', jwk, c.imp || {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign'])
      .then((key) => S.sub(c).sign(c.ver || {name: 'ECDSA', hash: {name: 'SHA-256'}}, key, new Uint8Array(hash))) // privateKey scope doesn't leak out from here!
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