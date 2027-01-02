;(function(){

    const SEA = require('./root')
    const api = {Buffer: require('./buffer')}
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
      const { TextEncoder, TextDecoder } = require((u+'' == typeof MODULE?'.':'')+'./lib/text-encoding', 1);
      api.TextDecoder = TextDecoder;
      api.TextEncoder = TextEncoder;
    }
    if(!api.crypto){try{
      var crypto = require('crypto', 1);
      Object.assign(api, {crypto, random: (len) => api.Buffer.from(crypto.randomBytes(len))});
      var webcrypto = (crypto||o).webcrypto || ('undefined' != typeof globalThis && globalThis.crypto) || o;
      if(webcrypto.subtle){
        api.ossl = api.subtle = webcrypto.subtle;
      } else {
        const { Crypto: WebCrypto } = require('@peculiar/webcrypto', 1);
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
  
}());