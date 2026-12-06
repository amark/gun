;(function(){

    var SEA = require('./root');
    var shim = require('./shim');
    var s = {};
    s.pbkdf2 = {hash: {name : 'SHA-256'}, iter: 100000, ks: 64};
    s.ecdsa = {
      pair: {name: 'ECDSA', namedCurve: 'P-256'},
      sign: {name: 'ECDSA', hash: {name: 'SHA-256'}}
    };
    s.ecdh = {name: 'ECDH', namedCurve: 'P-256'};

    // Self-describing keys: legacy P-256 is bare "x.y", anything else is tagged & sigs carry "alg.sig".
    // Any ECDSA curve "P-<n>.x.y" (sig "ES<hash>.") & any raw-key WebCrypto name "Ed25519.<b64url raw pub>" (sig "<Name>.") the runtime supports, nothing is listed here.
    s.curve = 'P-384'; // default for new pairs, 'P-256' for legacy.
    s.native = (typeof globalThis !== 'undefined' && (globalThis.crypto||'').subtle) || shim.subtle; // non-EC names need native, peculiar/ossl is EC only.
    s.ecc = function(pub){ // parse self-described key, legacy P-256 has no tag.
      if('string' != typeof pub){ return }
      var p = pub.split('.'), t = p[0], n = /^P-(\d+)$/.exec(t), r;
      if(3 === p.length && n && 'P-256' !== t){ n = +n[1];
        r = {id: t, crv: t, x: p[1], y: p[2], hash: (n <= 256)? 'SHA-256' : (n <= 384)? 'SHA-384' : 'SHA-512', bits: Math.ceil(n/8)*8, imp: {name: 'ECDSA', namedCurve: t}};
        r.alg = 'ES' + r.hash.slice(4); r.ver = {name: 'ECDSA', hash: {name: r.hash}}; return r;
      }
      if(2 === p.length && !n && /^[A-Z][A-Za-z0-9-]{1,31}$/.test(t)){ // raw public key, 'x.y' halves of legacy are always longer.
        r = new Uint8Array(shim.Buffer.from(p[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
        return {id: t, alg: t, x: p[1], bits: r.length * 8, raw: r, imp: {name: t}, ver: {name: t}};
      }
      if(2 === p.length && !n){ return {id: 'P-256', crv: 'P-256', x: p[0], y: p[1], imp: {name: 'ECDSA', namedCurve: 'P-256'}} }
    }
    s.sub = function(c){ return (c && c.raw)? s.native : (shim.ossl || shim.subtle) } // WebCrypto to use for this key.
    s.vkey = async function(pub){ // import public key for verify, throws if runtime does not support it.
      var c = s.ecc(pub), sub = s.sub(c); if(!c){ return }
      if(!c.raw){ return await sub.importKey('jwk', s.jwk(pub), c.imp, false, ['verify']) }
      try{ return await sub.importKey('raw', c.raw, c.imp, false, ['verify']) }
      catch(e){ return await sub.importKey('raw-public', c.raw, c.imp, false, ['verify']) } // ML-DSA etc.
    }

    // This creates Web Cryptography API compliant JWK for sign/verify purposes
    s.jwk = function(pub, d){  // d === priv
      if(!(pub = s.ecc(pub))){ return {} }
      var jwk = pub.raw? {kty: "OKP", crv: pub.id, x: pub.x, ext: true} : {kty: "EC", crv: pub.crv, x: pub.x, y: pub.y, ext: true};
      jwk.key_ops = d ? ['sign'] : ['verify'];
      if(d){ jwk.d = d }
      return jwk;
    };
    
    s.keyToJwk = function(keyBytes) {
      const keyB64 = keyBytes.toString('base64');
      const k = keyB64.replace(/\+/g, '-').replace(/\//g, '_').replace(/\=/g, '');
      return { kty: 'oct', k: k, ext: false, alg: 'A256GCM' };
    }

    s.recall = {
      validity: 12 * 60 * 60, // internally in seconds : 12 hours
      hook: function(props){ return props } // { iat, exp, alias, remember } // or return new Promise((resolve, reject) => resolve(props)
    };

    s.check = function(t){ return (typeof t == 'string') && ('SEA{' === t.slice(0,4)) }
    s.parse = async function p(t){ try {
      var yes = (typeof t == 'string');
      if(yes && 'SEA{' === t.slice(0,4)){ t = t.slice(3) }
      return yes ? await shim.parse(t) : t;
      } catch (e) {}
      return t;
    }

    SEA.opt = s;
    module.exports = s
  
}());