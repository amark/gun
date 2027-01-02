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
    s.raw = function(b){ // fast native base64url -> Uint8Array with old-browser & Node <14.18 fallback
      if('function' == typeof Uint8Array.fromBase64){ return Uint8Array.fromBase64(b, {alphabet: 'base64url'}) }
      if('undefined' != typeof Buffer && Buffer.from){ try{ var buf = Buffer.from(b, 'base64url'); return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) }catch(e){} }
      var p = b.replace(/-/g, '+').replace(/_/g, '/'); if(p.length & 3){ p += '===='.slice(p.length & 3) }
      if('function' == typeof atob){ var t = atob(p), u8 = new Uint8Array(t.length); for(var k = 0; k < t.length; k++){ u8[k] = t.charCodeAt(k) } return u8 }
      return new Uint8Array(shim.Buffer.from(p, 'base64'));
    }
    s.ecc = function(pub){ // parse self-described key, legacy P-256 has no tag. True O(1) bounded 48B prefix check before scanning body.
      if('string' != typeof pub || (SEA.opt && SEA.opt.len && pub.length > SEA.opt.len)){ return }
      var d1 = pub.slice(0, 48).indexOf('.'); if(d1 < 1){ return }
      var t = pub.slice(0, d1), n = d1 <= 32 && /^P-(\d+)$/.exec(t), d2, r;
      if(n && 'P-256' !== t){
        if(pub.length > 512){ return } // O(1) reject oversized EC key BEFORE scanning body
        d2 = pub.indexOf('.', d1 + 1);
        if(d2 <= d1 || 0 <= pub.indexOf('.', d2 + 1)){ return }
        var x = pub.slice(d1 + 1, d2), y = pub.slice(d2 + 1); n = +n[1];
        if(!/^[A-Za-z0-9_-]+$/.test(x) || !/^[A-Za-z0-9_-]+$/.test(y)){ return }
        r = {id: t, crv: t, x: x, y: y, hash: (n <= 256)? 'SHA-256' : (n <= 384)? 'SHA-384' : 'SHA-512', bits: Math.ceil(n/8)*8, imp: {name: 'ECDSA', namedCurve: t}};
        r.alg = 'ES' + r.hash.slice(4); r.ver = {name: 'ECDSA', hash: {name: r.hash}}; return r;
      }
      if(!n && d1 <= 32 && /^[A-Z][A-Za-z0-9-]{1,31}$/.test(t)){ // raw public key, 'x.y' halves of legacy are always longer.
        if(0 <= pub.indexOf('.', d1 + 1)){ return }
        var b = pub.slice(d1 + 1);
        if(!b || !/^[A-Za-z0-9_-]+$/.test(b)){ return }
        try{ r = s.raw(b); if(!r || !r.length){ return } }catch(e){ return }
        return {id: t, alg: t, x: b, bits: r.length * 8, raw: r, imp: {name: t}, ver: {name: t}};
      }
      if(!n && d1 >= 33 && pub.length <= 128 && pub.length > d1 + 1 && 0 > pub.indexOf('.', d1 + 1)){
        return {id: 'P-256', crv: 'P-256', x: t, y: pub.slice(d1 + 1), imp: {name: 'ECDSA', namedCurve: 'P-256'}}
      }
    }
    s.sub = function(c){ return (c && c.raw)? s.native : (shim.ossl || shim.subtle) } // WebCrypto to use for this key.
    s.vkey = async function(pub, c){ // import public key for verify, throws if runtime does not support it.
      c = c || s.ecc(pub); var sub = s.sub(c); if(!c){ return }
      if(!c.raw){ return await sub.importKey('jwk', s.jwk(pub, null, c), c.imp, false, ['verify']) }
      try{ return await sub.importKey('raw', c.raw, c.imp, false, ['verify']) }
      catch(e){ return await sub.importKey('raw-public', c.raw, c.imp, false, ['verify']) } // ML-DSA etc.
    }

    // This creates Web Cryptography API compliant JWK for sign/verify purposes
    s.jwk = function(pub, d, c){  // d === priv
      if(!(pub = c || s.ecc(pub))){ return {} }
      var jwk = pub.raw? {kty: "OKP", crv: pub.id, x: pub.x, ext: true} : {kty: "EC", crv: pub.crv, x: pub.x, y: pub.y, ext: true};
      jwk.key_ops = d ? ['sign'] : ['verify'];
      if(d){ jwk.d = d }
      return jwk;
    }
    var te; s.enc = function(t){ return (te || (te = new shim.TextEncoder())).encode(t) };
    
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