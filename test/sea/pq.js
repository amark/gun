;(function(){
var root = (typeof window !== 'undefined') ? window : global;
var Gun = root.Gun || require('../../gun');
var SEA = root.SEA || require('../../sea');
var pq = SEA.pq || require('../../lib/pq');
var expect = root.expect || require('../expect');

describe('SEA Post-Quantum Hybrid Encryption (lib/pq.js)', function(){
	this.timeout(15000);
	function needKem(ctx){ if(!pq.supported()){ if(!root.document && ctx && ctx.skip){ ctx.skip(); } return true } }

	it('detects native ML-KEM-768 support on Node 24+ and includes kpub/kpriv in SEA.pair()', async function(){
		if(needKem(this)){ return }
		expect(pq.supported()).to.be(true);
		var pair = await SEA.pair();
		expect(typeof pair.pub).to.be('string');
		expect(typeof pair.epub).to.be('string');
		expect(typeof pair.kpub).to.be('string');
		expect(typeof pair.kpriv).to.be('string');
		expect(/^[A-Za-z0-9_-]+$/.test(pair.kpub)).to.be(true);
		expect(/^[A-Za-z0-9_-]+$/.test(pair.kpriv)).to.be(true);

		var v1 = await SEA.pair({ pq: false });
		expect(v1.kpub).to.be(undefined);
		expect(v1.kpriv).to.be(undefined);

		// Verify SEA.pair() still generates kpub/kpriv natively even without SEA.pq loaded
		var saved = SEA.pq;
		try {
			SEA.pq = null;
			var nativePair = await SEA.pair();
			expect(typeof nativePair.kpub).to.be('string');
			expect(typeof nativePair.kpriv).to.be('string');
		} finally {
			SEA.pq = saved;
		}
	});

	it('hybrid ML-KEM-768+ECDH-P256 encrypts via SEA.secret + SEA.encrypt and requires SEA.secret to decrypt', async function(){
		if(needKem(this)){ return }
		var alice = await SEA.pair();
		var bob = await SEA.pair();
		var eve = await SEA.pair();
		var secret = { msg: 'hello post-quantum world', n: 42 };

		var secA = await SEA.secret(bob, alice);
		expect(secA.c).to.be('ML-KEM-768+ECDH-P256');
		expect(JSON.stringify(secA).indexOf('kpriv')).to.be(-1);
		expect(JSON.stringify(secA).indexOf('ecdh')).to.be(-1);

		var enc = await SEA.encrypt(secret, secA);
		expect(enc.slice(0, 4)).to.be('SEA{');
		var parsed = JSON.parse(enc.slice(3));
		expect(parsed.c).to.be('ML-KEM-768+ECDH-P256');
		expect(parsed.epub).to.be(undefined);
		expect(typeof parsed.kct).to.be('string');

		// Decrypting with matching SEA.secret(alice, bob) succeeds
		var secB = await SEA.secret(alice, bob);
		expect(await SEA.decrypt(enc, secB)).to.eql(secret);

		// Decrypting with bob alone (no SEA.secret(alice, bob)) MUST fail
		expect(await SEA.decrypt(enc, bob)).to.be(undefined);
		// Wrong sender secret MUST fail
		expect(await SEA.decrypt(enc, await SEA.secret(eve, bob))).to.be(undefined);
		// Wrong recipient MUST fail
		expect(await SEA.decrypt(enc, await SEA.secret(alice, eve))).to.be(undefined);

		// v1 string epub still returns legacy ECDH secret string
		var v1Sec = await SEA.secret(bob.epub, alice);
		expect(typeof v1Sec).to.be('string');
	});

	it('pure ML-KEM-768 works without sender ECDH pair', async function(){
		if(needKem(this)){ return }
		var bob = await SEA.pair();
		var enc = await SEA.encrypt('pure-kem-secret', { kpub: bob.kpub }); // encrypting so ONLY bob can read it.
		var parsed = JSON.parse(enc.slice(3));
		expect(parsed.c).to.be('ML-KEM-768');
		expect(parsed.epub).to.be(undefined);

		var dec = await SEA.decrypt(enc, bob);
		expect(dec).to.be('pure-kem-secret');
	});

	it('rejects any tampering or version downgrade on v, alg, kct, epub, s, iv, or ct', async function(){
		if(needKem(this)){ return }
		var alice = await SEA.pair();
		var bob = await SEA.pair();
		var enc = await SEA.encrypt({ ok: 1 }, await SEA.secret(bob, alice));
		var raw = JSON.parse(enc.slice(3));

		var mutations = [
			function(o){ delete o.c; },
			function(o){ o.c = 'ML-KEM-768+v99'; },
			function(o){ o.c = 'ML-KEM-768'; },
			function(o){ o.kct = o.kct.slice(0, -2) + (o.kct.slice(-2) === 'AA' ? 'AB' : 'AA'); },
			function(o){ o.s = o.s.slice(0, -1) + (o.s.slice(-1) === 'A' ? 'B' : 'A'); },
			function(o){ o.iv = o.iv.slice(0, -1) + (o.iv.slice(-1) === 'A' ? 'B' : 'A'); },
			function(o){ o.ct = o.ct.slice(0, -2) + (o.ct.slice(-2) === 'AA' ? 'AB' : 'AA'); }
		];

		for(var i = 0; i < mutations.length; i++){
			var copy = Object.assign({}, raw);
			mutations[i](copy);
			var res = await SEA.decrypt('SEA' + JSON.stringify(copy), await SEA.secret(alice, bob));
			expect(res).to.be(undefined);
		}
	});

	it('auto-routes SEA.encrypt() to PQ self-encryption when loaded, falls back on v1 pairs, and rejects v1 sigs when pq flag is set', async function(){
		if(needKem(this)){ return }
		var alice = await SEA.pair();
		var selfEnc = await SEA.encrypt({ self: 'secret' }, alice);
		var pSelf = JSON.parse(selfEnc.slice(3));
		expect(pSelf.c).to.be('ML-KEM-768+ECDH-P256');
		expect(await SEA.decrypt(selfEnc, alice)).to.eql({ self: 'secret' });

		// Legacy pair without .kpub falls through to normal v1 SEA.encrypt cleanly even under Object.prototype pollution
		var v1 = await SEA.pair({ pq: false });
		Object.defineProperty(Object.prototype, 'kpub', { value: alice.kpub, configurable: true, writable: true, enumerable: false });
		Object.defineProperty(Object.prototype, 'c', { value: 'ML-KEM-768', configurable: true, writable: true, enumerable: false });
		try {
			var v1Enc = await SEA.encrypt('v1-fallback', v1);
			expect(Object.prototype.hasOwnProperty.call(JSON.parse(v1Enc.slice(3)), 'c')).to.be(false);
			expect(await SEA.decrypt(v1Enc, v1)).to.be('v1-fallback');
		} finally {
			delete Object.prototype.kpub;
			delete Object.prototype.c;
		}

		// Explicit SEA.pq.encrypt on a pair without .kpub errors in standard SEA pattern
		var explicitFail = await SEA.pq.encrypt('no-kpub', v1);
		expect(explicitFail).to.be(undefined);
		expect(String(SEA.err)).to.contain('kpub');

		// Global or per-call pq flag rejects non-PQ ECDSA signatures
		var signed = await SEA.sign('hello', alice);
		expect(await SEA.verify(signed, alice)).to.be('hello');
		expect(await SEA.verify(signed, alice, null, { pq: true })).to.be(undefined);
		expect(SEA.err).to.be('Post-quantum signature required.');
		try {
			SEA.opt.pq = true;
			expect(await SEA.verify(signed, alice)).to.be(undefined);
			expect(SEA.err).to.be('Post-quantum signature required.');
		} finally {
			SEA.opt.pq = false;
		}
		expect(await SEA.verify(signed, alice)).to.be('hello');
	});

	it('preserves v1 SEA.encrypt/SEA.decrypt compatibility and fails closed if SEA.pq is missing', async function(){
		if(needKem(this)){ return }
		var pair = await SEA.pair();
		var v1 = await SEA.encrypt('legacy-secret', pair, null, { pq: false });
		expect(await SEA.decrypt(v1, pair)).to.be('legacy-secret');

		var bob = await SEA.pair();
		var v2 = await SEA.pq.encrypt('v2-secret', bob);
		var saved = SEA.decrypt.pq;
		try {
			SEA.decrypt.pq = null;
			var res = await SEA.decrypt(v2, bob);
			expect(res).to.be(undefined);
			expect(String(SEA.err)).to.contain('Unsupported SEA curve');
		} finally {
			SEA.decrypt.pq = saved;
		}
	});

	it('supports custom provider fallback via SEA.pq.use()', async function(){
		var called = { keygen: 0, enc: 0, dec: 0 };
		SEA.pq.use({
			keygen: async function(){
				called.keygen++;
				return { kpub: 'TW9ja0tlbVB1Yg', kpriv: 'TW9ja0tlbVByaXY' };
			},
			encapsulate: async function(kem){
				called.enc++;
				return { kct: 'TW9ja0tjdA', ss: new Uint8Array(32).fill(7) };
			},
			decapsulate: async function(kct, kpriv){
				called.dec++;
				return new Uint8Array(32).fill(7);
			}
		});
		try {
			var p = await SEA.pair();
			expect(p.kpub).to.be('TW9ja0tlbVB1Yg');
			expect(p.kpriv).to.be('TW9ja0tlbVByaXY');
			var ct = await SEA.pq.encrypt('fallback-ok', p);
			var pt = await SEA.decrypt(ct, p);
			expect(pt).to.be('fallback-ok');
			expect(called.keygen).to.be(1);
			expect(called.enc).to.be(1);
			expect(called.dec).to.be(1);
		} finally {
			SEA.pq.use(null);
		}
	});

	it('persists kpub publicly and kpriv inside auth.ek across gun.user().create() and auth()', function(done){
		if(needKem(this)){ return done() }
		var g = Gun({ radisk: false, localStorage: false, multicast: false, ws: false, axe: false, RTCPeerConnection: false, WebSocket: false });
		var u1 = g.user();
		var alias = 'pq_alice_' + Math.random().toString(36).slice(2, 8);
		u1.create(alias, 'passphrase-pq-1234', function(ack){
			try {
				expect(ack.err).to.be(undefined);
				expect(typeof ack.pub).to.be('string');
				var pubNode = g._.graph['~' + ack.pub];
				var parsedKpub = pubNode && ('string' === typeof pubNode.kpub) && JSON.parse(pubNode.kpub);
				expect(parsedKpub && typeof parsedKpub[':']).to.be('string');
				expect(pubNode.kpriv).to.be(undefined);

				u1.leave();
				var u2 = g.user();
				u2.auth(alias, 'passphrase-pq-1234', function(a2){
					try {
						expect(a2.err).to.be(undefined);
						expect(a2.sea && a2.sea.kpub).to.be(parsedKpub[':']);
						expect(a2.sea && typeof a2.sea.kpriv).to.be('string');
						done();
					} catch(err){ done(err); }
				});
			} catch(err){ done(err); }
		});
	});
});

}());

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
            var waitFor = function(fn, ms){
              return new Promise(function(ok){
                var t0 = Date.now();
                (function loop(){ if(fn() || Date.now() - t0 > (ms || 4000)){ return ok() } setTimeout(loop, 25) })();
              });
            };
            // same state, prepended 5MB junk key "p" (sorts after ':')
            var big = 'z'.repeat(5 * 1024 * 1024);
            peer(A, soul, key, JSON.stringify({p: big, ':': 'hello', '~': sg}), st); await wait(800);
            expect(stored(A, soul, key)).to.be(canon); expect(stored(B, soul, key)).to.be(canon);
            // newer state, prepended junk
            var st2 = Gun.state() + 3, sg2 = await sigOf(owner, soul, key, 'two', st2), c2 = JSON.stringify({':': 'two', '~': sg2});
            peer(A, soul, key, JSON.stringify({p: big, ':': 'two', '~': sg2}), st2);
            await waitFor(function(){ return stored(A, soul, key) === c2 && stored(B, soul, key) === c2 }, 5000);
            expect(stored(A, soul, key)).to.be(c2); expect(stored(B, soul, key)).to.be(c2);
            // newer state, appended junk
            var st3 = Gun.state() + 6, sg3 = await sigOf(owner, soul, key, 'three', st3), c3 = JSON.stringify({':': 'three', '~': sg3});
            peer(A, soul, key, JSON.stringify({':': 'three', '~': sg3, q: big}), st3);
            await waitFor(function(){ return stored(A, soul, key) === c3 && stored(B, soul, key) === c3 }, 5000);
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

  // =========================================================================
  // PQ Rotation & Migration State Machine Tests (Rev v6: R1-R6, INV1-INV8)
  // =========================================================================
  describe('PQ rotation & migration (R1-R6)', function(){
    this.timeout(1000 * 20);
    before(async function(){
      if(!a){ a = await SEA.pair() }
      if(!old){ old = await SEA.pair(null, {curve: 'P-256'}) }
    });
    var wait = function(ms){ return new Promise(function(ok){ setTimeout(ok, ms || 80) }) };
    var fresh = function(){ return Gun({radisk: false, localStorage: false, lack: 200}) };

    // Helper: create a legacy P-256 user on gun instance g with alias + pass (pre-R1 state S0_LEGACY)
    async function mk256(g, alias, pass, seed){
      var p = await SEA.pair(null, {curve: 'P-256'});
      var salt = String.random(64);
      var proof = await SEA.work(pass, salt);
      var ek = await SEA.encrypt({priv: p.priv, epriv: p.epriv}, proof, null, {raw: 1});
      var auth = JSON.stringify({ek: ek, s: salt});
      var u = g.user();
      await new Promise(function(ok){ u.auth(p, ok) });
      var node = {pub: p.pub, epub: p.epub, alias: alias, auth: auth};
      await new Promise(function(ok){ g.get('~'+p.pub).put(node, function(){ ok() }) });
      var link = {}; link['~'+p.pub] = {'#': '~'+p.pub};
      await new Promise(function(ok){ g.get('~@'+alias).put(link, function(){ ok() }) });
      if(seed){ await seed(g, u, p) }
      u.leave();
      await wait(60);
      return {pair: p, auth: auth, salt: salt, alias: alias, pass: pass};
    }

    // Helper: send a signed raw peer put directly through SEA.check
    async function putRaw(g, soul, key, val, pair){
      var st = Gun.state();
      var sg = await SEA.sign({'#': soul, '.': key, ':': val, '>': st}, pair, null, {raw: 1});
      var enc = JSON.stringify({':': val, '~': sg.s});
      var put = {}; put[soul] = {_: {'#': soul, '>': {}}};
      put[soul]._[">"][key] = st;
      put[soul][key] = enc;
      g.on('in', {'#': String.random(9), put: put});
      await wait(80);
    }

    // --- R1: Fresh defaults, SEA.opt.pub & ~@<alias> immutability ---
    describe('R1: fresh defaults, SEA.opt.pub & ~@alias immutability', function(){
      it('fresh SEA.pair() and user.create() default to P-384 with NO p256, NO .rot, and NO .seal', async function(){
        var p = await SEA.pair();
        expect(p.pub.split('.')[0]).to.be('P-384');
        expect(p.pub.split('.').length).to.be(3);
        expect(p.epub.split('.')[0]).to.be('P-384');
        expect(p.p256).to.be(undefined);

        var g = fresh(), u = g.user(), alias = 'new_' + String.random(6), pass = 'pass-' + String.random(8);
        var ack = await new Promise(function(ok){ u.create(alias, pass, ok) });
        expect(ack.err).to.not.be.ok();
        expect(ack.pub.split('.')[0]).to.be('P-384');
        await wait(60);
        var authRaw = await new Promise(function(ok){ g.get('~'+ack.pub).get('auth').once(ok) });
        var auth = JSON.parse(authRaw);
        var proof = await SEA.work(pass, auth.s);
        var ek = await SEA.decrypt(auth.ek, proof);
        expect(ek.p256).to.be(undefined);
        expect(g._.graph['~'+ack.pub].rot).to.be(undefined);
        expect(g._.graph['~'+ack.pub].seal).to.be(undefined);
      });

      it('SEA.opt.pub rejects truncated tagged keys (n > s.length fix)', function(){
        expect(SEA.opt.pub('~P-384.onlyone')).to.be(undefined);
        expect(SEA.opt.pub('~P-521.onlyone')).to.be(undefined);
        expect(SEA.opt.pub('~P-384')).to.be(undefined);
        expect(SEA.opt.pub('~'+a.pub)).to.be(a.pub);
        expect(SEA.opt.pub('~'+old.pub)).to.be(old.pub);
      });

      it('check.pubs accepts valid P-384 & rejects truncated P-384 and null/delete overwrites', async function(){
        var g = fresh(), alias = 'r1_' + String.random(6), soul = '~@' + alias;
        var good = '~' + a.pub, bad = '~P-384.onlyone';
        var p1 = {}; p1[soul] = {_: {'#': soul, '>': {}}, };
        p1[soul]._[">"][good] = Gun.state(); p1[soul][good] = {'#': good};
        g.on('in', {'#': String.random(9), put: p1});
        await wait(60);
        expect(g._.graph[soul] && g._.graph[soul][good]).to.eql({'#': good});

        // Try to delete / null the existing ~@alias entry (must be rejected - append-only!)
        var pDel = {}; pDel[soul] = {_: {'#': soul, '>': {}}};
        pDel[soul]._[">"][good] = Gun.state() + 50; pDel[soul][good] = null;
        g.on('in', {'#': String.random(9), put: pDel});
        await wait(60);
        expect(g._.graph[soul][good]).to.eql({'#': good});

        // Try to insert truncated P-384.onlyone into ~@alias (must be rejected)
        var pBad = {}; pBad[soul] = {_: {'#': soul, '>': {}}};
        pBad[soul]._[">"][bad] = Gun.state() + 60; pBad[soul][bad] = {'#': bad};
        g.on('in', {'#': String.random(9), put: pBad});
        await wait(60);
        expect(g._.graph[soul][bad]).to.be(undefined);
      });

      it('SEA.check fails closed on ALL malformed/stripped/truncated/oversized ~ souls (never bypasses into check.any)', async function(){
        var g = fresh(), xy384 = a.pub.split('.').slice(1).join('.');
        var badSouls = [
          '~' + xy384,                                        // stripped P-384 (64-char x)
          '~P-384.onlyone',                                   // truncated tagged EC
          '~Ed25519.',                                        // empty raw body
          '~' + 'A'.repeat(200),                              // long no-dot ~ soul
          '~' + 'A'.repeat(43) + '.' + 'B'.repeat(200),       // oversized P-256 (must reject, never truncate)
          '~P-384.' + 'A'.repeat(64) + '.' + 'B'.repeat(600), // oversized P-384 (must reject, never truncate)
          'app~' + xy384 + '/sub',                            // prefixed stripped P-384
          '~P-384.onlyone/foo#hash'                           // hash + malformed ~ soul
        ];
        // Also verify SEA.opt.pub returns undefined (zero truncation) & SEA.opt.old handles P-prefixed legacy P-256 keys
        expect(SEA.opt.pub('~' + 'A'.repeat(43) + '.' + 'B'.repeat(200))).to.be(undefined);
        expect(SEA.opt.pub('~P-384.' + 'A'.repeat(64) + '.' + 'B'.repeat(600))).to.be(undefined);
        expect(SEA.opt.old('P-' + 'A'.repeat(41) + '.' + 'B'.repeat(43))).to.be(true);
        for(var i = 0; i < badSouls.length; i++){
          var bs = badSouls[i], p = {};
          p[bs] = {_: {'#': bs, '>': {x: Gun.state() + i}}, x: 'BYPASS'};
          g.on('in', {'#': String.random(9), put: p});
        }
        await wait(80);
        for(var j = 0; j < badSouls.length; j++){
          expect(g._.graph[badSouls[j]] && g._.graph[badSouls[j]].x).to.be(undefined);
        }
      });
    });

    // --- R2: ~<pub256>.rot validation in SEA.check ---
    describe('R2: ~<pub256>.rot validation in SEA.check', function(){
      it('accepts valid non-P-256 .rot signed by P-256 owner', async function(){
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'}), p384 = await SEA.pair();
        await putRaw(g, '~'+p256.pub, 'rot', p384.pub, p256);
        var got = await new Promise(function(ok){ g.get('~'+p256.pub).get('rot').once(ok) });
        expect(got).to.be(p384.pub);
      });

      it('rejects .rot pointing to P-256, garbage, unknown curve, null, or object', async function(){
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'}), other256 = await SEA.pair(null, {curve: 'P-256'});
        var bads = [other256.pub, 'not-a-key', 'P-999.aaa.bbb', 'P-384.onlyone', '', null, 123, {pub: a.pub}, '__proto__'];
        for(var i = 0; i < bads.length; i++){
          await putRaw(g, '~'+p256.pub, 'rot', bads[i], p256);
        }
        var stored = g._.graph['~'+p256.pub] && g._.graph['~'+p256.pub].rot;
        expect(stored).to.be(undefined);
      });

      it('rejects forged .rot signed by a different key', async function(){
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'}), evil = await SEA.pair(), target = await SEA.pair();
        await putRaw(g, '~'+p256.pub, 'rot', target.pub, evil);
        var stored = g._.graph['~'+p256.pub] && g._.graph['~'+p256.pub].rot;
        expect(stored).to.be(undefined);
      });

      it('DOC NOTE: one-way ~<pub256>.rot does NOT prove new P-384 claims old P-256 (optional backlink caveat; voluntary self-override only)', async function(){
        var g = fresh(), alice256 = await SEA.pair(null, {curve: 'P-256'}), bob384 = await SEA.pair();
        // Bob has NO backlink to Alice, only his own signed bio
        await putRaw(g, '~'+bob384.pub, 'bio', 'bob-verified', bob384);
        await putRaw(g, '~'+alice256.pub, 'bio', 'alice-old', alice256);
        await putRaw(g, '~'+alice256.pub, 'rot', bob384.pub, alice256);
        // Reading Alice's old P-256 account favors Bob's verified P-384 data (voluntary self-override)
        var got = await new Promise(function(ok){ g.get('~'+alice256.pub).get('bio').once(ok) });
        expect(got).to.be('bob-verified');
      });
    });

    // --- R3: Parallel read lookup & INV8 no-downward-fallback ---
    describe('R3: parallel read lookup & INV8 no-downward-fallback', function(){
      it('parallel read on ~<pub256> returns old value when missing on ~<rot>, favors ~<rot> when present', async function(){
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'}), p384 = await SEA.pair();
        await putRaw(g, '~'+p256.pub, 'onlyold', 'from256', p256);
        await putRaw(g, '~'+p256.pub, 'shared', 'stale256', p256);
        await putRaw(g, '~'+p384.pub, 'shared', 'fresh384', p384);
        await putRaw(g, '~'+p256.pub, 'rot', p384.pub, p256);

        var vOld = await new Promise(function(ok){ g.user(p256.pub).get('onlyold').once(ok) });
        var vNew = await new Promise(function(ok){ g.user(p256.pub).get('shared').once(ok) });
        expect(vOld).to.be('from256');
        expect(vNew).to.be('fresh384');
      });

      it('null on ~<rot> is treated as authoritative data and overrides non-null on ~<pub256> (U4)', async function(){
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'}), p384 = await SEA.pair();
        await putRaw(g, '~'+p256.pub, 'secret', 'old-val', p256);
        await putRaw(g, '~'+p384.pub, 'secret', null, p384);
        await putRaw(g, '~'+p256.pub, 'rot', p384.pub, p256);

        var val = await new Promise(function(ok){ g.user(p256.pub).get('secret').once(ok) });
        expect(val).to.be(null);
      });

      it('live .on() on ~<pub256> favors ~<rot> updates (including null) over ~<pub256>', async function(){
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'}), p384 = await SEA.pair();
        await putRaw(g, '~'+p256.pub, 'live', 'old-live', p256);
        await putRaw(g, '~'+p256.pub, 'rot', p384.pub, p256);
        var seen = [];
        g.user(p256.pub).get('live').on(function(v){ seen.push(v) });
        await wait(80);
        await putRaw(g, '~'+p384.pub, 'live', 'new-live', p384);
        await wait(80);
        await putRaw(g, '~'+p256.pub, 'live', 'late-old', p256);
        await wait(80);
        expect(seen[seen.length - 1]).to.be('new-live');
        expect(seen.indexOf('late-old')).to.be(-1);
      });

      it('regular gun.get("~"+pub).get("a").get("b").on(cb) & direct subpath .on() favor .rot (Item B)', async function(){
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'}), p384 = await SEA.pair();
        await putRaw(g, '~'+p256.pub, 'a', {'#': '~'+p256.pub+'/a'}, p256);
        await putRaw(g, '~'+p256.pub+'/a', 'b', 'old-ab', p256);
        await putRaw(g, '~'+p384.pub, 'a', {'#': '~'+p384.pub+'/a'}, p384);
        await putRaw(g, '~'+p384.pub+'/a', 'b', 'rot-ab', p384);
        await putRaw(g, '~'+p256.pub, 'rot', p384.pub, p256);

        var bob = g.get('~'+p256.pub);
        var vals1 = [], vals2 = [];
        bob.get('a').get('b').on(function(v){ vals1.push(v) });
        g.get('~'+p256.pub+'/a').get('b').on(function(v){ vals2.push(v) });
        await wait(120);
        expect(vals1[vals1.length - 1]).to.be('rot-ab');
        expect(vals2[vals2.length - 1]).to.be('rot-ab');
        var vOnce = await new Promise(function(ok){ bob.get('a').get('b').once(ok) });
        expect(vOnce).to.be('rot-ab');
      });

      it('deep subpaths (~<pub256>/a/b/c) map in parallel to ~<rot>/a/b/c and favor ~<rot> at every hop (U4)', async function(){
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'}), p384 = await SEA.pair();
        await putRaw(g, '~'+p256.pub, 'a', {'#': '~'+p256.pub+'/a'}, p256);
        await putRaw(g, '~'+p256.pub+'/a', 'b', {'#': '~'+p256.pub+'/a/b'}, p256);
        await putRaw(g, '~'+p256.pub+'/a/b', 'c', 'old-c', p256);
        await putRaw(g, '~'+p256.pub+'/a/b', 'd', 'only-old-d', p256);

        await putRaw(g, '~'+p384.pub, 'a', {'#': '~'+p384.pub+'/a'}, p384);
        await putRaw(g, '~'+p384.pub+'/a', 'b', {'#': '~'+p384.pub+'/a/b'}, p384);
        await putRaw(g, '~'+p384.pub+'/a/b', 'c', 'new-c', p384);
        await putRaw(g, '~'+p256.pub, 'rot', p384.pub, p256);

        var cVal = await new Promise(function(ok){ g.user(p256.pub).get('a').get('b').get('c').once(ok) });
        var dVal = await new Promise(function(ok){ g.user(p256.pub).get('a').get('b').get('d').once(ok) });
        expect(cVal).to.be('new-c');
        expect(dVal).to.be('only-old-d');
      });

      it('INV8: queries starting on P-384 NEVER fall back to P-256 even when data is missing on P-384', async function(){
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'}), p384 = await SEA.pair();
        await putRaw(g, '~'+p256.pub, 'onlyold', 'must-not-leak', p256);
        await putRaw(g, '~'+p256.pub, 'rot', p384.pub, p256);
        await putRaw(g, '~'+p384.pub, 'opub', p256.pub, p384); // even with explicit backlink!

        var got = await new Promise(function(ok){
          var done;
          g.user(p384.pub).get('onlyold').once(function(v){ if(!done){ done = 1; ok(v) } });
          setTimeout(function(){ if(!done){ done = 1; ok(undefined) } }, 200);
        });
        expect(got).to.be(undefined);
      });
    });

    // --- R4 & R5: Auto-migrate on auth(alias, pass), ek.p256, session swap, write redirect, traversal ---
    describe('R4 & R5: auto-migrate on login, ek.p256, session swap, write redirect & traversal', function(){
      it('auth(alias, pass) on P-256 auto-migrates to P-384, stores sorted ek.p256, leaves old auth untouched, swaps session', async function(){
        var g = fresh(), alias = 'mig_' + String.random(6), pass = 'secret-' + String.random(8);
        var leg = await mk256(g, alias, pass, async function(g, u, p){
          await new Promise(function(ok){ u.get('note').put('hello-256', function(){ ok() }) });
        });

        var u = g.user();
        var at = await new Promise(function(ok){ u.auth(alias, pass, ok) });
        expect(at.err).to.not.be.ok();
        // Swapped live session directly onto P-384
        expect(u.is.pub.split('.')[0]).to.be('P-384');
        expect(u._.sea.pub).to.be(u.is.pub);
        var newPub = u.is.pub;

        // ~<old256>.rot points to newPub, and ~<old256>.auth is UNTOUCHED (U3)
        var rot = await new Promise(function(ok){ g.get('~'+leg.pair.pub).get('rot').once(ok) });
        var oldAuth = await new Promise(function(ok){ g.get('~'+leg.pair.pub).get('auth').once(ok) });
        expect(rot).to.be(newPub);
        expect(oldAuth).to.be(leg.auth);

        // ~<new384>.auth uses independent fresh salt (INV1) and holds sorted ek.p256
        var newAuthRaw = await new Promise(function(ok){ g.get('~'+newPub).get('auth').once(ok) });
        var newAuth = JSON.parse(newAuthRaw);
        expect(newAuth.s).to.not.be(leg.salt);
        var proof = await SEA.work(pass, newAuth.s);
        var ek = await SEA.decrypt(newAuth.ek, proof);
        expect(ek.priv).to.be(u._.sea.priv);
        expect(Array.isArray(ek.p256)).to.be(true);
        expect(ek.p256.length).to.be(1);
        expect(ek.p256[0].pub).to.be(leg.pair.pub);
        expect(ek.p256[0].priv).to.be(leg.pair.priv);

        // Re-login prefers ~<new384> directly in ~@<alias> (INV7)
        u.leave();
        var at2 = await new Promise(function(ok){ u.auth(alias, pass, ok) });
        expect(at2.err).to.not.be.ok();
        expect(u.is.pub).to.be(newPub);

        // Password change preserves ek.p256 & does NOT touch ~<old256>.auth (INV7)
        var pass2 = 'rotated-' + String.random(8);
        await new Promise(function(ok){ u.auth(alias, pass, ok, {change: pass2}) });
        await wait(80);
        var newAuthRaw2 = await new Promise(function(ok){ g.get('~'+newPub).get('auth').once(ok) });
        var newAuth2 = JSON.parse(newAuthRaw2);
        var proof2 = await SEA.work(pass2, newAuth2.s);
        var ek2 = await SEA.decrypt(newAuth2.ek, proof2);
        expect(Array.isArray(ek2.p256)).to.be(true);
        expect(ek2.p256[0].pub).to.be(leg.pair.pub);
        var oldAuthAfter = await new Promise(function(ok){ g.get('~'+leg.pair.pub).get('auth').once(ok) });
        expect(oldAuthAfter).to.be(leg.auth);
      });

      it('INV5: writes from migrated session (and redirected old-account writes) go to ~<new384>, NOT ~<old256>', async function(){
        var g = fresh(), alias = 'wr_' + String.random(6), pass = 'pass-' + String.random(8);
        var leg = await mk256(g, alias, pass);
        var u = g.user();
        await new Promise(function(ok){ u.auth(alias, pass, ok) });
        var newPub = u.is.pub;
        expect(newPub.split('.')[0]).to.be('P-384');

        await new Promise(function(ok){ u.get('fresh').put('only-on-384', function(){ ok() }) });
        await wait(80);
        var onNew = await new Promise(function(ok){ g.get('~'+newPub).get('fresh').once(ok) });
        expect(onNew).to.be('only-on-384');
        expect(g._.graph['~'+leg.pair.pub] && g._.graph['~'+leg.pair.pub].fresh).to.be(undefined);

        // Even if code writes directly via g.get('~'+oldPub) while logged in as migrated user, redirect to ~<newPub>
        await new Promise(function(ok){ g.get('~'+leg.pair.pub).get('redir').put('auto-384', function(){ ok() }) });
        await wait(80);
        var onNew2 = await new Promise(function(ok){ g.get('~'+newPub).get('redir').once(ok) });
        expect(onNew2).to.be('auto-384');
        expect(g._.graph['~'+leg.pair.pub] && g._.graph['~'+leg.pair.pub].redir).to.be(undefined);
      });

      it('R5 traversal copies missing data, rewrites internal ~<old256>/ links (no dangling pointers), keeps external links, handles cycles, never clobbers', async function(){
        var g = fresh(), alias = 'trv_' + String.random(6), pass = 'pass-' + String.random(8);
        var other = await SEA.pair();
        await putRaw(g, '~'+other.pub, 'pubnote', 'external-ok', other);

        var leg = await mk256(g, alias, pass, async function(g, u, p){
          await new Promise(function(ok){ u.get('profile').put({name: 'alice', city: 'earth'}, function(){ ok() }) });
          await new Promise(function(ok){ u.get('ext').put(g.get('~'+other.pub), function(){ ok() }) });
          // Cyclic self-reference inside old graph
          await new Promise(function(ok){ u.get('loop').get('self').put(u.get('loop'), function(){ ok() }) });
          await wait(80);
        });

        var u = g.user();
        await new Promise(function(ok){ u.auth(alias, pass, ok) });
        var newPub = u.is.pub;
        await wait(300);

        // Copied nested fields exist directly on ~<newPub>
        var name = await new Promise(function(ok){ g.get('~'+newPub).get('profile').get('name').once(ok) });
        var city = await new Promise(function(ok){ g.get('~'+newPub).get('profile').get('city').once(ok) });
        expect(name).to.be('alice');
        expect(city).to.be('earth');

        // Internal soul link rewritten to ~<newPub>/... (ZERO dangling pointers back to ~<old256>)
        var profLink = g._.graph['~'+newPub] && g._.graph['~'+newPub].profile;
        var profSoul = profLink && (typeof profLink === 'string' ? JSON.parse(profLink)[':'] : profLink)['#'];
        expect(profSoul.indexOf('~'+newPub)).to.be(0);
        expect(profSoul.indexOf(leg.pair.pub)).to.be(-1);

        // External link left untouched
        var extNote = await new Promise(function(ok){ g.get('~'+newPub).get('ext').get('pubnote').once(ok) });
        expect(extNote).to.be('external-ok');

        // Existing value (including null) on ~<newPub> is NEVER clobbered if traversal runs again
        await new Promise(function(ok){ u.get('profile').get('city').put(null, function(){ ok() }) });
        await wait(80);
        if(SEA.opt.move){ await SEA.opt.move(g, leg.pair, u._.sea) }
        await wait(120);
        var cityAfter = await new Promise(function(ok){ g.get('~'+newPub).get('profile').get('city').once(ok) });
        expect(cityAfter).to.be(null);

        // ~<newPub>.seal.<oldPub> records pre-migration top-level fields (signed by priv384)
        var sealRaw = await new Promise(function(ok){ g.get('~'+newPub).get('seal').get(leg.pair.pub).once(ok) });
        var fields = JSON.parse(sealRaw);
        expect(fields.indexOf('profile') >= 0).to.be(true);
        expect(fields.indexOf('ext') >= 0).to.be(true);
      });

      it('R5 idempotent resume: incomplete migration finishes when user re-logs in directly onto P-384', async function(){
        var g = fresh(), alias = 'res_' + String.random(6), pass = 'pass-' + String.random(8);
        var leg = await mk256(g, alias, pass, async function(g, u, p){
          await new Promise(function(ok){ u.get('donefield').put('old-done', function(){ ok() }) });
          await new Promise(function(ok){ u.get('missedfield').put('from-unfinished', function(){ ok() }) });
        });

        // Simulate partial prior migration: P-384 exists with ek.p256 & seal.<oldPub>, 'donefield' migrated, 'missedfield' NOT yet copied
        var p384 = await SEA.pair();
        var salt = String.random(64), proof = await SEA.work(pass, salt);
        var ek = await SEA.encrypt({priv: p384.priv, epriv: p384.epriv, p256: [leg.pair]}, proof, null, {raw: 1});
        var auth = JSON.stringify({ek: ek, s: salt});
        var pubPut = {}; pubPut['~'+p384.pub] = {_: {'#': '~'+p384.pub, '>': {pub: Gun.state()}}, pub: p384.pub};
        g.on('in', {'#': String.random(9), put: pubPut});
        await wait(60);
        await putRaw(g, '~'+p384.pub, 'epub', p384.epub, p384);
        await putRaw(g, '~'+p384.pub, 'alias', alias, p384);
        await putRaw(g, '~'+p384.pub, 'auth', auth, p384);
        await putRaw(g, '~'+p384.pub, 'donefield', 'new-done', p384);
        await putRaw(g, '~'+p384.pub, 'seal', {'#': '~'+p384.pub+'/seal'}, p384);
        await putRaw(g, '~'+p384.pub+'/seal', leg.pair.pub, JSON.stringify(['donefield', 'missedfield']), p384);
        await putRaw(g, '~'+leg.pair.pub, 'rot', p384.pub, leg.pair);
        var link = {}; link['~'+p384.pub] = {'#': '~'+p384.pub};
        await new Promise(function(ok){ g.get('~@'+alias).put(link, function(){ ok() }) });
        await wait(80);

        // User logs in later -> picks P-384 directly -> resumes missing 'missedfield' without clobbering 'donefield'
        var u = g.user();
        var at = await new Promise(function(ok){ u.auth(alias, pass, ok) });
        expect(at.err).to.not.be.ok();
        expect(u.is.pub).to.be(p384.pub);
        await wait(250);
        var d1 = await new Promise(function(ok){ g.get('~'+p384.pub).get('donefield').once(ok) });
        var d2 = await new Promise(function(ok){ g.get('~'+p384.pub).get('missedfield').once(ok) });
        expect(d1).to.be('new-done');
        expect(d2).to.be('from-unfinished');
      });

      it('R5 optional seal: genuine absence (no .seal on ~<new384>) breaks nothing for reads or moves (Item E)', async function(){
        var g = fresh(), alias = 'nos_' + String.random(6), pass = 'pass-' + String.random(8);
        var leg = await mk256(g, alias, pass, async function(g, u, p){
          await new Promise(function(ok){ u.get('item').put('val-no-seal', function(){ ok() }) });
        });
        var p384 = await SEA.pair();
        await putRaw(g, '~'+leg.pair.pub, 'rot', p384.pub, leg.pair);
        await SEA.opt.move(g, leg.pair, p384, {seal: false});
        await wait(120);
        // .seal is genuinely absent on ~<new384>
        expect(g._.graph['~'+p384.pub] && g._.graph['~'+p384.pub].seal).to.be(undefined);
        var got = await new Promise(function(ok){ g.get('~'+p384.pub).get('item').once(ok) });
        expect(got).to.be('val-no-seal');
        var viaOld = await new Promise(function(ok){ g.get('~'+leg.pair.pub).get('item').once(ok) });
        expect(viaOld).to.be('val-no-seal');
      });

      it('R5 bottom-up link commit & O(1) completion fast-exit on future logins (Item C)', async function(){
        var g = fresh(), alias = 'bu_' + String.random(6), pass = 'pass-' + String.random(8);
        var leg = await mk256(g, alias, pass, async function(g, u){
          await new Promise(function(ok){ u.get('box').put({inner: 'deep-val'}, function(){ ok() }) });
        });
        var p384 = await SEA.pair();
        // Force cap max:1 so child subgraph 'box' cannot complete -> parent MUST NOT write upgraded link yet!
        await SEA.opt.move(g, leg.pair, p384, {max: 1});
        await wait(100);
        expect(g._.graph['~'+p384.pub] && g._.graph['~'+p384.pub].box).to.be(undefined);
        var sealNode = g._.graph['~'+p384.pub+'/seal'];
        expect(sealNode && sealNode['!' + leg.pair.pub]).to.be(undefined);

        // Now run without cap -> copies child FIRST, then writes parent link (clean .seal with NO extra flags!)
        await SEA.opt.move(g, leg.pair, p384);
        await wait(150);
        var innerVal = await new Promise(function(ok){ g.get('~'+p384.pub).get('box').get('inner').once(ok) });
        expect(innerVal).to.be('deep-val');
        expect(g._.graph['~'+p384.pub+'/seal']['!' + leg.pair.pub]).to.be(undefined);

        // Re-running SEA.opt.move() after completion exits cleanly with ZERO SEA.sign calls
        var signs = 0, origSign = SEA.sign;
        SEA.sign = function(){ signs++; return origSign.apply(this, arguments) };
        try{ await SEA.opt.move(g, leg.pair, p384) }finally{ SEA.sign = origSign }
        expect(signs).to.be(0);
      });

      it('Owner-session < SEA.opt.p256_attack healing migrates & returns newly migrated data, and SEA.opt.p256_attack = 0 disables it (Item C)', async function(){
        var g = fresh(), alias = 'hl_' + String.random(6), pass = 'pass-' + String.random(8);
        var leg = await mk256(g, alias, pass, async function(g, u){
          await new Promise(function(ok){ u.get('late').put('healed-val', function(){ ok() }) });
        });
        // Set up P-384 account with ek.p256 where 'late' has NOT been copied yet and .seal lists only []
        var p384 = await SEA.pair();
        var salt = String.random(64), proof = await SEA.work(pass, salt);
        var ek = await SEA.encrypt({priv: p384.priv, epriv: p384.epriv, p256: [leg.pair]}, proof, null, {raw: 1});
        var pubPut = {}; pubPut['~'+p384.pub] = {_: {'#': '~'+p384.pub, '>': {pub: Gun.state()}}, pub: p384.pub};
        g.on('in', {'#': String.random(9), put: pubPut});
        await wait(40);
        await putRaw(g, '~'+p384.pub, 'epub', p384.epub, p384);
        await putRaw(g, '~'+p384.pub, 'alias', alias, p384);
        await putRaw(g, '~'+p384.pub, 'auth', JSON.stringify({ek: ek, s: salt}), p384);
        await putRaw(g, '~'+p384.pub, 'seal', {'#': '~'+p384.pub+'/seal'}, p384);
        await putRaw(g, '~'+p384.pub+'/seal', leg.pair.pub, JSON.stringify([]), p384);
        var lk = {}; lk['~'+p384.pub] = {'#': '~'+p384.pub};
        await new Promise(function(ok){ g.get('~@'+alias).put(lk, function(){ ok() }) });

        var u = g.user();
        await new Promise(function(ok){ u.auth(alias, pass, ok) });
        expect(u.is.pub).to.be(p384.pub);

        // With SEA.opt.p256_attack = 0 (past cutoff T): NO fallback!
        var origCut = SEA.opt.p256_attack;
        SEA.opt.p256_attack = 0;
        try{
          var blocked = await new Promise(function(ok){
            var d; u.get('late').once(function(v){ if(!d){ d = 1; ok(v) } });
            setTimeout(function(){ if(!d){ d = 1; ok(undefined) } }, 180);
          });
          expect(blocked).to.be(undefined);
        } finally { SEA.opt.p256_attack = origCut }

        // With < SEA.opt.p256_attack: if .seal.<oldPub> state timestamp >= p256_attack, healing is ALSO blocked
        var sealSt = g._.graph['~'+p384.pub+'/seal']._['>'][leg.pair.pub];
        g._.graph['~'+p384.pub+'/seal']._['>'][leg.pair.pub] = SEA.opt.p256_attack + 1000;
        var blockedBySeal = await new Promise(function(ok){
          var d; u.get('late').once(function(v){ if(!d){ d = 1; ok(v) } }, {wait: 80});
          setTimeout(function(){ if(!d){ d = 1; ok(undefined) } }, 180);
        });
        expect(blockedBySeal).to.be(undefined);
        g._.graph['~'+p384.pub+'/seal']._['>'][leg.pair.pub] = sealSt;

        // With < SEA.opt.p256_attack & valid < T seal timestamp: owner session migrates 'late' onto ~<p384> FIRST and returns newly migrated data
        var healed = await new Promise(function(ok){ u.get('late').once(ok) });
        expect(healed).to.be('healed-val');
        expect(g._.graph['~'+p384.pub] && g._.graph['~'+p384.pub].late).to.be.ok();

        // Owner-session .on() healing + non-existent key never hangs (timeout bounded)
        await putRaw(g, '~'+leg.pair.pub, 'lateOn', 'healed-on', leg.pair);
        var onVals = [];
        u.get('lateOn').on(function(v){ if(undefined !== v){ onVals.push(v) } });
        await wait(350);
        expect(onVals[onVals.length - 1]).to.be('healed-on');
        var missing = await new Promise(function(ok){ u.get('neverExisted').once(ok, {wait: 80}) });
        expect(missing).to.be(undefined);
        u.leave();
      });
    });

    // --- R6: Passwordless auth(pair256) logs warning only ---
    describe('R6: passwordless auth(pair256)', function(){
      it('logs warning and does NOT silently auto-migrate on auth(pair256)', async function(){
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'}), u = g.user();
        var logs = [], orig = Gun.log;
        Gun.log = function(){ logs.push([].slice.call(arguments).join(' ')); return orig.apply(this, arguments) };
        try{
          var at = await new Promise(function(ok){ u.auth(p256, ok) });
          expect(at.err).to.not.be.ok();
          expect(u.is.pub).to.be(p256.pub);
          expect(logs.some(function(l){ return /P-256|migrate|rot/i.test(l) })).to.be(true);
        } finally { Gun.log = orig }
      });
    });

    // --- Complete State Machine Edge Cases (S1a, S1c, S0->change, S2->S3, S2->leave/rollback, cert-forged .rot) ---
    describe('State machine completeness: failure recovery, security, concurrency, 2nd rotation & S2 exits', function(){
      it('rejects attacker-forged .rot even when attacker holds a wildcard SEA.certify("*", "*", owner256) cert (INV4)', async function(){
        var g = fresh(), alice256 = await SEA.pair(null, {curve: 'P-256'}), eve = await SEA.pair(), eveTarget = await SEA.pair();
        var cert = await SEA.certify('*', '*', alice256);
        var u = g.user();
        await new Promise(function(ok){ u.auth(eve, ok) });
        // Local cert-assisted write to ~<alice256>.rot MUST be rejected
        await new Promise(function(ok){
          g.get('~'+alice256.pub).get('rot').put(eveTarget.pub, function(){ ok() }, {opt: {cert: cert}});
          setTimeout(ok, 120);
        });
        expect(g._.graph['~'+alice256.pub] && g._.graph['~'+alice256.pub].rot).to.be(undefined);

        // Wire-level forged cert put to ~<alice256>.rot MUST also be rejected
        var st = Gun.state();
        var sg = await SEA.sign({'#': '~'+alice256.pub, '.': 'rot', ':': eveTarget.pub, '>': st}, eve, null, {raw: 1});
        var parsedCert = typeof cert === 'string' && cert.slice(0,3) === 'SEA' ? JSON.parse(cert.slice(3)) : cert;
        var enc = JSON.stringify({':': eveTarget.pub, '~': sg.s, '+': parsedCert, '*': eve.pub});
        var put = {}; put['~'+alice256.pub] = {_: {'#': '~'+alice256.pub, '>': {rot: st}}, rot: enc};
        g.on('in', {'#': String.random(9), put: put});
        await wait(100);
        expect(g._.graph['~'+alice256.pub] && g._.graph['~'+alice256.pub].rot).to.be(undefined);
        u.leave();
      });

      it('S1a_PARTIAL_NO_ROT recovery: crash after ~<pubNew>.auth & ~@alias link but BEFORE .rot written self-heals on re-login', async function(){
        var g = fresh(), alias = 's1a_' + String.random(6), pass = 'pass-' + String.random(8);
        var leg = await mk256(g, alias, pass, async function(g, u){
          await new Promise(function(ok){ u.get('legacyKey').put('must-survive', function(){ ok() }) });
        });

        // Simulate crash mid-S1: ~<pub384>.auth (with ek.p256) and ~@alias entry exist, but ~<pub256>.rot was NEVER written
        var p384 = await SEA.pair();
        var salt = String.random(64), proof = await SEA.work(pass, salt);
        var ek = await SEA.encrypt({priv: p384.priv, epriv: p384.epriv, p256: [leg.pair]}, proof, null, {raw: 1});
        var auth = JSON.stringify({ek: ek, s: salt});
        var pubPut = {}; pubPut['~'+p384.pub] = {_: {'#': '~'+p384.pub, '>': {pub: Gun.state()}}, pub: p384.pub};
        g.on('in', {'#': String.random(9), put: pubPut});
        await wait(60);
        await putRaw(g, '~'+p384.pub, 'epub', p384.epub, p384);
        await putRaw(g, '~'+p384.pub, 'alias', alias, p384);
        await putRaw(g, '~'+p384.pub, 'auth', auth, p384);
        var link = {}; link['~'+p384.pub] = {'#': '~'+p384.pub};
        await new Promise(function(ok){ g.get('~@'+alias).put(link, function(){ ok() }) });
        await wait(80);
        expect(g._.graph['~'+leg.pair.pub].rot).to.be(undefined);

        // User logs in again -> prefers ~<pub384> -> SEA.opt.move auto-repairs ~<pub256>.rot & copies missing data
        var u = g.user();
        var at = await new Promise(function(ok){ u.auth(alias, pass, ok) });
        expect(at.err).to.not.be.ok();
        expect(u.is.pub).to.be(p384.pub);
        await wait(250);
        var repairedRot = await new Promise(function(ok){ g.get('~'+leg.pair.pub).get('rot').once(ok) });
        var copied = await new Promise(function(ok){ g.get('~'+p384.pub).get('legacyKey').once(ok) });
        expect(repairedRot).to.be(p384.pub);
        expect(copied).to.be('must-survive');
        u.leave();
      });

      it('S0_LEGACY password change stays S0_LEGACY, then normal login migrates; S2_DUAL password change preserves ek.p256 AND ek.kpriv (INV7)', async function(){
        var g = fresh(), alias = 'chg_' + String.random(6), pass1 = 'p1-' + String.random(8), pass2 = 'p2-' + String.random(8), pass3 = 'p3-' + String.random(8);
        var leg = await mk256(g, alias, pass1);
        var u = g.user();
        // Password change in S0_LEGACY does NOT auto-migrate yet
        await new Promise(function(ok){ u.auth(alias, pass1, ok, {change: pass2}) });
        await wait(100);
        expect(u.is.pub).to.be(leg.pair.pub);
        expect(g._.graph['~'+leg.pair.pub].rot).to.be(undefined);
        u.leave();

        // Normal login with new password pass2 migrates S0_LEGACY -> S1_MIGRATE -> S2_DUAL
        var at = await new Promise(function(ok){ u.auth(alias, pass2, ok) });
        expect(at.err).to.not.be.ok();
        expect(u.is.pub.split('.')[0]).to.be('P-384');
        var newPub = u.is.pub;
        var origKpriv = u._.sea.kpriv;
        if(SEA.pq && SEA.pq.supported()){ expect(typeof origKpriv).to.be('string'); }

        // Password change in S2_DUAL preserves BOTH ek.p256 and ek.kpriv
        await new Promise(function(ok){ u.auth(alias, pass2, ok, {change: pass3}) });
        await wait(100);
        var newAuthRaw = await new Promise(function(ok){ g.get('~'+newPub).get('auth').once(ok) });
        var newAuth = JSON.parse(newAuthRaw);
        var proof3 = await SEA.work(pass3, newAuth.s);
        var ek3 = await SEA.decrypt(newAuth.ek, proof3);
        expect(ek3.kpriv).to.be(origKpriv);
        expect(Array.isArray(ek3.p256)).to.be(true);
        expect(ek3.p256[0].pub).to.be(leg.pair.pub);
        u.leave();
      });

      it('S1c_CONCURRENT_RACE: adopts existing valid ~<rot> instead of minting duplicate, and offline two-device race converges cleanly', async function(){
        var g = fresh(), alias = 'race_' + String.random(6), pass = 'pass-' + String.random(8);
        var leg = await mk256(g, alias, pass, async function(g, u){
          await new Promise(function(ok){ u.get('shared').put('v1', function(){ ok() }) });
        });

        // Case A: Device A migrated & wrote ~<pub256>.rot = pubA, but Device B only sees ~<pub256> in ~@alias (stale alias node)
        var uA = g.user();
        await new Promise(function(ok){ uA.auth(alias, pass, ok) });
        var pubA = uA.is.pub;
        uA.leave();
        await wait(80);
        // Simulate stale ~@alias pointing only to ~<pub256> while ~<pub256>.rot already points to pubA
        var uB = g.user();
        var atB = await new Promise(function(ok){ SEA.opt.auto(uB, g, alias, pass, leg.pair, g._.graph['~'+leg.pair.pub], {}, ok) });
        expect(atB.err).to.not.be.ok();
        expect(uB.is.pub).to.be(pubA); // adopted existing pubA, no duplicate!
        uB.leave();

        // Case B: True offline race — two distinct P-384 accounts created for same alias & both write .rot; HAM converges deterministically
        var p384B = await SEA.pair();
        var saltB = String.random(64), proofB = await SEA.work(pass, saltB);
        var ekB = await SEA.encrypt({priv: p384B.priv, epriv: p384B.epriv, p256: [leg.pair]}, proofB, null, {raw: 1});
        var pubPut = {}; pubPut['~'+p384B.pub] = {_: {'#': '~'+p384B.pub, '>': {pub: Gun.state()}}, pub: p384B.pub};
        g.on('in', {'#': String.random(9), put: pubPut});
        await wait(60);
        await putRaw(g, '~'+p384B.pub, 'epub', p384B.epub, p384B);
        await putRaw(g, '~'+p384B.pub, 'alias', alias, p384B);
        await putRaw(g, '~'+p384B.pub, 'auth', JSON.stringify({ek: ekB, s: saltB}), p384B);
        var linkB = {}; linkB['~'+p384B.pub] = {'#': '~'+p384B.pub};
        await new Promise(function(ok){ g.get('~@'+alias).put(linkB, function(){ ok() }) });
        await putRaw(g, '~'+leg.pair.pub, 'rot', p384B.pub, leg.pair);
        var convergedRot = await new Promise(function(ok){ g.get('~'+leg.pair.pub).get('rot').once(ok) });
        expect(convergedRot === pubA || convergedRot === p384B.pub).to.be(true);
        // Login still succeeds onto a P-384 account (never falls back to P-256)
        var uC = g.user();
        var atC = await new Promise(function(ok){ uC.auth(alias, pass, ok) });
        expect(atC.err).to.not.be.ok();
        expect(uC.is.pub.split('.')[0]).to.be('P-384');
        uC.leave();
      });

      it('S2_DUAL -> S3_ROTATED_PQ (second rotation P-384 -> P-521/Ed25519): accepts strong .rot, rejects downgrade/self-loop, dedups ek.p256, keeps INV8', async function(){
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'}), p384 = await SEA.pair(), p521 = await SEA.pair(null, {curve: 'P-521'});
        // Valid 2nd rotation: P-384 -> P-521
        await putRaw(g, '~'+p384.pub, 'rot', p521.pub, p384);
        var rot384 = await new Promise(function(ok){ g.get('~'+p384.pub).get('rot').once(ok) });
        expect(rot384).to.be(p521.pub);

        // Downgrade P-384 -> P-256, P-521 -> P-384, and self-loop P-384 -> P-384 MUST be rejected
        await putRaw(g, '~'+p384.pub, 'rot', p256.pub, p384);
        await putRaw(g, '~'+p384.pub, 'rot', p384.pub, p384);
        var rotStill = await new Promise(function(ok){ g.get('~'+p384.pub).get('rot').once(ok) });
        expect(rotStill).to.be(p521.pub);
        expect(await SEA.opt.rot(p384.pub, p521.pub)).to.be(false);
        await putRaw(g, '~'+p521.pub, 'rot', p384.pub, p521);
        expect(g._.graph['~'+p521.pub] && g._.graph['~'+p521.pub].rot).to.be(undefined);

        // Re-pointing ~<pub256>.rot directly to P-521 routes legacy reads straight to P-521
        await putRaw(g, '~'+p256.pub, 'msg', 'old256', p256);
        await putRaw(g, '~'+p521.pub, 'msg', 'fresh521', p521);
        await putRaw(g, '~'+p256.pub, 'rot', p521.pub, p256);
        var vFrom256 = await new Promise(function(ok){ g.user(p256.pub).get('msg').once(ok) });
        expect(vFrom256).to.be('fresh521');

        // INV8: query starting on P-521 NEVER falls back to P-384 or P-256
        await putRaw(g, '~'+p384.pub, 'only384', 'no-leak', p384);
        var vFrom521 = await new Promise(function(ok){
          var done;
          g.user(p521.pub).get('only384').once(function(v){ if(!done){ done = 1; ok(v) } });
          setTimeout(function(){ if(!done){ done = 1; ok(undefined) } }, 180);
        });
        expect(vFrom521).to.be(undefined);

        // Dedup + sort of ek.p256 in create() when carrying forward legacy pairs
        var p256b = await SEA.pair(null, {curve: 'P-256'});
        var alias = 'dedup_' + String.random(6), pass = 'pass-' + String.random(8), u = g.user();
        var ack = await new Promise(function(ok){ u.create(alias, pass, ok, {already: 1, p256: [p256b, p256, p256b], check: false}) });
        expect(ack.err).to.not.be.ok();
        await wait(80);
        var authRaw = await new Promise(function(ok){ g.get('~'+ack.pub).get('auth').once(ok) });
        var auth = JSON.parse(authRaw);
        var ek = await SEA.decrypt(auth.ek, await SEA.work(pass, auth.s));
        expect(ek.p256.length).to.be(2);
        expect(ek.p256[0].pub < ek.p256[1].pub).to.be(true);
        u.leave();

        // Also test P-384 -> Ed25519 rotation (Item E: match title)
        if(sup.Ed25519){
          var ed = await SEA.pair(null, {curve: 'Ed25519'});
          var p384b = await SEA.pair();
          await putRaw(g, '~'+p384b.pub, 'rot', ed.pub, p384b);
          var rotEd = await new Promise(function(ok){ g.get('~'+p384b.pub).get('rot').once(ok) });
          expect(rotEd).to.be(ed.pub);
        }

        // Real PQ signing key (ML-DSA-65) uniform SEA.pair() + SEA.sign() + SEA.verify() + .rot acceptance (zero hardcoded table!)
        if(sup['ML-DSA-65']){
          var mlPair = await SEA.pair(null, {curve: 'ML-DSA-65'});
          expect(mlPair && mlPair.pub && mlPair.pub.indexOf('ML-DSA-65.')).to.be(0);
          var mlSig = await SEA.sign('pq-uniform', mlPair);
          expect(await SEA.verify(mlSig, mlPair.pub)).to.be('pq-uniform');
          expect(await SEA.opt.rot(mlPair.pub, p384.pub)).to.be(true);
          expect(await SEA.opt.rot(mlPair.pub, p256.pub)).to.be(true);
          // Wire .rot to ML-DSA-65 accepted by SEA.check
          var p256c = await SEA.pair(null, {curve: 'P-256'});
          await putRaw(g, '~'+p256c.pub, 'rot', mlPair.pub, p256c);
          var rotMl = await new Promise(function(ok){ g.get('~'+p256c.pub).get('rot').once(ok) });
          expect(rotMl).to.be(mlPair.pub);
        }
      });

      it('Paths out of S2_DUAL: leave() clears at.old, rollback/downgrade is blocked (irreversible), and post-migration auth(pair256) warns only', async function(){
        var g = fresh(), alias = 'exit_' + String.random(6), pass = 'pass-' + String.random(8);
        var leg = await mk256(g, alias, pass, async function(g, u){
          await new Promise(function(ok){ u.get('k').put('old-k', function(){ ok() }) });
        });
        var u = g.user();
        await new Promise(function(ok){ u.auth(alias, pass, ok) });
        var newPub = u.is.pub;
        expect(u._.old).to.be(leg.pair.pub);
        await new Promise(function(ok){ u.get('k').put('new-k', function(){ ok() }) });
        await wait(80);

        // 1. leave() transitions to S2_LOGGED_OUT & clears u.is, u._.sea, u._.old
        u.leave();
        expect(u.is).to.be(undefined);
        expect(u._.sea).to.be(undefined);
        expect(u._.old).to.be(undefined);

        // 2. Rollback attempts (clear .rot or downgrade .rot to P-256 or delete ~<newPub> from ~@alias) are ALL blocked
        await putRaw(g, '~'+leg.pair.pub, 'rot', null, leg.pair);
        await putRaw(g, '~'+leg.pair.pub, 'rot', '', leg.pair);
        await putRaw(g, '~'+leg.pair.pub, 'rot', leg.pair.pub, leg.pair);
        var rotAfter = await new Promise(function(ok){ g.get('~'+leg.pair.pub).get('rot').once(ok) });
        expect(rotAfter).to.be(newPub);

        var pDel = {}; pDel['~@'+alias] = {_: {'#': '~@'+alias, '>': {}}};
        pDel['~@'+alias]._[">"]['~'+newPub] = Gun.state() + 100;
        pDel['~@'+alias]['~'+newPub] = null;
        g.on('in', {'#': String.random(9), put: pDel});
        await wait(80);
        expect(g._.graph['~@'+alias]['~'+newPub]).to.eql({'#': '~'+newPub});

        // 3. Post-migration auth(oldPair256) logs warning, does not overwrite .rot, and reads on ~<old256> still favor ~<newPub>
        var logs = [], orig = Gun.log;
        Gun.log = function(){ logs.push([].slice.call(arguments).join(' ')); return orig.apply(this, arguments) };
        try{
          await new Promise(function(ok){ u.auth(leg.pair, ok) });
          expect(u.is.pub).to.be(leg.pair.pub);
          expect(logs.some(function(l){ return /P-256|migrate|rot/i.test(l) })).to.be(true);
        } finally { Gun.log = orig }
        var readVal = await new Promise(function(ok){ g.user(leg.pair.pub).get('k').once(ok) });
        expect(readVal).to.be('new-k');
        u.leave();

        // 4. Re-login with alias+pass returns directly to S2_DUAL on ~<newPub> (never re-enters S1_MIGRATE)
        var at2 = await new Promise(function(ok){ u.auth(alias, pass, ok) });
        expect(at2.err).to.not.be.ok();
        expect(u.is.pub).to.be(newPub);
        u.leave();
      });
      it('enforces opt-in SEA.opt.len & SEA.opt.p256_prune caps while allowing >10KB payloads & long souls by default (Items F & G)', async function(){
        // Default unlimited: >10KB field migrates cleanly without double-wrapping, and long subpath souls work
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'}), p384 = await SEA.pair();
        var big = 'B'.repeat(12000);
        await putRaw(g, '~'+p256.pub, 'big', big, p256);
        expect(SEA.opt.pub('~' + p384.pub + '/' + 'x'.repeat(9000))).to.be(p384.pub);
        await SEA.opt.move(g, p256, p384);
        await wait(120);
        var gotBig = await new Promise(function(ok){ g.get('~'+p384.pub).get('big').once(ok) });
        expect(gotBig).to.be(big);

        // Opt-in SEA.opt.len cap works when configured by app dev
        var huge = '~P-384.' + 'A'.repeat(9000) + '.B';
        var origLen = SEA.opt.len;
        SEA.opt.len = 8192;
        try{
          expect(SEA.opt.pub(huge)).to.be(undefined);
          expect(await SEA.opt.rot(huge.slice(1), 'x')).to.be(false);
        } finally { SEA.opt.len = origLen }

        // Opt-in SEA.opt.p256_prune caps work when configured by app dev
        var g2 = fresh(), p2 = await SEA.pair(null, {curve: 'P-256'}), p3 = await SEA.pair();
        await putRaw(g2, '~'+p2.pub, 'd0', {'#': '~'+p2.pub+'/d0'}, p2);
        await putRaw(g2, '~'+p2.pub+'/d0', 'val', 'd0-ok', p2);
        await putRaw(g2, '~'+p2.pub+'/d0', 'd1', {'#': '~'+p2.pub+'/d1'}, p2);
        await putRaw(g2, '~'+p2.pub+'/d1', 'd2', {'#': '~'+p2.pub+'/d2'}, p2);
        await putRaw(g2, '~'+p2.pub+'/d2', 'leaf', 'too-deep', p2);
        var origPrune = SEA.opt.p256_prune;
        SEA.opt.p256_prune = {deep: 1, max: 10};
        try{ await SEA.opt.move(g2, p2, p3) }finally{ SEA.opt.p256_prune = origPrune }
        await wait(120);
        expect(g2._.graph['~'+p3.pub+'/d0']).to.be.ok();
        expect(g2._.graph['~'+p3.pub+'/d2']).to.be(undefined); // stopped at opt-in depth cap

        // Shared DAG child that fails under cap MUST NOT be linked as a cycle back-edge on second parent
        var g3 = fresh(), p2d = await SEA.pair(null, {curve: 'P-256'}), p3d = await SEA.pair();
        await putRaw(g3, '~'+p2d.pub, 'p1', {'#': '~'+p2d.pub+'/shared'}, p2d);
        await putRaw(g3, '~'+p2d.pub, 'p2', {'#': '~'+p2d.pub+'/shared'}, p2d);
        await putRaw(g3, '~'+p2d.pub+'/shared', 'v', 'x', p2d);
        await SEA.opt.move(g3, p2d, p3d, {max: 1});
        await wait(120);
        expect(g3._.graph['~'+p3d.pub] && g3._.graph['~'+p3d.pub].p1).to.be(undefined);
        expect(g3._.graph['~'+p3d.pub] && g3._.graph['~'+p3d.pub].p2).to.be(undefined);
      });
    });

    // --- Fuzz & Prototype-Pollution Safety ---
    describe('Fuzz & prototype-pollution safety', function(){
      it('fuzzes SEA.opt.pub & .rot check without crashing or polluting Object.prototype', async function(){
        var g = fresh(), p256 = await SEA.pair(null, {curve: 'P-256'});
        var fuzz = [
          '', '~', '~~', '~@', '~@a', '~P-', '~P-384.', '~P-384.a', '~P-384.a.', '~P-0.a.b',
          '~__proto__.a.b', '~constructor.prototype', '~toString.valueOf',
          '~' + 'A'.repeat(4096) + '.' + 'B'.repeat(4096),
          '~P-384.' + 'x'.repeat(200) + '.' + 'y'.repeat(200),
          '~Ed25519', '~Ed25519.', '~Ed25519.a', '~Ed25519.!!!bad', '~Ed25519.~evil',
          null, undefined, 0, NaN, {}, [], {__proto__: {polluted: 1}}
        ];
        for(var i = 0; i < fuzz.length; i++){
          var v = fuzz[i];
          SEA.opt.pub(v);
          expect(await SEA.opt.rot('string' === typeof v ? v.replace(/^~/, '') : v, p256.pub)).to.be(false);
          await putRaw(g, '~'+p256.pub, 'rot', v, p256);
        }
        expect(({}).polluted).to.be(undefined);
        expect(Object.prototype.polluted).to.be(undefined);
      });
    });
  });
});

}());

