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
