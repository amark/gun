;(function(){

  /* UNBUILD */
  function USE(arg, req){
    return req? require(arg) : arg.slice? USE[R(arg)] : function(mod, path){
      arg(mod = {exports: {}});
      USE[R(path)] = mod.exports;
    }
    function R(p){
      return p.split('/').slice(-1).toString().replace('.js','');
    }
  }
  if(typeof module !== "undefined"){ var MODULE = module }
  /* UNBUILD */

  ;USE(function(module){
    // Security, Encryption, and Authorization: SEA.js
    // MANDATORY READING: https://gun.eco/explainers/data/security.html
    // IT IS IMPLEMENTED IN A POLYFILL/SHIM APPROACH.
    // THIS IS AN EARLY ALPHA!

    if(typeof self !== "undefined"){ module.window = self } // should be safe for at least browser/worker/nodejs, need to check other envs like RN etc.
    if(typeof window !== "undefined"){ module.window = window }

    var tmp = module.window || module, u;
    var SEA = tmp.SEA || {};

    if(SEA.window = module.window){ SEA.window.SEA = SEA }

    try{ if(u+'' !== typeof MODULE){ MODULE.exports = SEA } }catch(e){}
    module.exports = SEA;
  })(USE, './root');

  ;USE(function(module){
    var SEA = USE('./root');
    try{ if(SEA.window){
      if(location.protocol.indexOf('s') < 0
      && location.host.indexOf('localhost') < 0
      && ! /^127\.\d+\.\d+\.\d+$/.test(location.hostname)
      && location.protocol.indexOf('blob:') < 0
      && location.protocol.indexOf('file:') < 0
      && location.origin != 'null'){
        console.warn('HTTPS needed for WebCrypto in SEA, redirecting...');
        location.protocol = 'https:'; // WebCrypto does NOT work without HTTPS!
      }
    } }catch(e){}
  })(USE, './https');

  ;USE(function(module){
    var u;
    if(u+''== typeof btoa){
      if(u+'' == typeof Buffer){
        try{ global.Buffer = USE("buffer", 1).Buffer }catch(e){ console.log("Please `npm install buffer` or add it to your package.json !") }
      }
      global.btoa = function(data){ return Buffer.from(data, "binary").toString("base64") };
      global.atob = function(data){ return Buffer.from(data, "base64").toString("binary") };
    }
  })(USE, './base64');

  ;USE(function(module){
    USE('./base64');
    // This is Array extended to have .toString(['utf8'|'hex'|'base64'])
    function SeaArray() {}
    Object.assign(SeaArray, { from: Array.from })
    SeaArray.prototype = Object.create(Array.prototype)
    SeaArray.prototype.toString = function(enc, start, end) { enc = enc || 'utf8'; start = start || 0;
      const length = this.length
      if (enc === 'hex') {
        const buf = new Uint8Array(this)
        return [ ...Array(((end && (end + 1)) || length) - start).keys()]
        .map((i) => ('0' + buf[ i + start ].toString(16)).slice(-2)).join('')
      }
      if (enc === 'utf8') {
        return Array.from(
          { length: (end || length) - start },
          (_, i) => String.fromCharCode(this[ i + start])
        ).join('')
      }
      if (enc === 'base64') {
        return btoa(this)
      }
    }
    module.exports = SeaArray;
  })(USE, './array');

  ;USE(function(module){
    USE('./base64');
    // This is Buffer implementation used in SEA. Functionality is mostly
    // compatible with NodeJS 'safe-buffer' and is used for encoding conversions
    // between binary and 'hex' | 'utf8' | 'base64'
    // See documentation and validation for safe implementation in:
    // https://github.com/feross/safe-buffer#update
    var SeaArray = USE('./array');
    function SafeBuffer(...props) {
      console.warn('new SafeBuffer() is depreciated, please use SafeBuffer.from()')
      return SafeBuffer.from(...props)
    }
    SafeBuffer.prototype = Object.create(Array.prototype)
    Object.assign(SafeBuffer, {
      // (data, enc) where typeof data === 'string' then enc === 'utf8'|'hex'|'base64'
      from() {
        if (!Object.keys(arguments).length || arguments[0]==null) {
          throw new TypeError('First argument must be a string, Buffer, ArrayBuffer, Array, or array-like object.')
        }
        const input = arguments[0]
        let buf
        if (typeof input === 'string') {
          const enc = arguments[1] || 'utf8'
          if (enc === 'hex') {
            const bytes = input.match(/([\da-fA-F]{2})/g)
            .map((byte) => parseInt(byte, 16))
            if (!bytes || !bytes.length) {
              throw new TypeError('Invalid first argument for type \'hex\'.')
            }
            buf = SeaArray.from(bytes)
          } else if (enc === 'utf8' || 'binary' === enc) { // EDIT BY MARK: I think this is safe, tested it against a couple "binary" strings. This lets SafeBuffer match NodeJS Buffer behavior more where it safely btoas regular strings.
            const length = input.length
            const words = new Uint16Array(length)
            Array.from({ length: length }, (_, i) => words[i] = input.charCodeAt(i))
            buf = SeaArray.from(words)
          } else if (enc === 'base64') {
            const dec = atob(input)
            const length = dec.length
            const bytes = new Uint8Array(length)
            Array.from({ length: length }, (_, i) => bytes[i] = dec.charCodeAt(i))
            buf = SeaArray.from(bytes)
          } else if (enc === 'binary') { // deprecated by above comment
            buf = SeaArray.from(input) // some btoas were mishandled.
          } else {
            console.info('SafeBuffer.from unknown encoding: '+enc)
          }
          return buf
        }
        const byteLength = input.byteLength // what is going on here? FOR MARTTI
        const length = input.byteLength ? input.byteLength : input.length
        if (length) {
          let buf
          if (input instanceof ArrayBuffer) {
            buf = new Uint8Array(input)
          }
          return SeaArray.from(buf || input)
        }
      },
      // This is 'safe-buffer.alloc' sans encoding support
      alloc(length, fill = 0 /*, enc*/ ) {
        return SeaArray.from(new Uint8Array(Array.from({ length: length }, () => fill)))
      },
      // This is normal UNSAFE 'buffer.alloc' or 'new Buffer(length)' - don't use!
      allocUnsafe(length) {
        return SeaArray.from(new Uint8Array(Array.from({ length : length })))
      },
      // This puts together array of array like members
      concat(arr) { // octet array
        if (!Array.isArray(arr)) {
          throw new TypeError('First argument must be Array containing ArrayBuffer or Uint8Array instances.')
        }
        return SeaArray.from(arr.reduce((ret, item) => ret.concat(Array.from(item)), []))
      }
    })
    SafeBuffer.prototype.from = SafeBuffer.from
    SafeBuffer.prototype.toString = SeaArray.prototype.toString

    module.exports = SafeBuffer;
  })(USE, './buffer');

  ;USE(function(module){
    const SEA = USE('./root')
    const api = {Buffer: USE('./buffer')}
    var has = api.has = Object.prototype.hasOwnProperty, o = {}, u;
    api.get = function(o, k){ var v; return (o && u !== (v = o[k]) && has.call(o, k)) ? v : u };

    // ideally we can move away from JSON entirely? unlikely due to compatibility issues... oh well.
    JSON.parseAsync = JSON.parseAsync || function(t,cb,r){ var u; try{ cb(u, JSON.parse(t,r)) }catch(e){ cb(e) } }
    JSON.stringifyAsync = JSON.stringifyAsync || function(v,cb,r,s){ var u; try{ cb(u, JSON.stringify(v,r,s)) }catch(e){ cb(e) } }

    api.parse = function(t,r){ return new Promise(function(res, rej){
      JSON.parseAsync(t,function(err, raw){ err? rej(err) : res(raw) },r);
    })}
    api.stringify = function(v,r,s){ return new Promise(function(res, rej){
      JSON.stringifyAsync(v,function(err, raw){ err? rej(err) : res(raw) },r,s);
    })}

    if(SEA.window){
      api.crypto = SEA.window.crypto || SEA.window.msCrypto
      api.subtle = (api.crypto||o).subtle || (api.crypto||o).webkitSubtle;
      api.TextEncoder = SEA.window.TextEncoder;
      api.TextDecoder = SEA.window.TextDecoder;
      api.random = (len) => api.Buffer.from(api.crypto.getRandomValues(new Uint8Array(api.Buffer.alloc(len))));
    }
    if(!api.TextDecoder){
      const { TextEncoder, TextDecoder } = USE((u+'' == typeof MODULE?'.':'')+'./lib/text-encoding', 1);
      api.TextDecoder = TextDecoder;
      api.TextEncoder = TextEncoder;
    }
    if(!api.crypto){try{
      var crypto = USE('crypto', 1);
      Object.assign(api, {crypto, random: (len) => api.Buffer.from(crypto.randomBytes(len))});
      var webcrypto = (crypto||o).webcrypto || ('undefined' != typeof globalThis && globalThis.crypto) || o;
      if(webcrypto.subtle){
        api.ossl = api.subtle = webcrypto.subtle;
      } else {
        const { Crypto: WebCrypto } = USE('@peculiar/webcrypto', 1);
        api.ossl = api.subtle = new WebCrypto({directory: 'ossl'}).subtle // ECDH fallback for Node <15
      }
    }catch(e){
      var webcrypto = (crypto||o).webcrypto || ('undefined' != typeof globalThis && globalThis.crypto) || o;
      api.crypto = api.crypto || (webcrypto.subtle && webcrypto);
      api.ossl = api.subtle = webcrypto.subtle;
      if(!api.random && webcrypto.getRandomValues){
        api.random = (len) => api.Buffer.from(webcrypto.getRandomValues(new Uint8Array(api.Buffer.alloc(len))));
      }
      if(!api.subtle){
        console.log("Please `npm install @peculiar/webcrypto` or add it to your package.json !");
      }
    }}

    module.exports = api
  })(USE, './shim');

  ;USE(function(module){
    var SEA = USE('./root');
    var shim = USE('./shim');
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
  })(USE, './settings');

  ;USE(function(module){
    var shim = USE('./shim');
    module.exports = async function(d, o){
      var t = (typeof d == 'string')? d : await shim.stringify(d);
      var hash = await shim.subtle.digest({name: o||'SHA-256'}, new shim.TextEncoder().encode(t));
      return shim.Buffer.from(hash);
    }
  })(USE, './sha256');

  ;USE(function(module){
    // This internal func returns SHA-1 hashed data for KeyID generation
    const __shim = USE('./shim')
    const subtle = __shim.subtle
    const ossl = __shim.ossl ? __shim.ossl : subtle
    const sha1hash = (b) => ossl.digest({name: 'SHA-1'}, b)
    module.exports = sha1hash
  })(USE, './sha1');

  ;USE(function(module){
    var SEA = USE('./root');
    var shim = USE('./shim');
    var S = USE('./settings');
    var sha = USE('./sha256');
    var u;

    SEA.work = SEA.work || (async (data, pair, cb, opt) => { try { // used to be named `proof`
      var salt = (pair||{}).epub || pair; // epub not recommended, salt should be random!
      opt = opt || {};
      if(salt instanceof Function){
        cb = salt;
        salt = u;
      }
      data = (typeof data == 'string')? data : await shim.stringify(data);
      if('sha' === (opt.name||'').toLowerCase().slice(0,3)){
        var rsha = shim.Buffer.from(await sha(data, opt.name), 'binary').toString(opt.encode || 'base64')
        if(cb){ try{ cb(rsha) }catch(e){console.log(e)} }
        return rsha;
      }
      salt = salt || shim.random(9);
      var key = await (shim.ossl || shim.subtle).importKey('raw', new shim.TextEncoder().encode(data), {name: opt.name || 'PBKDF2'}, false, ['deriveBits']);
      var work = await (shim.ossl || shim.subtle).deriveBits({
        name: opt.name || 'PBKDF2',
        iterations: opt.iterations || S.pbkdf2.iter,
        salt: new shim.TextEncoder().encode(opt.salt || salt),
        hash: opt.hash || S.pbkdf2.hash,
      }, key, opt.length || (S.pbkdf2.ks * 8))
      data = shim.random(data.length)  // Erase data in case of passphrase
      var r = shim.Buffer.from(work, 'binary').toString(opt.encode || 'base64')
      if(cb){ try{ cb(r) }catch(e){console.log(e)} }
      return r;
    } catch(e) { 
      console.log(e);
      SEA.err = e;
      if(SEA.throw){ throw e }
      if(cb){ cb() }
      return;
    }});

    module.exports = SEA.work;
  })(USE, './work');

  ;USE(function(module){
    var SEA = USE('./root');
    var shim = USE('./shim');
    var S = USE('./settings');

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
      var mkDh = async function(c, isEc){
        var subDh = isEc ? (shim.ossl || shim.subtle) : S.native;
        var keys = await subDh.generateKey(isEc? {name: 'ECDH', namedCurve: c} : {name: c}, true, ['deriveKey']);
        var key = {};
        key.epriv = (await subDh.exportKey('jwk', keys.privateKey)).d;
        var pub = await subDh.exportKey('jwk', keys.publicKey);
        key.epub = (isEc && 'P-256' === c ? '' : c+'.')+pub.x+(pub.y? '.'+pub.y : '');
        return key;
      };
      var dh;
      try{ dh = await mkDh(dhc, dhec) }
      catch(e1){
        if(!dhec){ dh = await mkDh(S.curve, true) } // fallback to P-384 ECDH if runtime has Ed25519 without X25519 (older Safari/Android)
        else { throw e1 }
      }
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
  })(USE, './pair');

  ;USE(function(module){
    var SEA = USE('./root');
    var shim = USE('./shim');
    var S = USE('./settings');
    var sha = USE('./sha256');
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
  })(USE, './sign');

  ;USE(function(module){
    var SEA = USE('./root');
    var shim = USE('./shim');
    var S = USE('./settings');
    var sha = USE('./sha256');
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

  })(USE, './verify');

  ;USE(function(module){
    var shim = USE('./shim');
    var S = USE('./settings');
    var sha256hash = USE('./sha256');

    const importGen = async (key, salt, opt) => {
      //const combo = shim.Buffer.concat([shim.Buffer.from(key, 'utf8'), salt || shim.random(8)]).toString('utf8') // old
      opt = opt || {};
      const combo = key + (salt || shim.random(8)).toString('utf8'); // new
      const hash = shim.Buffer.from(await sha256hash(combo), 'binary')
      
      const jwkKey = S.keyToJwk(hash)      
      return await shim.subtle.importKey('jwk', jwkKey, {name:'AES-GCM'}, false, ['encrypt', 'decrypt'])
    }
    module.exports = importGen;
  })(USE, './aeskey');

  ;USE(function(module){
    var SEA = USE('./root');
    var shim = USE('./shim');
    var S = USE('./settings');
    var aeskey = USE('./aeskey');
    var u;

    SEA.encrypt = SEA.encrypt || (async (data, pair, cb, opt) => { try {
      opt = opt || {};
      var key = (pair||opt).epriv || pair;
      if(u === data){ throw '`undefined` not allowed.' }
      if(SEA.encrypt.pq && pair && 'object' === typeof pair && (shim.get(pair, 'kpub') || (shim.get(pair, 'c') && shim.get(pair, 'kct') && shim.get(pair, 'k'))) && false !== shim.get(opt, 'pq')){
        return await SEA.encrypt.pq(data, pair, cb, opt);
      }
      if(!key){
        if(!SEA.I){ throw 'No encryption key.' }
        pair = await SEA.I(null, {what: data, how: 'encrypt', why: opt.why});
        key = pair.epriv || pair;
      }
      var msg = (typeof data == 'string')? data : await shim.stringify(data);
      var rand = {s: shim.random(9), iv: shim.random(15)}; // consider making this 9 and 15 or 18 or 12 to reduce == padding.
      var ct = await aeskey(key, rand.s, opt).then((aes) => (/*shim.ossl ||*/ shim.subtle).encrypt({ // Keeping the AES key scope as private as possible...
        name: opt.name || 'AES-GCM', iv: new Uint8Array(rand.iv)
      }, aes, new shim.TextEncoder().encode(msg)));
      var r = {
        ct: shim.Buffer.from(ct, 'binary').toString(opt.encode || 'base64'),
        iv: rand.iv.toString(opt.encode || 'base64'),
        s: rand.s.toString(opt.encode || 'base64')
      }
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

    module.exports = SEA.encrypt;
  })(USE, './encrypt');

  ;USE(function(module){
    var SEA = USE('./root');
    var shim = USE('./shim');
    var S = USE('./settings');
    var aeskey = USE('./aeskey');

    SEA.decrypt = SEA.decrypt || (async (data, pair, cb, opt) => { try {
      opt = opt || {};
      var key = (pair||opt).epriv || pair;
      if(!key){
        if(!SEA.I){ throw 'No decryption key.' }
        pair = await SEA.I(null, {what: data, how: 'decrypt', why: opt.why});
        key = pair.epriv || pair;
      }
      var json = await S.parse(data);
      if(!json || 'object' !== typeof json){ throw "Could not decrypt" }
      if(shim.get(json, 'c')){
        if(SEA.decrypt.pq){ return await SEA.decrypt.pq(json, pair, cb, opt) }
        throw "Unsupported SEA curve: " + shim.get(json, 'c');
      }
      var buf, bufiv, bufct; try{
        buf = shim.Buffer.from(json.s, opt.encode || 'base64');
        bufiv = shim.Buffer.from(json.iv, opt.encode || 'base64');
        bufct = shim.Buffer.from(json.ct, opt.encode || 'base64');
        var ct = await aeskey(key, buf, opt).then((aes) => (/*shim.ossl ||*/ shim.subtle).decrypt({  // Keeping aesKey scope as private as possible...
          name: opt.name || 'AES-GCM', iv: new Uint8Array(bufiv), tagLength: 128
        }, aes, new Uint8Array(bufct)));
      }catch(e){
        if('utf8' === opt.encode){ throw "Could not decrypt" }
        if(SEA.opt.fallback){
          opt.encode = 'utf8';
          return await SEA.decrypt(data, pair, cb, opt);
        }
        throw "Could not decrypt";
      }
      var raw = new shim.TextDecoder('utf8').decode(ct);
      var r = opt.skipParse ? raw : await S.parse(raw);
      if(cb){ try{ cb(r) }catch(e){console.log(e)} }
      return r;
    } catch(e) { 
      console.log(e);
      SEA.err = e;
      if(SEA.throw){ throw e }
      if(cb){ cb() }
      return;
    }});

    module.exports = SEA.decrypt;
  })(USE, './decrypt');

  ;USE(function(module){
    var SEA = USE('./root');
    var shim = USE('./shim');
    var S = USE('./settings');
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
  })(USE, './secret');

  ;USE(function(module){
    var SEA = USE('./root');
    // This is to certify that a group of "certificants" can "put" anything at a group of matched "paths" to the certificate authority's graph
    SEA.certify = SEA.certify || (async (certificants, policy = {}, authority, cb, opt = {}) => { try {
      /*
      The Certify Protocol was made out of love by a Vietnamese code enthusiast. Vietnamese people around the world deserve respect!
      IMPORTANT: A Certificate is like a Signature. No one knows who (authority) created/signed a cert until you put it into their graph.
      "certificants": '*' or a String (Bob.pub) || an Object that contains "pub" as a key || an array of [object || string]. These people will have the rights.
      "policy": A string ('inbox'), or a RAD/LEX object {'*': 'inbox'}, or an Array of RAD/LEX objects or strings. RAD/LEX object can contain key "?" with indexOf("*") > -1 to force key equals certificant pub. This rule is used to check against soul+'/'+key using Gun.text.match or String.match.
      "authority": Key pair or priv of the certificate authority.
      "cb": A callback function after all things are done.
      "opt": If opt.expiry (a timestamp) is set, SEA won't sync data after opt.expiry. If opt.block is set, SEA will look for block before syncing.
      */
      console.log('SEA.certify() is an early experimental community supported method that may change API behavior without warning in any future version.')

      certificants = (() => {
        var data = []
        if (certificants) {
          if ((typeof certificants === 'string' || Array.isArray(certificants)) && certificants.indexOf('*') > -1) return '*'
          if (typeof certificants === 'string') return certificants
          if (Array.isArray(certificants)) {
            if (certificants.length === 1 && certificants[0]) return typeof certificants[0] === 'object' ? certificants[0].pub : typeof certificants[0] === 'string' ? certificants[0] : null
            certificants.map(certificant => {
              if (typeof certificant === 'string') data.push(certificant)
              else if (typeof certificant === 'object' && certificant.pub) data.push(certificant.pub)
            })
          }

          if (typeof certificants === 'object' && certificants.pub) return certificants.pub
          return data.length > 0 ? data : null
        }
        return
      })()

      if (!certificants) return console.log("No certificant found.")

      const expiry = opt.expiry && (typeof opt.expiry === 'number' || typeof opt.expiry === 'string') ? parseFloat(opt.expiry) : null
      const readPolicy = (policy || {}).read || null
      const writePolicy = (policy || {}).write || (typeof policy === 'string' || Array.isArray(policy) || policy['+'] || policy['#'] || policy['.'] || policy['='] || policy['*'] || policy['>'] || policy['<'] ? policy : null)
      // The "blacklist" feature is now renamed to "block". Why ? BECAUSE BLACK LIVES MATTER!
      // We can now use 3 keys: block, blacklist, ban
      const block = (opt || {}).block || (opt || {}).blacklist || (opt || {}).ban || {}
      const readBlock = block.read && (typeof block.read === 'string' || (block.read || {})['#']) ? block.read : null
      const writeBlock = typeof block === 'string' ? block : block.write && (typeof block.write === 'string' || block.write['#']) ? block.write : null

      if (!readPolicy && !writePolicy) return console.log("No policy found.")

      // reserved keys: c, e, r, w, rb, wb
      const data = JSON.stringify({
        c: certificants,
        ...(expiry ? {e: expiry} : {}), // inject expiry if possible
        ...(readPolicy ? {r: readPolicy }  : {}), // "r" stands for read, which means read permission.
        ...(writePolicy ? {w: writePolicy} : {}), // "w" stands for write, which means write permission.
        ...(readBlock ? {rb: readBlock} : {}), // inject READ block if possible
        ...(writeBlock ? {wb: writeBlock} : {}), // inject WRITE block if possible
      })

      const certificate = await SEA.sign(data, authority, null, {raw:1})

      var r = certificate
      if(!opt.raw){ r = 'SEA'+JSON.stringify(r) }
      if(cb){ try{ cb(r) }catch(e){console.log(e)} }
      return r;
    } catch(e) {
      SEA.err = e;
      if(SEA.throw){ throw e }
      if(cb){ cb() }
      return;
    }});

    module.exports = SEA.certify;
  })(USE, './certify');

  ;USE(function(module){
    var shim = USE('./shim');
    var sha1hash = USE('./sha1');
    // Practical examples about usage found in tests.
    var SEA = USE('./root');
    SEA.work = USE('./work');
    SEA.sign = USE('./sign');
    SEA.verify = USE('./verify');
    SEA.encrypt = USE('./encrypt');
    SEA.decrypt = USE('./decrypt');
    SEA.certify = USE('./certify');
    //SEA.opt.aeskey = USE('./aeskey'); // not official! // this causes problems in latest WebCrypto.

    SEA.random = SEA.random || shim.random;

    // This is Buffer used in SEA and usable from Gun/SEA application also.
    // For documentation see https://nodejs.org/api/buffer.html
    SEA.Buffer = SEA.Buffer || USE('./buffer');

    // These SEA functions support now ony Promises or
    // async/await (compatible) code, use those like Promises.
    //
    // Creates a wrapper library around Web Crypto API
    // for various AES, ECDSA, PBKDF2 functions we called above.
    // Calculate public key KeyID aka PGPv4 (result: 8 bytes as hex string)
    SEA.keyid = SEA.keyid || (async (pub) => {
      try {
        // base64('base64(x):base64(y)') => shim.Buffer(xy)
        const pb = shim.Buffer.concat(
          pub.replace(/-/g, '+').replace(/_/g, '/').split('.').slice(pub.indexOf('.') < 33? 1 : 0)
          .map((t) => shim.Buffer.from(t, 'base64'))
        )
        // id is PGPv4 compliant raw key
        const id = shim.Buffer.concat([
          shim.Buffer.from([0x99, pb.length / 0x100, pb.length % 0x100]), pb
        ])
        const sha1 = await sha1hash(id)
        const hash = shim.Buffer.from(sha1, 'binary')
        return hash.toString('hex', hash.length - 8)  // 16-bit ID as hex
      } catch (e) {
        console.log(e)
        throw e
      }
    });
    // all done!
    // Obviously it is missing MANY necessary features. This is only an alpha release.
    // Please experiment with it, audit what I've done so far, and complain about what needs to be added.
    // SEA should be a full suite that is easy and seamless to use.
    // Again, scroll naer the top, where I provide an EXAMPLE of how to create a user and sign in.
    // Once logged in, the rest of the code you just read handled automatically signing/validating data.
    // But all other behavior needs to be equally easy, like opinionated ways of
    // Adding friends (trusted public keys), sending private messages, etc.
    // Cheers! Tell me what you think.
    ((SEA.window||{}).GUN||{}).SEA = SEA;

    module.exports = SEA
    // -------------- END SEA MODULES --------------------
    // -- BEGIN SEA+GUN MODULES: BUNDLED BY DEFAULT UNTIL OTHERS USE SEA ON OWN -------
  })(USE, './sea');

  ;USE(function(module){
    var SEA = USE('./sea'), Gun, u;
    if(SEA.window){
      Gun = SEA.window.GUN || {chain:{}};
    } else {
      Gun = USE((u+'' == typeof MODULE?'.':'')+'./gun', 1);
    }
    SEA.GUN = Gun;

    function User(root){ 
      this._ = {$: this};
    }
    User.prototype = (function(){ function F(){}; F.prototype = Gun.chain; return new F() }()) // Object.create polyfill
    User.prototype.constructor = User;

    // let's extend the gun chain with a `user` function.
    // only one user can be logged in at a time, per gun instance.
    Gun.chain.user = function(pub){
      var gun = this, root = gun.back(-1), user;
      if(pub){
        pub = SEA.opt.pub((pub._||'')['#']) || pub;
        return root.get('~'+pub);
      }
      if(user = root.back('user')){ return user }
      var root = (root._), at = root, uuid = at.opt.uuid || lex;
      (at = (user = at.user = gun.chain(new User))._).opt = {};
      at.opt.uuid = function(cb){
        var id = uuid(), pub = root.user;
        if(!pub || !(pub = pub.is) || !(pub = pub.pub)){ return id }
        id = '~' + pub + '/' + id;
        if(cb && cb.call){ cb(null, id) }
        return id;
      }
      return user;
    }
    function lex(){ return Gun.state().toString(36).replace('.','') }
    Gun.User = User;
    User.GUN = Gun;
    User.SEA = Gun.SEA = SEA;
    module.exports = User;
  })(USE, './user');

  ;USE(function(module){
    var u, Gun = (''+u != typeof GUN)? (GUN||{chain:{}}) : USE((''+u === typeof MODULE?'.':'')+'./gun', 1);
    Gun.chain.then = function(cb, opt){
      var gun = this, p = (new Promise(function(res, rej){
        gun.once(res, opt);
      }));
      return cb? p.then(cb) : p;
    }
  })(USE, './then');

  ;USE(function(module){
    var User = USE('./user'), SEA = User.SEA, Gun = User.GUN, get = USE('./shim').get, noop = function(){};

    // Well first we have to actually create a user. That is what this function does.
    User.prototype.create = function(...args){
      var pair = args[0] && typeof args[0] === 'object' && (args[0].pub || args[0].epub) ? args[0] : args[1] && typeof args[1] === 'object' && (args[1].pub || args[1].epub) ? args[1] : null;
      var alias = pair && (pair.pub || pair.epub) ? pair.pub : typeof args[0] === 'string' ? args[0] : null;
      var pass = pair && (pair.pub || pair.epub) ? pair : alias && typeof args[1] === 'string' ? args[1] : null;
      var cb = args.filter(arg => typeof arg === 'function')[0] || null; // cb now can stand anywhere, after alias/pass or pair
      var opt = args && args.length > 1 && typeof args[args.length-1] === 'object' ? args[args.length-1] : {}; // opt is always the last parameter which typeof === 'object' and stands after cb
      
      var gun = this, cat = (gun._), root = gun.back(-1);
      cb = cb || noop;
      opt = opt || {};
      if(false !== opt.check){
        var err;
        if(!alias){ err = "No user." }
        if((pass||'').length < 8){ err = "Password too short!" }
        if(err){
          cb({err: Gun.log(err)});
          return gun;
        }
      }
      if(cat.ing){
        (cb || noop)({err: Gun.log("User is already being created or authenticated!"), wait: true});
        return gun;
      }
      cat.ing = true;
      var act = {}, u;
      act.a = function(pubs){
        act.pubs = pubs;
        if(pubs && !opt.already){
          // If we can enforce that a user name is already taken, it might be nice to try, but this is not guaranteed.
          var ack = {err: Gun.log('User already created!')};
          cat.ing = false;
          (cb || noop)(ack);
          gun.leave();
          return;
        }
        act.salt = String.random(64); // pseudo-randomly create a salt, then use PBKDF2 function to extend the password with it.
        SEA.work(pass, act.salt, act.b); // this will take some short amount of time to produce a proof, which slows brute force attacks.
      }
      act.b = function(proof){
        act.proof = proof;
        pair ? act.c(pair) : SEA.pair(act.c) // generate a brand new key pair or use the existing.
      }
      act.c = function(pair){
        var tmp
        act.pair = pair || {};
        if(tmp = cat.root.user){
          tmp._.sea = pair;
          tmp.is = {pub: pair.pub, epub: pair.epub, alias: alias};
        }
        // the user's public key doesn't need to be signed. But everything else needs to be signed with it! // we have now automated it! clean up these extra steps now!
        act.data = {pub: pair.pub};
        act.d();
      }
      act.d = function(){
        act.data.alias = alias;
        act.e();
      }
      act.e = function(){
        act.data.epub = act.pair.epub;
        var kpub = get(act.pair, 'kpub'), kpriv = get(act.pair, 'kpriv');
        if(kpub){ act.data.kpub = kpub; }
        var ek = {priv: act.pair.priv, epriv: act.pair.epriv};
        if(kpriv){ ek.kpriv = kpriv; }
        if(opt.p256 && opt.p256.length){
          var seen256 = Object.create(null);
          ek.p256 = act.pair.p256 = opt.p256.filter(function(x){
            if(!x || !x.pub || seen256[x.pub]){ return false }
            return seen256[x.pub] = true;
          }).sort(function(a, b){ return a.pub < b.pub ? -1 : (a.pub > b.pub ? 1 : 0) });
        }
        SEA.encrypt(ek, act.proof, act.f, {raw:1}); // to keep the private key safe, we AES encrypt it with the proof of work!
      }
      act.f = function(auth){
        act.data.auth = JSON.stringify({ek: auth, s: act.salt}); 
        act.g(act.data.auth);
      }
      act.g = function(auth){ var tmp;
        act.data.auth = act.data.auth || auth;
        root.get(tmp = '~'+act.pair.pub).put(act.data).on(act.h); // awesome, now we can actually save the user with their public key as their ID.
        var link = {}; link[tmp] = {'#': tmp}; root.get('~@'+alias).put(link).get(tmp).on(act.i); // next up, we want to associate the alias with the public key. So we add it to the alias list.
      }
      act.h = function(data, key, msg, eve){
        eve.off(); act.h.ok = 1; act.i();
      }
      act.i = function(data, key, msg, eve){
        if(eve){ act.i.ok = 1; eve.off() }
        if(!act.h.ok || !act.i.ok){ return }
        cat.ing = false;
        cb({ok: 0, pub: act.pair.pub}); // callback that the user has been created. (Note: ok = 0 because we didn't wait for disk to ack)
        if(noop === cb){ pair ? gun.auth(pair) : gun.auth(alias, pass) } // if no callback is passed, auto-login after signing up.
      }
      root.get('~@'+alias).once(act.a);
      return gun;
    }
    User.prototype.leave = function(opt, cb){
      var gun = this, user = (gun.back(-1)._).user;
      if(user){
        delete user.is;
        delete user._.is;
        delete user._.sea;
        delete user._.old;
      }
      if(SEA.window){
        try{var sS = {};
        sS = SEA.window.sessionStorage;
        delete sS.recall;
        delete sS.pair;
        }catch(e){};
      }
      return gun;
    }
  })(USE, './create');

  ;USE(function(module){
    var User = USE('./user'), SEA = User.SEA, Gun = User.GUN, get = USE('./shim').get, noop = function(){}, u;
    // now that we have created a user, we want to authenticate them!
    User.prototype.auth = function(...args){ // TODO: this PR with arguments need to be cleaned up / refactored.
      var pair = (get(args[0], 'pub') || get(args[0], 'epub')) ? args[0] : (get(args[1], 'pub') || get(args[1], 'epub')) ? args[1] : null;
      var alias = !pair && typeof args[0] === 'string' ? args[0] : null;
      var pass = (alias || (pair && !(get(pair, 'priv') && get(pair, 'epriv')))) && typeof args[1] === 'string' ? args[1] : null;
      var cb = args.filter(arg => typeof arg === 'function')[0] || null; // cb now can stand anywhere, after alias/pass or pair
      var opt = args && args.length > 1 && typeof args[args.length-1] === 'object' ? args[args.length-1] : {}; // opt is always the last parameter which typeof === 'object' and stands after cb
      opt = (opt && 'object' === typeof opt) ? opt : {};
      var retries = 9;
      if(typeof opt.retries === 'number' && isFinite(opt.retries)){
        retries = Math.max(0, Math.floor(opt.retries));
      }

      var gun = this, cat = (gun._), root = gun.back(-1);
      
      if(cat.ing){
        (cb || noop)({err: Gun.log("User is already being created or authenticated!"), wait: true});
        return gun;
      }
      cat.ing = true;
      
      var act = {};
      act.a = function(data){
        if(!data){ return act.b() }
        if(!get(data, 'pub')){
          var tmp = [], old = [];
          Object.keys(data).forEach(function(k){
            if('_'==k){ return }
            var lk = data[k], p = SEA.opt.pub(lk && lk['#']);
            (p && SEA.opt.old && SEA.opt.old(p)? old : tmp).push(lk);
          });
          return act.b(tmp.concat(old));
        }
        if(act.name){ return act.f(data) }
        act.c(get(act.data = data, 'auth'));
      }
      act.b = function(list){
        var get = (act.list = (act.list||[]).concat(list||[])).shift();
        if(u === get){
          if(act.name){ return act.err('Your user account is not published for dApps to access, please consider syncing it online, or allowing local access by adding your device as a peer.') }
          if(alias && retries--){
            root.get('~@'+alias).once(act.a);
            return;
          }
          return act.err('Wrong user or password.') 
        }
        root.get(get).once(act.a);
      }
      act.c = function(auth){
        if(u === auth){ return act.b() }
        if('string' == typeof auth){ return act.c(obj_ify(auth)) } // in case of legacy
        var actSalt = get(act.auth = auth, 's');
        SEA.work(pass, actSalt, act.d, act.enc); // the proof of work is evidence that we've spent some time/effort trying to log in, this slows brute force.
      }
      act.d = function(proof){
        SEA.decrypt(get(act.auth, 'ek'), proof, act.e, act.enc);
      }
      act.e = function(half){
        if(u === half){
          if(!act.enc){ // try old format
            act.enc = {encode: 'utf8'};
            return act.c(act.auth);
          } act.enc = null; // end backwards
          return act.b();
        }
        act.half = half;
        act.f(act.data);
      }
      act.f = function(pair){
        var half = act.half || {}, data = act.data || {};
        var p = {pub: get(pair, 'pub') || get(data, 'pub'), epub: get(pair, 'epub') || get(data, 'epub'), priv: get(pair, 'priv') || get(half, 'priv'), epriv: get(pair, 'epriv') || get(half, 'epriv')};
        var kpub = get(pair, 'kpub') || get(data, 'kpub'), kpriv = get(pair, 'kpriv') || get(half, 'kpriv');
        if(kpub){ p.kpub = kpub; }
        if(kpriv){ p.kpriv = kpriv; }
        var p256 = get(pair, 'p256') || get(half, 'p256');
        if(p256 && p256.length){ p.p256 = p256; }
        act.g(act.lol = p);
      }
      act.g = function(pair){
        if(!pair || !get(pair, 'pub') || !get(pair, 'epub')){ return act.b() }
        act.pair = pair;
        var user = (root._).user, at = (user._);
        var tmp = at.tag;
        var upt = at.opt;
        at = user._ = root.get('~'+pair.pub)._;
        at.opt = upt;
        // add our credentials in-memory only to our root user instance
        user.is = {pub: pair.pub, epub: pair.epub, alias: alias || pair.pub};
        if(get(pair, 'kpub')){ user.is.kpub = get(pair, 'kpub'); }
        at.sea = act.pair;
        cat.ing = false;
        if(!pass && SEA.opt.old && SEA.opt.old(pair.pub)){
          Gun.log("Warning: P-256 account authenticated without password; cannot auto-migrate to P-384/.rot.");
        }
        try{if(pass && u == get(obj_ify(get(cat.root.graph['~'+pair.pub], 'auth')), ':')){ opt.shuffle = opt.change = pass; } }catch(e){} // migrate UTF8 & Shuffle!
        if(pass && alias && !get(opt, 'change') && SEA.opt.old && SEA.opt.old(pair.pub) && SEA.opt.auto){
          return SEA.opt.auto(gun, root, alias, pass, pair, act.data, opt, cb || noop);
        }
        get(opt, 'change')? act.z() : (cb || noop)(at);
        if(!get(opt, 'change') && pair.p256 && pair.p256.length && SEA.opt.move){
          pair.p256.forEach(function(op){ SEA.opt.move(root, op, pair) });
        }
        if(SEA.window && ((gun.back('user')._).opt||opt).remember){
          // TODO: this needs to be modular.
          try{var sS = {};
          sS = SEA.window.sessionStorage; // TODO: FIX BUG putting on `.is`!
          sS.recall = true;
          sS.pair = JSON.stringify(pair); // auth using pair is more reliable than alias/pass
          }catch(e){}
        }
        try{
          if(root._.tag.auth){ // auth handle might not be registered yet
          (root._).on('auth', at) // TODO: Deprecate this, emit on user instead! Update docs when you do.
          } else { setTimeout(function(){ (root._).on('auth', at) },1) } // if not, hackily add a timeout.
          //at.on('auth', at) // Arrgh, this doesn't work without event "merge" code, but "merge" code causes stack overflow and crashes after logging in & trying to write data.
        }catch(e){
          Gun.log("Your 'auth' callback crashed with:", e);
        }
      }
      act.h = function(data){
        var auth = get(data, 'auth');
        if(!data || !auth || !pass){ return act.b() }
        alias = get(data, 'alias') || ("~" + pair.pub);
        pair = null;
        act.data = data;
        act.c(auth);
      }
      act.z = function(){
        // password update so encrypt private key using new pwd + salt
        act.salt = String.random(64); // pseudo-random
        SEA.work(get(opt, 'change'), act.salt, act.y);
      }
      act.y = function(proof){
        var ek = {priv: act.pair.priv, epriv: act.pair.epriv};
        if(get(act.pair, 'kpriv')){ ek.kpriv = get(act.pair, 'kpriv'); }
        if(get(act.pair, 'p256')){ ek.p256 = get(act.pair, 'p256'); }
        SEA.encrypt(ek, proof, act.x, {raw:1});
      }
      act.x = function(auth){
        act.w(JSON.stringify({ek: auth, s: act.salt}));
      }
      act.w = function(auth){
        if(get(opt, 'shuffle') && act.data){ // delete in future!
          console.log('migrate core account from UTF8 & shuffle');
          var tmp = Object.create(null); Object.keys(act.data).forEach(function(k){ tmp[k] = act.data[k] });
          delete tmp._;
          tmp.auth = auth;
          root.get('~'+act.pair.pub).put(tmp);
        } // end delete
        root.get('~'+act.pair.pub).get('auth').put(auth, cb || noop);
      }
      act.err = function(e){
        var ack = {err: Gun.log(e || 'User cannot be found!')};
        cat.ing = false;
        (cb || noop)(ack);
      }
      act.plugin = function(name){
        if(!(act.name = name)){ return act.err() }
        var tmp = [name];
        if('~' !== name[0]){
          tmp[1] = '~'+name;
          tmp[2] = '~@'+name;
        }
        act.b(tmp);
      }
      if(pair){
        if(get(pair, 'priv') && get(pair, 'epriv'))
          act.g(pair);
        else
          root.get('~'+pair.pub).once(act.h);
      } else
      if(alias){
        root.get('~@'+alias).once(act.a);
      } else
      if(!alias && !pass){
        SEA.name(act.plugin);
      }
      return gun;
    }
    function obj_ify(o){
      if('string' != typeof o){ return o }
      try{o = JSON.parse(o);
      }catch(e){o={}};
      return o;
    }
  })(USE, './auth');

  ;USE(function(module){
    var User = USE('./user'), SEA = User.SEA, Gun = User.GUN;
    User.prototype.recall = function(opt, cb){
      var gun = this, root = gun.back(-1), tmp;
      opt = opt || {};
      if(opt && opt.sessionStorage){
        if(SEA.window){
          try{
            var sS = {};
            sS = SEA.window.sessionStorage; // TODO: FIX BUG putting on `.is`!
            if(sS){
              (root._).opt.remember = true;
              ((gun.back('user')._).opt||opt).remember = true;
              if(sS.recall || sS.pair) root.user().auth(JSON.parse(sS.pair), cb); // pair is more reliable than alias/pass
            }
          }catch(e){}
        }
        return gun;
      }
      /*
        TODO: copy mhelander's expiry code back in.
        Although, we should check with community,
        should expiry be core or a plugin?
      */
      return gun;
    }
  })(USE, './recall');

  ;USE(function(module){
    var User = USE('./user'), SEA = User.SEA, Gun = User.GUN, get = USE('./shim').get, noop = function(){};
    User.prototype.pair = function(){
      var user = this, proxy; // undeprecated, hiding with proxies.
      try{ proxy = new Proxy({DANGER:'\u2620'}, {get: function(t,p,r){
        var sea;
        if(!get(user, 'is') || !(sea = get(get(user, '_'), 'sea'))){ return }
        return get(sea, p);
      }})}catch(e){}
      return proxy;
    }
    // If authenticated user wants to delete his/her account, let's support it!
    User.prototype.delete = async function(alias, pass, cb){
      console.log("user.delete() IS DEPRECATED AND WILL BE MOVED TO A MODULE!!!");
      var gun = this, root = gun.back(-1), user = gun.back('user');
      try {
        user.auth(alias, pass, function(ack){
          var pub = (user.is||{}).pub;
          // Delete user data
          user.map().once(function(){ this.put(null) });
          // Wipe user data from memory
          user.leave();
          (cb || noop)({ok: 0});
        });
      } catch (e) {
        Gun.log('User.delete failed! Error:', e);
      }
      return gun;
    }
    User.prototype.alive = async function(){
      console.log("user.alive() IS DEPRECATED!!!");
      const gunRoot = this.back(-1)
      try {
        // All is good. Should we do something more with actual recalled data?
        await authRecall(gunRoot)
        return gunRoot._.user._
      } catch (e) {
        const err = 'No session!'
        Gun.log(err)
        throw { err }
      }
    }
    User.prototype.trust = async function(user){
      console.log("`.trust` API MAY BE DELETED OR CHANGED OR RENAMED, DO NOT USE!");
      // TODO: BUG!!! SEA `node` read listener needs to be async, which means core needs to be async too.
      //gun.get('alice').get('age').trust(bob);
      if (Gun.is(user)) {
        user.get('pub').get((ctx, ev) => {
          console.log(ctx, ev)
        })
      }
      user.get('trust').get(path).put(theirPubkey);

      // do a lookup on this gun chain directly (that gets bob's copy of the data)
      // do a lookup on the metadata trust table for this path (that gets all the pubkeys allowed to write on this path)
      // do a lookup on each of those pubKeys ON the path (to get the collab data "layers")
      // THEN you perform Jachen's mix operation
      // and return the result of that to...
    }
    User.prototype.grant = function(to, cb){
      console.log("`.grant` API MAY BE DELETED OR CHANGED OR RENAMED, DO NOT USE!");
      var gun = this, user = gun.back(-1).user(), pair = user._.sea, path = '';
      gun.back(function(at){ if(at.is){ return } path += (at.get||'') });
      (async function(){
      var enc, sec = await user.get('grant').get(pair.pub).get(path).then();
      sec = await SEA.decrypt(sec, pair);
      if(!sec){
        sec = SEA.random(16).toString();
        enc = await SEA.encrypt(sec, pair);
        user.get('grant').get(pair.pub).get(path).put(enc);
      }
      var pub = to.get('pub').then();
      var epub = to.get('epub').then();
      pub = await pub; epub = await epub;
      var dh = await SEA.secret(epub, pair);
      enc = await SEA.encrypt(sec, dh);
      user.get('grant').get(pub).get(path).put(enc, cb);
      }());
      return gun;
    }
    User.prototype.secret = function(data, cb){
      console.log("`.secret` API MAY BE DELETED OR CHANGED OR RENAMED, DO NOT USE!");
      var gun = this, user = gun.back(-1).user(), pair = user.pair(), path = '';
      gun.back(function(at){ if(at.is){ return } path += (at.get||'') });
      (async function(){
      var enc, sec = await user.get('trust').get(pair.pub).get(path).then();
      sec = await SEA.decrypt(sec, pair);
      if(!sec){
        sec = SEA.random(16).toString();
        enc = await SEA.encrypt(sec, pair);
        user.get('trust').get(pair.pub).get(path).put(enc);
      }
      enc = await SEA.encrypt(data, sec);
      gun.put(enc, cb);
      }());
      return gun;
    }

    /**
     * returns the decrypted value, encrypted by secret
     * @returns {Promise<any>}
     // Mark needs to review 1st before officially supported
    User.prototype.decrypt = function(cb) {
      let gun = this,
        path = ''
      gun.back(function(at) {
        if (at.is) {
          return
        }
        path += at.get || ''
      })
      return gun
        .then(async data => {
          if (data == null) {
            return
          }
          const user = gun.back(-1).user()
          const pair = user.pair()
          let sec = await user
            .get('trust')
            .get(pair.pub)
            .get(path)
          sec = await SEA.decrypt(sec, pair)
          if (!sec) {
            return data
          }
          let decrypted = await SEA.decrypt(data, sec)
          return decrypted
        })
        .then(res => {
          cb && cb(res)
          return res
        })
    }
    */
    module.exports = User
  })(USE, './share');

  ;USE(function(module){
    var SEA = USE('./sea'), shim = USE('./shim'), S = USE('./settings'), noop = function() {}, has = shim.has, get = shim.get, u;
    var Gun = (SEA.window||'').GUN || USE((''+u === typeof MODULE?'.':'')+'./gun', 1);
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

  })(USE, './index');

  ;USE(function(module){
    var User = USE('./user'), SEA = User.SEA, Gun = User.GUN, S = USE('./settings'), get = USE('./shim').get, u;
    var has = Object.prototype.hasOwnProperty;
    var SYS = Object.assign(Object.create(null), {_: 1, pub: 1, epub: 1, kpub: 1, alias: 1, auth: 1, rot: 1, seal: 1});
    var valid = Gun.valid, link = function(d, l){ return 'string' == typeof (l = valid(d)) && l };
    // Global cutoff timestamp (< T) for legacy P-256 owner-session healing (explicitly allowed to bypass naming rules here, matching SEA.opt.shuffle_attack)
    if(u === SEA.opt.p256_attack){ SEA.opt.p256_attack = Date.UTC(2029, 0, 1) }
    // Optional migration traversal bounds e.g. {max: N, deep: D} (0 = unlimited by default; explicitly allowed to bypass naming rules here)
    SEA.opt.p256_prune = SEA.opt.p256_prune || 0;

    function yp(txt){ return new Promise(function(ok){ JSON.parseAsync(txt, function(e, d){ ok(e ? u : d) }) }) }
    function ys(obj){ return new Promise(function(ok){ JSON.stringifyAsync(obj, function(e, s){ ok(e ? u : s) }) }) }

    // O(1) zero-alloc P-256 check: untagged x.y has 1 dot at index >= 33 (safe even if P-256 x starts with 'P-')
    SEA.opt.old = function(pub){
      if('string' !== typeof pub || pub.length > 128 || (SEA.opt.len && pub.length > SEA.opt.len)){ return false }
      var i = pub.indexOf('.');
      return i >= 33 && pub.length > i + 1 && 0 > pub.indexOf('.', i + 1);
    };
    function up(pub){ var c = S.ecc(pub); return !!(c && 'P-256' !== c.id) }
    SEA.opt.rot = async function(val, from){
      if('string' !== typeof val || !val || val === from || (SEA.opt.len && val.length > SEA.opt.len)){ return false }
      var vc = S.ecc(val), fc = S.ecc(from);
      if(!vc || 'P-256' === vc.id){ return false }
      if(fc && fc.crv && vc.crv && (vc.bits || 256) < (fc.bits || 256)){ return false } // reject same-family EC curve downgrade (zero hardcoded table)
      try{
        if(!vc.raw && S.native && S.native !== S.sub(vc)){ await S.native.importKey('jwk', S.jwk(val, null, vc), vc.imp, false, ['verify']) }
        return !!(await S.vkey(val, vc));
      }catch(e){ return false }
    };

    // Async YSON unpack for signed envelopes (zero sync JSON.parse in ./rot, <9ms turn-safe)
    async function opena(raw){
      if('string' !== typeof raw){ return raw }
      var s = ('SEA{' === raw.slice(0, 4))? raw.slice(3) : raw;
      if(123 !== s.charCodeAt(0)){ return raw }
      var j = await yp(s);
      if(j && 'object' === typeof j && has.call(j, ':')){ return j[':'] }
      return raw;
    }

    // Zero-alloc root soul peek for O(1) fast bail-out on non-user / non-P-256 chains
    function peek(gun){
      var at = gun && gun._, r = at && at.root;
      if(!r){ return }
      while(at && at.back && at !== r){
        if(at.soul){ return at.soul }
        if(at.get && 126 === at.get.charCodeAt(0) && at.back === r){ return at.get }
        at = at.back;
      }
    }

    // O(depth) chain walk (only called after peek() confirms a user soul that needs mirroring)
    function walk(gun){
      var at = gun && gun._, root = gun && gun.back(-1), soul, keys = [];
      if(!at || !root){ return }
      while(at && at.back && at !== root._){
        if(at.soul){ soul = at.soul; break }
        if(at.get){
          if(126 === at.get.charCodeAt(0) && (!at.back || at.back === root._)){ soul = at.get; break }
          keys.unshift(at.get);
        }
        at = at.back;
      }
      if(!soul || 126 !== soul.charCodeAt(0)){ return }
      return {root: root, soul: soul, keys: keys};
    }

    function hop(root, soul, pub, to, keys){
      var g = root.get('~' + to + soul.slice(1 + pub.length));
      for(var i = 0; i < keys.length; i++){ g = g.get(keys[i]) } // O(depth) to mirror subpath on ~<rot>
      return g;
    }

    function find(root, pub, cb, wait){
      var map = root._.graph, key = '~' + pub, node = map && has.call(map, key) ? map[key] : u;
      if(node && has.call(node, 'rot')){
        opena(node.rot).then(function(r){ cb(up(r)? r : u) });
        return;
      }
      var done, t;
      function fin(r){
        if(done){ return } done = 1;
        if(t){ clearTimeout(t) }
        cb(up(r)? r : u);
      }
      once.call(root.get(key).get('rot'), fin);
      t = setTimeout(function(){ fin(u) }, wait || 150);
    }

    // O(1) check: if ~<pub>/seal.<op> exists, its privNew-signed HAM state timestamp must also be < SEA.opt.p256_attack
    function due(root, pub, op){
      var map = root._.graph, sn = map && has.call(map, '~' + pub + '/seal') ? map['~' + pub + '/seal'] : u;
      var st = sn && sn._ && sn._['>'] && has.call(sn._['>'], op) ? sn._['>'][op] : 0;
      return !st || st < SEA.opt.p256_attack;
    }

    // Owner-session-only < T healing: if logged-in owner misses a key on ~<pubNew>, migrate it and return the newly migrated data
    function heal(gun, t, pub, opt, cb){
      var usr = t.root._.user, sea = usr && usr._ && usr._.sea, p256 = sea && sea.p256;
      if(!p256 || !p256.length || !usr.is || usr.is.pub !== pub || Date.now() >= SEA.opt.p256_attack){ return once.call(gun, cb, opt) }
      if(1 === t.keys.length && SYS[t.keys[0]] && t.soul === '~' + pub){ return once.call(gun, cb, opt) }
      once.call(gun, function(v, k){
        if(u !== v){ return cb.call(gun, v, k) } // present (including null) -> never fall back!
        var idx = 0;
        (function next(){
          if(idx >= p256.length){ return cb.call(gun, u, k) }
          var leg = p256[idx++];
          if(!leg || !leg.pub || !due(t.root, pub, leg.pub)){ return next() }
          var hd, ht;
          function gotOld(ov, ok){
            if(hd){ return } hd = 1; if(ht){ clearTimeout(ht) }
            if(u === ov){ return next() }
            SEA.opt.move(t.root, leg, sea, {force: 1}).then(function(){
              once.call(gun, function(nv, nk){ cb.call(gun, u !== nv ? nv : ov, u !== nv ? nk : ok) }, opt);
            });
          }
          once.call(hop(t.root, t.soul, pub, leg.pub, t.keys), gotOld, opt);
          ht = setTimeout(function(){ gotOld(u) }, (opt && opt.wait) || 200);
        }());
      }, opt);
      return gun;
    }

    // R3: Parallel read lookup on ~<pub256> (INV6 + INV8; zero-alloc fast bail; adds no crypto of its own: signed data is still verified once by SEA.check when it arrives, reads of already-verified local graph do not re-verify)
    var once = Gun.chain.once, on = Gun.chain.on, put = Gun.chain.put;
    Gun.chain.once = function(cb, opt){
      if('function' !== typeof cb){ return once.call(this, cb, opt) }
      var gun = this, s = peek(gun);
      if(!s || 126 !== s.charCodeAt(0) || 64 === s.charCodeAt(1)){ return once.call(gun, cb, opt) }
      var d = s.slice(0, 48).indexOf('.');
      if(0 > d){ return once.call(gun, cb, opt) } // O(1) bail on no-dot/huge-tag '~' souls
      if(34 > d){
        // Non-P-256 account: INV8 strict for all external reads; only logged-in owner < T may heal misses via ek.p256
        var r0 = gun._.root, u0 = r0 && r0.user, sea0 = u0 && u0._ && u0._.sea;
        if(!sea0 || !sea0.p256 || !u0.is || Date.now() >= SEA.opt.p256_attack){ return once.call(gun, cb, opt) }
        var t0 = walk(gun), p0 = t0 && SEA.opt.pub(t0.soul);
        if(p0 && u0.is.pub === p0){ return heal(gun, t0, p0, opt, cb) }
        return once.call(gun, cb, opt);
      }
      var t = walk(gun), pub = t && SEA.opt.pub(t.soul);
      if(!pub || !SEA.opt.old(pub)){ return once.call(gun, cb, opt) } // INV8: O(1) bail for non-P-256
      if(1 === t.keys.length && SYS[t.keys[0]] && t.soul === '~' + pub){ return once.call(gun, cb, opt) }
      var done, a, av, ak, b, bv, bk, rd, rot;
      function end(){
        if(done){ return }
        if(b && u !== bv){ done = 1; return cb.call(gun, bv, bk) }
        if(rd && (!rot || b) && a){ done = 1; return cb.call(gun, av, ak) }
      }
      once.call(gun, function(v, k){ a = 1; av = v; ak = k; end() }, opt);
      find(t.root, pub, function(r){
        rd = 1; rot = r;
        if(r){
          var ht;
          function gotB(v, k){ if(b){ return } b = 1; bv = v; bk = k; if(ht){ clearTimeout(ht) } end() }
          once.call(hop(t.root, t.soul, pub, r, t.keys), gotB, opt);
          ht = setTimeout(function(){ gotB(u) }, (opt && opt.wait) || 200);
        } else {
          end();
        }
      }, (opt && opt.wait) || 150);
      return gun;
    };

    // Owner-session-only < T healing for live .on() subscriptions
    function healOn(gun, t, pub, tag, arg, eas, as){
      var usr = t.root._.user, sea = usr && usr._ && usr._.sea, p256 = sea && sea.p256;
      if(!p256 || !p256.length || !usr.is || usr.is.pub !== pub || Date.now() >= SEA.opt.p256_attack){ return on.call(gun, tag, arg, eas, as) }
      if(1 === t.keys.length && SYS[t.keys[0]] && t.soul === '~' + pub){ return on.call(gun, tag, arg, eas, as) }
      var got = false, ret = on.call(gun, function(v, k, m, e){
        if(u !== v){ got = true }
        tag.call(this, v, k, m, e);
      }, arg, eas, as);
      setTimeout(function(){
        if(got || Date.now() >= SEA.opt.p256_attack){ return }
        p256.forEach(function(leg){
          if(!leg || !leg.pub || !due(t.root, pub, leg.pub)){ return }
          var done, tm;
          function hit(ov){
            if(done){ return } done = 1; if(tm){ clearTimeout(tm) }
            if(u !== ov && !got){ SEA.opt.move(t.root, leg, sea, {force: 1}) }
          }
          once.call(hop(t.root, t.soul, pub, leg.pub, t.keys), hit);
          tm = setTimeout(function(){ hit(u) }, 200);
        });
      }, 60);
      return ret;
    }

    Gun.chain.on = function(tag, arg, eas, as){
      if('function' !== typeof tag){ return on.call(this, tag, arg, eas, as) }
      var gun = this, s = peek(gun);
      if(!s || 126 !== s.charCodeAt(0) || 64 === s.charCodeAt(1)){ return on.call(gun, tag, arg, eas, as) }
      var d = s.slice(0, 48).indexOf('.');
      if(0 > d){ return on.call(gun, tag, arg, eas, as) } // O(1) bail on no-dot/huge-tag '~' souls
      if(34 > d){
        var r0 = gun._.root, u0 = r0 && r0.user, sea0 = u0 && u0._ && u0._.sea;
        if(!sea0 || !sea0.p256 || !u0.is || Date.now() >= SEA.opt.p256_attack){ return on.call(gun, tag, arg, eas, as) }
        var t0 = walk(gun), p0 = t0 && SEA.opt.pub(t0.soul);
        if(p0 && u0.is.pub === p0){ return healOn(gun, t0, p0, tag, arg, eas, as) }
        return on.call(gun, tag, arg, eas, as);
      }
      var t = walk(gun), pub = t && SEA.opt.pub(t.soul);
      if(!pub || !SEA.opt.old(pub)){ return on.call(gun, tag, arg, eas, as) }
      if(1 === t.keys.length && SYS[t.keys[0]] && t.soul === '~' + pub){ return on.call(gun, tag, arg, eas, as) }
      var won = false;
      find(t.root, pub, function(rot){
        if(!rot){ return }
        on.call(hop(t.root, t.soul, pub, rot, t.keys), function(v, k, m, e){
          if(u !== v){ won = true; tag.call(this, v, k, m, e) }
        }, arg, eas, as);
      });
      return on.call(gun, function(v, k, m, e){ if(!won){ tag.call(this, v, k, m, e) } }, arg, eas, as);
    };

    // INV5: O(1) zero-allocation bail unless logged-in user holds ek.p256; redirects owned P-256 writes to ~<pubNew>
    Gun.chain.put = function(data, cb, as){
      var gun = this, root = gun && gun.back(-1), usr = root && root._ && root._.user;
      var sea = usr && usr._ && usr._.sea, p256 = sea && sea.p256;
      if(!p256 || !p256.length || !usr.is || !usr.is.pub){ return put.call(gun, data, cb, as) } // O(1) fast path
      var s = peek(gun);
      if(!s || 126 !== s.charCodeAt(0) || 64 === s.charCodeAt(1) || 34 > s.slice(0, 48).indexOf('.')){ return put.call(gun, data, cb, as) }
      var t = walk(gun), pub = t && SEA.opt.pub(t.soul);
      if(pub && SEA.opt.old(pub) && !(1 === t.keys.length && 'rot' === t.keys[0] && t.soul === '~' + pub)){
        if(p256.some(function(x){ return x && x.pub === pub })){ // O(k) for tiny k legacy keys (typically 1)
          return put.call(hop(t.root, t.soul, pub, usr.is.pub, t.keys), data, cb, as);
        }
      }
      return put.call(gun, data, cb, as);
    };

    // Null-prototype + async YSON signed write helper (never mutates user._.sea, never blocks >9ms)
    async function save(root, soul, key, val, pair){
      if('__proto__' === key || '__proto__' === soul){ return }
      var st = Gun.state();
      var sg = await SEA.sign({'#': soul, '.': key, ':': val, '>': st}, pair, null, {raw: 1});
      if(!sg || !sg.s){ return }
      var enc = await ys({':': val, '~': sg.s});
      if(!enc){ return }
      var msg = Object.create(null), nd = Object.create(null), gt = Object.create(null), meta = Object.create(null);
      gt[key] = st; meta['#'] = soul; meta['>'] = gt; nd._ = meta; nd[key] = enc; msg[soul] = nd;
      root.on('in', {'#': String.random(9), put: msg});
    }

    // R5: Lazy, low-priority, bottom-up, chunked idempotent background traversal (clean .seal; opt-in SEA.opt.p256_prune caps)
    SEA.opt.move = function(root, was, now, opt){
      if(!root || !was || !now || !was.pub || !now.pub){ return Promise.resolve() }
      opt = opt || {};
      var pr = SEA.opt.p256_prune || 0;
      var op = was.pub, np = now.pub, pre = '~' + op, dst = '~' + np, seal = dst + '/seal';
      var map = root._.graph || (root._.graph = Object.create(null));
      var max = opt.max || (pr && pr.max) || 0, deep = opt.deep || (pr && pr.deep) || 0, chunk = opt.chunk || 16, count = 0;
      var seen = Object.create(null);

      async function copy(src, to, d){
        var st = seen[src];
        if(1 === st || 2 === st){ return true } // 1 = active cycle back-edge, 2 = completed
        if(3 === st || (deep && d > deep) || (max && count >= max)){ seen[src] = 3; return false } // 3 = failed/capped (never link as cycle!)
        seen[src] = 1; count++;
        var top = (src === pre);
        if(top && was.priv){
          var pn = has.call(map, pre) ? map[pre] : u;
          var cur = pn && has.call(pn, 'rot') ? await opena(pn.rot) : u;
          if(!up(cur)){ await save(root, pre, 'rot', np, was) }
        }
        // Clean fast-exit on future logins if .seal[op] exists and every listed top-level field is already on ~<dst>
        if(top && !opt.force){
          var sn0 = has.call(map, seal) ? map[seal] : u, dn0 = has.call(map, dst) ? map[dst] : u;
          if(sn0 && has.call(sn0, op) && dn0){
            var fl = await yp(await opena(sn0[op]));
            if(Array.isArray(fl) && fl.every(function(k){ return has.call(dn0, k) && u !== dn0[k] })){ seen[src] = 2; return true }
          }
        }
        var a = has.call(map, src) ? map[src] : u;
        if(!a){
          await new Promise(function(ok){
            var done;
            once.call(root.get(src), function(){ if(!done){ done = 1; ok() } });
            setTimeout(function(){ if(!done){ done = 1; ok() } }, 120);
          });
          a = has.call(map, src) ? map[src] : u;
          if(!a){ seen[src] = 3; return false }
        }
        var b = has.call(map, to) ? map[to] : u, keys = Object.keys(a), have = Object.create(null);
        for(var j = 0; j < keys.length; j++){ have[keys[j]] = 1 } // O(N) once to keep seal merge O(1) per key
        if(top && false !== opt.seal){
          var list = keys.filter(function(k){ return !SYS[k] }).sort();
          var sn = has.call(map, seal) ? map[seal] : u;
          if(!sn || !has.call(sn, op)){
            var raw = await ys(list);
            if(raw){
              await save(root, dst, 'seal', {'#': seal}, now);
              await save(root, seal, op, raw, now);
            }
          } else {
            var prev = await yp(await opena(sn[op]));
            if(Array.isArray(prev)){
              for(var m = 0; m < prev.length; m++){ // O(M) via null-proto set (never O(N^2))
                var pk = prev[m];
                if('string' === typeof pk && !have[pk]){ have[pk] = 1; keys.push(pk) }
              }
            }
          }
        }
        // Bottom-up chunked copy: shallow children finish BEFORE parent link points to upgraded soul
        for(var i = 0; i < keys.length; i++){
          if(i && 0 === (i % chunk)){ await new Promise(function(ok){ setTimeout.turn(ok) }) }
          var k = keys[i];
          if('_' === k || (top && SYS[k]) || !has.call(a, k)){ continue }
          b = has.call(map, to) ? map[to] : u;
          if(b && has.call(b, k) && u !== b[k]){ continue } // never clobber existing value or null
          var v = await opena(a[k]);
          if(u === v){ continue }
          var lk = link(v);
          if(lk){
            if(lk === pre || 0 === lk.indexOf(pre + '/')){
              var nxt = dst + lk.slice(pre.length);
              var cs = seen[lk];
              if(1 === cs || 2 === cs){
                await save(root, to, k, {'#': nxt}, now); // active cycle back-edge or already completed
              } else if(3 !== cs){
                await new Promise(function(ok){ setTimeout.turn(ok) });
                var ok = await copy(lk, nxt, d + 1); // bottom-up: copy children FIRST
                if(ok){ await save(root, to, k, {'#': nxt}, now) } // only link parent after child finishes!
              }
            } else {
              await save(root, to, k, {'#': lk}, now);
            }
          } else {
            await save(root, to, k, v, now);
          }
        }
        seen[src] = 2;
        return true;
      }

      return new Promise(function(ok){
        setTimeout.turn(function(){ copy(pre, dst, 0).then(ok, ok) });
      });
    };

    // R4: S1_MIGRATE reusing user.create(alias, pass, cb, {already: 1, p256: carry, check: false})
    SEA.opt.auto = async function(gun, root, alias, pass, was, data, opt, cb){
      // S1c_CONCURRENT_RACE: if ~<oldPub>.rot already points to a valid upgraded account decryptable with pass, adopt it
      try{
        var map = root._.graph, src = '~' + was.pub, old = map && has.call(map, src) ? map[src] : u;
        var rot = old && has.call(old, 'rot') ? await opena(old.rot) : u;
        if(up(rot) && rot !== was.pub){
          var dst = '~' + rot, got = has.call(map, dst) ? map[dst] : u;
          if(!got || !got.auth || !got.epub){
            await new Promise(function(ok){
              var done, ev;
              on.call(root.get(dst), function(v, k, m, e){
                ev = e;
                var cur = has.call(map, dst) ? map[dst] : u;
                if(!done && cur && cur.auth && cur.epub){ done = 1; ev && ev.off && ev.off(); ok() }
              });
              setTimeout(function(){ if(!done){ done = 1; ev && ev.off && ev.off(); ok() } }, 350);
            });
            got = has.call(map, dst) ? map[dst] : u;
          }
          if(got && got.auth && await opena(got.pub) === rot && got.epub){
            var ra = await yp(await opena(got.auth));
            if(ra && ra.ek && ra.s){
              var rp = await SEA.work(pass, ra.s), ek = await SEA.decrypt(ra.ek, rp);
              if(ek && ek.priv && ek.epriv){
                var own = {pub: rot, epub: await opena(got.epub), priv: ek.priv, epriv: ek.epriv};
                if(got.kpub){ own.kpub = await opena(got.kpub) }
                if(ek.kpriv){ own.kpriv = ek.kpriv }
                if(ek.p256 && ek.p256.length){ own.p256 = ek.p256 }
                var usr = root._.user, upt = usr._ && usr._.opt, at = usr._ = root.get(dst)._;
                at.opt = upt; at.sea = own; at.old = was.pub;
                usr.is = {pub: own.pub, epub: own.epub, alias: alias};
                if(own.kpub){ usr.is.kpub = own.kpub }
                SEA.opt.move(root, was, own);
                if(SEA.window && ((gun.back('user')._).opt || opt).remember){
                  try{ var sS = SEA.window.sessionStorage; sS.recall = true; sS.pair = JSON.stringify(own) }catch(e){}
                }
                cb(at);
                try{
                  if(root._.tag.auth){ (root._).on('auth', at) }
                  else { setTimeout(function(){ (root._).on('auth', at) }, 1) }
                }catch(e){ Gun.log("Your 'auth' callback crashed with:", e) }
                return;
              }
            }
          }
        }
      }catch(e){}
      var carry = (was.p256 && was.p256.length ? was.p256.slice() : []).concat([was]);
      gun.create(alias, pass, async function(ack){
        if(!ack || ack.err){ return cb(ack || {err: 'Migration create failed.'}) }
        var usr = root._.user, now = usr && usr._ && usr._.sea;
        if(!now || !now.pub){ return cb({err: 'Migration key missing.'}) }
        var upt = usr._ && usr._.opt, at = usr._ = root.get('~' + now.pub)._;
        at.opt = upt;
        at.sea = now;
        at.old = was.pub;
        usr.is = {pub: now.pub, epub: now.epub, alias: alias};
        if(get(now, 'kpub')){ usr.is.kpub = get(now, 'kpub') }
        await save(root, '~' + was.pub, 'rot', now.pub, was);
        SEA.opt.move(root, was, now);
        if(SEA.window && ((gun.back('user')._).opt || opt).remember){
          try{
            var sS = SEA.window.sessionStorage;
            sS.recall = true;
            sS.pair = JSON.stringify(now);
          }catch(e){}
        }
        cb(at);
        try{
          if(root._.tag.auth){ (root._).on('auth', at) }
          else { setTimeout(function(){ (root._).on('auth', at) }, 1) }
        }catch(e){ Gun.log("Your 'auth' callback crashed with:", e) }
      }, {already: 1, p256: carry, check: false});
    };
  })(USE, './rot');

  ;USE(function(module){
    // Post-Quantum Hybrid Encryption (Phase 1) for SEA:
    // ML-KEM-768 + ECDH P-256 -> SHA-256 KDF -> AES-256-GCM with AAD-bound version & metadata.
    var SEA = USE('./sea'), shim = USE('./shim');
    if(!SEA || SEA.pq){ module.exports = SEA && SEA.pq; return }

    var nodeCrypto = null;
    if('undefined' === typeof window){
      try{ nodeCrypto = USE('crypto', 1); }catch(e){}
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
  })(USE, './pq');
}());
