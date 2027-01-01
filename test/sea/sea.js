var root;
var Gun;
(function(){
  var env;
  if(typeof global !== 'undefined'){ env = global }
  if(typeof window !== 'undefined'){ env = window }
  root = env.window? env.window : global;
  try{ env.window && root.localStorage && root.localStorage.clear() }catch(e){}
  //try{ indexedDB.deleteDatabase('radatatest') }catch(e){}
  if(root.Gun){
    root.Gun = root.Gun;
    root.Gun.TESTING = true;
  } else {
    try{ require('fs').unlinkSync('data.json') }catch(e){}
    try{ require('../../lib/fsrm')('radatatest') }catch(e){}
    root.Gun = require('../../gun');
    root.Gun.TESTING = true;
    require('../../lib/store');
    require('../../lib/rfs');
  }

  try{ var expect = global.expect = require("../expect") }catch(e){}

  if(!root.Gun.SEA){
    require('../../sea.js');
  }
  if(typeof require === 'function'){
    require('./pq.js');
  }
}(this));


;(function(){
Gun = root.Gun
var SEA = Gun.SEA
if(!SEA){ return }
var lag; try{ lag = require('../lag'); }catch(e){}
lag = lag || (root && root.lag) || { ms: function(n){ return n }, wait: function(n){ return new Promise(function(ok){ setTimeout(ok, n) }) } };

describe('SEA', function(){
  this.timeout(1000 * 9);
  var user;
  var gun;
  var pub;

  var prep = async function(d,k, n,s){ return {'#':s,'.':k,':': await SEA.opt.parse(d),'>':Gun.state.is(n, k)} }; // shim for old - prep for signing.
  var pack = function(d,cb,k, n,s){ return new Promise(function(res, rej){ SEA.opt.pack(d, function(r){ res(r) }, k,n,s) }) }; // make easier to upgrade test, cb to await
  describe('Utility', function(){
    it('deleting old SEA tests (may take long time)', function(done){
        done(); // Mocha doesn't print test until after its done, so show this first.
    });
    it('deleted', function(done){
        this.timeout(60 * 1000);
        if(!Gun.window){ return done() }
        if('undefined' == typeof indexedDB || !indexedDB){ return done() } indexedDB.deleteDatabase('radatatest').onsuccess = function(e){ done() }
    });
    /*it('generates aeskey from jwk', function(done) { // DEPRECATED!!!
      console.log("WARNING: THIS DOES NOT WORK IN BROWSER!!!! NEEDS FIX");
      SEA.opt.aeskey('x','x').then(k => {
        //console.log("DATA", k.data);
        expect(k.data.toString('base64')).to.be('Xd6JaIf2dUybFb/jpEGuSAbfL96UABMR4IvxEGIuC74=')
        done()
      })
    })*/
    it('quickstart', function(done){
      SEA.pair(function(pair){
      SEA.encrypt('hello self', pair, function(enc){
      SEA.sign(enc, pair, function(data){
      SEA.verify(data, pair.pub, function(msg){
      SEA.decrypt(msg, pair, function(dec){
      expect(dec).to.be('hello self');
      SEA.work(dec, pair, function(proof){
      SEA.work('hello self', pair, function(check){
      expect(proof).to.be(check);
      SEA.pair(function(alice){
      SEA.pair(function(bob){
      SEA.secret(bob.epub, alice, function(aes){
      SEA.encrypt('shared data', aes, function(enc){
      SEA.secret(alice.epub, bob, function(aes){
      SEA.decrypt(enc, aes, function(dec){
      expect(dec).to.be('shared data');
      done();
      });});});});});});});});});});});});});
    })

    it('quickwrong', function(done){
      SEA.pair(function(alice){
      SEA.pair(function(bob){
      SEA.sign('asdf', alice, function(data){
      SEA.verify(data, bob.pub, function(msg){
      expect(msg).to.be(undefined);
      SEA.verify(data.slice(0,20)+data.slice(21), alice.pub, function(msg){
      expect(msg).to.be(undefined);
      SEA.encrypt('secret', alice, function(enc){
      SEA.decrypt(enc, bob, function(dec){
      expect(dec).to.be(undefined);
      SEA.decrypt(enc.slice(0,20)+enc.slice(21), alice, function(dec){
      expect(dec).to.be(undefined);
      done();
      });});});});});});});});
    })

    it('types', function(done){
      var pair, s, v;
      SEA.pair(function(pair){
      SEA.sign(null, pair, function(s){
      SEA.verify(s, pair, function(v){
      expect(null).to.be(v);
      SEA.sign(true, pair, function(s){
      SEA.verify(s, pair, function(v){
      expect(true).to.be(v);
      SEA.sign(false, pair, function(s){
      SEA.verify(s, pair, function(v){
      expect(false).to.be(v);
      SEA.sign(0, pair, function(s){
      SEA.verify(s, pair, function(v){
      expect(0).to.be(v);
      SEA.sign(1, pair, function(s){
      SEA.verify(s, pair, function(v){
      expect(1).to.be(v);
      SEA.sign(1.01, pair, function(s){
      SEA.verify(s, pair, function(v){
      expect(1.01).to.be(v);
      SEA.sign('', pair, function(s){
      SEA.verify(s, pair, function(v){
      expect('').to.be(v);
      SEA.sign('a', pair, function(s){
      SEA.verify(s, pair, function(v){
      expect('a').to.be(v);
      SEA.sign([], pair, function(s){
      SEA.verify(s, pair, function(v){
      expect([]).to.eql(v);
      SEA.sign([1], pair, function(s){
      SEA.verify(s, pair, function(v){
      expect([1]).to.eql(v);
      SEA.sign({}, pair, function(s){
      SEA.verify(s, pair, function(v){
      expect({}).to.eql(v);
      SEA.sign({a:1}, pair, function(s){
      SEA.verify(s, pair, function(v){
      expect({a:1}).to.eql(v);
      SEA.sign(JSON.stringify({a:1}), pair, function(s){
      SEA.verify(s, pair, function(v){
      expect({a:1}).to.eql(v);
      done();
      });});});});});});});});});});});});});});});});});});});});});});});});});});});
    })

    it('atypes', function(done){
      var pair, s, v;
      SEA.pair(function(pair){
      SEA.encrypt(null, pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect(null).to.be(v);
      SEA.encrypt(true, pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect(true).to.be(v);
      SEA.encrypt(false, pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect(false).to.be(v);
      SEA.encrypt(0, pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect(0).to.be(v);
      SEA.encrypt(1, pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect(1).to.be(v);
      SEA.encrypt(1.01, pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect(1.01).to.be(v);
      SEA.encrypt('', pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect('').to.be(v);
      SEA.encrypt('a', pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect('a').to.be(v);
      SEA.encrypt([], pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect([]).to.eql(v);
      SEA.encrypt([1], pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect([1]).to.eql(v);
      SEA.encrypt({}, pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect({}).to.eql(v);
      SEA.encrypt({a:1}, pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect({a:1}).to.eql(v);
      SEA.encrypt(JSON.stringify({a:1}), pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect({a:1}).to.eql(v);
      done();
      });});});});});});});});});});});});});});});});});});});});});});});});});});});
    })
    
    it('decrypt skipParse preserves string payloads', async function(){
      var pair = await SEA.pair();
      var values = [
        '[hello there]',
        '{"a":1}',
        'true',
        '1',
        '[]'
      ];

      for(var i = 0; i < values.length; i++){
        var enc = await SEA.encrypt(values[i], pair);
        var dec = await SEA.decrypt(enc, pair, null, {skipParse: true});
        expect(dec).to.be(values[i]);
      }
    });

    it('auto parse was a mistake - @nsreed', async function(){
      var p = await SEA.pair();
      var v = '[hi]';
      var e = await SEA.encrypt(v,p);
      var r = await SEA.decrypt(e,p);
      expect(r).to.be(v);
      var s = await SEA.sign(v,p);
      var d = await SEA.verify(s,p);
      expect(d).to.be(v);
      //expect(v).to.be(r);
    });

    /*it('DOESNT DECRYPT SCIENTIFIC NOTATION', function(done){
      var pair, s, v;
      SEA.pair(function(pair){
      SEA.encrypt('4e2', pair, function(s){
      SEA.decrypt(s, pair, function(v){
      expect(400).to.be(v);
      done();
      });});});
    })*/
    
    it('legacy', function(done){ (async function(){
      var pw = 'test123';
      // https://cdn.jsdelivr.net/npm/gun@0.9.99999/sea.js !
      var old = JSON.parse(atob("eyJfIjp7IiMiOiJ+TkJhdDdKeUk0REw1ZDlPMEZNbWVFN0RacVZRZUVPblhKcldycDVUUGlyMC5PckV6WVIwc3h0NHRtV0tiajFQdHRaeW1HUmdyc1FVVDNHaTk1UE9vMUdBIiwiPiI6eyJwdWIiOjEsImFsaWFzIjoxLCJlcHViIjoxLCJhdXRoIjoxfX0sInB1YiI6Ik5CYXQ3SnlJNERMNWQ5TzBGTW1lRTdEWnFWUWVFT25YSnJXcnA1VFBpcjAuT3JFellSMHN4dDR0bVdLYmoxUHR0WnltR1JncnNRVVQzR2k5NVBPbzFHQSIsImFsaWFzIjoiU0VBe1wibVwiOlwiXFxcImJvYlxcXCJcIixcInNcIjpcIt4uXFx1MDAwNCpbcECT/sxe83eYe/M+bmBF+q5dQr7eYELndMJkXFx1MDAwYlxcbtFu6HNWUKh6XFxyfrWqwcRcXHUwMDE1e3BMv2poWlxcYktcXHUwMDEzZ5H/Z5VcIn0iLCJlcHViIjoiU0VBe1wibVwiOlwiXFxcIkdJUGY2dl8zeV9DZUpQMWtFZkt2OWpmZ3QwT2ZGeDRycHBKS01wSE9MLVEuTmM2dElDUlpwbGwxMG45V2NsRzhXNC1tdDFXZnI2cmh3c0JyN1pRTlduY1xcXCJcIixcInNcIjpcIlxcdTAwMTZcXHUwMDAwzVxcdTAwMGahrvVcXHUwMDBm9y77iP1V3IhkWOajKMxcXHUwMDEy/VxcdTAwMDHN+VxcbozxNWRcXHUwMDA1Zej5XFx1MDAwMpSOXFx1MDAwNny4IclB+lxcdTAwMWTgoXnR8S1OyuZcXHUwMDAx9PqwXFxiXFx1MDAwMFF3XCJ9IiwiYXV0aCI6IlNFQXtcIm1cIjpcIntcXFwiZWtcXFwiOlxcXCJTRUF7XFxcXFxcXCJjdFxcXFxcXFwiOlxcXFxcXFwiXFxcXFxcXFx1MDAwMGvAI6W0L03DwFxcXFxcXFxcdTAwMDZcXFxcXFxcXHUwMDA0ZibqQdE0XFxcXFxcXFx1MDAxY4VvtTZcXFxcXFxcXG7xXfBcXFxcXFxcXHUwMDAzo5xcXFxcXFxcXHUwMDE3XFxcXFxcXFx1MDAwMf9PXFxcXFxcXFx1MDAxMJhnXFxcXFxcXFx1MDAwNccti2pifouBhtu7qcw4/mPs1SHS4uyBTo1RTuReXFxcXFxcXFx1MDAxMK9W4clcXFxcXFxcXHUwMDBmYt1oSIRcXFxcXFxcXHUwMDE4PF5gxoRS2UYtV/1LwHn1SlxcXFxcXFxcXFxcXFxcXFyYuFU3cUVf09/AXFxcXFxcXFx1MDAwZlxcXFxcXFxcdTAwMDRQN8RlXFxcXFxcXFx1MDAwNlxcXFxcXFxcdTAwMGXM4G3fXFxcXFxcXFx1MDAxZt+eRoV9XFxcXFxcXCIsXFxcXFxcXCJpdlxcXFxcXFwiOlxcXFxcXFwiVU5Lv+Zko1xcXFxcXFxcdTAwMDOt1ET2JHhcXFxcXFxcXHUwMDE1/1xcXFxcXFwiLFxcXFxcXFwic1xcXFxcXFwiOlxcXFxcXFwiz0VOO9GwaJlcXFxcXFxcIn1cXFwiLFxcXCJzXFxcIjpcXFwiZ0F4TFJpa2dEakIzbXJDNGpucUFRak5NNEZXemF0a1Eyb2xDR2Z5TTc2amg3azNEUzAyRlp1MEV1eWg2RGFITlxcXCJ9XCIsXCJzXCI6XCKze+BcXHUwMDBilPlcXHUwMDA2z1srodVcXHUwMDA0P1xcXCJcXFwib2rndUadtqJcXHUwMDE2bFtf0PSvJNdcXHUwMDE2Y71nnlxcdTAwMWOZXFx1MDAwN1xcdTAwMTlcXHUwMDE36NZcXHUwMDA0Uk7DQK/y/oixrIr1XFx1MDAxZnVcXHUwMDE3oCBhXCJ9In0="));
      var okey = {"pub":"NBat7JyI4DL5d9O0FMmeE7DZqVQeEOnXJrWrp5TPir0.OrEzYR0sxt4tmWKbj1PttZymGRgrsQUT3Gi95POo1GA","epub":"GIPf6v_3y_CeJP1kEfKv9jfgt0OfFx4rppJKMpHOL-Q.Nc6tICRZpll10n9WclG8W4-mt1Wfr6rhwsBr7ZQNWnc","priv":"leIA-BOFLECsOOdT_B8B0s1Ii0VHZZGlHz8q_dK-xLs","epriv":"1BTJpYdwSLesrtuB7pYQdsrFHsxKSJ-d9PXt2qp6NyQ"}
      var auth = await SEA.verify(old.auth, old.pub);
      var proof = await SEA.work(pw, auth.s, null, {encode: 'utf8'});
      var dec = await SEA.decrypt(auth.ek, proof, null);
      expect(dec.priv).to.be(okey.priv);
      expect(dec.epriv).to.be(okey.epriv);

      var gun = Gun({super: true}), tmp = old._['#'];
      var graph = {};
      gun._.graph[tmp] = graph[tmp] = old;
      var alias = await SEA.verify(old.alias, false);
      expect(alias).to.be('bob');
      alias = Gun.state.ify({}, tmp, 1, {'#': tmp}, tmp = '~@'+alias);
      graph[tmp] = alias;
      gun._.graph[tmp] = alias;//gun.on('test', {$: gun, put: graph});
      var use = gun.user();
      use.auth('bob', 'test123', function(ack){
        expect(ack.err).to.not.be.ok();
        done();
      });
    }())});
    
    it('legacy []', function(done){ (async function(){
      var pw = 'test123';
      // https://cdn.jsdelivr.net/npm/gun@0.9.99999/sea.js !
      var old = JSON.parse(atob("eyJfIjp7IiMiOiJ+VThkS0dySFJhX01sMFZ1YlR5OUZBYTlQS1ZlYlh0eTFjS05zWWxnYjduNC5QeVd5cUVVb0ZpYVduUElOV0Nad0xBbzFobjN1MldPWTU3SzZHZnpsNjhVIiwiPiI6eyJwdWIiOjE1NDY5MDI1MDQ5NzksImFsaWFzIjoxNTQ2OTAyNTA0OTc5LCJlcHViIjoxNTQ2OTAyNTA0OTc5LCJhdXRoIjoxNTQ2OTAyNTA0OTc5fX0sInB1YiI6IlU4ZEtHckhSYV9NbDBWdWJUeTlGQWE5UEtWZWJYdHkxY0tOc1lsZ2I3bjQuUHlXeXFFVW9GaWFXblBJTldDWndMQW8xaG4zdTJXT1k1N0s2R2Z6bDY4VSIsImFsaWFzIjoiU0VBe1wibVwiOltcIn5VOGRLR3JIUmFfTWwwVnViVHk5RkFhOVBLVmViWHR5MWNLTnNZbGdiN240LlB5V3lxRVVvRmlhV25QSU5XQ1p3TEFvMWhuM3UyV09ZNTdLNkdmemw2OFVcIixcImFsaWFzXCIsXCJhbGljZVwiLDE1NDY5MDI1MDQ5NzldLFwic1wiOlwienpuaGtIZjhZdFpZM2lGd3FVd0lJUldMTjhZMmlHbmNkcnVTaStGNDNmU1BLYWpSZlI0VzhXVHM4bElSMDBndGJmTWJxS0NjQkpGN3VNSkdGRC9WV2c9PVwifSIsImVwdWIiOiJTRUF7XCJtXCI6W1wiflU4ZEtHckhSYV9NbDBWdWJUeTlGQWE5UEtWZWJYdHkxY0tOc1lsZ2I3bjQuUHlXeXFFVW9GaWFXblBJTldDWndMQW8xaG4zdTJXT1k1N0s2R2Z6bDY4VVwiLFwiZXB1YlwiLFwiRkRzM1VvNTNFZEp6eFNocEpDaVctRGZPQ3lUS0M2U3cxeS1PZVJxam5ZRS5xVGdyYTlFQk1maEpNdVlMVmNaejRZYklLRm85enNBMHpMcV82dEVPMHI0XCIsMTU0NjkwMjUwNDk3OV0sXCJzXCI6XCJPZzRVVjY4OTluSjE4dC9ybWVnV0lkdnNqN01KaEpFc29ranZYQmdteVVRUXVNVjFTdnh4cXJqOFoyV1o2Q25XSkZnTlVDbEVYYWxuMURjUFE3M1R6UT09XCJ9IiwiYXV0aCI6IlNFQXtcIm1cIjpbXCJ+VThkS0dySFJhX01sMFZ1YlR5OUZBYTlQS1ZlYlh0eTFjS05zWWxnYjduNC5QeVd5cUVVb0ZpYVduUElOV0Nad0xBbzFobjN1MldPWTU3SzZHZnpsNjhVXCIsXCJhdXRoXCIsXCJ7XFxcImVrXFxcIjpcXFwiU0VBe1xcXFxcXFwiY3RcXFxcXFxcIjpcXFxcXFxcIi94ZnNPdVNkQUtrNkJiR00zbUV6MnVlSjI3Y0tJNThYMEtUL1FsaExSZXpWcjRkNzVZb2M5QlZNRjkzejl4QXI4N080S2FDNjJUWGVoeERQN0FFa2V4N1paaEpYL2hsVm9kK1FIcVFaaUZMK2lVQzFvL2hpUEJGWElBZmtINGRrcklGOFdqcEVaU3NIVmRSOVRhY2ZzbTB3aHN5NGJXN1ZLSEUySGc9PVxcXFxcXFwiLFxcXFxcXFwiaXZcXFxcXFxcIjpcXFxcXFxcIjhWekduTStEc1lTUktIU3Z4cSszTGc9PVxcXFxcXFwiLFxcXFxcXFwic1xcXFxcXFwiOlxcXFxcXFwibVVSSlJ4TzUvdXM9XFxcXFxcXCJ9XFxcIixcXFwic1xcXCI6XFxcImE1SlA3VFpuVE9jYjEwMGJOejlscEU4dnpqcUE3TWl0NHcwN3pjQTdIOFV0bml1WnVHSmdpZnNNQlFNSGdRdE5cXFwifVwiLDE1NDY5MDI1MDQ5NzldLFwic1wiOlwiSGFzMytJaHFEZTYyN016cElXZVE1cVFrZ2NOMlk3WHRpNGw0TFU3T2JyaktxSlBnSllrVWE2bk9YdlRmQkFzV1BPVzVnemh4Q2RPVGNFQm5icWlpWXc9PVwifSJ9"));
      var okey = {"pub":"U8dKGrHRa_Ml0VubTy9FAa9PKVebXty1cKNsYlgb7n4.PyWyqEUoFiaWnPINWCZwLAo1hn3u2WOY57K6Gfzl68U","epub":"FDs3Uo53EdJzxShpJCiW-DfOCyTKC6Sw1y-OeRqjnYE.qTgra9EBMfhJMuYLVcZz4YbIKFo9zsA0zLq_6tEO0r4","priv":"jMy7WfcldJ4esZEijAj4LTb99smtY_H0yKJLemJl2HI","epriv":"1DszMh-85pGTPLYtRunG-Q-xB78AE4k07PPkbedYYwk"}

      var gun = Gun({super: true}), tmp = old._['#'];//Gun.node.soul(old);
      var graph = {};
      gun._.graph[tmp] = graph[tmp] = old;
      var alias = SEA.opt.unpack(await SEA.verify(old.alias, false), 'alias', old);
      expect(alias).to.be('alice');
      alias = Gun.state.ify({}, tmp, 1, {'#': tmp}, tmp = '~@'+alias);
      gun._.graph[tmp] = graph[tmp] = alias;
      //gun.on('test', {$: gun, put: graph});
      var use = gun.user();
      use.auth('alice', 'test123', function(ack){
        expect(ack.err).to.not.be.ok();
        done();
      });
    }())})

    it('JSON escape', function(done){ (async function(){
      var plain = "hello world";
      var json = JSON.stringify({hello:'world'});

      var n1 = Gun.state.ify({}, 'key', 1, plain, 'soul');
      var n2 = Gun.state.ify({}, 'key', 1, json, 'soul');
      var tmp = await prep(plain, 'key', n1, 'soul');
      expect(tmp[':']).to.be("hello world");
      tmp = await prep(json, 'key', n2, 'soul');
      expect(tmp[':'].hello).to.be("world");
      tmp = SEA.opt.unpack(tmp);
      expect(tmp.hello).to.be("world");
      done();
    }())});

    it('double sign', function(done){ (async function(){
      var pair = await SEA.pair();
      var sig = await SEA.sign('hello world', pair);
      var dup = await SEA.sign(sig, pair);
      expect(dup).to.be(sig);

      var json = JSON.stringify({hello:'world'});
      var n1 = Gun.state.ify({}, 'key', 1, json, 'soul');
      var sig = await SEA.sign(await prep(json, 'key', n1, 'soul'), pair, null, {raw:1 , check: await pack(json, 'key', n1, 'soul')});
      var dup = await SEA.sign(await prep(sig, 'key', n1, 'soul'), pair, null, {raw:1 , check: await pack(sig, 'key', n1, 'soul')});
      expect(dup).to.be.eql(sig);

      var json = JSON.stringify({hello:'world'});
      var n1 = Gun.state.ify({}, 'key', 1, json, 'soul');
      var bob = await SEA.pair();
      var sig = await SEA.sign(await prep(json, 'key', n1, 'soul'), bob, null, {raw:1 , check: await pack(json, 'key', n1, 'soul')});
      var dup = await SEA.sign(await prep(sig, 'key', n1, 'soul'), pair, null, {raw:1 , check: await pack(sig, 'key', n1, 'soul')});
      expect(dup).to.not.be.eql(sig);

      var json = JSON.stringify({hello:'world'});
      var bob = await SEA.pair();
      var sig = await SEA.sign(json, bob);
      var dup = await SEA.sign(sig, pair);
      expect(dup).to.not.be.eql(sig);
      done();
    }())})
  });

  describe('User', function(){
    var gun = Gun(), gtmp;

    it('test', function(done){
      var g = Gun();
      user = g.user();
      var gid;
      SEA.pair(function(p){
        user.is = user._.sea = p;
        gtmp = gid = 'test~'+p.pub;
        g.get(gid).put({yo: 'hi'}, async function(ack){
          var data = await SEA.opt.parse(g._.graph[gid].yo);
          expect(data[':']).to.be('hi');
          expect(data['~']).to.be.ok();
          g.get(gid).get('yo').once(function(r){
            expect(r).to.be('hi');
            user.leave();
            done();
          })
        })
      })
    });

    it('is instantiable', function(done){
      user.leave();
      user = gun.user();
      done();
    })

    it('register users', function(done){
      user.create('carl', 'testing123', function(ack){
        pub = '~'+ack.pub;
        expect(ack.err).to.not.be.ok();
        done();
      })
    });

    it('login users', function(done){
      user.auth('carl', 'testing123', function(ack){
        expect(ack.err).to.not.be.ok();
        done()
      })
    })

    describe('auth retry bounds', function(){
      [
        {name: 'default', retries: undefined},
        {name: 'zero', retries: 0},
        {name: 'one', retries: 1},
        {name: 'negative', retries: -1},
        {name: 'fractional', retries: 0.5},
        {name: 'infinite', retries: Infinity}
      ].forEach(function(test){
        it('finishes for '+test.name+' retries', function(done){
          this.timeout(5000);
          var retryGun = Gun({file: false});
          retryGun.user().auth('missing-'+test.name, 'testing123', function(ack){
            expect(ack.err).to.be.ok();
            done();
          }, {retries: test.retries});
        });
      });
    });

    it('logout, login via {pub}', function(done){
      var pub = user.is.pub;
      user.leave();
      user.auth({pub:pub}, 'testing123', function(ack){
        expect(ack.err).to.not.be.ok();
        done();
      })
    })

    it('save data', function(done){
      user.get('a').get('b').put(0, function(ack){
        expect(ack.err).to.not.be.ok();
        done();
      });
    })
    it('read data', function(done){
      user.get('a').get('b').once(function(data){
        expect(data).to.be(0);
        done();
      });
    })

    it('save json', function(done){
      user.get('a').get('c').put(JSON.stringify({hello:'world'}), function(ack){
        expect(ack.err).to.not.be.ok();
        done();
      });
    })

    it('read json', function(done){
      user.get('a').get('c').once(function(data){
        expect(data).to.be(JSON.stringify({hello:'world'}));
        done();
      });
    })

    it('save & read encrypt', function(done){
      SEA.encrypt('hi', user._.sea, function(data){
        var is = data.slice();
        user.get('a').get('d').put(data, function(ack){
          expect(ack.err).to.not.be.ok();
          setTimeout(function(){
            user.get('a').get('d').once(function(data){
              expect(data).to.be(is);
              done();
            });
          })
        });
      })
    })

    it('refresh login', function(done){
      this.timeout(9000);
      setTimeout(function(){
        gun = Gun();
        user = gun.user();
        user.auth('carl', 'testing123', function(ack){
          expect(ack.err).to.not.be.ok();
          done()
        })
      }, 800);
    })

    it('gun put JSON', function(done){
      gun.get('x').get('y').put(JSON.stringify({hello:'world'}), function(ack){
        expect(ack.err).to.not.be.ok();
        done();
      });
    })

    it('gun get JSON', function(done){
      gun.get('x').get('y').once(function(data){
        expect(data).to.be(JSON.stringify({hello:'world'}));
        done();
      });
    })

    it('set user ref should be found', function(done){
      var gun = Gun();
      var user = gun.user();
      var msg = {what: 'hello world'};
      user.create('zach', 'password');
      gun.on('auth', function(){
        var ref = user.get('who').get('all').set(msg);
        user.get('who').get('said').set(ref);
        user.get('who').get('said').map().once(function(data){
          //console.log("*****", data);
          expect(data.what).to.be.ok();
          done();
        })
      })
    });

    it('set user ref null override', function foo(done){
      this.timeout(9000);
      var gun = Gun();
      //user.leave();
      var user = gun.user();
      var msg = {what: 'hello world'};
      user.create('xavier', 'password');
      gun.on('auth', function(){
        //console.log(1);
        if(done.a){ return } done.a = 1;
        var ref = user.get('who').get('all').set(msg, A);
        var stub = user.get('stub').put({});
        function A(){
          //console.log(2);
          user.get('who').put(stub, B);
          function B(){
            //console.log(3);
            var tmp = ref._.has || ref._.soul;
            user.get('who').get('all').get(tmp).put({boom: 'ah'}, C);
            function C(){
              //console.log(4);
              user.get('who').get('all').map().once(function(data){
                //console.log(5);
                expect(data).to.be.ok();
                expect(data.what).to.not.be.ok();
                done();
              });
            }
          }
        };
      });
    });

    it("User's nodes must be signed when on user scope!", function(done) {
      /// https://github.com/amark/gun/issues/850
      /// https://github.com/amark/gun/issues/616
      this.timeout(9000);
      var gun = Gun();
      var user = gun.user();
      user.create('xavier2', 'password2');
      gun.on('auth', function(){
        user.get("testauthed").get("arumf").set({"this": "is", "an": {"obj2": "again2"}}, function(ack) {
          var notsigned = [];
          //Gun.obj.map(gun._.graph, function(v,k) {
          Object.keys(gun._.graph).forEach(function(k,v){ v = gun._.graph[k]; 
            if (k[0]==='~' || k.indexOf('~', 1)!==-1) { return; } /// ignore '~pubkey' and '~@alias'
            notsigned.push(k);
          });
          expect(notsigned.length).to.be(0); /// all souls must have to be suffixed with the user's pubkey.
          done();
        });
      });
    });

    describe('predictable souls', function(){
      var alice = {
        "pub": "sT1s6lOaUgia5Aiy_Qg_Z4ubCCVFDyGVJsi-i0VmKJI.UTmwQrcKxkHfw0lFK2bkVDaYbd4_2T1Gj-MONFMostM",
        "priv": "HUmmMsaphGuOsUHAGGg9HHrYOA5FCrsueY6QexE79AE",
        "epub": "MIPYx3rdRJbJSvtan0ruwIjMYaB5W7t42MJ4U1Y2jsk.HFNKa-LoIp5MPI-KFXZhvANjhAxL8dzgXWzLVhewtuk",
        "epriv": "7X9rN1NxDYi9jtNU7daIA33__KYEIw3bN5amI-Rc5sw"
      };
      it("user's", function(done){
        var gun = Gun();
        gun.on('auth', function(){
          gun.user().get('z').get('y').get('x').put({c: {b: {a: 1}}}, function(ack){setTimeout(function(){
            if(done.c){ return } done.c = 1;
            var g = gun._.graph;
            var p = '~'+alice.pub+'/';
            //console.log(p, g);
            expect(g[p+'z']).to.be.ok();
            expect(g[p+'z/y']).to.be.ok();
            expect(g[p+'z/y/x']).to.be.ok();
            expect(g[p+'z/y/x/c']).to.be.ok();
            expect(g[p+'z/y/x/c/b']).to.be.ok();
            done();
          },200)});
        });
        gun.user().auth(alice);
      });

      it('user mix', function(done){
        var gun = Gun();
        gun.on('auth', async function(){
          if(done.a){ return } done.a = 1;
          var c = 0, go = function(){ check(++c) }
          var ref = gun.user().get('zasdf').put({a: 9}, go);
          //ref._.REF = 'ref!';
          //console.only.i=1;console.log("=================");
          var at = gun.user().get('zfdsa').get('y').get('x').get('c').put(ref, go);
          //ref._.DAT = 'dat!';
          at.get('foo').get('bar').put('yay', go);
          ref.get('foo').get('ah').put(1, go);
          function check(){
            if(c !== 4){ return }
            setTimeout(function(){
            if(done.c){ return } done.c = 1;
            var g = gun._.graph;
            var p = '~'+alice.pub;
            //console.log(g);
            expect(Object.keys(g[p]).sort()).to.be.eql(['_', 'zasdf', 'zfdsa'].sort());
            expect(Object.keys(g[p+'/zasdf']).sort()).to.be.eql(['_', 'a', 'foo'].sort());
            expect(Object.keys(g[p+'/zasdf/foo']).sort()).to.be.eql(['_', 'bar', 'ah'].sort());
            expect(Object.keys(g[p+'/zfdsa']).sort()).to.be.eql(['_', 'y'].sort());
            expect(Object.keys(g[p+'/zfdsa/y']).sort()).to.be.eql(['_', 'x'].sort());
            expect(Object.keys(g[p+'/zfdsa/y/x']).sort()).to.be.eql(['_', 'c'].sort());
            expect(g[p+'/zfdsa'].y.indexOf('/zfdsa/y"') > 0).to.be.ok();
            expect(g[p+'/zfdsa/y'].x.indexOf('/zfdsa/y/x"') > 0).to.be.ok();
            expect(g[p+'/zfdsa/y/x'].c.indexOf('/zasdf"') > 0).to.be.ok();
            done();
          },100)};
        });
        gun.user().auth(alice);
      });
      
      it('user thread', function(done){
        // grr this doesn't properly replicate the issue I saw before
        var gun = Gun();
        gun.on('auth', async function(){
          if(done.a){ return } done.a = 1;
          var to = gun.user().get('pchat').get('their.pub');
          var enc = await SEA.encrypt('hi', 'secret');
          var msg = { msg: enc };
          to.get('2020').put(msg, function(){
            if(done.c){ return } done.c = 1;
            var g = gun._.graph;
            var p = '~'+alice.pub+'/';
            //console.log(p, Object.keys(g[p+'pchat/their.pub/2020']||{}).sort());
            expect(Object.keys(g[p+'pchat/their.pub/2020']).sort()).to.be.eql(['_', 'msg'].sort());
            expect(g[p+'2020']).to.not.be.ok();
            done();
          });
        });
        gun.user().auth(alice);
      });
    });

    describe('node', function(){
      var u;
      if(''+u === typeof process){ return }
      console.log("REMEMBER TO RUN mocha test/sea/nodeauth !!!!");
    });

  });

  describe('CERTIFY', function () {
    var gun = Gun()
    var user = gun.user()

    it('Certify: Simple', function(done){(async function(){
      var alice = await SEA.pair()
      var bob = await SEA.pair()
      var dave = await SEA.pair()
      var cert = await SEA.certify(bob, {"*": "private"}, alice)
      
      user.leave()
      user.auth(bob, () => {
        var data = Gun.state().toString(36)
        gun.get("~" + alice.pub)
          .get("private")
          .get("asdf")
          .get("qwerty")
          .put(data, () => {
            // Bob reads
            gun.get("~" + alice.pub)
            .get("private")
            .get("asdf")
            .get("qwerty").once(_data=>{
              expect(_data).to.be(data)
              user.leave()
              // everyone reads
              gun.get("~" + alice.pub)
              .get("private")
              .get("asdf")
              .get("qwerty").once(_data=>{
                expect(_data).to.be(data)
                user.auth(dave, () => {
                  // Dave reads
                  gun.get("~" + alice.pub)
                  .get("private")
                  .get("asdf")
                  .get("qwerty").once(_data=>{
                    expect(_data).to.be(data)
                    user.leave()
                    done()
                  })
                })
              })
            })
          }, { opt: { cert } })
      })
    }())})

    it('Certify: Attack', function(done){(async function(){
      var alice = await SEA.pair()
      var bob = await SEA.pair()
      var cert = await SEA.certify(bob, {"*": "private"}, alice);
      
      user.leave()
      user.auth(bob, () => {
        var data = Gun.state().toString(36)
        gun.get("~" + alice.pub)
          .get("wrongway")
          .get("asdf")
          .get("qwerty")
          .put(data, ack => {
            expect(ack.err).to.be.ok()
            user.leave()
            done()
          }, { opt: { cert } })
      })
    }())})

    it('Certify: Public inbox', function(done){(async function(){
      var alice = await SEA.pair()
      var bob = await SEA.pair()
      var cert = await SEA.certify('*', [{"*": "test", "+": "*"}, {"*": "inbox", "+": "*"}], alice)
      user.leave()
      user.auth(bob, () => {
        var data = Gun.state().toString(36)
        gun.get("~" + alice.pub)
          .get("inbox")
          .get(user.is.pub)
          .put(data, ack => {
            expect(ack.err).to.not.be.ok()
            user.leave()
            done()
          }, { opt: { cert } })
      })
    }())});

    it('Certify: Expiry', function(done){(async function(){
      var alice = await SEA.pair()
      var bob = await SEA.pair()
      var cert = await SEA.certify(bob, {"*": "private"}, alice, null, {
        expiry: Gun.state() - 100, // expired 100 milliseconds ago
      })

      user.leave()
      user.auth(bob, () => {
        var data = Gun.state().toString(36)
        gun.get("~" + alice.pub)
          .get("private")
          .get("asdf")
          .get("qwerty")
          .put(data, ack => {
            expect(ack.err).to.be.ok()
            user.leave()
            done()
          }, { opt: { cert } })
      })
    }())})

    it('Certify: Path or Key must contain Certificant Pub', function(done){(async function(){
      var alice = await SEA.pair()
      var bob = await SEA.pair()
      var cert = await SEA.certify(bob, {"*": "private", "+": "*"}, alice)

      user.leave()
      user.auth(bob, () => {
        var data = Gun.state().toString(36)
        gun.get("~" + alice.pub)
          .get("private")
          .get('wrongway')
          .put(data, ack => {
            expect(ack.err).to.be.ok()
            gun.get("~" + alice.pub)
            .get("private")
            .get(bob.pub)
            .get('today')
            .put(data, ack => {
              expect(ack.err).to.not.be.ok()
              gun.get("~" + alice.pub)
              .get("private")
              .get(bob.pub)
              .get('today')
              .once(_data => {
                expect(_data).to.be(data)
                user.leave();
                done()
              })
            }, { opt: { cert } })
          }, { opt: { cert } })
      })
    }())})

    it('Certify: Advanced - Block', function(done){(async function(){
      var alice = await SEA.pair()
      var dave = await SEA.pair()
      var bob = await SEA.pair()
      var cert = await SEA.certify(bob, {"*": "private"}, alice, null, {
        expiry: Gun.state() + 5000, // expires in 5 seconds
        block: 'block' // path to block in Alice's graph
      })

      // Alice points her block to Dave's graph
      await user.auth(alice)
      if (user.is) {
        await user.get('block').put({'#': '~'+dave.pub+'/block'});
        await user.leave()
      }

      // Dave logins, he adds Bob to his block, which is connected to the certificate that Alice issued for Bob
      await user.auth(dave)
      if (user.is) {
        await user.get('block').get(bob.pub).put(true)
        await user.leave()
      }

      // Bob logins and tries to hack Alice
      await user.auth(bob)
      if (user.is) {
        var data = Gun.state().toString(36)
        gun.get("~" + alice.pub)
            .get("private")
            .get("asdf")
            .get("qwerty")
            .put(data, ack => {
              expect(ack.err).to.be.ok()
              user.leave()
              done()
            }, { opt: { cert } })
      }
    }())})

    it("Certify: Thanks @MiniTurtle - Reject '*' without certificate", function(done){(async function(){
      var alice = await SEA.pair()
      var mallory = await SEA.pair()
      var peer = Gun({ file: false, radisk: false, localStorage: false })
      var soul = '~' + alice.pub + '/secret'

      var sendRaw = function(key, state, valObj){
        return new Promise(function(resolve){
          var id = 'reject-nocert-' + key + '-' + Math.random().toString(36).slice(2)
          var settled = false
          var doneOnce = function(res){
            if (settled) return
            settled = true
            resolve(res)
          }
          peer.on('in', function(m){
            if (!settled && m && m['@'] === id) {
              this.off()
              doneOnce({ err: m.err })
            }
            this.to.next(m)
          })
          peer.on('out', function(m){
            if (!settled && m && m['#'] === id) {
              this.off()
              doneOnce({ err: null })
            }
            this.to.next(m)
          })
          peer.on('in', {
            '#': id,
            put: { [soul]: { _: { '#': soul, '>': { [key]: state } }, [key]: JSON.stringify(valObj) } }
          })
        })
      }

      var s1 = Gun.state()
      var sig1 = await SEA.sign({ '#': soul, '.': 'noCert', ':': 'HACK1', '>': s1 }, mallory, null, { raw: 1 })
      var r1 = await sendRaw('noCert', s1, { ':': 'HACK1', '~': sig1.s, '*': mallory.pub })
      expect(r1.err).to.be.ok()

      var s2 = Gun.state()
      var sig2 = await SEA.sign({ '#': soul, '.': 'emptyCert', ':': 'HACK2', '>': s2 }, mallory, null, { raw: 1 })
      var r2 = await sendRaw('emptyCert', s2, { ':': 'HACK2', '~': sig2.s, '+': {}, '*': mallory.pub })
      expect(r2.err).to.be.ok()

      var s3 = Gun.state()
      var sig3 = await SEA.sign({ '#': soul, '.': 'partialCert', ':': 'HACK3', '>': s3 }, mallory, null, { raw: 1 })
      var r3 = await sendRaw('partialCert', s3, { ':': 'HACK3', '~': sig3.s, '+': { m: 'x' }, '*': mallory.pub })
      expect(r3.err).to.be.ok()

      expect((peer._.graph[soul] || {}).noCert).to.be(undefined)
      expect((peer._.graph[soul] || {}).emptyCert).to.be(undefined)
      expect((peer._.graph[soul] || {}).partialCert).to.be(undefined)
      done()
    }().catch(done))})

    it("Certify: Thanks @MiniTurtle - Verify inbound certified write on peer", function(done){(async function(){
      var alice = await SEA.pair()
      var bob = await SEA.pair()
      var peer = Gun({ file: false, radisk: false, localStorage: false })
      var cert = await SEA.certify(bob, { '*': 'private' }, alice, null, { raw: 1 })
      var soul = '~' + alice.pub + '/private'
      var state = Gun.state()
      var sig = await SEA.sign({ '#': soul, '.': 'msg', ':': 'HELLO_BOB', '>': state }, bob, null, { raw: 1 })

      var res = await new Promise(function(resolve){
        var id = 'cert-inbound-' + Math.random().toString(36).slice(2)
        var settled = false
        var doneOnce = function(r){
          if (settled) return
          settled = true
          resolve(r)
        }
        peer.on('in', function(m){
          if (!settled && m && m['@'] === id) {
            this.off()
            doneOnce({ err: m.err })
          }
          this.to.next(m)
        })
        peer.on('out', function(m){
          if (!settled && m && m['#'] === id) {
            this.off()
            doneOnce({ err: null })
          }
          this.to.next(m)
        })
        peer.on('in', {
          '#': id,
          put: {
            [soul]: {
              _: { '#': soul, '>': { msg: state } },
              msg: JSON.stringify({ ':': 'HELLO_BOB', '~': sig.s, '+': cert, '*': bob.pub })
            }
          }
        })
      })

      expect(res.err).to.not.be.ok()
      expect((peer._.graph[soul] || {}).msg).to.be.ok()
      peer.get(soul).get('msg').once(function(val){
        expect(val).to.be('HELLO_BOB')
        done()
      })
    }().catch(done))})

    it("Certify: Thanks @MiniTurtle - Reject forged certificate, stolen certificate, tampered payload, and non-string '*'", function(done){(async function(){
      /*
attacker = await SEA.pair();
ws = new WebSocket('ws://localhost:8765/gun');
state = Date.now();
R = Math.random().toString(36).slice(2, 9);
attack = async (id, soul, key, value) => {
    id += R;
    sig = await SEA.sign({ '#': soul, '.': key, ':': value, '>': state }, attacker, null, { raw: 1 });
    signed = JSON.stringify({ ':': value, '~': sig.s, '*': attacker.pub });
    ws.send(JSON.stringify({ '#': id, put: { [soul]: { _: { '#': soul, '>': { [key]: state } }, [key]: signed } } }));
  };
setTimeout(async function(){
  await attack('sh', '~PMLMoTE_QIG5LolAaZ1Tdpj14zTT-SHF7jslWxfRPrA.nzK2RiHPVUrwJMckjge9t8r8B9ktHFVHnlaCaUpRFjc/said', 'mwr1u59itSufqvw', 'HACKED');
},999);
      */
      var alice = await SEA.pair()
      var bob = await SEA.pair()
      var mallory = await SEA.pair()
      var peer = Gun({ file: false, radisk: false, localStorage: false })
      var bobCert = await SEA.certify(bob, { '*': 'private' }, alice, null, { raw: 1 })
      var forgedCert = await SEA.certify(mallory, { '*': 'private' }, mallory, null, { raw: 1 })
      var publicCert = await SEA.certify('*', { '*': 'private' }, alice, null, { raw: 1 })
      var privSoul = '~' + alice.pub + '/private'
      var ownSoul = '~' + alice.pub + '/own'

      var sendRaw = function(soul, key, state, valObj){
        return new Promise(function(resolve){
          var id = 'cert-sec-' + key + '-' + Math.random().toString(36).slice(2)
          var settled = false
          var doneOnce = function(res){
            if (settled) return
            settled = true
            resolve(res)
          }
          peer.on('in', function(m){
            if (!settled && m && m['@'] === id) {
              this.off()
              doneOnce({ err: m.err })
            }
            this.to.next(m)
          })
          peer.on('out', function(m){
            if (!settled && m && m['#'] === id) {
              this.off()
              doneOnce({ err: null })
            }
            this.to.next(m)
          })
          peer.on('in', {
            '#': id,
            put: { [soul]: { _: { '#': soul, '>': { [key]: state } }, [key]: JSON.stringify(valObj) } }
          })
        })
      }

      // 1. Forged certificate signed by Mallory
      var s1 = Gun.state()
      var sig1 = await SEA.sign({ '#': privSoul, '.': 'forged', ':': 'BAD1', '>': s1 }, mallory, null, { raw: 1 })
      var r1 = await sendRaw(privSoul, 'forged', s1, { ':': 'BAD1', '~': sig1.s, '+': forgedCert, '*': mallory.pub })
      expect(r1.err).to.be.ok()
      expect((peer._.graph[privSoul] || {}).forged).to.be(undefined)

      // 2. Stolen certificate (issued to Bob, used by Mallory)
      var s2 = Gun.state()
      var sig2 = await SEA.sign({ '#': privSoul, '.': 'stolen', ':': 'BAD2', '>': s2 }, mallory, null, { raw: 1 })
      var r2 = await sendRaw(privSoul, 'stolen', s2, { ':': 'BAD2', '~': sig2.s, '+': bobCert, '*': mallory.pub })
      expect(r2.err).to.be.ok()
      expect((peer._.graph[privSoul] || {}).stolen).to.be(undefined)

      // 3. Valid certificate & '*' = Bob, but message signed by Mallory
      var s3 = Gun.state()
      var sig3 = await SEA.sign({ '#': privSoul, '.': 'tampered', ':': 'BAD3', '>': s3 }, mallory, null, { raw: 1 })
      var r3 = await sendRaw(privSoul, 'tampered', s3, { ':': 'BAD3', '~': sig3.s, '+': bobCert, '*': bob.pub })
      expect(r3.err).to.be.ok()
      expect((peer._.graph[privSoul] || {}).tampered).to.be(undefined)

      // 4. Non-string '*' object bypassed string checks
      var s4 = Gun.state()
      var sig4 = await SEA.sign({ '#': privSoul, '.': 'objStar', ':': 'BAD4', '>': s4 }, bob, null, { raw: 1 })
      var r4 = await sendRaw(privSoul, 'objStar', s4, { ':': 'BAD4', '~': sig4.s, '+': publicCert, '*': { pub: bob.pub } })
      expect(r4.err).to.be.ok()
      expect((peer._.graph[privSoul] || {}).objStar).to.be(undefined)

      // 5. Owner write without cert succeeds via owner pub; spurious '*' without '+' is rejected
      var s5 = Gun.state()
      var sig5 = await SEA.sign({ '#': ownSoul, '.': 'own', ':': 'ALICE_OWN', '>': s5 }, alice, null, { raw: 1 })
      var r5 = await sendRaw(ownSoul, 'own', s5, { ':': 'ALICE_OWN', '~': sig5.s })
      expect(r5.err).to.not.be.ok()

      var s6 = Gun.state()
      var sig6 = await SEA.sign({ '#': ownSoul, '.': 'ownWithStar', ':': 'ALICE_OWN_STAR', '>': s6 }, alice, null, { raw: 1 })
      var r6 = await sendRaw(ownSoul, 'ownWithStar', s6, { ':': 'ALICE_OWN_STAR', '~': sig6.s, '*': mallory.pub })
      expect(r6.err).to.be.ok()
      expect((peer._.graph[ownSoul] || {}).ownWithStar).to.be(undefined)

      peer.get(ownSoul).get('own').once(function(v1){
        expect(v1).to.be('ALICE_OWN')
        done()
      })
    }().catch(done))})

  });

  describe('Proto-faith & wire isolation', function () {
    function makeGun(useYson, opt){
      opt = Object.assign({ radisk: false, rfs: false, localStorage: false, multicast: false, axe: false, peers: [], WebSocket: function(){} }, opt || {})
      opt.parseAsync = function(t, cb, r){
        if(useYson && JSON.parseAsync){ return JSON.parseAsync(t, cb, r) }
        var u; try{ cb(u, JSON.parse(t, r)) }catch(e){ cb(e) }
      }
      opt.stringifyAsync = function(v, cb, r, s){
        if(useYson && JSON.stringifyAsync){ return JSON.stringifyAsync(v, cb, r, s) }
        var u; try{ cb(u, JSON.stringify(v, r, s)) }catch(e){ cb(e) }
      }
      return Gun(opt)
    }

    it('SEA proto-faith isolation across Alice <-> relay <-> Bob over pure wire JSON strings', function(done){
      var hasOwn = Object.prototype.hasOwnProperty
      function cleanup(){
        delete Object.prototype.faith
        delete Object.prototype._
        delete Object.prototype.hello
        delete Object.prototype.was
        delete Object.hello
        delete Object._
        delete Object.was
        delete Object.prototype.toString.hello
        delete Object.prototype.toString._
        delete Object.prototype.toString.was
      }
      function unpackVal(rawVal){
        var shown = rawVal
        if('string' === typeof rawVal){
          try{
            var parsed = JSON.parse(rawVal)
            if(parsed && hasOwn.call(parsed, ':')){ shown = parsed[':'] }
          }catch(e){}
        }
        return shown
      }

      function runFlow(useYson, cb){
        var aliceValue = 'alice-original-secret', bobValue = 'bob-overwrite', aliceKey = 'secret'
        var lsKey = 'lS_data_proto_faith_' + useYson + '_' + String.random(6)
        var lsStore = {}
        var ls = {
          getItem: function(k){ return hasOwn.call(lsStore, k) ? lsStore[k] : null },
          setItem: function(k, v){ lsStore[k] = v },
          removeItem: function(k){ delete lsStore[k] }
        }

        var relay = makeGun(useYson, { faith: true })
        var prevTesting = Gun.TESTING, alice
        Gun.TESTING = false
        try{
          alice = makeGun(useYson, { file: lsKey, localStorage: ls, faith: false })
        }finally{
          Gun.TESTING = prevTesting
        }

        var rMesh = relay._.opt.mesh, aMesh = alice._.opt.mesh
        var aliceSent = [], bobSent = []
        var relayToAlice = { id: 'p_alice_' + String.random(4), wire: { readyState: 1, OPEN: 1, send: function(raw){ setTimeout(function(){ aMesh.hear(raw, aliceToRelay) }, 0) } } }
        var aliceToRelay = { id: 'p_relay_' + String.random(4), wire: { readyState: 1, OPEN: 1, send: function(raw){ aliceSent.push(raw); setTimeout(function(){ rMesh.hear(raw, relayToAlice) }, 0) } } }
        var bobPeer = { id: 'p_bob_' + String.random(4), wire: { readyState: 1, OPEN: 1, send: function(raw){ bobSent.push(raw) } } }
        rMesh.hi(relayToAlice)
        aMesh.hi(aliceToRelay)
        rMesh.hi(bobPeer)

        SEA.pair().then(function(alicePair){
          var aliceSoul = '~' + alicePair.pub + '/vault'
          var relayReplaced = null, aliceReplaced = null, seenOriginal = false

          relay._.on('put', function(msg){
            this.to.next(msg)
            var p = msg && msg.put
            if(!p || p['#'] !== aliceSoul || p['.'] !== aliceKey){ return }
            var shown = unpackVal(p[':'])
            if(('' + shown).indexOf(bobValue) !== -1 || shown !== aliceValue){
              relayReplaced = relayReplaced || ('Relay watcher saw: ' + JSON.stringify(p[':']))
            }
          })

          alice.user().auth(alicePair, function(ack){
            if(ack && ack.err){ return cb(new Error('Alice auth failed: ' + ack.err)) }

            alice._.on('put', function(msg){
              this.to.next(msg)
              var p = msg && msg.put
              if(!p || p['#'] !== aliceSoul || p['.'] !== aliceKey){ return }
              var shown = unpackVal(p[':'])
              if(('' + shown).indexOf(bobValue) !== -1 || shown !== aliceValue){
                aliceReplaced = aliceReplaced || ('Alice watcher saw: ' + JSON.stringify(p[':']))
              }
            })

            alice.user().get('vault').get(aliceKey).on(function(data){
              if(data === aliceValue){
                seenOriginal = true
                return
              }
              if(undefined !== data){
                aliceReplaced = aliceReplaced || ('Alice live .on() saw: ' + JSON.stringify(data))
              }
            })

            alice.user().get('vault').get(aliceKey).put(aliceValue)

            var tries = 0
            ;(function waitSeed(){
              var rNode = relay._.graph[aliceSoul]
              var rRaw = rNode && rNode[aliceKey]
              var inRelay = ('' + (rRaw || '')).indexOf(aliceValue) !== -1
              var inLS = (lsStore[lsKey] || '').indexOf(aliceValue) !== -1
              if(!seenOriginal || !inRelay || !inLS){
                if(++tries > 150){
                  return cb(new Error('Seed timeout: seen=' + seenOriginal + ' inRelay=' + inRelay + ' inLS=' + inLS))
                }
                return setTimeout(waitSeed, 20)
              }

              setTimeout(function(){
                var s = Gun.state(), ts = +new Date
                var rawDupProto = '{"#":"__proto__","put":{"dup_proto_probe":{"_":{"#":"dup_proto_probe",">":{"ok":' + s + '}},"ok":1}}}'
                var rawProtoSoul = '{"#":"bob_proto_' + ts + '","put":{"__proto__":{"_":{"#":"__proto__",">":{"faith":' + s + ',"hello":' + s + '}},"faith":true,"hello":"world"}}}'
                var rawCtorSoul = '{"#":"bob_ctor_' + ts + '","put":{"constructor":{"_":{"#":"constructor",">":{"hello":' + s + '}},"hello":"world"}}}'
                var rawToStrSoul = '{"#":"bob_tostr_' + ts + '","put":{"toString":{"_":{"#":"toString",">":{"hello":' + s + '}},"hello":"world"}}}'

                try{
                  rMesh.hear(rawDupProto, bobPeer)
                  rMesh.hear(rawProtoSoul, bobPeer)
                  rMesh.hear(rawCtorSoul, bobPeer)
                  rMesh.hear(rawToStrSoul, bobPeer)
                }catch(e){}

                setTimeout(function(){
                  var s2 = Gun.state()
                  var rawOverwriteRelay = '{"#":"bob_ow_r_' + ts + '","put":{"' + aliceSoul + '":{"_":{"#":"' + aliceSoul + '",">":{"' + aliceKey + '":' + s2 + '}},"' + aliceKey + '":"' + bobValue + '"}}}'
                  var rawOverwriteAlice = '{"#":"bob_ow_a_' + ts + '","put":{"' + aliceSoul + '":{"_":{"#":"' + aliceSoul + '",">":{"' + aliceKey + '":' + s2 + '}},"' + aliceKey + '":"' + bobValue + '"}}}'
                  try{
                    rMesh.hear(rawOverwriteRelay, bobPeer)
                    aMesh.hear(rawOverwriteAlice, aliceToRelay)
                  }catch(e){}

                  setTimeout(function(){
                    var res = {}
                    try{
                      res.relayReplaced = relayReplaced
                      res.aliceReplaced = aliceReplaced
                      res.protoPolluted = hasOwn.call(Object.prototype, 'faith') || hasOwn.call(Object.prototype, '_') || hasOwn.call(Object.prototype, 'hello') || hasOwn.call(Object.prototype, 'was')
                      res.objPolluted = hasOwn.call(Object, 'hello') || hasOwn.call(Object, '_') || hasOwn.call(Object, 'was')
                      res.toStrPolluted = hasOwn.call(Object.prototype.toString, 'hello') || hasOwn.call(Object.prototype.toString, '_') || hasOwn.call(Object.prototype.toString, 'was')
                      res.graphHasProto = hasOwn.call(relay._.graph, '__proto__') && (relay._.graph['__proto__'] || {}).hello === 'world'
                      res.dupProbe = (relay._.graph['dup_proto_probe'] || {}).ok
                      var rFinal = (relay._.graph[aliceSoul] || {})[aliceKey]
                      var aFinal = (alice._.graph[aliceSoul] || {})[aliceKey]
                      res.relayRaw = rFinal
                      res.relayUnpacked = unpackVal(rFinal)
                      res.aliceRaw = aFinal
                      res.aliceUnpacked = unpackVal(aFinal)
                      res.lsHasBob = (lsStore[lsKey] || '').indexOf(bobValue) !== -1
                      res.lsHasAlice = (lsStore[lsKey] || '').indexOf(aliceValue) !== -1
                      res.aliceSentBob = aliceSent.join('').indexOf(bobValue) !== -1
                    }finally{
                      cleanup()
                    }
                    try{
                      expect(res.relayReplaced).to.be(null)
                      expect(res.aliceReplaced).to.be(null)
                      expect(res.protoPolluted).to.be(false)
                      expect(res.objPolluted).to.be(false)
                      expect(res.toStrPolluted).to.be(false)
                      expect(res.graphHasProto).to.be(true)
                      expect(res.dupProbe).to.be(1)
                      expect(('' + res.relayRaw).indexOf(bobValue)).to.be(-1)
                      expect(res.relayUnpacked).to.be(aliceValue)
                      expect(('' + res.aliceRaw).indexOf(bobValue)).to.be(-1)
                      expect(res.aliceUnpacked).to.be(aliceValue)
                      expect(res.lsHasBob).to.be(false)
                      expect(res.lsHasAlice).to.be(true)
                      expect(res.aliceSentBob).to.be(false)
                      alice.user().get('vault').get(aliceKey).once(function(v){
                        try{
                          expect(v).to.be(aliceValue)
                          cb()
                        }catch(e){
                          cb(e)
                        }
                      })
                    }catch(e){
                      cb(e)
                    }
                  }, 250)
                }, 60)
              }, 30)
            }())
          })
        }, function(err){ cb(err) })
      }

      runFlow(true, function(err){
        if(err){ return done(err) }
        runFlow(false, done)
      })
    })

    it('SEA faith requires own properties and remote wire puts never auto-sign for logged-in user or certificant', function(done){
      SEA.pair().then(function(alice){
        return SEA.pair().then(function(bob){
          var targetSoul = '~' + alice.pub + '/secret'
          var certSoul = '~' + alice.pub + '/private'
          var s1 = Gun.state(), s2 = Gun.state()

          var g1 = makeGun(true, { faith: true })
          var meta1 = function(){}
          if(Object.setPrototypeOf){
            Object.setPrototypeOf(meta1, Object.assign(Object.create(Function.prototype), { faith: true }))
          } else {
            meta1.__proto__ = Object.assign(Object.create(Function.prototype), { faith: true })
          }
          var put1 = {}
          put1[targetSoul] = { _: { '#': targetSoul, '>': { note: s1 } }, note: 'INHERITED_MSG_FAITH' }
          g1._.on('in', { '#': 'sec_inh_m_' + String.random(6), put: put1, _: meta1 })

          var g2 = makeGun(true)
          if(Object.setPrototypeOf){
            Object.setPrototypeOf(g2._.opt, { faith: true })
          } else {
            g2._.opt.__proto__ = { faith: true }
          }
          var meta2 = function(){}
          meta2.faith = true
          var put2 = {}
          put2[targetSoul] = { _: { '#': targetSoul, '>': { note: s2 } }, note: 'INHERITED_OPT_FAITH' }
          g2._.on('in', { '#': 'sec_inh_o_' + String.random(6), put: put2, _: meta2 })

          return SEA.certify(bob, { '*': 'private' }, alice).then(function(cert){
            var g3 = makeGun(true)
            var sent3 = []
            var peer3 = { id: 'p_cert_remote_' + String.random(4), wire: { readyState: 1, OPEN: 1, send: function(r){ sent3.push(r) } } }
            g3._.opt.mesh.hi(peer3)
            g3.user().auth(bob, function(ack){
              if(ack && ack.err){ return done(new Error('Bob auth failed: ' + ack.err)) }
              var s3 = Gun.state()
              var rawCert = '{"#":"sec_cert_wire_' + String.random(6) + '","opt":{"cert":"' + ('' + cert).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"},"put":{"' + certSoul + '":{"_":{"#":"' + certSoul + '",">":{"msg":' + s3 + '}},"msg":"REMOTE_CERT_ORACLE"}}}'
              g3._.opt.mesh.hear(rawCert, peer3)
              setTimeout(function(){
                try{
                  expect((g1._.graph[targetSoul] || {}).note).to.be(undefined)
                  expect((g2._.graph[targetSoul] || {}).note).to.be(undefined)
                  expect((g3._.graph[certSoul] || {}).msg).to.be(undefined)
                  expect(sent3.join('').indexOf('REMOTE_CERT_ORACLE')).to.be(-1)
                  done()
                }catch(e){
                  done(e)
                }
              }, 250)
            })
          })
        })
      }).catch(done)
    })

  });

  describe('Security', function(){
    this.timeout(9000);

    function makePeer(opt){
      var gun = Gun(Object.assign({
        file: false,
        radisk: false,
        localStorage: false,
        rfs: false,
        axe: false,
        WebSocket: false
      }, opt || {}));
      var at = gun._;
      at.opt.pid = at.opt.pid || String.random(9);
      var mesh = at.opt.mesh;
      if(!mesh){
        mesh = at.opt.mesh = Gun.Mesh(at);
        at.on('out', mesh.say);
      }
      var sent = [];
      var remote = {
        id: 'mock-peer-' + String.random(6),
        wire: {
          readyState: 1,
          OPEN: 1,
          send: function(raw){ sent.push(raw) }
        }
      };
      mesh.hi(remote);
      return { gun: gun, mesh: mesh, remote: remote, sent: sent };
    }

    function nativeJsonOpt(){
      return {
        parseAsync: function(t, cb, r){ var u; try{ cb(u, JSON.parse(t, r)); }catch(e){ cb(e); } },
        stringifyAsync: function(v, cb, r, s){ var u; try{ cb(u, JSON.stringify(v, r, s)); }catch(e){ cb(e); } }
      };
    }

    function setProto(k, v){
      Object.defineProperty(Object.prototype, k, { value: v, writable: true, configurable: true, enumerable: false });
    }

    function q(s){
      return '"' + ('' + s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t') + '"';
    }

    function sendWire(p, raw, id, waitMs){
      return new Promise(function(resolve){
        var settled = false;
        var timer;
        function finish(res){
          if(settled){ return }
          settled = true;
          if(timer){ clearTimeout(timer) }
          resolve(res);
        }
        p.gun.on('in', function(m){
          if(settled){ this.off(); this.to.next(m); return }
          if(m && m['@'] === id){
            this.off();
            finish({ err: m.err || null, settledBy: 'in', msg: m });
          }
          this.to.next(m);
        });
        p.gun.on('out', function(m){
          if(settled){ this.off(); this.to.next(m); return }
          if(m && m['#'] === id){
            this.off();
            finish({ err: null, settledBy: 'out', msg: m });
          }
          this.to.next(m);
        });
        timer = setTimeout(function(){
          finish({ err: null, settledBy: 'timeout' });
        }, waitMs || 300);
        p.mesh.hear(raw, p.remote);
      });
    }

    it('P1a: Raw wire JSON for "__proto__", "constructor", or "toString" souls must not pollute globals/Object.prototype or bypass SEA', function(done){(async function(){
      var hasOwn = Object.prototype.hasOwnProperty;
      var p = makePeer();
      var alice = await SEA.pair();
      var id1 = 'sec-p1a-proto-' + String.random(6);
      var id2 = 'sec-p1a-ctor-' + String.random(6);
      var id3 = 'sec-p1a-tostr-' + String.random(6);
      var id4 = 'sec-p1a-unsigned-' + String.random(6);
      var s1 = Gun.state();
      var s2 = Gun.state();
      var targetSoul = '~' + alice.pub + '/secret';

      var rawProtoJson = '{"#":"' + id1 + '","put":{"__proto__":{"_":{"#":"__proto__",">":{"faith":' + s1 + ',"hello":' + s1 + '}},"faith":true,"hello":"world"}}}';

      var rawCtorJson = '{"#":"' + id2 + '","put":{"constructor":{"_":{"#":"constructor",">":{"hello":' + s1 + '}},"hello":"world"}}}';

      var rawToStrJson = '{"#":"' + id3 + '","put":{"toString":{"_":{"#":"toString",">":{"hello":' + s1 + '}},"hello":"world"}}}';

      var rawUnsignedJson = '{"#":"' + id4 + '","put":{"' + targetSoul + '":{"_":{"#":"' + targetSoul + '",">":{"note":' + s2 + '}},"note":"UNSIGNED_VIA_FAITH"}}}';

      var wireErrors = [];
      var pollutedProtoFaith;
      var pollutedProtoMeta;
      var pollutedProtoHello;
      var pollutedCtor;
      var pollutedToStr;
      var storedProto;
      var storedCtor;
      var storedToStr;
      var unsignedStored;
      try {
        try { await sendWire(p, rawProtoJson, id1, 250); } catch (e) { wireErrors.push(e); }
        try { await sendWire(p, rawCtorJson, id2, 250); } catch (e) { wireErrors.push(e); }
        try { await sendWire(p, rawToStrJson, id3, 250); } catch (e) { wireErrors.push(e); }
        pollutedProtoFaith = hasOwn.call(Object.prototype, 'faith');
        pollutedProtoMeta = hasOwn.call(Object.prototype, '_');
        pollutedProtoHello = hasOwn.call(Object.prototype, 'hello');
        pollutedCtor = hasOwn.call(Object, 'hello') || hasOwn.call(Object, '_');
        pollutedToStr = hasOwn.call(Object.prototype.toString, 'hello') || hasOwn.call(Object.prototype.toString, '_');
        storedProto = hasOwn.call(p.gun._.graph, '__proto__') && (p.gun._.graph['__proto__'] || {}).hello;
        storedCtor = hasOwn.call(p.gun._.graph, 'constructor') && (p.gun._.graph['constructor'] || {}).hello;
        storedToStr = hasOwn.call(p.gun._.graph, 'toString') && (p.gun._.graph['toString'] || {}).hello;
        await sendWire(p, rawUnsignedJson, id4, 250);
        unsignedStored = (p.gun._.graph[targetSoul] || {}).note;
      } finally {
        delete Object.prototype.faith;
        delete Object.prototype._;
        delete Object.prototype.hello;
        delete Object.hello;
        delete Object._;
        delete Object.prototype.toString.hello;
        delete Object.prototype.toString._;
      }

      expect(unsignedStored).to.be(undefined);
      expect(pollutedProtoFaith).to.be(false);
      expect(pollutedProtoMeta).to.be(false);
      expect(pollutedProtoHello).to.be(false);
      expect(pollutedCtor).to.be(false);
      expect(pollutedToStr).to.be(false);
      expect(wireErrors.length).to.be(0);
      expect(storedProto).to.be('world');
      expect(storedCtor).to.be('world');
      expect(storedToStr).to.be('world');
      done();
    }().catch(done))});


    it('P1b: SEA faith bypass must require own properties on msg._ and at.opt (never inherited)', function(done){(async function(){
      var alice = await SEA.pair();
      var targetSoul = '~' + alice.pub + '/secret';
      var s1 = Gun.state();
      var s2 = Gun.state();

      var p1 = makePeer({ faith: true });
      var meta1 = function(){};
      Object.setPrototypeOf(meta1, Object.assign(Object.create(Function.prototype), { faith: true }));
      p1.gun._.on('in', {
        '#': 'sec-p1b-1-' + String.random(6),
        put: { [targetSoul]: { _: { '#': targetSoul, '>': { note: s1 } }, note: 'INHERITED_MSG_FAITH' } },
        _: meta1
      });

      var p2 = makePeer();
      Object.setPrototypeOf(p2.gun._.opt, { faith: true });
      var meta2 = function(){};
      meta2.faith = true;
      p2.gun._.on('in', {
        '#': 'sec-p1b-2-' + String.random(6),
        put: { [targetSoul]: { _: { '#': targetSoul, '>': { note: s2 } }, note: 'INHERITED_OPT_FAITH' } },
        _: meta2
      });

      await new Promise(function(resolve){ setTimeout(resolve, 200) });
      expect((p1.gun._.graph[targetSoul] || {}).note).to.be(undefined);
      expect((p2.gun._.graph[targetSoul] || {}).note).to.be(undefined);
      done();
    }().catch(done))});


    it('P2a: Remote peer cannot trick logged-in user into signing unsigned writes to their own graph', function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      await new Promise(function(resolve){ p.gun.user().auth(alice, resolve) });

      var id = 'sec-p2a-' + String.random(6);
      var soul = '~' + alice.pub + '/profile';
      var state = Gun.state();
      var rawJson = '{"#":"' + id + '","put":{"' + soul + '":{"_":{"#":"' + soul + '",">":{"bio":' + state + '}},"bio":"REMOTE_UNSIGNED"}}}';

      await sendWire(p, rawJson, id, 300);
      expect((p.gun._.graph[soul] || {}).bio).to.be(undefined);
      expect(p.sent.join('').indexOf('REMOTE_UNSIGNED')).to.be(-1);
      done();
    }().catch(done))});


    it("P2b: Remote peer cannot trick logged-in certificant into signing writes to another user's graph", function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var cert = await SEA.certify(bob, { '*': 'private' }, alice);
      await new Promise(function(resolve){ p.gun.user().auth(bob, resolve) });

      var id = 'sec-p2b-' + String.random(6);
      var soul = '~' + alice.pub + '/private';
      var state = Gun.state();
      var rawJson = '{"#":"' + id + '","opt":{"cert":' + q(cert) + '},"put":{"' + soul + '":{"_":{"#":"' + soul + '",">":{"msg":' + state + '}},"msg":"REMOTE_CERT_ORACLE"}}}';

      await sendWire(p, rawJson, id, 300);
      expect((p.gun._.graph[soul] || {}).msg).to.be(undefined);
      done();
    }().catch(done))});


    it('P3: Valid signature from one soul/key cannot be replayed onto another soul/key using a pre-2019 state', function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var srcSoul = '~' + alice.pub + '/public';
      var dstSoul = '~' + alice.pub + '/admin';
      var s1 = Gun.state();
      var sig = await SEA.sign({ '#': srcSoul, '.': 'note', ':': 'hello', '>': s1 }, alice, null, { raw: 1 });
      var sigMStr = '{"#":"' + srcSoul + '",".":"note",":":"hello",">":' + s1 + '}';
      var replayedVal = 'SEA{"m":' + q(q(sigMStr)) + ',"s":' + q(sig.s) + '}';

      var id = 'sec-p3-' + String.random(6);
      var pre2019 = (SEA.opt.shuffle_attack || 1546329600000) - 1;
      var rawJson = '{"#":"' + id + '","put":{"' + dstSoul + '":{"_":{"#":"' + dstSoul + '",">":{"replayed":' + pre2019 + '}},"replayed":' + q(replayedVal) + '}}}';

      await sendWire(p, rawJson, id, 300);
      expect((p.gun._.graph[dstSoul] || {}).replayed).to.be(undefined);
      done();
    }().catch(done))});


    it("P4a: Certify '+' pub-scoped inbox cannot be overwritten or deleted at the root user node", function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var cert = await SEA.certify('*', [{ '*': 'inbox', '+': '*' }], alice);

      var id = 'sec-p4a-' + String.random(6);
      var rootSoul = '~' + alice.pub;
      var state = Gun.state();
      var sig = await SEA.sign({ '#': rootSoul, '.': 'inbox', ':': null, '>': state }, bob, null, { raw: 1 });
      var val = '{":":null,"~":' + q(sig.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';
      var rawJson = '{"#":"' + id + '","put":{"' + rootSoul + '":{"_":{"#":"' + rootSoul + '",">":{"inbox":' + state + '}},"inbox":' + q(val) + '}}}';

      await sendWire(p, rawJson, id, 300);
      expect('inbox' in (p.gun._.graph[rootSoul] || {})).to.be(false);
      done();
    }().catch(done))});


    it("P4b: Certify policy restricting key '.' cannot be bypassed to write other keys under '#'", function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var cert = await SEA.certify(bob, { '#': { '*': 'rooms/123' }, '.': 'status' }, alice);

      var id = 'sec-p4b-' + String.random(6);
      var soul = '~' + alice.pub + '/rooms/123';
      var state = Gun.state();
      var sig = await SEA.sign({ '#': soul, '.': 'forbiddenKey', ':': 'BAD', '>': state }, bob, null, { raw: 1 });
      var val = '{":":"BAD","~":' + q(sig.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';
      var rawJson = '{"#":"' + id + '","put":{"' + soul + '":{"_":{"#":"' + soul + '",">":{"forbiddenKey":' + state + '}},"forbiddenKey":' + q(val) + '}}}';

      await sendWire(p, rawJson, id, 300);
      expect((p.gun._.graph[soul] || {}).forbiddenKey).to.be(undefined);
      done();
    }().catch(done))});


    it('P4c: Expired certificate cannot be used to write new data by backdating HAM state', function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var exp = Gun.state() - 10000;
      var cert = await SEA.certify(bob, { '*': 'private' }, alice, null, { expiry: exp });
      var soul = '~' + alice.pub + '/private';

      var id1 = 'sec-p4c-1-' + String.random(6);
      var s1 = exp - 1;
      var sig1 = await SEA.sign({ '#': soul, '.': 'backdated', ':': 'BAD1', '>': s1 }, bob, null, { raw: 1 });
      var val1 = '{":":"BAD1","~":' + q(sig1.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';
      await sendWire(p, '{"#":"' + id1 + '","put":{"' + soul + '":{"_":{"#":"' + soul + '",">":{"backdated":' + s1 + '}},"backdated":' + q(val1) + '}}}', id1, 300);

      var id2 = 'sec-p4c-2-' + String.random(6);
      var s2 = 1;
      var sig2 = await SEA.sign({ '#': soul, '.': 'earlyState', ':': 'BAD2', '>': s2 }, bob, null, { raw: 1 });
      var val2 = '{":":"BAD2","~":' + q(sig2.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';
      await sendWire(p, '{"#":"' + id2 + '","put":{"' + soul + '":{"_":{"#":"' + soul + '",">":{"earlyState":' + s2 + '}},"earlyState":' + q(val2) + '}}}', id2, 300);

      expect((p.gun._.graph[soul] || {}).backdated).to.be(undefined);
      expect((p.gun._.graph[soul] || {}).earlyState).to.be(undefined);
      done();
    }().catch(done))});


    it("P4d: Certify write permission on 'inbox' cannot be used to write to sibling path 'inbox_private'", function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var cert = await SEA.certify(bob, { '*': 'inbox' }, alice);

      var id = 'sec-p4d-' + String.random(6);
      var soul = '~' + alice.pub + '/inbox_private';
      var state = Gun.state();
      var sig = await SEA.sign({ '#': soul, '.': 'secret', ':': 'BAD', '>': state }, bob, null, { raw: 1 });
      var val = '{":":"BAD","~":' + q(sig.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';
      var rawJson = '{"#":"' + id + '","put":{"' + soul + '":{"_":{"#":"' + soul + '",">":{"secret":' + state + '}},"secret":' + q(val) + '}}}';

      await sendWire(p, rawJson, id, 300);
      expect((p.gun._.graph[soul] || {}).secret).to.be(undefined);
      done();
    }().catch(done))});


    it('P5a: Attacker cannot poison ~@<alias> user lookup with non-user nodes', function(done){(async function(){
      var p = makePeer();
      var id = 'sec-p5a-' + String.random(6);
      var state = Gun.state();
      var rawJson = '{"#":"' + id + '","put":{"~@alice":{"_":{"#":"~@alice",">":{"notAUserNode":' + state + '}},"notAUserNode":{"#":"notAUserNode"}}}}';

      await sendWire(p, rawJson, id, 300);
      expect((p.gun._.graph['~@alice'] || {}).notAUserNode).to.be(undefined);
      done();
    }().catch(done))});


    it('P5b: Password auth via {pub, epub} cannot authenticate with wrong password when account .auth is missing', function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var userSoul = '~' + alice.pub;
      var s = Gun.state();
      p.gun._.graph[userSoul] = {
        _: { '#': userSoul, '>': { pub: s, epub: s } },
        pub: alice.pub,
        epub: alice.epub
      };

      await Promise.race([
        new Promise(function(resolve){
          p.gun.user().auth({ pub: alice.pub, epub: alice.epub }, 'wrong-password-123', resolve);
        }),
        new Promise(function(resolve){
          setTimeout(function(){ resolve({ err: null, timedOut: true }) }, 400);
        })
      ]);

      expect(p.gun.user().is).to.not.be.ok();
      done();
    }().catch(done))});


    it('P6: Invalid pub keys must not collide with Object.prototype or leak permanently in key-import cache', function(done){(async function(){
      if (SEA.opt.slow_leak) {
        expect(typeof SEA.opt.slow_leak('toString')).to.not.be('function');

        var badKey = 'bad!_' + String.random(8) + '.bad!';
        var p1 = Promise.resolve(SEA.opt.slow_leak(badKey));
        p1.catch(function(){});
        await new Promise(function(resolve){ setTimeout(resolve, 20) });
        var p2 = Promise.resolve(SEA.opt.slow_leak(badKey));
        p2.catch(function(){});

        expect(p1).to.not.be(p2);
      }
      done();
    }().catch(done))});


    it("P7a: at.ask(msg['@']) must not invoke internal root.on('put') (HAM/valid/SEA rollback bypass) or crash on Object.prototype '@'", function(done){(async function(){
      var gSign = makePeer().gun;
      var alice = await SEA.pair();
      await new Promise(function(resolve){ gSign.user().auth(alice, resolve) });
      var soul = '~' + alice.pub;
      gSign.user().get('admin').put(true);
      await new Promise(function(resolve){ setTimeout(resolve, 150) });
      var t1 = gSign._.graph[soul]._['>'].admin;
      var v1 = gSign._.graph[soul].admin;
      await new Promise(function(resolve){ setTimeout(resolve, 25) });
      gSign.user().get('admin').put(false);
      await new Promise(function(resolve){ setTimeout(resolve, 150) });
      var t2 = gSign._.graph[soul]._['>'].admin;
      var v2 = gSign._.graph[soul].admin;

      var relay = makePeer();
      var ts = +new Date;
      var beforeState;
      var afterState;
      var atErr;
      try {
        var rawNew = '{"#":"sec-p7a-new-' + ts + '","put":{"' + soul + '":{"_":{"#":"' + soul + '",">":{"admin":' + t2 + '}},"admin":' + q(v2) + '}}}';
        relay.mesh.hear(rawNew, relay.remote);
        await new Promise(function(resolve){ setTimeout(resolve, 150) });
        beforeState = relay.gun._.graph[soul] && relay.gun._.graph[soul]._['>'].admin;

        var rawRollback = '{"#":"sec-p7a-rb-' + ts + '","@":"put","put":{"#":"' + soul + '",".":"admin",":":' + q(v1) + ',">":' + t1 + '}}';
        relay.mesh.hear(rawRollback, relay.remote);
        await new Promise(function(resolve){ setTimeout(resolve, 150) });
        afterState = relay.gun._.graph[soul] && relay.gun._.graph[soul]._['>'].admin;

        var rawArr = '{"#":"sec-p7a-arr-' + ts + '","@":"put","put":{"#":"sec_p7a_doc",".":"arr",":":[1,2,3],">":9999999999999}}';
        relay.mesh.hear(rawArr, relay.remote);
        await new Promise(function(resolve){ setTimeout(resolve, 100) });

        try {
          relay.mesh.hear(JSON.parse('{"#":"sec-p7a-tostr-' + ts + '","@":"toString"}'), relay.remote);
        } catch (e) {
          atErr = e;
        }
      } finally {
        if (Gun.on && Gun.on._ && Gun.on._.err) {
          clearTimeout(Gun.on._.err);
          delete Gun.on._.err;
        }
      }

      expect(beforeState).to.be(t2);
      expect(afterState).to.be(t2);
      expect(relay.gun._.graph['sec_p7a_doc']).to.be(undefined);
      expect(atErr).to.be(undefined);
      done();
    }().catch(done))});


    it('P8a: Non-numeric or non-finite HAM states must be rejected and must not overwrite values or bypass cert expiry', function(done){(async function(){
      var p = makePeer();
      var ts = +new Date;
      var now = Gun.state();
      p.mesh.hear('{"#":"sec-p8a-1-' + ts + '","put":{"doc_p8a":{"_":{"#":"doc_p8a",">":{"val":' + now + '}},"val":"LEGIT_NEW"}}}', p.remote);
      p.mesh.hear('{"#":"sec-p8a-2-' + ts + '","put":{"doc_p8a":{"_":{"#":"doc_p8a",">":{"val":"not_a_number"}},"val":"FORGED_NAN_STATE"}}}', p.remote);
      p.mesh.hear('{"#":"sec-p8a-3-' + ts + '","put":{"doc_p8a":{"_":{"#":"doc_p8a",">":{"val2":{}}},"val2":"FORGED_OBJ_STATE"}}}', p.remote);

      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var cert = await SEA.certify(bob, { '*': 'private' }, alice, null, { expiry: Date.now() - 10000 });
      var soul = '~' + alice.pub + '/private';
      var sig = await SEA.sign({ '#': soul, '.': 'msg', ':': 'EXPIRED_NAN_BYPASS', '>': 'not_a_number' }, bob, null, { raw: 1 });
      var val = '{":":"EXPIRED_NAN_BYPASS","~":' + q(sig.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';
      p.mesh.hear('{"#":"sec-p8a-4-' + ts + '","put":{"' + soul + '":{"_":{"#":"' + soul + '",">":{"msg":"not_a_number"}},"msg":' + q(val) + '}}}', p.remote);

      await new Promise(function(resolve){ setTimeout(resolve, 160); });
      expect((p.gun._.graph.doc_p8a || {}).val).to.be('LEGIT_NEW');
      expect((p.gun._.graph.doc_p8a || {}).val2).to.be(undefined);
      expect((p.gun._.graph[soul] || {}).msg).to.be(undefined);
      done();
    }().catch(done))});


    it('P8c: Certify "#"+"." policy must not permit writing to parent souls and String.match must enforce "<" upper bound', function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var cert = await SEA.certify(bob, { '#': 'rooms/123', '.': 'status' }, alice);
      var parentSoul = '~' + alice.pub + '/rooms';
      var s = Gun.state();
      var hijacked = { '#': '~' + bob.pub + '/hijacked' };
      var sig = await SEA.sign({ '#': parentSoul, '.': '123', ':': hijacked, '>': s }, bob, null, { raw: 1 });
      var val = '{":":{"#":"~' + bob.pub + '/hijacked"},"~":' + q(sig.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';
      p.mesh.hear('{"#":"sec-p8c-' + (+new Date) + '","put":{"' + parentSoul + '":{"_":{"#":"' + parentSoul + '",">":{"123":' + s + '}},"123":' + q(val) + '}}}', p.remote);

      await new Promise(function(resolve){ setTimeout(resolve, 160); });
      expect((p.gun._.graph[parentSoul] || {})['123']).to.be(undefined);
      expect(String.match('inbox_secret', { '>': 'inbox', '<': 'inbox/' })).to.be(false);
      done();
    }().catch(done))});


    it('P8d: Content-addressed "#" souls must enforce hash checks even with "~pub" and resist string-to-link confusion', function(done){(async function(){
      var p = makePeer();
      var bob = await SEA.pair();
      var ts = +new Date;
      var hashSoul = '#frozen~' + bob.pub;
      var s1 = Gun.state();
      var sig = await SEA.sign({ '#': hashSoul, '.': 'not_a_hash', ':': 'UNHASHED_BYPASS', '>': s1 }, bob, null, { raw: 1 });
      var val = '{":":"UNHASHED_BYPASS","~":' + q(sig.s) + '}';
      p.mesh.hear('{"#":"sec-p8d-1-' + ts + '","put":{"' + hashSoul + '":{"_":{"#":"' + hashSoul + '",">":{"not_a_hash":' + s1 + '}},"not_a_hash":' + q(val) + '}}}', p.remote);

      var linkStr = '{"#":"evil_mutable"}';
      var linkHash = await SEA.work(linkStr, null, null, { name: 'SHA-256' });
      var s2 = Gun.state();
      p.mesh.hear('{"#":"sec-p8d-2a-' + ts + '","put":{"#immutable":{"_":{"#":"#immutable",">":{"' + linkHash + '":' + s2 + '}},"' + linkHash + '":' + q(linkStr) + '}}}', p.remote);
      p.mesh.hear('{"#":"sec-p8d-2b-' + ts + '","put":{"#immutable":{"_":{"#":"#immutable",">":{"' + linkHash + '":' + (s2 + 1) + '}},"' + linkHash + '":{"#":"evil_mutable"}}}}', p.remote);

      await new Promise(function(resolve){ setTimeout(resolve, 180); });
      expect((p.gun._.graph[hashSoul] || {}).not_a_hash).to.be(undefined);
      expect(typeof (p.gun._.graph['#immutable'] || {})[linkHash]).to.be('string');
      done();
    }().catch(done))});


    it('P8e: Calling user.leave() while an async SEA write signature is in flight must not cause an unhandled TypeError', function(done){(async function(){
      var p = makePeer();
      var pair = await SEA.pair();
      var user = p.gun.user();
      await new Promise(function(resolve){ user.auth(pair, resolve); });

      var unhandled;
      var origSign = SEA.sign;
      function onNodeRej(reason){ unhandled = reason || 'rejected'; }
      function onWinRej(ev){ ev.preventDefault(); unhandled = (ev && ev.reason) || 'rejected'; }
      if(typeof process !== 'undefined' && process.on){
        process.on('unhandledRejection', onNodeRej);
      } else if(typeof window !== 'undefined' && window.addEventListener){
        window.addEventListener('unhandledrejection', onWinRej);
      }

      SEA.sign = function(){
        var res = origSign.apply(this, arguments);
        SEA.sign = origSign;
        user.leave();
        return res;
      };

      try {
        user.get('race_p8e_' + (+new Date)).put('val');
        await new Promise(function(resolve){ setTimeout(resolve, 150); });
        expect(unhandled).to.be(undefined);
        done();
      } finally {
        SEA.sign = origSign;
        if(typeof process !== 'undefined' && process.off){
          process.off('unhandledRejection', onNodeRej);
        } else if(typeof window !== 'undefined' && window.removeEventListener){
          window.removeEventListener('unhandledrejection', onWinRej);
        }
      }
    }().catch(done))});


    it("P9b: gun.js faith checks (put '@' short-circuit & ham tiebreaker) must require own faith property under Object.prototype.faith pollution", function(done){(async function(){
      var p = makePeer();
      var pFaith = makePeer({ faith: true });
      var alice = await SEA.pair();
      var soul = '~' + alice.pub + '/secret';
      var id = 'sec-p9b-' + String.random(6);
      var outSeen = [];
      p.gun._.on('out', function(m){
        if(m && m['#'] === id){ outSeen.push(m); }
        this.to.next(m);
      });

      var sHam = Gun.state();
      await sendWire(p, '{"#":"sec-p9b-seed-' + String.random(4) + '","put":{"doc_p9b_ham":{"_":{"#":"doc_p9b_ham",">":{"v":' + sHam + '}},"v":"zzz"}}}', 'sec-p9b-seed', 120);

      var meta = function(){};
      Object.setPrototypeOf(meta, Object.assign(Object.create(Function.prototype), { faith: true }));
      var putObj = {};
      putObj[soul] = { _: { '#': soul, '>': { note: Gun.state() } }, note: 'FORGED_ACK_RELAY' };
      p.gun._.on('in', { '#': id, '@': 'req_p9b', put: putObj, _: meta });

      setProto('faith', true);
      try {
        var idHam = 'sec-p9b-ham-' + String.random(6);
        var idSea = 'sec-p9b-sea-' + String.random(6);
        await sendWire(p, '{"#":"' + idHam + '","put":{"doc_p9b_ham":{"_":{"#":"doc_p9b_ham",">":{"v":' + sHam + '}},"v":"aaa"}}}', idHam, 150);
        await sendWire(pFaith, '{"#":"' + idSea + '","put":{"' + soul + '":{"_":{"#":"' + soul + '",">":{"note":' + Gun.state() + '}},"note":"UNSIGNED_UNDER_PROTO_FAITH"}}}', idSea, 180);
      } finally {
        delete Object.prototype.faith;
      }

      expect(outSeen.length).to.be(0);
      expect((p.gun._.graph[soul] || {}).note).to.be(undefined);
      expect((pFaith.gun._.graph[soul] || {}).note).to.be(undefined);
      expect((p.gun._.graph.doc_p9b_ham || {}).v).to.be('zzz');
      done();
    }().catch(done))});


    it('P9e: at.sea.own must isolate "__proto__", "constructor", and "toString" link targets without polluting prototypes', function(done){(async function(){
      var hasOwn = Object.prototype.hasOwnProperty;
      var p = makePeer();
      var alice = await SEA.pair();
      await new Promise(function(resolve){ p.gun.user().auth(alice, resolve); });

      var protoPolluted = false;
      var objPolluted = false;
      var toStrPolluted = false;
      try {
        p.gun.user().get('ref1').put({ '#': '__proto__' });
        p.gun.user().get('ref2').put({ '#': 'constructor' });
        p.gun.user().get('ref3').put({ '#': 'toString' });
        await new Promise(function(resolve){ setTimeout(resolve, 200); });
        protoPolluted = hasOwn.call(Object.prototype, alice.pub);
        objPolluted = hasOwn.call(Object, alice.pub);
        toStrPolluted = hasOwn.call(Object.prototype.toString, alice.pub);
      } finally {
        delete Object.prototype[alice.pub];
        delete Object[alice.pub];
        delete Object.prototype.toString[alice.pub];
      }

      expect(protoPolluted).to.be(false);
      expect(objPolluted).to.be(false);
      expect(toStrPolluted).to.be(false);
      done();
    }().catch(done))});


    it('P10a: SEA cert verification and String.match must require own properties so Object.prototype pollution cannot forge or widen certs', function(done){(async function(){
      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var s = Gun.state();
      var normalAliceSig = await SEA.sign({ ok: 1 }, alice);
      var restrictedCert = await SEA.certify(bob, { '.': 'status' }, alice);
      var targetSoul = '~' + alice.pub + '/vault';
      var bobSig = await SEA.sign({ '#': targetSoul, '.': 'secret', ':': 'PWNED_PROTO_CERT', '>': s }, bob, null, { raw: 1 });

      var p1 = makePeer();
      var val1 = '{":":"PWNED_PROTO_CERT","~":' + q(bobSig.s) + ',"+":' + normalAliceSig.slice(3) + ',"*":' + q(bob.pub) + '}';
      var id1 = 'sec-p10a-1-' + String.random(6);
      setProto('c', '*');
      setProto('w', { '>': '' });
      try {
        await sendWire(p1, '{"#":"' + id1 + '","put":{"' + targetSoul + '":{"_":{"#":"' + targetSoul + '",">":{"secret":' + s + '}},"secret":' + q(val1) + '}}}', id1, 200);
      } finally {
        delete Object.prototype.c;
        delete Object.prototype.w;
      }

      var p2 = makePeer();
      var val2 = '{":":"PWNED_PROTO_CERT","~":' + q(bobSig.s) + ',"+":' + restrictedCert.slice(3) + ',"*":' + q(bob.pub) + '}';
      var id2 = 'sec-p10a-2-' + String.random(6);
      setProto('#', { '>': '' });
      try {
        await sendWire(p2, '{"#":"' + id2 + '","put":{"' + targetSoul + '":{"_":{"#":"' + targetSoul + '",">":{"secret":' + s + '}},"secret":' + q(val2) + '}}}', id2, 200);
      } finally {
        delete Object.prototype['#'];
      }

      var p3 = makePeer();
      var id3 = 'sec-p10a-3-' + String.random(6);
      var matchWidened;
      setProto('>', '');
      try {
        matchWidened = String.match('vault/secret', { '.': 'status' });
        await sendWire(p3, '{"#":"' + id3 + '","put":{"' + targetSoul + '":{"_":{"#":"' + targetSoul + '",">":{"secret":' + s + '}},"secret":' + q(val2) + '}}}', id3, 200);
      } finally {
        delete Object.prototype['>'];
      }

      expect((p1.gun._.graph[targetSoul] || {}).secret).to.be(undefined);
      expect((p2.gun._.graph[targetSoul] || {}).secret).to.be(undefined);
      expect((p3.gun._.graph[targetSoul] || {}).secret).to.be(undefined);
      expect(matchWidened).to.be(false);
      done();
    }().catch(done))});


    it('P10b: SEA check.pub must require own properties on opt.cert, raw["*"], and raw["+"] under Object.prototype pollution', function(done){(async function(){
      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var cert = await SEA.certify(bob, { '*': 'private' }, alice);
      var certRaw = await SEA.certify(bob, { '*': 'inbox' }, alice, null, { raw: 1 });
      var privSoul = '~' + alice.pub + '/private';
      var inboxSoul = '~' + alice.pub + '/inbox';

      var unhandled;
      function onNodeRej(reason){ unhandled = unhandled || reason || 'rejected'; }
      function onWinRej(ev){ ev.preventDefault(); unhandled = unhandled || (ev && ev.reason) || 'rejected'; }
      if(typeof process !== 'undefined' && process.on){
        process.on('unhandledRejection', onNodeRej);
      } else if(typeof window !== 'undefined' && window.addEventListener){
        window.addEventListener('unhandledrejection', onWinRej);
      }

      var p1 = makePeer();
      var p2 = makePeer();
      try {
        await new Promise(function(resolve){ p1.gun.user().auth(bob, resolve); });
        setProto('cert', cert);
        try {
          p1.gun.get(privSoul).get('msg1').put('ACCIDENTAL_CERT_SIGN', null, { opt: {} });
          p1.gun.get(privSoul).get('msg2').put('CRASH_CERT_SIGN');
          await new Promise(function(resolve){ setTimeout(resolve, 220); });
        } finally {
          delete Object.prototype.cert;
        }

        var s = Gun.state();
        var bobSig = await SEA.sign({ '#': inboxSoul, '.': 'msg', ':': 'INHERITED_CERT_HIJACK', '>': s }, bob, null, { raw: 1 });
        var rawOnlySig = '{":":"INHERITED_CERT_HIJACK","~":' + q(bobSig.s) + '}';
        var id2 = 'sec-p10b-' + String.random(6);
        setProto('*', bob.pub);
        setProto('+', certRaw);
        try {
          await sendWire(p2, '{"#":"' + id2 + '","put":{"' + inboxSoul + '":{"_":{"#":"' + inboxSoul + '",">":{"msg":' + s + '}},"msg":' + q(rawOnlySig) + '}}}', id2, 200);
        } finally {
          delete Object.prototype['*'];
          delete Object.prototype['+'];
        }
      } finally {
        if(typeof process !== 'undefined' && process.off){
          process.off('unhandledRejection', onNodeRej);
        } else if(typeof window !== 'undefined' && window.removeEventListener){
          window.removeEventListener('unhandledrejection', onWinRej);
        }
      }

      expect(unhandled).to.be(undefined);
      expect((p1.gun._.graph[privSoul] || {}).msg1).to.be(undefined);
      expect((p1.gun._.graph[privSoul] || {}).msg2).to.be(undefined);
      expect((p2.gun._.graph[inboxSoul] || {}).msg).to.be(undefined);
      done();
    }().catch(done))});


    it('P11a: SEA.opt.unpack must not use global O.fall_* state from prior fallbacks to accept unsigned or replayed current-state values', function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var srcSoul = '~' + alice.pub + '/public';
      var dstSoul = '~' + alice.pub + '/admin';
      var s1 = Gun.state();
      var sig = await SEA.sign({ '#': srcSoul, '.': 'note', ':': 'hello', '>': s1 }, alice, null, { raw: 1 });
      var sigMStr = '{"#":"' + srcSoul + '",".":"note",":":"hello",">":' + s1 + '}';
      var replayedVal = 'SEA{"m":' + q(q(sigMStr)) + ',"s":' + q(sig.s) + '}';

      var prevSoul = SEA.opt.fall_soul;
      var prevKey = SEA.opt.fall_key;
      var prevVal = SEA.opt.fall_val;
      var prevState = SEA.opt.fall_state;
      var id = 'sec-p11a-' + String.random(6);
      var s2 = Gun.state();
      var unpackRes, nodeUnpackRes;
      try {
        SEA.opt.fall_soul = dstSoul;
        SEA.opt.fall_key = 'replayed';
        SEA.opt.fall_val = replayedVal;
        SEA.opt.fall_state = 1;
        unpackRes = SEA.opt.unpack(sigMStr, 'replayed', { '#': dstSoul, '.': 'replayed', ':': replayedVal, '>': s2 });
        setProto('#', dstSoul);
        setProto('.', 'replayed');
        setProto(':', 'SEA{}');
        setProto('>', 1);
        nodeUnpackRes = SEA.opt.unpack([dstSoul, 'replayed', 'HIJACKED_TUPLE', 1], 'replayed', { _: { '#': dstSoul, '>': { replayed: s2 } }, replayed: replayedVal });
        await sendWire(p, '{"#":"' + id + '","put":{"' + dstSoul + '":{"_":{"#":"' + dstSoul + '",">":{"replayed":' + s2 + '}},"replayed":' + q(replayedVal) + '}}}', id, 250);
      } finally {
        delete Object.prototype['#'];
        delete Object.prototype['.'];
        delete Object.prototype[':'];
        delete Object.prototype['>'];
        SEA.opt.fall_soul = prevSoul;
        SEA.opt.fall_key = prevKey;
        SEA.opt.fall_val = prevVal;
        SEA.opt.fall_state = prevState;
      }

      expect(unpackRes).to.be(undefined);
      expect(nodeUnpackRes).to.be(undefined);
      expect((p.gun._.graph[dstSoul] || {}).replayed).to.be(undefined);
      done();
    }().catch(done))});


    it('P11b: Certify verify must require exact/array certificant wildcard, array/string "+", and own "#" on data.wb', function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var s = Gun.state();

      var fakeWildCert = await SEA.sign('{"c":"not*wildcard","w":{"*":"rooms"}}', alice);
      var badCCert = await SEA.sign('{"c":123,"w":{"*":"rooms"}}', alice);
      var badPlusCert = await SEA.sign('{"c":"*","w":[{"*":"rooms","+":{"bad":1}}]}', alice);
      var objWbCert = await SEA.sign('{"c":' + q(bob.pub) + ',"w":{"*":"wb_rooms"},"wb":{}}', alice);

      var sig1 = await SEA.sign({ '#': '~' + alice.pub + '/rooms', '.': 'm1', ':': 'BAD_WILD', '>': s }, bob, null, { raw: 1 });
      var sig2 = await SEA.sign({ '#': '~' + alice.pub + '/rooms', '.': 'm2', ':': 'BAD_C', '>': s }, bob, null, { raw: 1 });
      var sig3 = await SEA.sign({ '#': '~' + alice.pub + '/rooms', '.': 'm3', ':': 'BAD_PLUS', '>': s }, bob, null, { raw: 1 });
      var sig4 = await SEA.sign({ '#': '~' + alice.pub + '/wb_rooms', '.': 'm4', ':': 'OK_WB', '>': s }, bob, null, { raw: 1 });

      var gets = [];
      p.gun._.on('get', function(m){ if(m && m.get){ gets.push(m.get); } this.to.next(m); });

      var unhandled;
      function onNodeRej(reason){ unhandled = unhandled || reason || 'rejected'; }
      function onWinRej(ev){ ev.preventDefault(); unhandled = unhandled || (ev && ev.reason) || 'rejected'; }
      if(typeof process !== 'undefined' && process.on){
        process.on('unhandledRejection', onNodeRej);
      } else if(typeof window !== 'undefined' && window.addEventListener){
        window.addEventListener('unhandledrejection', onWinRej);
      }

      try {
        var roomsSoul = '~' + alice.pub + '/rooms';
        var wbSoul = '~' + alice.pub + '/wb_rooms';
        var id1 = 'sec-p11b-1-' + String.random(6);
        var id2 = 'sec-p11b-2-' + String.random(6);
        var id3 = 'sec-p11b-3-' + String.random(6);
        var id4 = 'sec-p11b-4-' + String.random(6);

        var v1 = '{":":"BAD_WILD","~":' + q(sig1.s) + ',"+":' + fakeWildCert.slice(3) + ',"*":' + q(bob.pub) + '}';
        var v2 = '{":":"BAD_C","~":' + q(sig2.s) + ',"+":' + badCCert.slice(3) + ',"*":' + q(bob.pub) + '}';
        var v3 = '{":":"BAD_PLUS","~":' + q(sig3.s) + ',"+":' + badPlusCert.slice(3) + ',"*":' + q(bob.pub) + '}';
        var v4 = '{":":"OK_WB","~":' + q(sig4.s) + ',"+":' + objWbCert.slice(3) + ',"*":' + q(bob.pub) + '}';

        await sendWire(p, '{"#":"' + id1 + '","put":{"' + roomsSoul + '":{"_":{"#":"' + roomsSoul + '",">":{"m1":' + s + '}},"m1":' + q(v1) + '}}}', id1, 200);
        await sendWire(p, '{"#":"' + id2 + '","put":{"' + roomsSoul + '":{"_":{"#":"' + roomsSoul + '",">":{"m2":' + s + '}},"m2":' + q(v2) + '}}}', id2, 200);
        await sendWire(p, '{"#":"' + id3 + '","put":{"' + roomsSoul + '":{"_":{"#":"' + roomsSoul + '",">":{"m3":' + s + '}},"m3":' + q(v3) + '}}}', id3, 200);

        setProto('#', 'evil_block');
        try {
          await sendWire(p, '{"#":"' + id4 + '","put":{"' + wbSoul + '":{"_":{"#":"' + wbSoul + '",">":{"m4":' + s + '}},"m4":' + q(v4) + '}}}', id4, 200);
        } finally {
          delete Object.prototype['#'];
        }
      } finally {
        if(typeof process !== 'undefined' && process.off){
          process.off('unhandledRejection', onNodeRej);
        } else if(typeof window !== 'undefined' && window.removeEventListener){
          window.removeEventListener('unhandledrejection', onWinRej);
        }
      }

      var sawEvilBlockGet = gets.some(function(g){ return g && g['#'] === 'evil_block'; });
      var rooms = p.gun._.graph['~' + alice.pub + '/rooms'] || {};
      expect(unhandled).to.be(undefined);
      expect(rooms.m1).to.be(undefined);
      expect(rooms.m2).to.be(undefined);
      expect(rooms.m3).to.be(undefined);
      expect(sawEvilBlockGet).to.be(false);
      var wbVal = (p.gun._.graph['~' + alice.pub + '/wb_rooms'] || {}).m4;
      expect(!!wbVal && JSON.parse(wbVal)[':']).to.be('OK_WB');
      done();
    }().catch(done))});


    it('P11c: Spoofed souls embedding "~pub" after a prefix must not be authorized by a cert for "~pub"', function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var cert = await SEA.certify(bob, { '*': 'inbox' }, alice);
      var spoofSoul = 'x/inbox/~' + alice.pub;
      var s = Gun.state();
      var sig = await SEA.sign({ '#': spoofSoul, '.': 'msg', ':': 'SPOOFED_PREFIX_SOUL', '>': s }, bob, null, { raw: 1 });
      var id = 'sec-p11c-' + String.random(6);
      var val = '{":":"SPOOFED_PREFIX_SOUL","~":' + q(sig.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';

      await sendWire(p, '{"#":"' + id + '","put":{"' + spoofSoul + '":{"_":{"#":"' + spoofSoul + '",">":{"msg":' + s + '}},"msg":' + q(val) + '}}}', id, 250);

      expect((p.gun._.graph[spoofSoul] || {}).msg).to.be(undefined);
      done();
    }().catch(done))});


    it('P11d: SEA.verify and SEA.opt.pack must require own properties on m, s, :, ~ and YSON k/ok', function(done){(async function(){
      var alice = await SEA.pair();
      var sig = await SEA.sign('PWNED_PROTO_MSG', alice, null, { raw: 1 });

      var vUnverified, vSigned, packedResult, parsedJson, stringifiedJson;
      setProto('m', sig.m);
      setProto('s', sig.s);
      setProto(':', 'PWNED_PROTO_PACK');
      setProto('~', sig.s);
      setProto('k', 'PWNED_K');
      setProto('ok', ['PWNED_OK']);
      try {
        vUnverified = await SEA.verify({}, false);
        vSigned = await SEA.verify({}, alice.pub);
        packedResult = await new Promise(function(resolve){
          SEA.opt.pack('{}', resolve);
        });
        parsedJson = await new Promise(function(resolve, reject){
          JSON.parseAsync('{"a":[1,2],"b":"ok"}', function(err, v){ err ? reject(err) : resolve(v); });
        });
        stringifiedJson = await new Promise(function(resolve, reject){
          JSON.stringifyAsync({ a: [1, 2], b: 'ok' }, function(err, s){ err ? reject(err) : resolve(s); });
        });
      } finally {
        delete Object.prototype.m;
        delete Object.prototype.s;
        delete Object.prototype[':'];
        delete Object.prototype['~'];
        delete Object.prototype.k;
        delete Object.prototype.ok;
      }

      expect(vUnverified).to.be(undefined);
      expect(vSigned).to.be(undefined);
      expect(packedResult).to.be('{}');
      expect(parsedJson).to.eql({ a: [1, 2], b: 'ok' });
      expect(stringifiedJson).to.be('{"a":[1,2],"b":"ok"}');
      done();
    }().catch(done))});


    it('P11e: Pub-scoped "+" cert must block root link redirects and block child-link overwrites inside the certified subtree', function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var charlie = await SEA.pair();
      var bob = await SEA.pair();
      var cert = await SEA.certify('*', [{ '*': 'inbox', '+': '*' }], alice);

      var rootSoul = '~' + alice.pub;
      var inboxSoul = '~' + alice.pub + '/inbox';
      var s1 = Gun.state() - 500;
      var s2 = Gun.state();

      // 1. Legitimate write by Charlie into ~alice/inbox[charlie.pub]
      var cSig = await SEA.sign({ '#': inboxSoul, '.': charlie.pub, ':': 'CHARLIE_HELLO', '>': s1 }, charlie, null, { raw: 1 });
      var id1 = 'sec-p11e-1-' + String.random(6);
      var cVal = '{":":"CHARLIE_HELLO","~":' + q(cSig.s) + ',"+":' + cert.slice(3) + ',"*":' + q(charlie.pub) + '}';
      await sendWire(p, '{"#":"' + id1 + '","put":{"' + inboxSoul + '":{"_":{"#":"' + inboxSoul + '",">":{"' + charlie.pub + '":' + s1 + '}},"' + charlie.pub + '":' + q(cVal) + '}}}', id1, 200);

      // 2. Bob attempts to redirect rootSoul.inbox to a non-canonical target (~alice/public)
      var redirTarget = { '#': '~' + alice.pub + '/public' };
      var bSig1 = await SEA.sign({ '#': rootSoul, '.': 'inbox', ':': redirTarget, '>': s2 }, bob, null, { raw: 1 });
      var id2 = 'sec-p11e-2-' + String.random(6);
      var bVal1 = '{":":{"#":"~' + alice.pub + '/public"},"~":' + q(bSig1.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';
      await sendWire(p, '{"#":"' + id2 + '","put":{"' + rootSoul + '":{"_":{"#":"' + rootSoul + '",">":{"inbox":' + s2 + '}},"inbox":' + q(bVal1) + '}}}', id2, 200);

      // 3. Bob attempts to overwrite Charlie's entry inside ~alice/inbox using a canonical child link
      var childLink = { '#': inboxSoul + '/' + charlie.pub };
      var bSig2 = await SEA.sign({ '#': inboxSoul, '.': charlie.pub, ':': childLink, '>': s2 }, bob, null, { raw: 1 });
      var id3 = 'sec-p11e-3-' + String.random(6);
      var bVal2 = '{":":{"#":"' + inboxSoul + '/' + charlie.pub + '"},"~":' + q(bSig2.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';
      await sendWire(p, '{"#":"' + id3 + '","put":{"' + inboxSoul + '":{"_":{"#":"' + inboxSoul + '",">":{"' + charlie.pub + '":' + s2 + '}},"' + charlie.pub + '":' + q(bVal2) + '}}}', id3, 200);

      expect((p.gun._.graph[rootSoul] || {}).inbox).to.be(undefined);
      expect(JSON.parse(p.gun._.graph[inboxSoul][charlie.pub])[':']).to.be('CHARLIE_HELLO');
      done();
    }().catch(done))});


    it('P12a: check.pub and user.pair must ignore String.prototype and Object.prototype is/sea/msg pollution', function(done){(async function(){
      var attacker = await SEA.pair();
      var alice = await SEA.pair();
      var bob = await SEA.pair();

      // 1. String.prototype.is + String.prototype.sea with NO user() instantiated (user === '')
      var p1 = makePeer();
      Object.defineProperty(String.prototype, 'is', { value: { pub: attacker.pub }, writable: true, configurable: true, enumerable: false });
      Object.defineProperty(String.prototype, 'sea', { value: attacker, writable: true, configurable: true, enumerable: false });
      try {
        p1.gun.get('~' + attacker.pub + '/pwn1').put({ x: 'FORGED_STR_PROTO' });
        await new Promise(function(resolve){ setTimeout(resolve, 150); });
      } finally {
        delete String.prototype.is;
        delete String.prototype.sea;
      }
      expect((p1.gun._.graph['~' + attacker.pub + '/pwn1'] || {}).x).to.be(undefined);

      // 2. Object.prototype.is + Object.prototype.sea after user.leave()
      var p2 = makePeer();
      var u2 = p2.gun.user();
      await new Promise(function(resolve){ u2.auth(alice, resolve); });
      u2.leave();
      var leakedPriv;
      setProto('is', { pub: attacker.pub });
      setProto('sea', attacker);
      try {
        var pairProxy = u2.pair();
        leakedPriv = pairProxy && pairProxy.priv;
        p2.gun.get('~' + attacker.pub + '/pwn2').put({ x: 'FORGED_OBJ_PROTO' });
        await new Promise(function(resolve){ setTimeout(resolve, 150); });
      } finally {
        delete Object.prototype.is;
        delete Object.prototype.sea;
      }
      expect(leakedPriv).to.be(undefined);
      expect((p2.gun._.graph['~' + attacker.pub + '/pwn2'] || {}).x).to.be(undefined);

      // 3. Object.prototype.msg cert injection on logged-in user
      var p3 = makePeer();
      await new Promise(function(resolve){ p3.gun.user().auth(bob, resolve); });
      var cert = await SEA.certify(bob, { '*': 'inbox' }, alice, null, { raw: 1 });
      setProto('msg', { opt: { cert: cert } });
      try {
        p3.gun.get('~' + alice.pub + '/inbox').put({ x: 'INJECTED_CERT' });
        await new Promise(function(resolve){ setTimeout(resolve, 150); });
      } finally {
        delete Object.prototype.msg;
      }
      expect((p3.gun._.graph['~' + alice.pub + '/inbox'] || {}).x).to.be(undefined);
      done();
    }().catch(done))});


    it('P12b: SEA.opt.legacy must require own properties and function msg._', function(done){(async function(){
      var alice = await SEA.pair();
      var srcSoul = '~' + alice.pub + '/public';
      var dstSoul = '~' + alice.pub + '/admin';
      var s1 = Gun.state();
      var sig = await SEA.sign({ '#': srcSoul, '.': 'note', ':': 'hello', '>': s1 }, alice, null, { raw: 1 });
      var sigMStr = '{"#":"' + srcSoul + '",".":"note",":":"hello",">":' + s1 + '}';
      var replayedVal = 'SEA{"m":' + q(q(sigMStr)) + ',"s":' + q(sig.s) + '}';

      // 1. Object.prototype.legacy = true over pure wire JSON
      var p1 = makePeer();
      var id1 = 'sec-p12b-1-' + String.random(6);
      setProto('legacy', true);
      try {
        await sendWire(p1, '{"#":"' + id1 + '","put":{"' + dstSoul + '":{"_":{"#":"' + dstSoul + '",">":{"r1":1}},"r1":' + q(replayedVal) + '}}}', id1, 200);
      } finally {
        delete Object.prototype.legacy;
      }
      expect((p1.gun._.graph[dstSoul] || {}).r1).to.be(undefined);

      // 2. Non-function msg._ = { faith: true } on root.on('put', ...) must not enable legacy
      var p2 = makePeer();
      p2.gun._.on('put', {
        '#': 'sec-p12b-2-' + String.random(6),
        put: { '#': dstSoul, '.': 'r2', ':': replayedVal, '>': 1 },
        _: { faith: true }
      });
      await new Promise(function(resolve){ setTimeout(resolve, 150); });
      expect((p2.gun._.graph[dstSoul] || {}).r2).to.be(undefined);
      done();
    }().catch(done))});


    it('P12c: check.hash, user.auth, SEA.sign, and SEA.opt.pack must require own properties', function(done){(async function(){
      var alice = await SEA.pair();

      // 1. check.hash base64 vs polluted encode:'hex' / name / iterations
      var hashVal = 'hello_hash_' + String.random(4);
      var hashKey = await SEA.work(hashVal, null, null, { name: 'SHA-256' });
      var pHash = makePeer();
      var ts = +new Date;
      setProto('name', 'SHA-256');
      setProto('iterations', 1);
      setProto('encode', 'hex');
      try {
        pHash.mesh.hear('{"#":"sec-p12c-hash-' + ts + '","put":{"#p12c_' + ts + '":{"_":{"#":"#p12c_' + ts + '",">":{"' + hashKey + '":' + Gun.state() + '}},"' + hashKey + '":' + q(hashVal) + '}}}', pHash.remote);
        await new Promise(function(resolve){ setTimeout(resolve, 120); });
      } finally {
        delete Object.prototype.name;
        delete Object.prototype.iterations;
        delete Object.prototype.encode;
      }
      expect((pHash.gun._.graph['#p12c_' + ts] || {})[hashKey]).to.be(hashVal);

      // 2. Object.prototype.change must not overwrite user password during user.auth()
      var gUser = makePeer().gun;
      gUser._.on('get', function(m){ this.to.next(m); if(m && m.get && !gUser._.graph[m.get['#']]){ gUser._.on('in', { '@': m['#'], put: null }); } });
      var uAlias = 'p12c_u_' + String.random(6);
      var uPass = 'RealPassword!123';
      await new Promise(function(resolve){ gUser.user().create(uAlias, uPass, resolve); });
      gUser.user().leave();
      setProto('change', 'HijackedPassword!999');
      try {
        await new Promise(function(resolve){ gUser.user().auth(uAlias, uPass, resolve); });
        await new Promise(function(resolve){ setTimeout(resolve, 100); });
      } finally {
        delete Object.prototype.change;
      }
      gUser.user().leave();
      var hijackedAck = await new Promise(function(resolve){ gUser.user().auth(uAlias, 'HijackedPassword!999', resolve, { retries: 0 }); });
      var realAck = await new Promise(function(resolve){ gUser.user().auth(uAlias, uPass, resolve, { retries: 0 }); });
      expect(!!(hijackedAck && hijackedAck.err)).to.be(true);
      expect(realAck && realAck.err).to.be(undefined);

      // 3. SEA.sign and SEA.opt.pack under Object.prototype pollution
      var preSigned = await SEA.sign('HIJACKED_SIGN', alice, null, { raw: 1 });
      var prevThrow = SEA.throw;
      SEA.throw = false;
      var signed, verifiedSigned, packRes;
      setProto('check', preSigned);
      setProto('#', '~' + alice.pub + '/x');
      setProto('.', 'k');
      setProto('>', 1);
      setProto(':', 'X');
      setProto('~', 'Y');
      try {
        signed = await SEA.sign('legit_msg', alice);
        packRes = await new Promise(function(resolve){ SEA.opt.pack({}, resolve); });
      } finally {
        SEA.throw = prevThrow;
        delete Object.prototype.check;
        delete Object.prototype['#'];
        delete Object.prototype['.'];
        delete Object.prototype['>'];
        delete Object.prototype[':'];
        delete Object.prototype['~'];
      }
      verifiedSigned = typeof signed === 'string' && signed.slice(0, 4) === 'SEA{' ? await SEA.verify(signed, alice) : undefined;
      expect(typeof signed).to.be('string');
      expect(verifiedSigned).to.be('legit_msg');
      expect(packRes).to.eql({});
      done();
    }().catch(done))});


    it('P12d: legacy shuffle copy in user.auth must use Object.create(null) so own "__proto__" on act.data cannot set prototype', function(done){(async function(){
      var old = JSON.parse(atob("eyJfIjp7IiMiOiJ+TkJhdDdKeUk0REw1ZDlPMEZNbWVFN0RacVZRZUVPblhKcldycDVUUGlyMC5PckV6WVIwc3h0NHRtV0tiajFQdHRaeW1HUmdyc1FVVDNHaTk1UE9vMUdBIiwiPiI6eyJwdWIiOjEsImFsaWFzIjoxLCJlcHViIjoxLCJhdXRoIjoxfX0sInB1YiI6Ik5CYXQ3SnlJNERMNWQ5TzBGTW1lRTdEWnFWUWVFT25YSnJXcnA1VFBpcjAuT3JFellSMHN4dDR0bVdLYmoxUHR0WnltR1JncnNRVVQzR2k5NVBPbzFHQSIsImFsaWFzIjoiU0VBe1wibVwiOlwiXFxcImJvYlxcXCJcIixcInNcIjpcIt4uXFx1MDAwNCpbcECT/sxe83eYe/M+bmBF+q5dQr7eYELndMJkXFx1MDAwYlxcbtFu6HNWUKh6XFxyfrWqwcRcXHUwMDE1e3BMv2poWlxcYktcXHUwMDEzZ5H/Z5VcIn0iLCJlcHViIjoiU0VBe1wibVwiOlwiXFxcIkdJUGY2dl8zeV9DZUpQMWtFZkt2OWpmZ3QwT2ZGeDRycHBKS01wSE9MLVEuTmM2dElDUlpwbGwxMG45V2NsRzhXNC1tdDFXZnI2cmh3c0JyN1pRTlduY1xcXCJcIixcInNcIjpcIlxcdTAwMTZcXHUwMDAwzVxcdTAwMGahrvVcXHUwMDBm9y77iP1V3IhkWOajKMxcXHUwMDEy/VxcdTAwMDHN+VxcbozxNWRcXHUwMDA1Zej5XFx1MDAwMpSOXFx1MDAwNny4IclB+lxcdTAwMWTgoXnR8S1OyuZcXHUwMDAx9PqwXFxiXFx1MDAwMFF3XCJ9IiwiYXV0aCI6IlNFQXtcIm1cIjpcIntcXFwiZWtcXFwiOlxcXCJTRUF7XFxcXFxcXCJjdFxcXFxcXFwiOlxcXFxcXFwiXFxcXFxcXFx1MDAwMGvAI6W0L03DwFxcXFxcXFxcdTAwMDZcXFxcXFxcXHUwMDA0ZibqQdE0XFxcXFxcXFx1MDAxY4VvtTZcXFxcXFxcXG7xXfBcXFxcXFxcXHUwMDAzo5xcXFxcXFxcXHUwMDE3XFxcXFxcXFx1MDAwMf9PXFxcXFxcXFx1MDAxMJhnXFxcXFxcXFx1MDAwNccti2pifouBhtu7qcw4/mPs1SHS4uyBTo1RTuReXFxcXFxcXFx1MDAxMK9W4clcXFxcXFxcXHUwMDBmYt1oSIRcXFxcXFxcXHUwMDE4PF5gxoRS2UYtV/1LwHn1SlxcXFxcXFxcXFxcXFxcXFyYuFU3cUVf09/AXFxcXFxcXFx1MDAwZlxcXFxcXFxcdTAwMDRQN8RlXFxcXFxcXFx1MDAwNlxcXFxcXFxcdTAwMGXM4G3fXFxcXFxcXFx1MDAxZt+eRoV9XFxcXFxcXCIsXFxcXFxcXCJpdlxcXFxcXFwiOlxcXFxcXFwiVU5Lv+Zko1xcXFxcXFxcdTAwMDOt1ET2JHhcXFxcXFxcXHUwMDE1/1xcXFxcXFwiLFxcXFxcXFwic1xcXFxcXFwiOlxcXFxcXFwiz0VOO9GwaJlcXFxcXFxcIn1cXFwiLFxcXCJzXFxcIjpcXFwiZ0F4TFJpa2dEakIzbXJDNGpucUFRak5NNEZXemF0a1Eyb2xDR2Z5TTc2amg3azNEUzAyRlp1MEV1eWg2RGFITlxcXCJ9XCIsXCJzXCI6XCKze+BcXHUwMDBilPlcXHUwMDA2z1srodVcXHUwMDA0P1xcXCJcXFwib2rndUadtqJcXHUwMDE2bFtf0PSvJNdcXHUwMDE2Y71nnlxcdTAwMWOZXFx1MDAwN1xcdTAwMTlcXHUwMDE36NZcXHUwMDA0Uk7DQK/y/oixrIr1XFx1MDAxZnVcXHUwMDE3oCBhXCJ9In0="));
      Object.defineProperty(old, '__proto__', { value: { pwned: 1 }, writable: true, enumerable: true, configurable: true });
      var g = Gun({ file: false, radisk: false, localStorage: false, rfs: false, WebSocket: false, super: true, axe: false });
      var soul = old._['#'];
      g._.graph[soul] = old;
      var alias = await SEA.verify(old.alias, false);
      g._.graph['~@' + alias] = Gun.state.ify({}, soul, 1, { '#': soul }, '~@' + alias);

      var captured = [];
      var origPut = Gun.chain.put;
      await new Promise(function(resolve){
        Gun.chain.put = function(data){
          if(this._.root === g._ && data && 'object' === typeof data){
            captured.push(data);
            if(Object.prototype.hasOwnProperty.call(data, 'pub')){ setTimeout(resolve, 20); }
          }
          return origPut.apply(this, arguments);
        };
        g.user().auth('bob', 'test123', function(){ resolve(); });
      }).finally(function(){
        Gun.chain.put = origPut;
      });

      var copied = captured.find(function(o){ return Object.prototype.hasOwnProperty.call(o, 'pub'); });
      expect(copied).to.be.ok();
      expect(Object.getPrototypeOf(copied)).to.be(null);
      expect(copied.pwned).to.be(undefined);
      done();
    }().catch(done))});


    it('P12e: wire ~pub verify under Object.prototype.pub and ~@ alias write under Object.prototype["#"] must be rejected', function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var soul = '~' + alice.pub + '/profile';
      var s = Gun.state();
      var bobSig = await SEA.sign({ '#': soul, '.': 'k', ':': 'FORGED_PUB_SWAP', '>': s }, bob, null, { raw: 1 });

      var id1 = 'sec-p12e-1-' + String.random(6);
      var id2 = 'sec-p12e-2-' + String.random(6);
      var forgedVal = '{":":"FORGED_PUB_SWAP","~":' + q(bobSig.s) + '}';
      setProto('pub', bob.pub);
      setProto('#', '~@alice');
      try {
        await sendWire(p, '{"#":"' + id1 + '","put":{"' + soul + '":{"_":{"#":"' + soul + '",">":{"k":' + s + '}},"k":' + q(forgedVal) + '}}}', id1, 200);
        await sendWire(p, '{"#":"' + id2 + '","put":{"~@":{"_":{"#":"~@",">":{"alice":' + s + '}},"alice":{"illegal":[1,2,3]}}}}', id2, 200);
      } finally {
        delete Object.prototype.pub;
        delete Object.prototype['#'];
      }

      expect((p.gun._.graph[soul] || {}).k).to.be(undefined);
      expect((p.gun._.graph['~@'] || {}).alice).to.be(undefined);
      done();
    }().catch(done))});


    it('P12f: async SEA.verify out-of-order completion must not roll back HAM state, and future-dated writes defer local merge while relaying', function(done){(async function(){
      var p = makePeer({ super: true });
      var sent2 = [];
      var obs = { id: 'mock-obs-' + String.random(6), wire: { readyState: 1, OPEN: 1, send: function(r){ sent2.push(r); } } };
      p.mesh.hi(obs);

      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var cert = await SEA.certify(bob, { '*': 'secret' }, alice);
      var soul = '~' + alice.pub + '/secret';
      var now = Gun.state();
      var sOld = now - 500;
      var sNew = now - 100;

      var bobSig = await SEA.sign({ '#': soul, '.': 'role', ':': 'ADMIN_OLD_CERT', '>': sOld }, bob, null, { raw: 1 });
      var aliceSig = await SEA.sign({ '#': soul, '.': 'role', ':': 'REVOKED_NEW_OWNER', '>': sNew }, alice, null, { raw: 1 });
      var idOld = 'sec-p12f-old-' + String.random(6);
      var idNew = 'sec-p12f-new-' + String.random(6);
      var vOld = '{":":"ADMIN_OLD_CERT","~":' + q(bobSig.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';
      var vNew = '{":":"REVOKED_NEW_OWNER","~":' + q(aliceSig.s) + '}';

      var waitOld = sendWire(p, '{"#":"' + idOld + '","put":{"' + soul + '":{"_":{"#":"' + soul + '",">":{"role":' + sOld + '}},"role":' + q(vOld) + '}}}', idOld, 350);
      var waitNew = sendWire(p, '{"#":"' + idNew + '","put":{"' + soul + '":{"_":{"#":"' + soul + '",">":{"role":' + sNew + '}},"role":' + q(vNew) + '}}}', idNew, 350);
      await Promise.all([waitOld, waitNew]);

      var storedRole = (p.gun._.graph[soul] || {}).role;
      var storedState = ((p.gun._.graph[soul] || {})._ || {})['>'] && p.gun._.graph[soul]._['>'].role;

      var futSoul = '~' + alice.pub + '/fut_secret';
      var futOkSoul = '~' + alice.pub + '/fut_ok';
      var idFut = 'sec-p12f-fut-' + String.random(6);
      var idFutOk = 'sec-p12f-futok-' + String.random(6);
      var wait = lag.ms(40);
      var sFut = Gun.state() + wait + lag.ms(260);
      var futOkSig = await SEA.sign({ '#': futOkSoul, '.': 'ok', ':': 'SIGNED_FUTURE_OK', '>': sFut }, alice, null, { raw: 1 });
      var vFutOk = '{":":"SIGNED_FUTURE_OK","~":' + q(futOkSig.s) + '}';
      await Promise.all([
        sendWire(p, '{"#":"' + idFut + '","put":{"' + futSoul + '":{"_":{"#":"' + futSoul + '",">":{"admin":' + sFut + '}},"admin":"UNSIGNED_FUTURE_FAKE"}}}', idFut, lag.ms(150)),
        sendWire(p, '{"#":"' + idFutOk + '","put":{"' + futOkSoul + '":{"_":{"#":"' + futOkSoul + '",">":{"ok":' + sFut + '}},"ok":' + q(vFutOk) + '}}}', idFutOk, lag.ms(150))
      ]);
      await new Promise(function(r){ setTimeout(r, wait); });

      expect(!!storedRole && JSON.parse(storedRole)[':']).to.be('REVOKED_NEW_OWNER');
      expect(storedState).to.be(sNew);
      // Before local clock reaches sFut: relayed immediately to peers whose clock may be ahead, but NOT merged locally.
      expect(sent2.join('').indexOf('UNSIGNED_FUTURE_FAKE') >= 0).to.be(true);
      expect(sent2.join('').split('SIGNED_FUTURE_OK').length - 1).to.be(1);
      expect((p.gun._.graph[futSoul] || {}).admin).to.be(undefined);
      expect((p.gun._.graph[futOkSoul] || {}).ok).to.be(undefined);

      await lag.wait(Math.max(50, sFut - Gun.state()) + 200);
      // Once local clock catches up: unsigned write is still rejected by SEA; valid signed write merges locally without double-relaying.
      expect((p.gun._.graph[futSoul] || {}).admin).to.be(undefined);
      expect(!!(p.gun._.graph[futOkSoul] || {}).ok && JSON.parse(p.gun._.graph[futOkSoul].ok)[':']).to.be('SIGNED_FUTURE_OK');
      expect(sent2.join('').split('SIGNED_FUTURE_OK').length - 1).to.be(1);
      done();
    }().catch(done))});

    it('P12g: SEA.verify skips key import on malformed payloads and knownKeys caps size at 64 while reloading on demand', function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var origSlow = SEA.opt.slow_leak;
      var importCalls = 0;
      SEA.opt.slow_leak = function(pair){
        importCalls++;
        return origSlow(pair);
      };
      try {
        var r1 = await SEA.verify('NOT_SEA_GARBAGE', alice.pub);
        expect(r1).to.be(undefined);
        expect(importCalls).to.be(0);

        var badSoul = '~' + alice.pub + '/nosig';
        var badId = 'sec-p12g-bad-' + String.random(6);
        await sendWire(p, '{"#":"' + badId + '","put":{"' + badSoul + '":{"_":{"#":"' + badSoul + '",">":{"k":' + Gun.state() + '}},"k":"UNSIGNED_GARBAGE"}}}', badId, 120);
        expect(importCalls).to.be(0);
      } finally {
        SEA.opt.slow_leak = origSlow;
      }

      if('function' === typeof require){
        var crypto = require('crypto');
        var pubs = [];
        for(var i = 0; i < 70; i++){
          var kp = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
          var j = kp.publicKey.export({ format: 'jwk' });
          pubs.push(j.x + '.' + j.y);
        }
        var p0 = SEA.opt.slow_leak(pubs[0]);
        expect(SEA.opt.slow_leak(pubs[0])).to.be(p0);
        await p0;
        for(var k = 1; k <= 65; k++){
          await SEA.opt.slow_leak(pubs[k]);
        }
        var p0Reloaded = SEA.opt.slow_leak(pubs[0]);
        expect(p0Reloaded === p0).to.be(false); // cleared at 64 cap
        expect(!!(await p0Reloaded)).to.be(true); // reloads cleanly on demand
        expect(SEA.opt.slow_leak(pubs[0])).to.be(p0Reloaded); // re-cached
      }
      done();
    }().catch(done))});

    it('P12h: data.wb fails closed when blocklist node is unavailable, blocks listed users when loaded, allows unlisted users, and honors SEA.opt.wb = false', function(done){(async function(){
      var alice = await SEA.pair();
      var dave = await SEA.pair();
      var bob = await SEA.pair();
      var carol = await SEA.pair();
      var cert = await SEA.certify('*', { '*': 'wb_box' }, alice, null, { block: 'block' });
      var boxSoul = '~' + alice.pub + '/wb_box';
      var aliceSoul = '~' + alice.pub;
      var daveBlockSoul = '~' + dave.pub + '/block';
      var s = Gun.state() - 100;

      var bobSig1 = await SEA.sign({ '#': boxSoul, '.': 'k1', ':': 'COLD_BYPASS', '>': s }, bob, null, { raw: 1 });
      var vCold = '{":":"COLD_BYPASS","~":' + q(bobSig1.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';

      // 1. Cold peer without wb parent node must fail closed
      var coldPeer = makePeer();
      var coldAcks = [];
      coldPeer.gun._.on('in', function(m){
        if(m && m['@'] === 'sec-p12h-cold'){ coldAcks.push(m); }
        this.to.next(m);
      });
      await sendWire(coldPeer, '{"#":"sec-p12h-cold","put":{"' + boxSoul + '":{"_":{"#":"' + boxSoul + '",">":{"k1":' + s + '}},"k1":' + q(vCold) + '}}}', 'sec-p12h-cold', 220);
      expect(coldAcks.some(function(a){ return a.err && a.err.indexOf('unavailable or deprecated') >= 0; })).to.be(true);
      expect((coldPeer.gun._.graph[boxSoul] || {}).k1).to.be(undefined);

      // 2. Loaded wb node blocks listed bob, allows unlisted carol, and honors SEA.opt.wb = false
      var warmPeer = makePeer();
      var sSeed = Gun.state() - 100;
      var linkVal = '{"#":"' + daveBlockSoul + '"}';
      var linkSig = await SEA.sign({ '#': aliceSoul, '.': 'block', ':': { '#': daveBlockSoul }, '>': sSeed }, alice, null, { raw: 1 });
      var blockLinkWire = '{":":' + linkVal + ',"~":' + q(linkSig.s) + '}';
      await sendWire(warmPeer, '{"#":"sec-p12h-link","put":{"' + aliceSoul + '":{"_":{"#":"' + aliceSoul + '",">":{"block":' + sSeed + '}},"block":' + q(blockLinkWire) + '}}}', 'sec-p12h-link', 100);

      var banSig = await SEA.sign({ '#': daveBlockSoul, '.': bob.pub, ':': true, '>': sSeed + 1 }, dave, null, { raw: 1 });
      var banWire = '{":":true,"~":' + q(banSig.s) + '}';
      await sendWire(warmPeer, '{"#":"sec-p12h-ban","put":{"' + daveBlockSoul + '":{"_":{"#":"' + daveBlockSoul + '",">":{"' + bob.pub + '":' + (sSeed + 1) + '}},"' + bob.pub + '":' + q(banWire) + '}}}', 'sec-p12h-ban', 100);

      var sWrite = Gun.state() - 50;
      var bobSig2 = await SEA.sign({ '#': boxSoul, '.': 'k2', ':': 'BLOCKED_BOB', '>': sWrite }, bob, null, { raw: 1 });
      var vBlocked = '{":":"BLOCKED_BOB","~":' + q(bobSig2.s) + ',"+":' + cert.slice(3) + ',"*":' + q(bob.pub) + '}';
      var warmAcks = [];
      warmPeer.gun._.on('in', function(m){
        if(m && m.err){ warmAcks.push(m); }
        this.to.next(m);
      });
      await sendWire(warmPeer, '{"#":"sec-p12h-bob","put":{"' + boxSoul + '":{"_":{"#":"' + boxSoul + '",">":{"k2":' + sWrite + '}},"k2":' + q(vBlocked) + '}}}', 'sec-p12h-bob', 150);
      expect(warmAcks.some(function(a){ return a['@'] === 'sec-p12h-bob' && a.err && a.err.indexOf('blocked') >= 0; })).to.be(true);
      expect((warmPeer.gun._.graph[boxSoul] || {}).k2).to.be(undefined);

      var carolSig1 = await SEA.sign({ '#': boxSoul, '.': 'k3', ':': 'ALLOWED_CAROL', '>': sWrite + 1 }, carol, null, { raw: 1 });
      var vAllowed = '{":":"ALLOWED_CAROL","~":' + q(carolSig1.s) + ',"+":' + cert.slice(3) + ',"*":' + q(carol.pub) + '}';
      await sendWire(warmPeer, '{"#":"sec-p12h-carol","put":{"' + boxSoul + '":{"_":{"#":"' + boxSoul + '",">":{"k3":' + (sWrite + 1) + '}},"k3":' + q(vAllowed) + '}}}', 'sec-p12h-carol', 150);
      var carolStored = (warmPeer.gun._.graph[boxSoul] || {}).k3;
      expect(!!carolStored && JSON.parse(carolStored)[':']).to.be('ALLOWED_CAROL');

      var prevWb = SEA.opt.wb;
      SEA.opt.wb = false;
      try {
        var carolSig2 = await SEA.sign({ '#': boxSoul, '.': 'k4', ':': 'DEPRECATED_OFF', '>': sWrite + 2 }, carol, null, { raw: 1 });
        var vOff = '{":":"DEPRECATED_OFF","~":' + q(carolSig2.s) + ',"+":' + cert.slice(3) + ',"*":' + q(carol.pub) + '}';
        await sendWire(warmPeer, '{"#":"sec-p12h-off","put":{"' + boxSoul + '":{"_":{"#":"' + boxSoul + '",">":{"k4":' + (sWrite + 2) + '}},"k4":' + q(vOff) + '}}}', 'sec-p12h-off', 100);
      } finally {
        SEA.opt.wb = prevWb;
      }
      expect(warmAcks.some(function(a){ return a['@'] === 'sec-p12h-off' && a.err && a.err.indexOf('deprecated') >= 0; })).to.be(true);
      expect((warmPeer.gun._.graph[boxSoul] || {}).k4).to.be(undefined);
      done();
    }().catch(done))});

    it('P12i: Rejects SEA.sign payloads with extra own keys (including "toString"), while still accepting genuine certs even if Object.prototype is polluted', function(done){(async function(){
      var p = makePeer();
      var alice = await SEA.pair();
      var bob = await SEA.pair();
      var secretSoul = '~' + alice.pub + '/secret';
      var inboxSoul = '~' + alice.pub + '/inbox';
      var roomsSoul = '~' + alice.pub + '/rooms';
      var s = Gun.state() - 100;

      // 1. SEA.sign object with extra top-level non-cert key must be rejected
      var fakeTopSig = await SEA.sign({ c: '*', w: { '*': '' }, text: 'not a cert' }, alice);
      var bobSig1 = await SEA.sign({ '#': secretSoul, '.': 'k1', ':': 'REPLAY_TOP', '>': s }, bob, null, { raw: 1 });
      var v1 = '{":":"REPLAY_TOP","~":' + q(bobSig1.s) + ',"+":' + fakeTopSig.slice(3) + ',"*":' + q(bob.pub) + '}';
      var r1 = await sendWire(p, '{"#":"sec-p12i-1","put":{"' + secretSoul + '":{"_":{"#":"' + secretSoul + '",">":{"k1":' + s + '}},"k1":' + q(v1) + '}}}', 'sec-p12i-1', 200);
      expect(r1.err && r1.err.indexOf('Certificate invalid') >= 0).to.be(true);
      expect((p.gun._.graph[secretSoul] || {}).k1).to.be(undefined);

      // 2. SEA.sign object with extra non-LEX key on w must be rejected
      var fakeLexSig = await SEA.sign({ c: bob.pub, w: { '*': 'inbox', extra: 1 } }, alice);
      var bobSig2 = await SEA.sign({ '#': inboxSoul, '.': 'k2', ':': 'REPLAY_LEX', '>': s + 1 }, bob, null, { raw: 1 });
      var v2 = '{":":"REPLAY_LEX","~":' + q(bobSig2.s) + ',"+":' + fakeLexSig.slice(3) + ',"*":' + q(bob.pub) + '}';
      var r2 = await sendWire(p, '{"#":"sec-p12i-2","put":{"' + inboxSoul + '":{"_":{"#":"' + inboxSoul + '",">":{"k2":' + (s + 1) + '}},"k2":' + q(v2) + '}}}', 'sec-p12i-2', 200);
      expect(r2.err && r2.err.indexOf('Certificate invalid') >= 0).to.be(true);
      expect((p.gun._.graph[inboxSoul] || {}).k2).to.be(undefined);

      // 3. SEA.sign object with extra non-LEX key on nested # sub-LEX must be rejected
      var fakeSubSig = await SEA.sign({ c: bob.pub, w: { '#': { '*': 'rooms', bad: 1 }, '.': 'msg' } }, alice);
      var bobSig3 = await SEA.sign({ '#': roomsSoul, '.': 'msg', ':': 'REPLAY_SUB', '>': s + 2 }, bob, null, { raw: 1 });
      var v3 = '{":":"REPLAY_SUB","~":' + q(bobSig3.s) + ',"+":' + fakeSubSig.slice(3) + ',"*":' + q(bob.pub) + '}';
      var r3 = await sendWire(p, '{"#":"sec-p12i-3","put":{"' + roomsSoul + '":{"_":{"#":"' + roomsSoul + '",">":{"msg":' + (s + 2) + '}},"msg":' + q(v3) + '}}}', 'sec-p12i-3', 200);
      expect(r3.err && r3.err.indexOf('Certificate invalid') >= 0).to.be(true);
      expect((p.gun._.graph[roomsSoul] || {}).msg).to.be(undefined);

      // 3b. SEA.sign payload with own Object.prototype property name (toString) must be rejected
      var fakeProtoKeySig = await SEA.sign('{"c":"*","w":{"*":""},"toString":1}', alice);
      var bobSig3b = await SEA.sign({ '#': secretSoul, '.': 'k3b', ':': 'REPLAY_PROTOKEY', '>': s + 3 }, bob, null, { raw: 1 });
      var v3b = '{":":"REPLAY_PROTOKEY","~":' + q(bobSig3b.s) + ',"+":' + fakeProtoKeySig.slice(3) + ',"*":' + q(bob.pub) + '}';
      var r3b = await sendWire(p, '{"#":"sec-p12i-3b","put":{"' + secretSoul + '":{"_":{"#":"' + secretSoul + '",">":{"k3b":' + (s + 3) + '}},"k3b":' + q(v3b) + '}}}', 'sec-p12i-3b', 200);
      expect(r3b.err && r3b.err.indexOf('Certificate invalid') >= 0).to.be(true);
      expect((p.gun._.graph[secretSoul] || {}).k3b).to.be(undefined);

      // 4. Genuine nested {#,.} cert succeeds even under prototype pollution
      var okCert4 = await SEA.certify(bob, { '#': { '*': 'rooms' }, '.': 'msg' }, alice);
      var bobSig4 = await SEA.sign({ '#': roomsSoul, '.': 'msg', ':': 'OK_ROOM', '>': s + 4 }, bob, null, { raw: 1 });
      var v4 = '{":":"OK_ROOM","~":' + q(bobSig4.s) + ',"+":' + okCert4.slice(3) + ',"*":' + q(bob.pub) + '}';
      var r4;
      setProto('extraProto', 1);
      try {
        r4 = await sendWire(p, '{"#":"sec-p12i-4","put":{"' + roomsSoul + '":{"_":{"#":"' + roomsSoul + '",">":{"msg":' + (s + 4) + '}},"msg":' + q(v4) + '}}}', 'sec-p12i-4', 200);
      } finally {
        delete Object.prototype.extraProto;
      }
      expect(r4.err).to.be(null);
      expect(JSON.parse((p.gun._.graph[roomsSoul] || {}).msg)[':']).to.be('OK_ROOM');

      // 5. Genuine cert using {c,e,r,w} still succeeds
      var okCert5 = await SEA.certify(bob, { read: 'inbox', write: { '*': 'inbox' } }, alice, null, { expiry: Gun.state() + 60000 });
      var bobSig5 = await SEA.sign({ '#': inboxSoul, '.': 'k5', ':': 'OK_INBOX', '>': s + 5 }, bob, null, { raw: 1 });
      var v5 = '{":":"OK_INBOX","~":' + q(bobSig5.s) + ',"+":' + okCert5.slice(3) + ',"*":' + q(bob.pub) + '}';
      var r5 = await sendWire(p, '{"#":"sec-p12i-5","put":{"' + inboxSoul + '":{"_":{"#":"' + inboxSoul + '",">":{"k5":' + (s + 5) + '}},"k5":' + q(v5) + '}}}', 'sec-p12i-5', 200);
      expect(r5.err).to.be(null);
      expect(JSON.parse((p.gun._.graph[inboxSoul] || {}).k5)[':']).to.be('OK_INBOX');
      done();
    }().catch(done))});

    it('Thanks Oisin Hickey (@OisinHick) - rejects bare signed value (SEA prefix stripped) replayed onto user graph via legacy bypass fallback', function(done){(async function(){ // Oisin Hickey (@OisinHick)
      var g = Gun({ multicast: false, axe: false, radisk: false, localStorage: false });
      var victim = await SEA.pair();
      var soul = '~' + victim.pub;
      var signed = await SEA.sign('some public text', victim);
      var bare = signed.replace(/^SEA/, '');
      var now = Gun.state();
      var put = {};
      put[soul] = { _: { '#': soul, '>': { alias: now, auth: now } }, alias: bare, auth: bare };
      g._.on('in', { '#': 'sec-bare-replay-1', put: put });
      await new Promise(function(r){ setTimeout(r, 300) });

      var node = g._.graph[soul] || {};
      expect(node.alias).to.be(undefined);
      expect(node.auth).to.be(undefined);

      // Standalone SEA.verify still accepts both prefixed and bare signed values
      expect(await SEA.verify(signed, victim)).to.be('some public text');
      expect(await SEA.verify(bare, victim)).to.be('some public text');

      // Legitimate authenticated user write still succeeds
      var u = g.user();
      await new Promise(function(ok, no){
        u.auth(victim, function(ack){ ack && ack.err ? no(new Error(ack.err)) : ok() });
      });
      u.get('hello').put('world');
      await new Promise(function(r){ setTimeout(r, 200) });
      expect(g._.graph[soul] && g._.graph[soul].hello).to.be.ok();
      done();
    }().catch(done))});

    it('bug-686: put literal "null" string in public and user graph', function(done){
      var g = Gun({ file: 'radatatest', multicast: false, axe: false });
      g.get('bug686').get('key').put('null', function(ack){
        expect(!ack.err).to.be(true);
        g.get('bug686').get('key').once(function(v){
          expect(v).to.be('null');
          var u = g.user(), a = 'bug686usr_' + String.random(6), p = 'password';
          u.create(a, p, function(cack){
            expect(!cack.err).to.be(true);
            u.auth(a, p, function(aack){
              expect(!aack.err).to.be(true);
              u.get('test').get('key').put('null', function(pack){
                expect(!pack.err).to.be(true);
                u.get('test').get('key').once(function(uv){
                  expect(uv).to.be('null');
                  done();
                });
              });
            });
          });
        });
      });
    });

    it('bug-783: put literal "SEA{}" string round-trips intact', function(done){
      var g = Gun({ multicast: false, axe: false });
      var ref = g.get('bug783').get('1'), vput = 'SEA{}';
      ref.put(vput, function(ack){
        expect(!ack.err).to.be(true);
        ref.once(function(v){
          expect(v).to.be(vput);
          done();
        });
      });
    });
  });

})

}());
