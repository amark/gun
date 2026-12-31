// DO: remember to require this from rad tests
;(function(){
if('function' !== typeof require){ return }
var assert = require('assert');

describe('Cloud adapters (mocked)', function(){
  it('Azure Blob adapter: put/get/list/del, traversal block, prototype safety, concurrent put, list coalesce', function(done){
    var Store = require('../../lib/azure');
    var blobs = new Map(), hold = null, lists = 0;
    var client = {
      createIfNotExists: function(){ return Promise.resolve(); },
      getBlockBlobClient: function(name){
        return {
          uploadData: function(buf){
            var p = hold ? hold : Promise.resolve();
            hold = null;
            return p.then(function(){ blobs.set(name, Buffer.from(buf)); });
          },
          downloadToBuffer: function(){
            if(!blobs.has(name)){
              var e = new Error('BlobNotFound'); e.statusCode = 404; e.code = 'BlobNotFound';
              return Promise.reject(e);
            }
            return Promise.resolve(blobs.get(name));
          },
          deleteIfExists: function(){ blobs.delete(name); return Promise.resolve(); }
        };
      },
      listBlobsFlat: function(opts){
        lists++;
        var p = (opts && opts.prefix) || '', ks = [];
        blobs.forEach(function(v, k){ if(!p || 0 === k.indexOf(p)){ ks.push(k); } });
        var idx = 0;
        return {
          next: function(){
            if(idx >= ks.length){ return Promise.resolve({ done: true }); }
            return Promise.resolve({ done: false, value: { name: ks[idx++] } });
          }
        };
      }
    };
    (async function(){
      blobs.set('other/secret', Buffer.from('nope'));
      var store = Store({ file: 'az_rad_t', newStore: true, rfs: false, azureBlob: { containerClient: client, prefix: '/app/' } });
      await new Promise(function(ok, no){ store.put('hello', 'world', function(e, r){ e ? no(e) : (assert.strictEqual(r, 'azure'), ok()); }); });
      await new Promise(function(ok, no){ store.get('hello', function(e, d){ e ? no(e) : (assert.strictEqual(d, 'world'), ok()); }); });
      var names = [];
      await new Promise(function(ok){ store.list(function(n){ if(!n){ ok(); } else { names.push(n); } }); });
      assert.deepStrictEqual(names, ['hello']);
      var bad = ['', '.', '..', '../outside', 'a/b', 'a\\b', 'a:b', 'a\0b'];
      for(var i = 0; i < bad.length; i++){
        await new Promise(function(ok){ store.put(bad[i], 'x', function(e){ assert.strictEqual(e, 'Invalid file name!'); ok(); }); });
        await new Promise(function(ok){ store.get(bad[i], function(e){ assert.strictEqual(e, 'Invalid file name!'); ok(); }); });
        await new Promise(function(ok){ store.del(bad[i], function(e){ assert.strictEqual(e, 'Invalid file name!'); ok(); }); });
      }
      var pkeys = ['toString', 'constructor', 'valueOf', '__proto__'];
      for(var j = 0; j < pkeys.length; j++){
        await new Promise(function(ok){ store.get(pkeys[j], function(e, d){ assert.strictEqual(e, undefined); assert.strictEqual(d, undefined); ok(); }); });
      }
      assert.strictEqual(({}).polluted, undefined);
      var release;
      hold = new Promise(function(ok){ release = ok; });
      var p1 = new Promise(function(ok){ store.put('race', 'v1', ok); });
      var p2 = new Promise(function(ok){ store.put('race', 'v2', ok); });
      await new Promise(function(ok){ store.get('race', function(e, d){ assert.strictEqual(d, 'v2'); ok(); }); });
      release();
      await Promise.all([p1, p2]);
      await new Promise(function(ok){ store.get('race', function(e, d){ assert.strictEqual(d, 'v2'); ok(); }); });
      var l0 = lists, r1 = [], r2 = [];
      await Promise.all([
        new Promise(function(ok){ store.list(function(n){ if(!n){ ok(); } else { r1.push(n); } }); }),
        new Promise(function(ok){ store.list(function(n){ if(!n){ ok(); } else { r2.push(n); } }); })
      ]);
      assert.strictEqual(lists - l0, 1);
      assert.deepStrictEqual(r1, r2);
      assert.strictEqual(Store({ file: 'az_rad_empty', newStore: true, rfs: false, azureBlob: { containerName: 'c' } }), undefined);
      done();
    }()).catch(done);
  });

  it('RS3 v3 wrapper (@aws-sdk/client-s3 shape): put/get/list/del via S3Client.send', function(done){
    var RS3 = require('../../lib/rs3');
    if(!RS3.wrapV3){ return done(new Error('RS3.wrapV3 missing')); }
    var map = new Map();
    function Cmd(kind, p){ this.kind = kind; this.params = p; }
    var mockSDK = {
      S3Client: function(){
        this.send = function(cmd){
          var p = cmd.params || {};
          if('put' === cmd.kind){ map.set(p.Key, Buffer.from(p.Body)); return Promise.resolve({}); }
          if('get' === cmd.kind){
            if(!map.has(p.Key)){ var e = new Error('NoSuchKey'); e.code = 'NoSuchKey'; return Promise.reject(e); }
            var b = map.get(p.Key);
            return Promise.resolve({ Body: { transformToByteArray: function(){ return Promise.resolve(new Uint8Array(b)); } } });
          }
          if('del' === cmd.kind){ map.delete(p.Key); return Promise.resolve({}); }
          if('list' === cmd.kind){
            var pre = p.Prefix || '', out = [];
            map.forEach(function(v, k){ if(!pre || 0 === k.indexOf(pre)){ out.push({ Key: k }); } });
            return Promise.resolve({ Contents: out, IsTruncated: false });
          }
          return Promise.reject(new Error('unknown cmd'));
        };
      },
      GetObjectCommand: function(p){ return new Cmd('get', p); },
      PutObjectCommand: function(p){ return new Cmd('put', p); },
      DeleteObjectCommand: function(p){ return new Cmd('del', p); },
      ListObjectsV2Command: function(p){ return new Cmd('list', p); }
    };
    var s3 = RS3.wrapV3(mockSDK, { region: 'us-east-1', endpoint: 'localhost:9000', sslEnabled: false, forcePathStyle: true });
    var store = RS3({ file: 's3_rad_t', rfs: false, s3: { bucket: 'b', prefix: 'p', s3: s3 } });
    store.put('k1', 'val1', function(err, ok){
      assert(!err);
      assert.strictEqual(ok, 's3');
      store.get('k1', function(err2, d){
        assert(!err2);
        assert.strictEqual(d.toString('utf8'), 'val1');
        var got = [];
        store.list(function(n){
          if(!n){
            assert.deepStrictEqual(got, ['k1']);
            store.del('k1', function(err3){
              assert(!err3);
              store.get('k1', function(err4, d4){
                assert(!err4);
                assert.strictEqual(d4, undefined);
                done();
              });
            });
          } else { got.push(n); }
        });
      });
    });
  });
});
}());
