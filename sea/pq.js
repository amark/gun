;(function(){

    // Post-Quantum Hybrid Encryption (Phase 1) for SEA:
    // ML-KEM-768 + ECDH P-256 -> SHA-256 KDF -> AES-256-GCM with AAD-bound version & metadata.
    var SEA = require('./sea'), shim = require('./shim');
    if(!SEA || SEA.pq){ module.exports = SEA && SEA.pq; return }

    var nodeCrypto = null;
    if('undefined' === typeof window){
      try{ nodeCrypto = require('crypto', 1); }catch(e){}
    }

    var subtle = (nodeCrypto && nodeCrypto.webcrypto && nodeCrypto.webcrypto.subtle)
      || (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle)
      || (SEA.window && SEA.window.crypto && SEA.window.crypto.subtle)
      || shim.subtle;

    var TE, TD;
    try{ TE = (typeof TextEncoder !== 'undefined') ? new TextEncoder() : (shim.TextEncoder ? new shim.TextEncoder() : null); }catch(e){}
    try{ TD = (typeof TextDecoder !== 'undefined') ? new TextDecoder('utf-8') : (shim.TextDecoder ? new shim.TextDecoder('utf-8') : null); }catch(e){}
    var has = Object.prototype.hasOwnProperty, customProvider = null, u;
    function own(o, k){ var v; return (o && 'object' === typeof o && u !== (v = o[k]) && has.call(o, k)) ? v : u }

    function toBytes(x){
      if(x instanceof Uint8Array){ return x }
      if(ArrayBuffer.isView(x)){ return new Uint8Array(x.buffer, x.byteOffset, x.byteLength) }
      if(x instanceof ArrayBuffer){ return new Uint8Array(x) }
      return new Uint8Array(x);
    }

    function toB64u(bytes){
      bytes = toBytes(bytes);
      if(typeof Buffer !== 'undefined'){
        return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
          .toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      }
      var bin = '';
      for(var i = 0; i < bytes.length; i++){ bin += String.fromCharCode(bytes[i]); }
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function fromB64u(str){
      if('string' !== typeof str || !str || !/^[A-Za-z0-9_-]+$/.test(str)){
        throw new Error('Invalid base64url input');
      }
      var b64 = str.replace(/-/g, '+').replace(/_/g, '/');
      while(b64.length % 4){ b64 += '='; }
      if(typeof Buffer !== 'undefined'){
        return new Uint8Array(Buffer.from(b64, 'base64'));
      }
      var bin = atob(b64), out = new Uint8Array(bin.length);
      for(var i = 0; i < bin.length; i++){ out[i] = bin.charCodeAt(i); }
      return out;
    }

    function randBytes(len){
      if(nodeCrypto && nodeCrypto.randomBytes){
        return new Uint8Array(nodeCrypto.randomBytes(len));
      }
      var buf = new Uint8Array(len);
      var c = (typeof globalThis !== 'undefined' && globalThis.crypto) || (SEA.window && SEA.window.crypto);
      c.getRandomValues(buf);
      return buf;
    }

    function getBackend(){
      if(customProvider){ return customProvider }
      if(nodeCrypto && 'function' === typeof nodeCrypto.encapsulate && 'function' === typeof nodeCrypto.decapsulate){
        return {
          name: 'node-crypto',
          keygen: async function(){
            var kp = nodeCrypto.generateKeyPairSync('ml-kem-768');
            return {
              kpub: toB64u(kp.publicKey.export({ type: 'spki', format: 'der' })),
              kpriv: toB64u(kp.privateKey.export({ type: 'pkcs8', format: 'der' }))
            };
          },
          encapsulate: async function(kemB64u){
            var pubKey = nodeCrypto.createPublicKey({ key: Buffer.from(fromB64u(kemB64u)), format: 'der', type: 'spki' });
            var res = nodeCrypto.encapsulate(pubKey);
            return { kct: toB64u(res.ciphertext), ss: toBytes(res.sharedKey) };
          },
          decapsulate: async function(kctB64u, kprivB64u){
            var privKey = nodeCrypto.createPrivateKey({ key: Buffer.from(fromB64u(kprivB64u)), format: 'der', type: 'pkcs8' });
            var ss = nodeCrypto.decapsulate(privKey, Buffer.from(fromB64u(kctB64u)));
            return toBytes(ss);
          }
        };
      }
      if(subtle && 'function' === typeof subtle.encapsulateBits && 'function' === typeof subtle.decapsulateBits){
        return {
          name: 'webcrypto',
          keygen: async function(){
            var kp = await subtle.generateKey({ name: 'ML-KEM-768' }, true, ['encapsulateBits', 'decapsulateBits']);
            return {
              kpub: toB64u(await subtle.exportKey('spki', kp.publicKey)),
              kpriv: toB64u(await subtle.exportKey('pkcs8', kp.privateKey))
            };
          },
          encapsulate: async function(kemB64u){
            var pubKey = await subtle.importKey('spki', fromB64u(kemB64u), { name: 'ML-KEM-768' }, false, ['encapsulateBits']);
            var res = await subtle.encapsulateBits({ name: 'ML-KEM-768' }, pubKey);
            return { kct: toB64u(res.ciphertext), ss: toBytes(res.sharedKey) };
          },
          decapsulate: async function(kctB64u, kprivB64u){
            var privKey = await subtle.importKey('pkcs8', fromB64u(kprivB64u), { name: 'ML-KEM-768' }, false, ['decapsulateBits']);
            var ss = await subtle.decapsulateBits({ name: 'ML-KEM-768' }, privKey, fromB64u(kctB64u));
            return toBytes(ss);
          }
        };
      }
      return null;
    }

    function aadBytes(c, kct, epub){
      return TE.encode(JSON.stringify([c, kct, epub || '']));
    }

    async function deriveAesKey(ecdhSecret, mlkemShared, saltBytes, c, kct, epub){
      var info = JSON.stringify([c, ecdhSecret || '', toB64u(mlkemShared), kct, epub || '', toB64u(saltBytes)]);
      var raw = await subtle.digest({ name: 'SHA-256' }, TE.encode(info));
      return await subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }

    var pq = {};
    pq.supported = function(){
      return !!getBackend();
    };

    pq.use = function(provider){
      if(!provider){ customProvider = null; return pq }
      if('function' !== typeof provider.keygen || 'function' !== typeof provider.encapsulate || 'function' !== typeof provider.decapsulate){
        throw new Error('SEA.pq.use expects { keygen, encapsulate, decapsulate }');
      }
      customProvider = provider;
      return pq;
    };

    pq.keygen = async function(){
      var b = getBackend();
      if(!b){ throw new Error('ML-KEM-768 not supported in this runtime; register a fallback via SEA.pq.use()') }
      return await b.keygen();
    };

    pq.encapsulate = async function(recipient, senderPair){
      var b = getBackend();
      if(!b){ throw new Error('ML-KEM-768 not supported') }
      var kpub = ('string' === typeof recipient) ? recipient : own(recipient, 'kpub');
      if(!kpub){ throw new Error('Recipient ML-KEM public key (kpub) required') }
      var res = await b.encapsulate(kpub);
      var ecdh = '', epub = '', c = 'ML-KEM-768';
      var rEpub = own(recipient, 'epub'), sEpriv = own(senderPair, 'epriv'), sEpub = own(senderPair, 'epub');
      if(rEpub && sEpriv && sEpub){
        ecdh = await SEA.secret(rEpub, senderPair);
        if(!ecdh){ throw new Error('ECDH shared secret derivation failed') }
        epub = sEpub;
        c = 'ML-KEM-768+ECDH-P256';
      }
      return { c: c, kct: res.kct, ss: toBytes(res.ss), ecdh: ecdh, epub: epub };
    };

    pq.decapsulate = async function(kct, recipientPair, senderEpub, c){
      var b = getBackend();
      if(!b){ throw new Error('ML-KEM-768 not supported') }
      var fnI = own(recipientPair, 'I');
      var me = ('function' === typeof fnI) ? fnI() : recipientPair;
      var kpriv = own(me, 'kpriv');
      if(!kpriv){ throw new Error('Recipient ML-KEM private key (kpriv) required') }
      var ss = await b.decapsulate(kct, kpriv);
      var ecdh = '';
      if('ML-KEM-768+ECDH-P256' === c){
        if(!senderEpub || !own(me, 'epriv') || !own(me, 'epub')){
          throw new Error('Sender epub and recipient epriv/epub required for hybrid ML-KEM+ECDH decryption');
        }
        ecdh = await SEA.secret(senderEpub, me);
        if(!ecdh){ throw new Error('ECDH shared secret derivation failed') }
      } else if('ML-KEM-768' !== c){
        throw new Error('Unsupported PQ curve: ' + c);
      }
      return { ss: toBytes(ss), ecdh: ecdh };
    };

    pq.encrypt = async function(data, pair, cb, opt){ try{
      if(cb && 'object' === typeof cb && !opt){ opt = cb; cb = u; }
      opt = opt || {};
      if(u === data){ throw '`undefined` not allowed.' }
      var msg = ('string' === typeof data) ? data : JSON.stringify(data);
      var pC = own(pair, 'c'), pKct = own(pair, 'kct'), pK = own(pair, 'k');
      var cap = (pC && pKct && pK)
        ? { c: pC, kct: pKct, ss: fromB64u(pK), ecdh: own(pair, 'ecdh') || '', epub: own(pair, 'epub') || '' }
        : await pq.encapsulate(pair, own(pair, 'epriv') ? pair : u);
      var salt = randBytes(9), iv = randBytes(12);
      var aes = await deriveAesKey(cap.ecdh, cap.ss, salt, cap.c, cap.kct, cap.epub);
      var aad = aadBytes(cap.c, cap.kct, cap.epub);
      var ct = await subtle.encrypt({ name: 'AES-GCM', iv: iv, additionalData: aad, tagLength: 128 }, aes, TE.encode(msg));
      var r = {c: cap.c, kct: cap.kct, ct: toB64u(ct), iv: toB64u(iv), s: toB64u(salt)};
      if(!opt.raw){ r = 'SEA' + JSON.stringify(r); }
      if(cb){ try{ cb(r) }catch(e){ console.log(e) } }
      return r;
    }catch(e){
      console.log(e);
      SEA.err = e;
      if(SEA.throw){ throw e }
      if(cb){ cb() }
      return;
    }};

    pq.decrypt = async function(data, pair, cb, opt){ try{
      if(cb && 'object' === typeof cb && !opt){ opt = cb; cb = u; }
      opt = opt || {};
      var json = data;
      if('string' === typeof data){
        if('SEA{' === data.slice(0, 4)){ data = data.slice(3); }
        json = JSON.parse(data);
      }
      var jC = own(json, 'c'), jKct = own(json, 'kct'), jIv = own(json, 'iv'), jS = own(json, 's'), jCt = own(json, 'ct');
      if(!jC || !jKct || !jIv || !jS || !jCt){
        throw 'Could not decrypt';
      }
      var epub = '';
      if('ML-KEM-768+ECDH-P256' === jC){
        if('function' === typeof own(pair, 'I')){
          epub = own(pair, 'peer') || own(pair, 'epub') || '';
        } else if(own(pair, 'epub')){
          epub = own(pair, 'epub'); // self-encrypted
        } else {
          throw 'Could not decrypt';
        }
      }
      var dec = await pq.decapsulate(jKct, pair, epub, jC);
      var salt = fromB64u(jS), iv = fromB64u(jIv), ct = fromB64u(jCt);
      var aes = await deriveAesKey(dec.ecdh, dec.ss, salt, jC, jKct, epub);
      var aad = aadBytes(jC, jKct, epub);
      var pt = await subtle.decrypt({ name: 'AES-GCM', iv: iv, additionalData: aad, tagLength: 128 }, aes, ct);
      var raw = TD.decode(pt), r = raw;
      if(!opt.skipParse){
        try{ r = JSON.parse(raw); }catch(e){ r = raw; }
      }
      if(cb){ try{ cb(r) }catch(e){ console.log(e) } }
      return r;
    }catch(e){
      console.log(e);
      SEA.err = e;
      if(SEA.throw){ throw e }
      if(cb){ cb() }
      return;
    }};

    SEA.encrypt.pq = async function(data, pair, cb, opt){
      return await pq.encrypt(data, pair, cb, opt);
    };
    SEA.decrypt.pq = async function(json, pair, cb, opt){
      return await pq.decrypt(json, pair, cb, opt);
    };
    SEA.secret.pq = async function(key, pair, cb, opt){
      var cap = await pq.encapsulate(key, pair);
      var r = {c: cap.c, kct: cap.kct, k: toB64u(cap.ss)};
      if(cap.epub){ r.epub = cap.epub; }
      if(own(key, 'epub')){ Object.defineProperty(r, 'peer', { value: own(key, 'epub'), enumerable: false }); }
      if(cap.ecdh){ Object.defineProperty(r, 'ecdh', { value: cap.ecdh, enumerable: false }); }
      if(pair){ Object.defineProperty(r, 'I', { value: function(){ return pair }, enumerable: false }); }
      if(cb){ try{ cb(r) }catch(e){ console.log(e) } }
      return r;
    };

    SEA.pq = pq;
    SEA.seal = SEA.seal || pq.encrypt;
    SEA.open = SEA.open || pq.decrypt;
    module.exports = pq;
  
}());