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

  it('P-521 table entry works', async function(){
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
    expect(SEA.opt.pub('~P-999.x.y')).to.be('P-999.x'); // legacy parse, not a valid key, so writes get rejected.
    expect(SEA.opt.pub('~P-384.x')).to.be('P-384.x');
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
