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

    // Self-describing keys: legacy P-256 is bare "x.y", others are "crv.x.y" & sigs "alg.sig".
    // Only standard curves native to both browser WebCrypto & NodeJS. Add new ones here.
    s.ec = {'P-384': {crv: 'P-384', alg: 'ES384', hash: 'SHA-384', bits: 384}, 'P-521': {crv: 'P-521', alg: 'ES512', hash: 'SHA-512', bits: 528}};
    s.curve = 'P-384'; // default for new pairs, 'P-256' for legacy.
    s.ecc = function(pub){ // parse self-described key, legacy P-256 has no tag.
      if('string' != typeof pub){ return }
      pub = pub.split('.');
      if(2 === pub.length){ return {crv: 'P-256', x: pub[0], y: pub[1]} }
      var c = (3 === pub.length) && shim.has.call(s.ec, pub[0]) && s.ec[pub[0]];
      if(c){ return Object.assign({x: pub[1], y: pub[2]}, c) }
    }

    // This creates Web Cryptography API compliant JWK for sign/verify purposes
    s.jwk = function(pub, d){  // d === priv
      if(!(pub = s.ecc(pub))){ return {} }
      var jwk = {kty: "EC", crv: pub.crv, x: pub.x, y: pub.y, ext: true};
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