;(function(){
  if(typeof require !== 'function' || typeof window !== 'undefined'){ return }
  var expect = require('../expect');
  var http = require('http');
  var fs = require('fs');
  var os = require('os');
  var path = require('path');
  var cp = require('child_process');
  var Gun = root.Gun || require('../../gun');
  var SEA = Gun.SEA || require('../../sea');

  function wait(ms){ return new Promise(function(ok){ setTimeout(ok, ms || 80) }) }
  function once(chain, ms){
    return new Promise(function(ok){
      var done;
      chain.once(function(v){ if(!done){ done = 1; ok(v) } });
      setTimeout(function(){ if(!done){ done = 1; ok(undefined) } }, ms || 1500);
    });
  }
  async function startRelay(){
    require('../../lib/wire');
    var srv = http.createServer(function(req, res){ res.end('ok') });
    await new Promise(function(ok){ srv.listen(0, '127.0.0.1', ok) });
    var port = srv.address().port;
    var relay = Gun({web: srv, radisk: false, localStorage: false, multicast: false, axe: false});
    var url = 'http://127.0.0.1:' + port + '/gun';
    return {srv: srv, relay: relay, url: url, close: function(){ try{ srv.closeAllConnections && srv.closeAllConnections(); srv.close() }catch(e){} }};
  }
  function mkPeer(url){
    return Gun({peers: [url], radisk: false, localStorage: false, multicast: false, axe: false});
  }
  async function mk256OnPeer(peer, alias, pass, extra){
    var pair = await SEA.pair(null, {curve: 'P-256'});
    var salt = String.random(64), proof = await SEA.work(pass, salt);
    var ek = await SEA.encrypt({priv: pair.priv, epriv: pair.epriv}, proof, null, {raw: 1});
    var u = peer.user();
    await new Promise(function(ok){ u.auth(pair, ok) });
    peer.get('~' + pair.pub).put({pub: pair.pub, epub: pair.epub, alias: alias, auth: JSON.stringify({ek: ek, s: salt})});
    var lk = {}; lk['~' + pair.pub] = {'#': '~' + pair.pub};
    peer.get('~@' + alias).put(lk);
    await wait(150);
    if(extra){ await extra(u) }
    await wait(150);
    u.leave();
    return pair;
  }

  describe('SEA PQ Multi-Peer Relay Realism', function(){
    this.timeout(20000);

    it('unmigrated legacy P-256 user on Peer A is readable by Peer B over a real relay without hanging', async function(){
      var r = await startRelay();
      try{
        var pA = mkPeer(r.url), pB = mkPeer(r.url);
        await wait(250);
        var pair = await SEA.pair(null, {curve: 'P-256'});
        var uA = pA.user();
        await new Promise(function(ok){ uA.auth(pair, ok) });
        uA.get('note').put('legacy-alive');
        await wait(300);
        uA.leave();

        var t0 = Date.now();
        var v = await once(pB.user(pair.pub).get('note'), 2000);
        expect(v).to.be('legacy-alive');
        expect(Date.now() - t0 < 1500).to.be(true);
      } finally { r.close() }
    });

    it('migration on Peer A syncs .rot & R5 data through relay; the same owner on a fresh device Peer B (knows alias+pass) reads via old pub (incl. missing-on-new fallback) and logs into new P-384', async function(){
      var r = await startRelay();
      try{
        var pA = mkPeer(r.url);
        await wait(250);
        var alias = 'mpa_' + String.random(6), pass = 'pw-' + String.random(8);
        var oldPair = await mk256OnPeer(pA, alias, pass, async function(u){
          u.get('bio').put('old-bio');
          u.get('deep').get('k').put('old-deep');
        });
        await wait(250);

        var uA = pA.user();
        var atA = await new Promise(function(ok){ uA.auth(alias, pass, ok) });
        expect(atA.err).to.not.be.ok();
        var newPub = uA.is.pub;
        expect(newPub.split('.')[0]).to.be('P-384');
        await wait(450);
        uA.get('bio').put('new-bio');
        await wait(300);

        var st = Gun.state();
        var sg = await SEA.sign({'#': '~' + oldPair.pub, '.': 'onlyOld', ':': 'from-256', '>': st}, oldPair, null, {raw: 1});
        var fput = {}; fput['~' + oldPair.pub] = {_: {'#': '~' + oldPair.pub, '>': {onlyOld: st}}, onlyOld: JSON.stringify({':': 'from-256', '~': sg.s})};
        r.relay.on('in', {'#': String.random(9), put: fput});
        await wait(150);

        var pB = mkPeer(r.url);
        await wait(250);
        expect(await once(pB.get('~' + oldPair.pub).get('rot'))).to.be(newPub);
        expect(await once(pB.user(oldPair.pub).get('bio'))).to.be('new-bio');
        expect(await once(pB.user(oldPair.pub).get('deep').get('k'))).to.be('old-deep');
        expect(await once(pB.user(oldPair.pub).get('onlyOld'))).to.be('from-256');

        var uB = pB.user();
        var atB = await new Promise(function(ok){ uB.auth(alias, pass, ok) });
        expect(atB.err).to.not.be.ok();
        expect(uB.is.pub).to.be(newPub);
        uA.leave(); uB.leave();
      } finally { r.close() }
    });

    it('two-device race over relay: the same owner (alias+pass) on fresh device Peer B adopts existing ~<rot> from relay instead of minting duplicate, and concurrent logins converge', async function(){
      var r = await startRelay();
      try{
        var pA = mkPeer(r.url);
        await wait(250);
        var alias = 'mpr_' + String.random(6), pass = 'pw-' + String.random(8);
        var oldPair = await mk256OnPeer(pA, alias, pass);
        await wait(250);

        var uA = pA.user();
        await new Promise(function(ok){ uA.auth(alias, pass, ok) });
        var pubA = uA.is.pub;
        await wait(400);

        if(r.relay._.graph['~@' + alias]){ delete r.relay._.graph['~@' + alias]['~' + pubA] }
        var pB = mkPeer(r.url);
        await wait(250);
        expect(pB._.graph['~' + pubA]).to.be(undefined);
        var uB = pB.user();
        var atB = await new Promise(function(ok){ uB.auth(alias, pass, ok) });
        expect(atB.err).to.not.be.ok();
        expect(uB.is.pub).to.be(pubA);

        var alias2 = 'mpr2_' + String.random(6), pass2 = 'pw-' + String.random(8);
        var old2 = await mk256OnPeer(pA, alias2, pass2);
        await wait(250);
        var pC = mkPeer(r.url), pD = mkPeer(r.url);
        await wait(250);
        var uC = pC.user(), uD = pD.user();
        await Promise.all([
          new Promise(function(ok){ uC.auth(alias2, pass2, ok) }),
          new Promise(function(ok){ uD.auth(alias2, pass2, ok) })
        ]);
        expect(uC.is.pub.split('.')[0]).to.be('P-384');
        expect(uD.is.pub.split('.')[0]).to.be('P-384');
        await wait(400);
        var rotFinal = await once(r.relay.get('~' + old2.pub).get('rot'));
        expect(rotFinal === uC.is.pub || rotFinal === uD.is.pub).to.be(true);
        uA.leave(); uB.leave(); uC.leave(); uD.leave();
      } finally { r.close() }
    });

    it('forged .rot (wrong key & wildcard cert) pushed over wire from Peer E is rejected by Relay and Peer B', async function(){
      var r = await startRelay();
      try{
        var pA = mkPeer(r.url), pB = mkPeer(r.url), pE = mkPeer(r.url);
        await wait(250);
        var victim = await SEA.pair(null, {curve: 'P-256'}), eve = await SEA.pair(), eveTarget = await SEA.pair();
        var uA = pA.user();
        await new Promise(function(ok){ uA.auth(victim, ok) });
        uA.get('safe').put('yes');
        await wait(250);
        uA.leave();

        var st1 = Gun.state();
        var sg1 = await SEA.sign({'#': '~' + victim.pub, '.': 'rot', ':': eveTarget.pub, '>': st1}, eve, null, {raw: 1});
        var m1 = {}; m1['~' + victim.pub] = {_: {'#': '~' + victim.pub, '>': {rot: st1}}, rot: JSON.stringify({':': eveTarget.pub, '~': sg1.s})};
        pE.on('out', {'#': String.random(9), put: m1});

        var cert = await SEA.certify('*', '*', victim);
        var pc = ('string' === typeof cert && 'SEA' === cert.slice(0, 3)) ? JSON.parse(cert.slice(3)) : cert;
        var st2 = Gun.state() + 10;
        var sg2 = await SEA.sign({'#': '~' + victim.pub, '.': 'rot', ':': eveTarget.pub, '>': st2}, eve, null, {raw: 1});
        var m2 = {}; m2['~' + victim.pub] = {_: {'#': '~' + victim.pub, '>': {rot: st2}}, rot: JSON.stringify({':': eveTarget.pub, '~': sg2.s, '+': pc, '*': eve.pub})};
        pE.on('out', {'#': String.random(9), put: m2});

        await wait(350);
        expect(r.relay._.graph['~' + victim.pub] && r.relay._.graph['~' + victim.pub].rot).to.be(undefined);
        expect(pB._.graph['~' + victim.pub] && pB._.graph['~' + victim.pub].rot).to.be(undefined);
      } finally { r.close() }
    });

    it('legacy child peer running HEAD sea.js interoperates over relay with migrated Peer A without breaking', async function(){
      var r = await startRelay();
      var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gunpqu-leg-'));
      try{
        var headSea = fs.readFileSync(path.resolve(__dirname, 'sea.old.js'));
        fs.writeFileSync(path.join(tmpDir, 'sea.js'), headSea);
        fs.symlinkSync(path.resolve(__dirname, '../../gun.js'), path.join(tmpDir, 'gun.js'));
        fs.symlinkSync(path.resolve(__dirname, '../../lib'), path.join(tmpDir, 'lib'));
        var nm = path.resolve(__dirname, '../../node_modules'); // npm sea.js needs @peculiar/webcrypto
        if(!fs.existsSync(nm)){ try{ nm = require.resolve('@peculiar/webcrypto'); nm = nm.slice(0, nm.lastIndexOf('/node_modules/') + 13) }catch(e){} }
        fs.symlinkSync(nm, path.join(tmpDir, 'node_modules'));

        var pA = mkPeer(r.url);
        await wait(250);
        var alias = 'leg_' + String.random(6), pass = 'pw-' + String.random(8);
        var oldPair = await mk256OnPeer(pA, alias, pass, async function(u){
          u.get('hello').put('from-legacy');
        });
        await wait(250);

        var uA = pA.user();
        await new Promise(function(ok){ uA.auth(alias, pass, ok) });
        uA.get('hello').put('from-p384');
        await wait(400);

        var childCode = [
          "var Gun = require(" + JSON.stringify(path.join(tmpDir, 'gun.js')) + ");",
          "require(" + JSON.stringify(path.join(tmpDir, 'lib/yson.js')) + ");",
          "require(" + JSON.stringify(path.join(tmpDir, 'lib/wire.js')) + ");",
          "require(" + JSON.stringify(path.join(tmpDir, 'sea.js')) + ");",
          "var g = Gun({peers: [" + JSON.stringify(r.url) + "], WebSocket: globalThis.WebSocket, radisk: false, localStorage: false, multicast: false, axe: false});",
          "setTimeout(function(){",
          "  g.user(" + JSON.stringify(oldPair.pub) + ").get('hello').once(function(v){",
          "    var u = g.user();",
          "    u.auth(" + JSON.stringify(oldPair) + ", function(ack){",
          "      console.log(JSON.stringify({hello: v, authErr: ack && ack.err || null, pub: u.is && u.is.pub}));",
          "      process.exit(0);",
          "    });",
          "  });",
          "}, 300);",
          "setTimeout(function(){ console.log(JSON.stringify({timeout: 1})); process.exit(1); }, 8000);"
        ].join('\n');
        var out = await new Promise(function(ok, no){ cp.execFile(process.execPath, ["-e", childCode], {encoding: "utf8", timeout: 10000}, function(err, stdout, stderr){ err ? no(new Error((err.message||err) + " | OUT:" + stdout + " | ERR:" + stderr)) : ok(stdout) }) });
        var lines = out.trim().split('\n');
        var res = JSON.parse(lines[lines.length - 1]);
        expect(res.hello).to.be('from-legacy');
        expect(res.authErr).to.be(null);
        expect(res.pub).to.be(oldPair.pub);

        var pB = mkPeer(r.url);
        await wait(250);
        expect(await once(pB.user(oldPair.pub).get('hello'))).to.be('from-p384');
        uA.leave();
      } finally {
        fs.rmSync(tmpDir, {recursive: true, force: true});
        r.close();
      }
    });
  });
}());

