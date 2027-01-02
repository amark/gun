;(function(){

    var SEA = require('./root');
    var shim = require('./shim');
    var S = require('./settings');

    SEA.name = SEA.name || (async (cb, opt) => { try {
      if(cb){ try{ cb() }catch(e){console.log(e)} }
      return;
    } catch(e) {
      console.log(e);
      SEA.err = e;
      if(SEA.throw){ throw e }
      if(cb){ cb() }
      return;
    }});

    //SEA.pair = async (data, proof, cb) => { try {
    SEA.pair = SEA.pair || (async (cb, opt) => { try {
      if(cb && 'object' === typeof cb && !opt){ opt = cb; cb = undefined; }
      opt = opt || {};

      var ecdhSubtle = shim.ossl || shim.subtle;
      var crv = opt.curve || S.curve, tag = ('P-256' === crv)? '' : crv+'.', ec = /^P-\d+$/.test(crv), dhc = {Ed25519: 'X25519', Ed448: 'X448'}[crv] || (ec ? crv : S.curve), dhec = /^P-\d+$/.test(dhc);
      var sub = ec? shim.subtle : S.native; ecdhSubtle = dhec? ecdhSubtle : S.native;
      // First: signing/verifying keypair (ECDSA, Ed25519/Ed448, or raw PQ e.g. ML-DSA-*)...
      var sa = await sub.generateKey(ec? {name: 'ECDSA', namedCurve: crv} : {name: crv}, true, [ 'sign', 'verify' ])
      .then(async (keys) => {
        var key = {};
        try{
          var jp = await sub.exportKey('jwk', keys.privateKey);
          var pub = await sub.exportKey('jwk', keys.publicKey);
          if(!jp.d || !pub.x){ throw 1 }
          key.priv = jp.d;
          key.pub = tag+pub.x+(pub.y? '.'+pub.y : '');
        }catch(e){ // uniform raw-public + pkcs8 fallback for WebCrypto PQ signing algs (ML-DSA-*, etc.)
          var b64u = function(buf){ return shim.Buffer.from(new Uint8Array(buf)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') };
          key.priv = b64u(await sub.exportKey('pkcs8', keys.privateKey));
          key.pub = tag + b64u(await sub.exportKey('raw-public', keys.publicKey));
        }
        return key;
      })
      
      // To include PGPv4 kind of keyId:
      // const pubId = await SEA.keyid(keys.pub)
      // Next: ECDH keys for encryption/decryption...

      try{
      var dh = await ecdhSubtle.generateKey(dhec? {name: 'ECDH', namedCurve: dhc} : {name: dhc}, true, ['deriveKey'])
      .then(async (keys) => {
        // privateKey scope doesn't leak out from here!
        var key = {};
        key.epriv = (await ecdhSubtle.exportKey('jwk', keys.privateKey)).d;
        var pub = await ecdhSubtle.exportKey('jwk', keys.publicKey);
        //const epub = Buff.from([ ex, ey ].join(':')).toString('base64') // old
        key.epub = (dhec && 'P-256' === dhc ? '' : dhc+'.')+pub.x+(pub.y? '.'+pub.y : ''); // new
        // ex and ey are already base64
        // epub is UTF8 but filename/URL safe (https://www.ietf.org/rfc/rfc3986.txt)
        // but split on a non-base64 letter.
        return key;
      })
      }catch(e){
        if(SEA.window){ throw e }
        if(e == 'Error: ECDH is not a supported algorithm'){ console.log('Ignoring ECDH...') }
        else { throw e }
      } dh = dh || {};

      var r = { pub: sa.pub, priv: sa.priv, /* pubId, */ epub: dh.epub, epriv: dh.epriv }
      if(false !== opt.pq && SEA.pair.pq){ await SEA.pair.pq(r) }
      if(cb){ try{ cb(r) }catch(e){console.log(e)} }
      return r;
    } catch(e) {
      console.log(e);
      SEA.err = e;
      if(SEA.throw){ throw e }
      if(cb){ cb() }
      return;
    }});
    SEA.pair.pq = async function(r){ try{
      var kp;
      if(SEA.pq && SEA.pq.keygen && SEA.pq.supported && SEA.pq.supported()){
        kp = await SEA.pq.keygen();
      } else if(shim.crypto && 'function' === typeof shim.crypto.encapsulate && 'function' === typeof shim.crypto.generateKeyPairSync){
        var nkp = shim.crypto.generateKeyPairSync('ml-kem-768');
        kp = {
          kpub: nkp.publicKey.export({ type: 'spki', format: 'der' }).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
          kpriv: nkp.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
        };
      } else if(shim.subtle && 'function' === typeof shim.subtle.encapsulateBits){
        var wkp = await shim.subtle.generateKey({ name: 'ML-KEM-768' }, true, ['encapsulateBits', 'decapsulateBits']);
        var toB64u = function(ab){
          var b = new Uint8Array(ab), s = '';
          for(var i = 0; i < b.length; i++){ s += String.fromCharCode(b[i]); }
          return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        };
        kp = {
          kpub: toB64u(await shim.subtle.exportKey('spki', wkp.publicKey)),
          kpriv: toB64u(await shim.subtle.exportKey('pkcs8', wkp.privateKey))
        };
      }
      if(kp && kp.kpub && kp.kpriv){ r.kpub = kp.kpub; r.kpriv = kp.kpriv; }
    }catch(e){} };

    module.exports = SEA.pair;
  
}());