var root;
(function(){
  var env;
  if(typeof global !== 'undefined'){ env = global }
  if(typeof window !== 'undefined'){ env = window }
  root = env.window? env.window : global;
  if(!root.Gun){
    try{ require('../../lib/fsrm')('radatatest') }catch(e){}
    root.Gun = require('../../gun');
    root.Gun.TESTING = true;
    require('../../lib/store');
    require('../../lib/rfs');
  }
  try{ var expect = global.expect = require("../expect") }catch(e){}
  if(!root.Gun.SEA){ require('../../sea.js') }
}(this));

;(function(){
var Gun = root.Gun, SEA = Gun.SEA;
if(!SEA){ return }

// fixed P-256 vector made by npm gun@0.2020.1241, must keep verifying forever.
var V = {
  "a": {
    "pub": "jHieLuZ3x3jdU3GWL_xw36gEjhQ6UgJUxwrVkAgN4QU.mnZ6i8ynq8pTU2-SyrMZX8YKmoOnuwpemZ4tLPzbhPU",
    "priv": "yUO4NXmAEmq-_6N1mXAwWtIPevFhGjmIyM9UXP_X3Y8",
    "epub": "kn0PRCSWzbSeL3vvt86W1V2Bc1bhpFOcOcpoT728PBA._nyZfyLiUJKxyPlsDMR2E5ylZjeoAhmA0SoJqLLmbvM",
    "epriv": "k-CuSnsGVb9hNBe4mz0RInO8ctP2toUNn0qHqc_xL3Y"
  },
  "b": {
    "pub": "rOABqk4s451aM2DOmVAvDYyvc-XkHu_IFgLaaF8vwXA.YxKofYJj2w_NjfZNUpqxyhTJlsIGRIZ0oc4SrEwmjm0",
    "epub": "riJBhL2rmmdyPcdIJpnzG82YIQf-7XlYXE0FYt66xVk.fAB-_OXjsuRrtEo6Jy7E8YIAlKE-BbCFOj9fRuJLUW4"
  },
  "sig": "SEA{\"m\":{\"hello\":\"world\",\"n\":1},\"s\":\"bmqfPPfzLaXlTW36CAaM+oE9vT5J8zV30MKlFE5BSIguIjfR1d1nLt83DB3zA2vGqNoz5vtVQPR326EouhE4gg==\"}",
  "cert": "SEA{\"m\":{\"c\":\"rOABqk4s451aM2DOmVAvDYyvc-XkHu_IFgLaaF8vwXA.YxKofYJj2w_NjfZNUpqxyhTJlsIGRIZ0oc4SrEwmjm0\",\"w\":{\"*\":\"inbox\",\"+\":\"*\"}},\"s\":\"4BdKTkfUAYs6WZE1Gg+H+zIuTg96mNYN1mzkF+l009D98Pr0G2dbHJLVIkwPXJvVYO67u8wm5iI76kfrj4xaHg==\"}",
  "sec": "L5Cs-XmiXrhGPXUEU6G94w4-GrE23ULISa4wC1g27sw",
  "enc": "SEA{\"ct\":\"1oLTAZn8pQCHOi2NGU3ZCOsaIljxHygIzLE=\",\"iv\":\"CWFQsmmUNSVNmI1AvnG/\",\"s\":\"8NDL8dDk4rPt\"}"
};

describe('SEA P-384', function(){
  this.timeout(1000 * 9);
  var a, b, old;

  it('new pair is P-384 & self-described', async function(){
    a = await SEA.pair(); b = await SEA.pair();
    var p = a.pub.split('.'), e = a.epub.split('.');
    expect(p.length).to.be(3); expect(p[0]).to.be('P-384');
    expect(e.length).to.be(3); expect(e[0]).to.be('P-384');
    expect(p[1].length).to.be(64); expect(p[2].length).to.be(64);
    expect(a.priv.length).to.be(64);
    expect(SEA.opt.pub('~'+a.pub)).to.be(a.pub);
    expect(SEA.opt.pub('~'+a.pub+'/x')).to.be(a.pub);
  });

  it('P-256 is opt-in & legacy untagged', async function(){
    old = await SEA.pair(null, {curve: 'P-256'});
    expect(old.pub.split('.').length).to.be(2);
    expect(old.pub.length).to.be(87);
    expect(old.epub.split('.').length).to.be(2);
    expect(SEA.opt.pub('~'+old.pub)).to.be(old.pub);
  });

  it('P-521 (any P-<n> curve, nothing listed) round-trip', async function(){
    var c = await SEA.pair(null, {curve: 'P-521'});
    expect(c.pub.split('.')[0]).to.be('P-521');
    var s = await SEA.sign('hi', c);
    expect(JSON.parse(s.slice(3)).s.slice(0,6)).to.be('ES512.');
    expect(await SEA.verify(s, c.pub)).to.be('hi');
    var d = await SEA.pair(null, {curve: 'P-521'});
    expect(await SEA.secret(d.epub, c)).to.be(await SEA.secret(c.epub, d));
  });

  it('sign & verify P-384', async function(){
    var s = await SEA.sign({hello: 'world'}, a);
    var j = JSON.parse(s.slice(3));
    expect(j.s.slice(0,6)).to.be('ES384.');
    expect((await SEA.verify(s, a.pub)).hello).to.be('world');
    expect(await SEA.verify(s, b.pub)).to.be(undefined);
    expect(await SEA.verify(s, old.pub)).to.be(undefined);
    j.m.hello = 'evil';
    expect(await SEA.verify('SEA'+JSON.stringify(j), a.pub)).to.be(undefined);
  });

  it('sign & verify legacy P-256', async function(){
    var s = await SEA.sign({hello: 'world'}, old);
    var j = JSON.parse(s.slice(3));
    expect(j.s.indexOf('.')).to.be(-1);
    expect((await SEA.verify(s, old.pub)).hello).to.be('world');
    expect(await SEA.verify(s, a.pub)).to.be(undefined);
  });

  it('verify fixed P-256 vector from old gun', async function(){
    var r = await SEA.verify(V.sig, V.a.pub);
    expect(r.hello).to.be('world'); expect(r.n).to.be(1);
    expect(await SEA.verify(V.sig, V.b.pub)).to.be(undefined);
    var c = await SEA.verify(V.cert, V.a.pub);
    expect(c.c).to.be(V.b.pub);
    expect(await SEA.secret(V.b.epub, V.a)).to.be(V.sec);
    expect(await SEA.decrypt(V.enc, V.sec)).to.be('secret msg');
  });

  it('secret, encrypt & decrypt both', async function(){
    var s1 = await SEA.secret(b.epub, a), s2 = await SEA.secret(a.epub, b);
    expect(s1).to.be(s2); expect(s1.length).to.be(43);
    var enc = await SEA.encrypt('hi p384', s1);
    expect(await SEA.decrypt(enc, s2)).to.be('hi p384');
    expect(await SEA.decrypt(await SEA.encrypt('pair', a), a)).to.be('pair');
    var old2 = await SEA.pair(null, {curve: 'P-256'});
    var o1 = await SEA.secret(old2.epub, old), o2 = await SEA.secret(old.epub, old2);
    expect(o1).to.be(o2);
    expect(await SEA.decrypt(await SEA.encrypt('hi p256', o1), o2)).to.be('hi p256');
  });

  it('mixed curve secret fails with SEA.err', async function(){
    SEA.err = null;
    expect(await SEA.secret(old.epub, a)).to.be(undefined);
    expect(String(SEA.err)).to.contain('Mixed curve');
  });

  it('certify both', async function(){
    var c = await SEA.certify(b.pub, {'*': 'inbox'}, a);
    expect((await SEA.verify(c, a.pub)).c).to.be(b.pub);
    expect(await SEA.verify(c, b.pub)).to.be(undefined);
    var old2 = await SEA.pair(null, {curve: 'P-256'});
    var c2 = await SEA.certify(a.pub, {'*': 'inbox'}, old2);
    expect((await SEA.verify(c2, old2.pub)).c).to.be(a.pub);
  });

  it('work unaffected', async function(){
    expect(await SEA.work('pass', a)).to.be(await SEA.work('pass', a.epub));
  });

  it('unknown tags rejected cleanly', async function(){
    var s = JSON.parse((await SEA.sign('x', a)).slice(3));
    var bad = 'P-999.' + a.pub.split('.').slice(1).join('.');
    expect(await SEA.verify(s, bad)).to.be(undefined);
    s.s = 'ES999.' + s.s.split('.')[1];
    expect(await SEA.verify(s, a.pub)).to.be(undefined);
    s.s = s.s.split('.')[1]; // untagged sig on tagged key
    expect(await SEA.verify(s, a.pub)).to.be(undefined);
    expect(await SEA.pair(null, {curve: 'P-999'})).to.be(undefined);
    expect(await SEA.secret(bad, a)).to.be(undefined);
    expect(SEA.opt.pub('~P-999.x.y')).to.be('P-999.x.y'); // parsed as a soul pub, runtime rejects it so writes fail.
    expect(SEA.opt.pub('~Bogus.abc')).to.be('Bogus.abc');
  });

  it('bogus tags fail cleanly with SEA.err, never crash', async function(){
    var s = JSON.parse((await SEA.sign('x', a)).slice(3)), ok = a.pub.split('.').slice(1).join('.');
    for(var bad of ['P-999.'+ok, 'P-1.'+ok, 'P-256.'+ok, 'Bogus.AAAA', 'Bogus-9.AAAA', 'Ed25519.AAAA', 'Ed25519.', 'P-384.x', '..', 'ML-DSA-65.AAAA']){
      SEA.err = null; s.s = (/^P-/.test(bad)? 'ES384' : bad.split('.')[0]) + '.AAAA';
      expect(await SEA.verify(s, bad)).to.be(undefined);
      expect(await SEA.secret(bad, a)).to.be(undefined);
    }
    SEA.err = null;
    expect(await SEA.verify(s, 'Bogus.AAAA')).to.be(undefined);
    expect(SEA.err).to.be.ok();
  });

  var crypto = (root.crypto && root.crypto.subtle)? root.crypto : require('crypto').webcrypto, sup = {};
  var skip = function(t){ if(!root.document){ t.skip() } else { console.log('unsupported by this runtime, not run') } }; // old browser mocha reporter breaks on pending
  before(async function(){ // which raw-key WebCrypto names this runtime has, so unsupported ones skip synchronously.
    for(var n of ['Ed25519', 'Ed448', 'ML-DSA-44', 'ML-DSA-65', 'ML-DSA-87']){
      try{ await crypto.subtle.generateKey({name: n}, true, ['sign', 'verify']); sup[n] = 1 }catch(e){}
    }
    console.log('runtime WebCrypto raw-key names:', Object.keys(sup).join(' ') || 'none');
  });


  // Real, valid signatures used as downgrade / algorithm-confusion attacks. None of these may verify.
  var retag = function(s, alg){
    var j = JSON.parse(s.slice(3)), body = (-1 === j.s.indexOf('.'))? j.s : j.s.split('.').slice(1).join('.');
    j.s = alg? alg+'.'+body : body;
    return 'SEA'+JSON.stringify(j);
  }

  it('weaker or other-alg real signatures cannot verify as a P-384 key (or the reverse)', function(){
    return (async function(){
      var c521 = await SEA.pair(null, {curve: 'P-521'});
      var msg = {hello: 'world', n: 2};
      var sV = await SEA.sign(msg, a), sA = await SEA.sign(msg, old), sB = await SEA.sign(msg, b), sC = await SEA.sign(msg, c521);
      expect((await SEA.verify(sV, a.pub)).hello).to.be('world'); // control
      expect(await SEA.verify(sA, a.pub)).to.be(undefined); // A's valid untagged P-256 vs V
      expect(await SEA.verify(sB, a.pub)).to.be(undefined); // other P-384 key's valid ES384 vs V
      expect(await SEA.verify(sC, a.pub)).to.be(undefined); // valid P-521 vs V
      expect(await SEA.verify(sV, old.pub)).to.be(undefined); // V's P-384 vs A's legacy P-256
      expect(await SEA.verify(sV, c521.pub)).to.be(undefined); // V's P-384 vs a P-521 pub
      expect(await SEA.verify(retag(sA, 'ES384'), a.pub)).to.be(undefined); // P-256 bytes wearing an ES384 tag
      expect(await SEA.verify(retag(sC, 'ES384'), a.pub)).to.be(undefined);
      if(sup.Ed25519){
        var e = await SEA.pair(null, {curve: 'Ed25519'});
        var sE = await SEA.sign(msg, e);
        expect(await SEA.verify(sE, a.pub)).to.be(undefined);
        expect(await SEA.verify(sV, e.pub)).to.be(undefined);
        expect(await SEA.verify(retag(sE, 'ES384'), a.pub)).to.be(undefined);
      }
    }());
  });

  it('hash downgrade: rewritten or weaker-hash sigs fail, hash comes from the key', function(){
    return (async function(){
      var msg = 'downgrade';
      var sV = await SEA.sign(msg, a);
      expect(await SEA.verify(sV, a.pub)).to.be(msg);
      expect(await SEA.verify(retag(sV, 'ES256'), a.pub)).to.be(undefined);
      expect(await SEA.verify(retag(sV, 'ES512'), a.pub)).to.be(undefined);
      expect(await SEA.verify(retag(sV, ''), a.pub)).to.be(undefined);
      // A real SHA-256 (and SHA-512) ECDSA signature made with V's P-384 key, tagged ES384 so the prefix matches.
      // Verify must use SHA-384 from the key, not a hash inferred from anywhere else, and reject.
      var sub = crypto.subtle, jwk = SEA.opt.jwk(a.pub, a.priv);
      var key = await sub.importKey('jwk', jwk, {name: 'ECDSA', namedCurve: 'P-384'}, false, ['sign']);
      var bytes = new TextEncoder().encode(msg);
      var weak = function(hash, tag){
        return sub.sign({name: 'ECDSA', hash: {name: hash}}, key, bytes).then(function(sig){
          return 'SEA'+JSON.stringify({m: msg, s: tag+'.'+SEA.Buffer.from(sig).toString('base64')});
        });
      };
      expect(await SEA.verify(await weak('SHA-256', 'ES384'), a.pub)).to.be(undefined); // tag matches key, hash does not
      expect(await SEA.verify(await weak('SHA-256', 'ES256'), a.pub)).to.be(undefined); // honest weaker tag, still rejected
      expect(await SEA.verify(await weak('SHA-512', 'ES384'), a.pub)).to.be(undefined);
      expect(await SEA.verify(await weak('SHA-384', 'ES384'), a.pub)).to.be(msg); // same key, correct hash, still valid
    }());
  });

  it('cross-family confusion: Ed25519 tag on P-384 material and vice versa, Ed25519 key with an ML-DSA tag', function(){
    if(!sup.Ed25519){ return skip(this) }
    return (async function(){
      var e = await SEA.pair(null, {curve: 'Ed25519'});
      var sV = await SEA.sign('fam', a), sE = await SEA.sign('fam', e);
      var xy = a.pub.split('.').slice(1).join('.'), x = a.pub.split('.')[1], eRaw = e.pub.split('.')[1];
      expect(await SEA.verify(retag(sV, 'Ed25519'), 'Ed25519.'+x)).to.be(undefined);
      expect(await SEA.verify(sE, 'Ed25519.'+x)).to.be(undefined);
      expect(await SEA.verify(retag(sE, 'ES384'), 'P-384.'+eRaw+'.'+eRaw)).to.be(undefined);
      expect(await SEA.verify(sV, 'P-384.'+eRaw+'.'+eRaw)).to.be(undefined);
      expect(await SEA.verify(retag(sE, 'ML-DSA-44'), 'ML-DSA-44.'+eRaw)).to.be(undefined);
      expect(await SEA.verify(sE, 'ML-DSA-44.'+eRaw)).to.be(undefined);
    }());
  });

  it('soul/key swap: K1 data under ~K2, or the same x.y with a swapped tag, is rejected', function(){
    return (async function(){
      var s1 = await SEA.sign('swap', a), xy = a.pub.split('.').slice(1).join('.');
      expect(await SEA.verify(s1, b.pub)).to.be(undefined); // valid P-384 from K1 vs K2
      expect(await SEA.verify(s1, 'P-521.'+xy)).to.be(undefined); // same coords, P-521 tag
      expect(await SEA.verify(retag(s1, 'ES512'), 'P-521.'+xy)).to.be(undefined); // tag rewritten to match the swapped soul
      expect(await SEA.verify(s1, xy)).to.be(undefined); // tag stripped from the pub (legacy x.y)
      expect(await SEA.verify(retag(s1, ''), xy)).to.be(undefined);
    }());
  });

  it('Ed25519 generic: pair, sign, verify, secret (where runtime supports)', function(){
    if(!sup.Ed25519){ return skip(this) }
    return (async function(){
    var e = await SEA.pair(null, {curve: 'Ed25519'}), f = await SEA.pair(null, {curve: 'Ed25519'});
    expect(e.pub.split('.')[0]).to.be('Ed25519'); expect(e.pub.split('.').length).to.be(2);
    expect(e.epub.split('.')[0]).to.be('X25519');
    expect(SEA.opt.pub('~'+e.pub)).to.be(e.pub);
    var s = await SEA.sign({hi: 1}, e);
    expect(JSON.parse(s.slice(3)).s.slice(0,8)).to.be('Ed25519.');
    expect((await SEA.verify(s, e.pub)).hi).to.be(1);
    expect(await SEA.verify(s, f.pub)).to.be(undefined);
    expect(await SEA.verify(s, a.pub)).to.be(undefined);
    expect(await SEA.verify(s, old.pub)).to.be(undefined);
    var j = JSON.parse(s.slice(3)); j.m.hi = 2;
    expect(await SEA.verify('SEA'+JSON.stringify(j), e.pub)).to.be(undefined);
    expect(await SEA.secret(f.epub, e)).to.be(await SEA.secret(e.epub, f));
    SEA.err = null;
    expect(await SEA.secret(a.epub, e)).to.be(undefined);
    expect(String(SEA.err)).to.contain('Mixed curve');
    }());
  });

  it('verify any raw-key WebCrypto name the runtime has (ML-DSA, Ed448) from a self-described packet', function(){
    var names = ['Ed448', 'ML-DSA-44', 'ML-DSA-65', 'ML-DSA-87'].filter(function(n){ return sup[n] });
    if(!names.length){ return skip(this) }
    return (async function(){
    for(var n of names){
      var k = await crypto.subtle.generateKey({name: n}, true, ['sign', 'verify']);
      var raw; try{ raw = await crypto.subtle.exportKey('raw', k.publicKey) }catch(e){ raw = await crypto.subtle.exportKey('raw-public', k.publicKey) }
      var b64u = function(b){ return SEA.Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') };
      var m = {n: n}, sig = await crypto.subtle.sign({name: n}, k.privateKey, new TextEncoder().encode(JSON.stringify(m)));
      var pub = n+'.'+b64u(raw), pkt = 'SEA'+JSON.stringify({m: m, s: n+'.'+SEA.Buffer.from(sig).toString('base64')});
      expect((await SEA.verify(pkt, pub)).n).to.be(n);
      expect(await SEA.verify(pkt, (await SEA.pair()).pub)).to.be(undefined);
    }
    }());
  });

  describe('user', function(){
    var gun, user, pub, alias = 'p384' + Math.random().toString(36).slice(2);
    it('create, auth & put under P-384 ~pub', function(done){
      gun = Gun({file: 'radatatest'});
      user = gun.user();
      user.create(alias, 'pass1234', function(ack){
        expect(ack.err).to.not.be.ok();
        expect(ack.pub.split('.')[0]).to.be('P-384');
        user.auth(alias, 'pass1234', function(at){
          expect(at.err).to.not.be.ok();
          pub = user.is.pub;
          expect(pub.split('.')[0]).to.be('P-384');
          user.get('hello').put('world', function(ack){
            expect(ack.err).to.not.be.ok();
            gun.get('~'+pub).get('hello').once(function(d){
              expect(d).to.be('world');
              done();
            });
          });
        });
      });
    });
    var own, inject = async function(pair, val, st){ // as if from a peer
      var soul = '~'+pub, sig = await SEA.sign({'#': soul, '.': 'hello', ':': val, '>': st}, pair, null, {raw: 1});
      var put = {}; put[soul] = {_: {'#': soul, '>': {hello: st}}, hello: JSON.stringify({':': val, '~': sig.s})};
      gun.on('in', {put: put, '#': String.random(9)});
    }
    it('forged write rejected', function(done){
      own = user._.sea; user.leave();
      SEA.pair().then(async function(evil){
        await inject(evil, 'evil', Gun.state()+9);
        setTimeout(function(){
          gun.get('~'+pub).get('hello').once(function(d){
            expect(d).to.be('world');
            done();
          });
        }, 300);
      });
    });
    it('real owner signed write accepted (control)', function(done){
      inject(own, 'mine', Gun.state()+9).then(function(){
        setTimeout(function(){
          gun.get('~'+pub).get('hello').once(function(d){
            expect(d).to.be('mine');
            done();
          });
        }, 300);
      });
    });
    it('forged unsigned write rejected', function(done){
      gun.get('~'+pub).get('hello').put('hacked', function(ack){
        expect(ack.err).to.be.ok();
        done();
      });
    });
    ;['P-521', 'Ed25519'].forEach(function(crv){
      it('relay put check accepts '+crv+' souls with no table, forged rejected', function(){
        if('Ed25519' === crv && !sup.Ed25519){ return skip(this) }
        return (async function(){
        var g = Gun(), p = await SEA.pair(null, {curve: crv}), q = await SEA.pair(null, {curve: crv}), soul = '~'+p.pub;
        var send = async function(pair, v, st){
          var sig = await SEA.sign({'#': soul, '.': 'k', ':': v, '>': st}, pair, null, {raw: 1}), put = {};
          put[soul] = {_: {'#': soul, '>': {k: st}}, k: JSON.stringify({':': v, '~': sig.s})};
          g.on('in', {put: put, '#': String.random(9)});
        };
        await send(q, 'forged', Gun.state()+9);
        await new Promise(function(r){ setTimeout(r, 300) });
        expect(await new Promise(function(r){ g.get(soul).get('k').once(r, {wait: 50}) })).to.be(undefined);
        await send(p, 'real', Gun.state()+10);
        await new Promise(function(r){ setTimeout(r, 300) });
        expect(await new Promise(function(r){ g.get(soul).get('k').once(r) })).to.be('real');
        }());
      });
    });
    it('user create, auth & put under an Ed25519 ~pub', function(){
      if(!sup.Ed25519){ return skip(this) }
      return (async function(){
      var g = Gun({file: 'radatatest'}), u3 = g.user(), p = await SEA.pair(null, {curve: 'Ed25519'});
      var w = function(f){ return new Promise(function(r){ f(r) }) };
      expect((await w(function(r){ u3.create(p, r) })).err).to.not.be.ok();
      expect((await w(function(r){ u3.auth(p, r) })).err).to.not.be.ok();
      expect((await w(function(r){ u3.get('x').put('y', r) })).err).to.not.be.ok();
      expect(await w(function(r){ g.get('~'+p.pub).get('x').once(r) })).to.be('y');
      }());
    });

    it('relay put check rejects weaker/other-alg, downgraded, and soul-swapped puts; owner control accepted', function(){
      return (async function(){
        var wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms) }) };
        var read = function(g, soul, key){ return new Promise(function(r){ g.get(soul).get(key).once(r, {wait: 50}) }) };
        var peer = async function(g, soul, key, val, st, sigS, extra){
          var rec = {':': val, '~': sigS}; if(extra){ Object.keys(extra).forEach(function(k){ rec[k] = extra[k] }) }
          var put = {}, node = {_: {'#': soul, '>': {}}}; node._['>'][key] = st; node[key] = JSON.stringify(rec); put[soul] = node;
          g.on('in', {put: put, '#': String.random(9)});
          await wait(300);
        };
        var signPut = async function(pair, soul, key, val, st){
          return (await SEA.sign({'#': soul, '.': key, ':': val, '>': st}, pair, null, {raw: 1})).s;
        };
        var run = async function(owner, attacker){
          var g = Gun(), soul = '~'+owner.pub, key = 'k', st = Gun.state()+1, s;
          s = await signPut(owner, soul, key, 'own0', st);
          await peer(g, soul, key, 'own0', st, s);
          expect(await read(g, soul, key)).to.be('own0');
          var attacks = [];
          // 1. attacker's valid sigs (legacy P-256, other P-384, P-521, Ed25519) under the owner's soul
          st = Gun.state()+2; attacks.push({val:'p256', st:st, s: await signPut(attacker, soul, key, 'p256', st)});
          st = Gun.state()+3; attacks.push({val:'other384', st:st, s: await signPut(b, soul, key, 'other384', st)});
          var c521 = await SEA.pair(null, {curve: 'P-521'});
          st = Gun.state()+4; attacks.push({val:'p521', st:st, s: await signPut(c521, soul, key, 'p521', st)});
          if(sup.Ed25519){
            var e = await SEA.pair(null, {curve: 'Ed25519'});
            st = Gun.state()+5; attacks.push({val:'ed', st:st, s: await signPut(e, soul, key, 'ed', st)});
          }
          // 2. owner's real sig with the hash/tag rewritten
          if(owner.pub.split('.')[0].indexOf('P-')===0 || owner.pub.split('.').length>2){ // only tagged (non-legacy) sigs have a prefix to rewrite
            st = Gun.state()+6;
            var honest = await SEA.sign({'#': soul, '.': key, ':': 'down', '>': st}, owner, null, {raw: 1});
            ['ES256','ES512',''].forEach(function(alg){ attacks.push({val:'down', st:st, s: JSON.parse(retag('SEA'+JSON.stringify(honest), alg).slice(3)).s}) });
            // also a real weaker-hash sig on the same P-384 key, wearing the key's own tag
          }
          // 4. same x.y with a swapped tag as the soul; signed over that swapped soul so pack/verify is the only check
          if(3 === owner.pub.split('.').length){
            st = Gun.state()+7; var swapped = '~P-521.'+owner.pub.split('.').slice(1).join('.');
            await peer(g, swapped, key, 'swap', st, await signPut(owner, swapped, key, 'swap', st));
            expect(await read(g, swapped, key)).to.be(undefined);
            st = Gun.state()+8; var stripped = '~'+owner.pub.split('.').slice(1).join('.');
            await peer(g, stripped, key, 'strip', st, await signPut(owner, stripped, key, 'strip', st));
            expect(await read(g, stripped, key)).to.be(undefined);
          }
          for(var i = 0; i < attacks.length; i++){
            await peer(g, soul, key, attacks[i].val, attacks[i].st, attacks[i].s);
            expect(await read(g, soul, key)).to.be('own0');
          }
          st = Gun.state()+80; s = await signPut(owner, soul, key, 'own1', st);
          await peer(g, soul, key, 'own1', st, s);
          expect(await read(g, soul, key)).to.be('own1');
        };
        await run(await SEA.pair(), old); // P-384 soul, attacks include legacy P-256
        await run(old, await SEA.pair()); // legacy P-256 soul, attacks include P-384
      }());
    });

    it('a cert signed by a weaker or other-alg key does not grant writes', function(){
      return (async function(){
        var wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms) }) };
        var read = function(g, soul, key){ return new Promise(function(r){ g.get(soul).get(key).once(r, {wait: 50}) }) };
        var g = Gun(), V = await SEA.pair(), A = old, soul = '~'+V.pub, key = 'inbox';
        var putCert = async function(val, st, signer, certAuth, putter){
          var sig = await SEA.sign({'#': soul, '.': key, ':': val, '>': st}, signer, null, {raw: 1});
          var cert = await SEA.certify(putter.pub, {'*': key}, certAuth, null, {raw: 1});
          var put = {}; put[soul] = {_: {'#': soul, '>': {}}}; put[soul]._['>'][key] = st;
          put[soul][key] = JSON.stringify({':': val, '~': sig.s, '+': cert, '*': putter.pub});
          g.on('in', {put: put, '#': String.random(9)});
          await wait(300);
        };
        // seed the soul with an owner write so we can see it stay put
        var st0 = Gun.state()+1, sig0 = await SEA.sign({'#': soul, '.': key, ':': 'seed', '>': st0}, V, null, {raw: 1});
        var put = {}; put[soul] = {_: {'#': soul, '>': {inbox: st0}}, inbox: JSON.stringify({':': 'seed', '~': sig0.s})};
        g.on('in', {put: put, '#': String.random(9)});
        await wait(300);
        expect(await read(g, soul, key)).to.be('seed');
        await putCert('from-p256', Gun.state()+2, A, A, A); // cert signed by legacy P-256 attacker
        expect(await read(g, soul, key)).to.be('seed');
        var C = await SEA.pair(null, {curve: 'P-521'});
        await putCert('from-p521', Gun.state()+3, C, C, C);
        expect(await read(g, soul, key)).to.be('seed');
        if(sup.Ed25519){
          var E = await SEA.pair(null, {curve: 'Ed25519'});
          await putCert('from-ed', Gun.state()+4, E, E, E);
          expect(await read(g, soul, key)).to.be('seed');
        }
        // control: owner-issued cert, attacker-signed data, write allowed
        await putCert('granted', Gun.state()+5, A, V, A);
        expect(await read(g, soul, key)).to.be('granted');
      }());
    });

    describe('junk-field fix', function(){
      this.timeout(1000 * 30);
      var wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms || 300) }) };
      // A "relay" in memory: every out of A or B is handed to the other one.
      var link = function(a, b){
        var fwd = function(from, to){ from.on('out', function(msg){ if(msg.put){ var c = JSON.parse(JSON.stringify(msg)); outs.push(c); to.on('in', c) } this.to.next(msg) }) };
        fwd(a, b); fwd(b, a);
      };
      var outs = [];
      var relayed = function(soul, key){ return outs.map(function(m){ return m.put[soul] && m.put[soul][key] }).filter(function(v){ return undefined !== v }) }; // every SEA value handed between A & B
      var stored = function(g, soul, key){ return g._.graph[soul] && g._.graph[soul][key] };
      var peer = function(g, soul, key, v, st){
        var put = {}; put[soul] = {_: {'#': soul, '>': {}}}; put[soul][key] = v; put[soul]._['>'][key] = st;
        g.on('in', {put: put, '#': String.random(9), _: function(){ this.via = {url: 'peer'} }});
      };
      var sigOf = async function(pair, soul, key, val, st){ return (await SEA.sign({'#': soul, '.': key, ':': val, '>': st}, pair, null, {raw: 1})).s };
      ;[['P-384', null], ['legacy P-256', {curve: 'P-256'}], ['Ed25519', {curve: 'Ed25519'}]].forEach(function(cs){
        it('prepended 5MB & appended junk on a '+cs[0]+' soul is not stored or relayed, plain resend works', function(){
          if(cs[0] === 'Ed25519' && !sup.Ed25519){ return skip(this) }
          return (async function(){
            var owner = await SEA.pair(null, cs[1]), soul = '~'+owner.pub, key = 'k';
            var A = Gun({rad: false}), B = Gun({rad: false}); link(A, B);
            var st = Gun.state(), sg = await sigOf(owner, soul, key, 'hello', st), canon = JSON.stringify({':': 'hello', '~': sg});
            peer(A, soul, key, canon, st); await wait();
            expect(stored(A, soul, key)).to.be(canon); expect(stored(B, soul, key)).to.be(canon);
            // same state, prepended 5MB junk key "p" (sorts after ':')
            var big = 'z'.repeat(5 * 1024 * 1024);
            peer(A, soul, key, JSON.stringify({p: big, ':': 'hello', '~': sg}), st); await wait(800);
            expect(stored(A, soul, key)).to.be(canon); expect(stored(B, soul, key)).to.be(canon);
            // newer state, prepended junk
            var st2 = Gun.state() + 3, sg2 = await sigOf(owner, soul, key, 'two', st2), c2 = JSON.stringify({':': 'two', '~': sg2});
            peer(A, soul, key, JSON.stringify({p: big, ':': 'two', '~': sg2}), st2); await wait(800);
            expect(stored(A, soul, key)).to.be(c2); expect(stored(B, soul, key)).to.be(c2);
            // newer state, appended junk
            var st3 = Gun.state() + 6, sg3 = await sigOf(owner, soul, key, 'three', st3), c3 = JSON.stringify({':': 'three', '~': sg3});
            peer(A, soul, key, JSON.stringify({':': 'three', '~': sg3, q: big}), st3); await wait(800);
            expect(stored(A, soul, key)).to.be(c3); expect(stored(B, soul, key)).to.be(c3);
            expect(stored(A, soul, key).length < 1000).to.be(true);
            // nothing relayed between A & B ever carried the junk key
            relayed(soul, key).forEach(function(v){ expect(v.length < 1000 && -1 === v.indexOf('"p":') && -1 === v.indexOf('"q":')).to.be(true) });
            expect(relayed(soul, key).length > 0).to.be(true);
            // resend plain copy with newer state still works
            var st4 = Gun.state() + 9, c4 = JSON.stringify({':': 'four', '~': await sigOf(owner, soul, key, 'four', st4)});
            peer(A, soul, key, c4, st4); await wait();
            expect(stored(A, soul, key)).to.be(c4); expect(stored(B, soul, key)).to.be(c4);
            // junk with a bad signature is still rejected outright
            var st5 = Gun.state() + 12;
            peer(A, soul, key, JSON.stringify({p: 'zz', ':': 'evil', '~': await sigOf(b, soul, key, 'evil', st5)}), st5); await wait();
            expect(stored(A, soul, key)).to.be(c4);
          }());
        });
      });
      it('cert writes stay canonical, junk around them is dropped', function(){
        return (async function(){
          var alice = await SEA.pair(), bob = await SEA.pair(), soul = '~'+alice.pub, key = 'inbox';
          var A = Gun({rad: false}), B = Gun({rad: false}); link(A, B);
          var cert = await SEA.certify(bob, {'*': key}, alice, null, {raw: 1});
          var st = Gun.state(), s = await sigOf(bob, soul, key, 'hi', st);
          var canon = JSON.stringify({':': 'hi', '~': s, '+': cert, '*': bob.pub});
          peer(A, soul, key, canon, st); await wait();
          expect(stored(A, soul, key)).to.be(canon); expect(stored(B, soul, key)).to.be(canon);
          var st2 = Gun.state() + 3, s2 = await sigOf(bob, soul, key, 'hi2', st2);
          peer(A, soul, key, JSON.stringify({p: 'z'.repeat(100000), ':': 'hi2', '~': s2, '+': cert, '*': bob.pub, q: 'zz'}), st2); await wait();
          expect(stored(A, soul, key)).to.be(JSON.stringify({':': 'hi2', '~': s2, '+': cert, '*': bob.pub}));
          expect(stored(B, soul, key)).to.be(stored(A, soul, key));
          // honest RAD-sorted cert order (* + : ~) is preserved byte for byte, junk around it dropped
          var st4 = Gun.state() + 5, s4 = await sigOf(bob, soul, key, 'hi4', st4);
          var rad = JSON.stringify({'*': bob.pub, '+': cert, ':': 'hi4', '~': s4});
          peer(A, soul, key, rad, st4); await wait();
          expect(stored(A, soul, key)).to.be(rad); expect(stored(B, soul, key)).to.be(rad);
          var st5 = Gun.state() + 7, s5 = await sigOf(bob, soul, key, 'hi5', st5);
          var rad5 = JSON.stringify({'*': bob.pub, '+': cert, ':': 'hi5', '~': s5});
          peer(A, soul, key, JSON.stringify({p: 'zz', '*': bob.pub, '+': cert, ':': 'hi5', '~': s5, q: 'zz'}), st5); await wait();
          expect(stored(A, soul, key)).to.be(rad5); expect(stored(B, soul, key)).to.be(rad5);
          // lone '*' (no cert) is treated as a cert write with no cert and rejected
          var st3 = Gun.state() + 6, s3 = await sigOf(bob, soul, key, 'hi3', st3), before = stored(A, soul, key);
          peer(A, soul, key, JSON.stringify({'*': 'z'.repeat(1000), ':': 'hi3', '~': s3}), st3); await wait();
          expect(stored(A, soul, key)).to.be(before);
          expect(stored(B, soul, key)).to.be(stored(A, soul, key));
        }());
      });
    });

    it('legacy P-256 user still works', function(done){
      var g = Gun(), u2 = g.user();
      u2.auth(old, function(at){
        expect(at.err).to.not.be.ok();
        expect(u2.is.pub).to.be(old.pub);
        u2.get('hi').put('legacy', function(ack){
          expect(ack.err).to.not.be.ok();
          g.get('~'+old.pub).get('hi').once(function(d){
            expect(d).to.be('legacy');
            done();
          });
        });
      });
    });
  });
});

}());
