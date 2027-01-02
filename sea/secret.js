;(function(){

    var SEA = require('./root');
    var shim = require('./shim');
    var S = require('./settings');
    // Derive shared secret from other's pub and my epub/epriv 
    SEA.secret = SEA.secret || (async (key, pair, cb, opt) => { try {
      opt = opt || {};
      if(!pair || !pair.epriv || !pair.epub){
        if(!SEA.I){ throw 'No secret mix.' }
        pair = await SEA.I(null, {what: key, how: 'secret', why: opt.why});
      }
      if(SEA.secret.pq && key && 'object' === typeof key && shim.get(key, 'kpub') && false !== shim.get(opt, 'pq')){
        return await SEA.secret.pq(key, pair, cb, opt);
      }
      var pub = key.epub || key;
      var epub = pair.epub;
      var epriv = pair.epriv;
      var ecdhSubtle = shim.ossl || shim.subtle;
      var c = S.ecc(pub), mc = S.ecc(epub);
      if(!c || !mc){ throw "Unsupported SEA curve or invalid public key." }
      if(c.id !== mc.id){ throw "Mixed curve secret: " + c.id + " can not mix with " + mc.id + "." }
      ecdhSubtle = c.raw? S.native : ecdhSubtle;
      var pubKeyData = keysToEcdhJwk(pub);
      var props = Object.assign({ public: await ecdhSubtle.importKey(...pubKeyData, true, []) },c.raw? {name: c.id} : {name: 'ECDH', namedCurve: c.crv}); // Thanks to @sirpy !
      var privKeyData = keysToEcdhJwk(epub, epriv);
      var derived = await ecdhSubtle.importKey(...privKeyData, false, ['deriveBits']).then(async (privKey) => {
        // privateKey scope doesn't leak out from here!
        var derivedBits = await ecdhSubtle.deriveBits(props, privKey, c.bits || 256);
        if(c.bits){ derivedBits = await ecdhSubtle.digest({name: 'SHA-256'}, derivedBits) } // non-legacy curves hash full secret to 256 bits.
        var rawBits = new Uint8Array(derivedBits);
        var derivedKey = await ecdhSubtle.importKey('raw', rawBits,{ name: 'AES-GCM', length: 256 }, true, [ 'encrypt', 'decrypt' ]);
        return ecdhSubtle.exportKey('jwk', derivedKey).then(({ k }) => k);
      })
      var r = derived;
      if(cb){ try{ cb(r) }catch(e){console.log(e)} }
      return r;
    } catch(e) {
      console.log(e);
      SEA.err = e;
      if(SEA.throw){ throw e }
      if(cb){ cb() }
      return;
    }});

    // can this be replaced with settings.jwk?
    var keysToEcdhJwk = (pub, d) => { // d === priv
      var c = S.ecc(pub);
      if(!c){ throw "Invalid public key." }
      //var [ x, y ] = shim.Buffer.from(pub, 'base64').toString('utf8').split(':') // old
      var x = c.x, y = c.y // new
      var jwk = d ? { d: d } : {}
      return [  // Use with spread returned value...
        'jwk',
        Object.assign(
          jwk,
          c.raw? { x: x, kty: 'OKP', crv: c.id, ext: true } : { x: x, y: y, kty: 'EC', crv: c.crv, ext: true }
        ), // ??? refactor
        c.raw? {name: c.id} : {name: 'ECDH', namedCurve: c.crv}
      ]
    }

    module.exports = SEA.secret;
  
}());