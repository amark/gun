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

}(this));

;(function(){
Gun = root.Gun

var Radix = (Gun.window && Gun.window.Radix) || require('../../lib/radix');

describe('RAD', function(){

var names = ["Adalard","Adora","Aia","Albertina","Alfie","Allyn","Amabil","Ammamaria","Andy","Anselme","Ardeen","Armand","Ashelman","Aube","Averyl","Baker","Barger","Baten","Bee","Benia","Bernat","Bevers","Bittner","Bobbe","Bonny","Boyce","Breech","Brittaney","Bryn","Burkitt","Cadmann","Campagna","Carlee","Carver","Cavallaro","Chainey","Chaunce","Ching","Cianca","Claudina","Clyve","Colon","Cooke","Corrina","Crawley","Cullie","Dacy","Daniela","Daryn","Deedee","Denie","Devland","Dimitri","Dolphin","Dorinda","Dream","Dunham","Eachelle","Edina","Eisenstark","Elish","Elvis","Eng","Erland","Ethan","Evelyn","Fairman","Faus","Fenner","Fillander","Flip","Foskett","Fredette","Fullerton","Gamali","Gaspar","Gemina","Germana","Gilberto","Giuditta","Goer","Gotcher","Greenstein","Grosvenor","Guthrey","Haldane","Hankins","Harriette","Hayman","Heise","Hepsiba","Hewie","Hiroshi","Holtorf","Howlond","Hurless","Ieso","Ingold","Isidora","Jacoba","Janelle","Jaye","Jennee","Jillana","Johnson","Josy","Justinian","Kannan","Kast","Keeley","Kennett","Kho","Kiran","Knowles","Koser","Kroll","LaMori","Lanctot","Lasky","Laverna","Leff","Leonanie","Lewert","Lilybel","Lissak","Longerich","Lou","Ludeman","Lyman","Madai","Maia","Malvina","Marcy","Maris","Martens","Mathilda","Maye","McLain","Melamie","Meras","Micco","Millburn","Mittel","Montfort","Moth","Mutz","Nananne","Nazler","Nesta","Nicolina","Noellyn","Nuli","Ody","Olympie","Orlena","Other","Pain","Parry","Paynter","Pentheas","Pettifer","Phyllida","Plath","Posehn","Proulx","Quinlan","Raimes","Ras","Redmer","Renelle","Ricard","Rior","Rocky","Ron","Rosetta","Rubia","Ruttger","Salbu","Sandy","Saw","Scholz","Secor","September","Shanleigh","Shenan","Sholes","Sig","Sisely","Soble","Spanos","Stanwinn","Stevie","Stu","Suzanne","Tacy","Tanney","Tekla","Thackeray","Thomasin","Tilla","Tomas","Tracay","Tristis","Ty","Urana","Valdis","Vasta","Vezza","Vitoria","Wait","Warring","Weissmann","Whetstone","Williamson","Wittenburg","Wymore","Yoho","Zamir","Zimmermann"];

//console.log("HYPER TEST");var z = 10000; while(--z){ names.push(Gun.text.random(7)) }this.timeout(9000);

  describe('Radix', function(){
    var radix = Radix();

    it('unit', function(){
        var rad = Radix();
        rad('asdf.pub', 'yum');
        rad('ablah', 'cool');
        rad('ab', {yes: 1});
        rad('node/circle.bob', 'awesome');

        expect(JSON.parse(JSON.stringify(rad('asdf.')))).to.be.eql({pub: {'': 'yum'}});
        expect(rad('nv/foo.bar')).to.be(undefined);
        expect(rad('ab')).to.eql({yes: 1});
        expect(JSON.parse(JSON.stringify(rad()))).to.be.eql({"a":{"sdf.pub":{"":"yum"},"b":{"lah":{"":"cool"},"":{"yes":1}}},"node/circle.bob":{"":"awesome"}});
    });

    it('radix write read', function(done){
        var all = {};
        names.forEach(function(v,i){
            v = v.toLowerCase();
            all[v] = v;
            radix(v, i)
        });
        expect(Object.empty(all)).to.not.be.ok();
        Radix.map(radix, function(v,k){
            delete all[k];
        });
        expect(Object.empty(all)).to.be.ok();
        done();
    });

    it('radix write read again', function(done){
        var all = {};
        names.forEach(function(v,i){
            v = v.toLowerCase();
            all[v] = v;
            //rad(v, i)
        });
        expect(Object.empty(all)).to.not.be.ok();
        Radix.map(radix, function(v,k){
            delete all[k];
        });
        expect(Object.empty(all)).to.be.ok();
        done();
    });

    it('radix read start end', function(done){
        var all = {}, start = 'Warring'.toLowerCase(), end = 'Zamir'.toLowerCase();
        names.forEach(function(v,i){
            v = v.toLowerCase();
            if(v < start){ return }
            if(end < v){ return }
            all[v] = v;
            //rad(v, i)
        });
        expect(Object.empty(all)).to.not.be.ok();
        Radix.map(radix, function(v,k, a,b){
            //if(!all[k]){ throw "out of range!" }
            delete all[k];
        }, {start: start, end: end});
        expect(Object.empty(all)).to.be.ok();
        done();
    });

    it('radix read start- end+', function(done){
        var all = {}, start = 'Warrinf'.toLowerCase(), end = 'Zamis'.toLowerCase();
        names.forEach(function(v,i){
            v = v.toLowerCase();
            if(v < start){ return }
            if(end < v){ return }
            all[v] = v;
            //rad(v, i)
        });
        expect(Object.empty(all)).to.not.be.ok();
        Radix.map(radix, function(v,k, a,b){
            //if(!all[k]){ throw "out of range!" }
            delete all[k];
        }, {start: start, end: end});
        expect(Object.empty(all)).to.be.ok();
        done();
    });
 
    it('radix reverse item', function(done){
        var opt = {reverse: 1, end: 'iesogon'};
        Radix.map(radix, function(v,k, a,b){
            expect(k).to.be('ieso');
            expect(v).to.be(96);
            return true;
        }, opt);
        done();
    });

    it('radix reverse', function(done){
        var r = Radix(), tmp;
        r('alice', 1);r('bob', 2);r('carl', 3);r('carlo',4);
        r('dave', 5);r('zach',6);r('zachary',7);
        var by = ['alice','bob','carl','carlo','dave','zach','zachary'];
        /*Object.keys(by).forEach(function(i){ var k = by[i]; console.log(k, i);
            r(k,i);
        });*/
        Radix.map(r, function(v,k, a,b){
            expect(by.pop()).to.be(k);
            tmp = v;
        }, {reverse: 1});
        expect(tmp).to.be(1);
        expect(by.length).to.be(0);
        Radix.map(r, function(v,k, a,b){
            tmp = v;
        });
        expect(tmp).to.be(7);
        done();
    });
  });

  if(Gun.window && !Gun.window.RindexedDB){ return }

  var opt = {};
  opt.file = 'radatatest';
  var Radisk = (Gun.window && Gun.window.Radisk) || require('../../lib/radisk');
  opt.store = ((Gun.window && Gun.window.RindexedDB) || require('../../lib/rfs'))(opt);
  opt.chunk = 1000;
  var rad = Radisk(opt), esc = String.fromCharCode(27);

  describe('Radisk', function(){
    this.timeout(1000 * 9);

    /*it('parse', function(done){
        this.timeout(60000);
        if(Gun.window){ return done() }
        var raw = require('fs').readFileSync(__dirname + '/parse.rad').toString();
        rad.parse('!', function(err, disk){
            console.log("!!!!", err);
        }, raw);
        return;
    });*/

    it('deleting old RAD tests (may take long time)', function(done){
        done(); // Mocha doesn't print test until after its done, so show this first.
    });
    it('deleted', function(done){
        this.timeout(60 * 1000);
        if(!Gun.window){ return done() }
        //await new Promise(function(res){ indexedDB.deleteDatabase('radatatest').onsuccess = function(e){ res() } } );
        indexedDB.deleteDatabase('radatatest').onsuccess = function(e){ done() }
    });

    it('write contacts', function(done){
        var all = {}, to, start;
        names.forEach(function(v,i){
            v = v.toLowerCase();
            all[v] = true;
            rad(v, i, function(err, ok){
                expect(err).to.not.be.ok();
                delete all[v];
                if(!Object.empty(all)){ return }
                done();
            })
        })
    });

    it('read contacts reverse', function(done){
        var opt = {};
        opt.reverse = true;
        opt.end = 'nothing';
        opt.start = 'keeley';
        var first, last;
        var all = {}, start = opt.start.toLowerCase(), end = opt.end.toLowerCase();
        names.forEach(function(v,i){
            v = v.toLowerCase();
            if(v < start){ return }
            if(end < v){ return }
            //console.log(v, i);
            all[v] = v;
            //rad(v, i)
        });
        rad('', function(err, data){
            Radix.map(data, function(v,k){
                //console.log(k, v);
                delete all[k];
            });
            if(!Object.empty(all)){ return }
            done();
        }, opt);
    });

    it('read contacts range', function(done){
        var opt = {};
        opt.end = 'nothing';
        opt.start = 'keeley';
        var first, last;
        var all = {}, start = opt.start.toLowerCase(), end = opt.end.toLowerCase();
        names.forEach(function(v,i){
            v = v.toLowerCase();
            if(v < start){ return }
            if(end < v){ return }
            //console.log(v, i);
            all[v] = v;
            //rad(v, i)
        });
        rad('', function(err, data){
            Radix.map(data, function(v,k){
                //console.log(k, v);
                delete all[k];
            });
            if(!Object.empty(all)){ return }
            done();
        }, opt);
    });

    it('read contacts start end', function(done){
        var opt = {};
        opt.start = 'Warring'.toLowerCase();
        opt.end = 'Zamir'.toLowerCase();
        var all = {}, find = '';
        names.forEach(function(v){
            v = v.toLowerCase();
            if(v < opt.start){ return }
            if(opt.end < v){ return }
            if(v.indexOf(find) == 0){ all[v] = true }
        });
        rad(find, function(err, data, o){
            Radix.map(data, function(v,k){
                //console.log(find+k, v);
                delete all[find+k];
            });
            if(!Object.empty(all)){ return }
            if(!data){ return } // in case there is "more" that returned empty
            done();
        }, opt);
    });

    it('read contacts', function(done){
        var all = {}, find = 'a';
        names.forEach(function(v){
            v = v.toLowerCase();
            if(v.indexOf(find) == 0){ all[v] = true }
        });
        rad(find, function(err, data){
            //console.log(">>>>>>>>> KUNG FOO PANDA <<<<<<<<<<<");
            //console.debug.i=1;console.log(data);
            Radix.map(data, function(v,k){
                delete all[find+k];
            });
            if(!Object.empty(all)){ return }
            done();
        });
    });

    it('read again', function(done){
        var all = {}, find = 'm';
        names.forEach(function(v){
            v = v.toLowerCase();
            if(v.indexOf(find) == 0){ all[v] = true }
        });
        rad(find, function(err, data, info){
            Radix.map(data, function(v,k){
                delete all[find+k];
            });
            if(!Object.empty(all)){ return }
            done();
        });
    });

    it('read bytes', function(done){
        var all = {}, find = 'm', to;
        names.forEach(function(v){
            v = v.toLowerCase();
            if(v.indexOf(find) == 0){ all[v] = true }
        });
        rad(find, function(err, data, info){
            expect(data).to.be.ok();
            Radix.map(data, function(v,k){
                delete all[find+k];
            });
            clearTimeout(to);
            to = setTimeout(function(){
                expect(Object.empty(all)).to.not.be.ok();
                done();
            },100);
        }, {limit: 1});
    });

  });

    var ntmp = names;
  describe('RAD + GUN', function(){
    this.timeout(1000 * 9);
    var ochunk = 1000;
    Gun.on('opt', function(root){
        if(true !== root.opt.localStorage){
            root.opt.localStorage = false;
            Gun.window && console.log("RAD disabling localStorage during tests.");
        }
        this.to.next(root);
    })
    var gun = Gun({chunk: ochunk});

    /*it('deleting old tests (may take long time)', function(done){
        done(); // Mocha doesn't print test until after its done, so show this first.
    }); it('deleted', function(done){
        this.timeout(60 * 1000);
        if(!Gun.window){ return done() }
        indexedDB.deleteDatabase('radatatest').onsuccess = function(e){ done() }
    });*/

    /*it('write same', function(done){
        var all = {}, to, start, tmp;
        var names = [], c = 285;
        while(--c){ names.push('bob') }
        names.forEach(function(v,i){
            all[++i] = true;
            tmp = v.toLowerCase();
            //console.only.i=1;console.log("save", tmp, v, i);
            gun.get('names').get(tmp).put({name: v, age: i}, function(ack){
                //console.log("???", ack);
                expect(ack.err).to.not.be.ok();
                delete all[i];
                if(!Object.empty(all)){ return }
                done();
            })
        });
    });*/

    it('write contacts', function(done){
        var all = {}, to, start, tmp;
        names.forEach(function(v,i){
            all[++i] = true;
            tmp = v.toLowerCase();
            gun.get('names').get(tmp).put({name: v, age: i}, function(ack){
                expect(ack.err).to.not.be.ok();
                delete all[i];
                if(!Object.empty(all)){ return }
                done();
            })
        })
    });

    it('read one', function(done){
        var g = Gun({chunk: ochunk});
        //gun.get('names').get({'.': {'*': find}, '%': 1000 * 100}).once().map().once(function(data, key){
        g.get('names').get('stu').once(function(data, key){ // on this chunk setting, Stu should be split between 2 files.
            if(done.c){ return } done.c = 1;
            expect(data.name).to.be.ok();
            expect(data.age).to.be.ok();
            done();
        });
    });

    it('small range', function(done){
        var check = {};
        gun.get('users').get('alice').put({cool: 'beans'});
        gun.get('users').get('alexander').put({nice: 'beans'});
        gun.get('users').get('bob').put({lol: 'beans'});
        //console.log("=================");console.only.i=1;
        gun.get('users').get({'.': {'*': 'a'}, '%': 1000 * 100}).map().on(function(d,k){
            //console.log("small range:", k, d);
            expect('a' === k[0]).to.be.ok();
            check[k] = d;
            if(check.alice && check.alexander){
                if(done.c){ return } done.c = 1;
                done();
            }
        });
    });

    /*it.only('small range once TEST', function(done){
        var gun = Gun({file: 'yuio'});
        var check = {};
        gun.get('people').get('alice').put({cool: 'beans'});
        gun.get('people').get('alexander').put({nice: 'beans'});
        gun.get('people').get('bob').put({lol: 'beans'});
        //setTimeout(function(){
        console.only.i=1;
        console.log("==================");
        console.log("==================");
        console.log("==================");
        gun.get('people').get({'.': {'*': 'a'}, '%': 1000 * 100}).once().map().once(function(d,k){
            console.log("***********", k,d);
            expect('a' === k[0]).to.be.ok();
            check[k] = d;
            if(check.alice && check.alexander){
                if(done.c){ return } done.c = 1;
                done();
            }
        });
        //},500);
    });*/

    it('small range once', function(done){
        var check = {};
        gun.get('people').get('alice').put({cool: 'beans'});
        gun.get('people').get('alexander').put({nice: 'beans'});
        gun.get('people').get('bob').put({lol: 'beans'});
        gun.get('people').get({'.': {'*': 'a'}, '%': 1000 * 100}).once().map().once(function(d,k){
            expect('a' === k[0]).to.be.ok();
            check[k] = d;
            if(check.alice && check.alexander){
                if(done.c){ return } done.c = 1;
                done();
            }
        });
    });
    
    it('small range twice', function(done){
        var check = {};
        var gun = Gun();
        gun.get('peoplez').get('alice').put({cool: 'beans'});
        gun.get('peoplez').get('alexander').put({nice: 'beans'});
        gun.get('peoplez').get('bob').put({lol: 'beans'});
        gun.get('peoplez').get({'.': {'*': 'a'}, '%': 1000 * 100}).once().map().once(function(d,k){
            expect('a' === k[0]).to.be.ok();
            check[k] = (check[k] || 0) + 1;
            expect(check[k]).to.be(1);
            if(check.alice && check.alexander){
                if(next.c){ return } next.c = 1;
                next();
            }
        });
        function next(){
        var neck = {};
        gun.get('peoplez').get({'.': {'*': 'a'}, '%': 1000 * 100}).once().map().once(function(d,k){
            expect('a' === k[0]).to.be.ok();
            neck[k] = d;
            if(neck.alice && neck.alexander){
                if(done.c){ return } done.c = 1;
                done();
            }
        });
        }
    });

    it('read contacts', function(done){
        var all = {}, find = 'm', to;
        names.forEach(function(v){
            v = v.toLowerCase();
            if(v.indexOf(find) == 0){ all[v] = true }
        });
        gun.get('names').get({'.': {'*': find}, '%': 1000 * 100}).once().map().once(function(data, key){
            expect(data.name).to.be.ok();
            expect(data.age).to.be.ok();
            expect('m' == key[0]).to.be.ok();
            delete all[key];
            clearTimeout(to);
            to = setTimeout(function(){
                expect(Object.empty(all)).to.be.ok();
                done();
            },100);
        });
    });

    it('read contacts again', function(done){
        var all = {}, find = 'a', to;
        names.forEach(function(v){
            v = v.toLowerCase();
            if(v.indexOf(find) == 0){ all[v] = true }
        });
        gun.get('names').get({'.': {'*': find}, '%': 1000 * 100}).once().map().once(function(data, key){
            //console.log("*******", key, data, this._.back.get);
            expect(data.name).to.be.ok();
            expect(data.age).to.be.ok();
            delete all[key];
            clearTimeout(to);
            to = setTimeout(function(){
                expect(Object.empty(all)).to.be.ok();
                done();
            },300);
        });
    });

    it('read contacts fresh', function(done){
        var gun = Gun({chunk: ochunk});
        var all = {}, find = 'b', to;
        names.forEach(function(v){
            v = v.toLowerCase();
            if(v.indexOf(find) == 0){ all[v] = true }
        });
        gun.get('names').map().once(function(data, key){
            expect(data.name).to.be.ok();
            expect(data.age).to.be.ok();
            delete all[key];
            if(!Object.empty(all)){ return }
            clearTimeout(to);
            to = setTimeout(function(){
                expect(Object.empty(all)).to.be.ok();
                done();
                setTimeout(function(){
        gun.get('names').get({'.': {'*': find}, '%': 1000 * 100}).once().map().once(function(data, key){
            expect(data.name).to.be.ok();
            expect(data.age).to.be.ok();
        });
                },500);
            },100);
        });
    });

    it('read contacts smaller than cursor', function(done){ // TODO!!!
        var all = {}, cursor = 'm', to;
        names.forEach(function(v){
            v = v.toLowerCase();
            if(v < cursor){ all[v] = true }
        });
        gun.get('names').get({'.': {'<': cursor}, '%': 1000 * 100}).once().map().once(function(data, key){
            expect(data.name).to.be.ok();
            expect(data.age).to.be.ok();
            //if(!all.hasOwnProperty(key)){console.error(key);}
            expect(all.hasOwnProperty(key)).to.be.ok();
            delete all[key];
            clearTimeout(to);
            to = setTimeout(function(){
                expect(Object.empty(all)).to.be.ok();
                done();
            },100);
        });
    });

    it.skip('read contacts in descending order', function(done){ // TODO!!!
        var all = {}, to;
        names.forEach(function(v){
            all[v] = true;
        });
        gun.get('names').get({'.': {'-': 1}, '%': 1000 * 100, '-': 1}).once().map().once(function(data, key){
            expect(data.name).to.be.ok();
            expect(data.age).to.be.ok();
            delete all[key];
            clearTimeout(to);
            to = setTimeout(function(){
                expect(Object.empty(all)).to.be.ok();
                done();
            },100);
        });
    });

  });

  // P0 split & concurrent-write durability tests:
  // - Split data-loss issue & mechanism documented by @SEBK4C 
  // - Cache invalidation / concurrent write ordering insights informed by @mblaney 
  describe('Radisk split & durability (P0)', function(){
    this.timeout(1000 * 15);
    var seq = 0;

    function createMemAsyncStore(delayMs){
      var store = {};
      return {
        get: function(f, cb){
          setTimeout(function(){ cb(null, store[f]); }, 2);
        },
        put: function(f, d, cb){
          setTimeout(function(){ store[f] = d; cb(null, 1); }, delayMs);
        },
        list: function(cb){
          Object.keys(store).forEach(function(k){ cb(k); });
          cb();
        }
      };
    }

    function runConfigurableSplitTest(opts, done){
      var count = opts.count;
      var chunk = opts.chunk;
      var dir = opts.dir;
      var rad = Radisk({ file: dir, chunk: chunk, until: 1, store: opts.store });
      var expected = {};
      var pending = count + 1;
      var acks = 0;
      var injected = false;

      function onAck(err){
        expect(err).to.not.be.ok();
        if(++acks < pending){ return }
        setTimeout(function(){
          delete Radisk.has[dir];
          var rad2 = Radisk({ file: dir, chunk: chunk, until: 1, store: opts.readStore || opts.store });
          var keys = Object.keys(expected);
          var rp = keys.length;
          var missing = [];
          keys.forEach(function(rk){
            rad2(rk, function(err, data){
              if(err || data !== expected[rk]){ missing.push(rk); }
              if(--rp === 0){
                opts.cleanup && opts.cleanup();
                expect(missing).to.be.eql([]);
                done();
              }
            });
          });
        }, 50);
      }

      opts.onRad && opts.onRad(rad, function(){
        if(!injected){
          injected = true;
          expected['b_late'] = 'must_not_be_lost';
          rad('b_late', 'must_not_be_lost', onAck);
        }
      });

      rad('init', 'ok', function(err){
        expect(err).to.not.be.ok();
        expected['init'] = 'ok';
        for(var i = 0; i < count; i++){
          var k = 'a_' + ('0000' + i).slice(-4);
          var v = 'val_' + i + '_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
          expected[k] = v;
          rad(k, v, onAck);
        }
        setTimeout(function(){
          if(!injected){
            injected = true;
            expected['b_late'] = 'must_not_be_lost';
            rad('b_late', 'must_not_be_lost', onAck);
          }
        }, opts.lateDelayMs || 5);
      });
    }

    it('in-memory async mock: passes when count stays below split threshold (count=5)', function(done){
      var dir = 'rad_mem_nosplit_' + (++seq);
      runConfigurableSplitTest({
        count: 5,
        chunk: 500,
        dir: dir,
        store: createMemAsyncStore(15)
      }, done);
    });

    it('in-memory async mock: loses acknowledged write during file split (count=100)', function(done){
      var dir = 'rad_mem_split_' + (++seq);
      runConfigurableSplitTest({
        count: 100,
        chunk: 500,
        dir: dir,
        store: createMemAsyncStore(15)
      }, done);
    });

    it('real storage adapter: passes without split (count=5) and loses write during split (count=100)', function(done){
      var Store = (Gun.window && Gun.window.RindexedDB) || require('../../lib/rfs');
      var cleanup = function(d){
        if(!Gun.window){ try{ require('../../lib/fsrm')(d) }catch(e){} }
      };

      function runReal(count, next){
        var dir = 'radatatest_split_' + (++seq);
        var realStore = Store({ file: dir, chunk: 500 });
        var radRef = null;
        var injectFn = null;
        var splitHooked = false;
        var wrappedStore = {
          get: function(f, c){ return realStore.get(f, c); },
          list: realStore.list ? function(c){ return realStore.list(c); } : undefined,
          put: function(f, d, c){
            // Delay the split sub-file put slightly so 'b_late' flushes in the split window
            if(!splitHooked && f !== '!' && f !== encodeURIComponent(String.fromCharCode(28))){
              splitHooked = true;
              injectFn && injectFn();
              return setTimeout(function(){ realStore.put(f, d, c); }, 15);
            }
            return realStore.put(f, d, c);
          }
        };
        runConfigurableSplitTest({
          count: count,
          chunk: 500,
          dir: dir,
          store: wrappedStore,
          readStore: realStore,
          lateDelayMs: 20,
          onRad: function(rad, inject){ radRef = rad; injectFn = inject; },
          cleanup: function(){ cleanup(dir); }
        }, next);
      }

      runReal(5, function(){
        runReal(100, done);
      });
    });

    it('in-memory async mock: first-write r.find.add race overwrites concurrent writes', function(done){
      var dir = 'rad_mem_firstwrite_' + (++seq);
      var store = createMemAsyncStore(15);
      var rad = Radisk({ file: dir, chunk: 500, until: 1, store: store });
      var count = 5;
      var pending = count;

      function check(){
        if(--pending > 0){ return }
        setTimeout(function(){
          delete Radisk.has[dir];
          var rad2 = Radisk({ file: dir, chunk: 500, until: 1, store: store });
          var rp = count;
          var missing = [];
          for(var j = 0; j < count; j++){
            (function(idx){
              var k = 'k' + idx;
              rad2(k, function(err, val){
                if(err || val !== 'v' + idx){ missing.push(k); }
                if(--rp === 0){
                  expect(missing).to.be.eql([]);
                  done();
                }
              });
            })(j);
          }
        }, 80);
      }

      for(var i = 0; i < count; i++){
        (function(idx){
          setTimeout(function(){
            rad('k' + idx, 'v' + idx, check);
          }, idx * 3);
        })(i);
      }
    });

    // Regression test for stale-parse cache poisoning thanks to @mblaney & @SEBK4C
    // A slow in-flight read resolving after a write or mid-split must never overwrite cache and cause a subsequent write to drop keys.
    it('in-memory async mock: slow in-flight read does not poison cache or clobber subsequent writes', function(done){
      var dir = 'rad_mem_staleread_' + (++seq);
      var raw = {};
      var slowFirstBang = false;
      var store = {
        get: function(f, cb){
          var delay = 2;
          if(slowFirstBang && f === '!'){
            slowFirstBang = false;
            delay = 45;
          }
          setTimeout(function(){ cb(null, raw[f]); }, delay);
        },
        put: function(f, d, cb){
          setTimeout(function(){ raw[f] = d; cb(null, 1); }, 10);
        },
        list: function(cb){
          Object.keys(raw).forEach(function(k){ cb(k); });
          cb();
        }
      };

      var radSeed = Radisk({ file: dir, chunk: 500, until: 1, store: store });
      radSeed('init', 'v0', function(err){
        expect(err).to.not.be.ok();
        delete Radisk.has[dir];
        slowFirstBang = true;
        var rad = Radisk({ file: dir, chunk: 500, until: 1, store: store });
        var slowDone = false;
        var newDone = false;

        function maybeAfter(){
          if(!slowDone || !newDone){ return }
          rad('k_after', 'after_value', function(err3){
            expect(err3).to.not.be.ok();
            delete Radisk.has[dir];
            var rad2 = Radisk({ file: dir, chunk: 500, until: 1, store: store });
            rad2('init', function(e0, v0){
              rad2('k_new', function(e1, v1){
                rad2('k_after', function(e2, v2){
                  try{
                    expect(e0).to.not.be.ok();
                    expect(e1).to.not.be.ok();
                    expect(e2).to.not.be.ok();
                    expect(v0).to.be('v0');
                    expect(v1).to.be('fresh_value');
                    expect(v2).to.be('after_value');
                    runPhase2();
                  }catch(e){
                    done(e);
                  }
                });
              });
            });
          });
        }

        rad('init', function(errRead, valRead){
          expect(errRead).to.not.be.ok();
          slowDone = true;
          maybeAfter();
        });

        setTimeout(function(){
          rad('k_new', 'fresh_value', function(errWrite){
            expect(errWrite).to.not.be.ok();
            newDone = true;
            maybeAfter();
          });
        }, 8);
      });

      // Phase 2: Slow in-flight read fired mid-split when r.disk['!'] is in flux + concurrent overwrite
      function runPhase2(){
        var dir2 = 'rad_mem_staleread_split_' + (++seq);
        var raw2 = {};
        var slowBangArmed = false;
        var splitStarted = false;
        var triggerMidSplitRead = null;
        var store2 = {
          get: function(f, cb){
            var snap = raw2[f];
            if(slowBangArmed && f === '!'){
              slowBangArmed = false;
              return setTimeout(function(){ cb(null, snap); }, 60);
            }
            setTimeout(function(){ cb(null, snap); }, 2);
          },
          put: function(f, d, cb){
            if(!splitStarted && f !== '!' && f !== encodeURIComponent(String.fromCharCode(28))){
              splitStarted = true;
              slowBangArmed = true;
              triggerMidSplitRead && triggerMidSplitRead();
            }
            setTimeout(function(){ raw2[f] = d; cb(null, 1); }, 12);
          },
          list: function(cb){
            Object.keys(raw2).forEach(function(k){ cb(k); });
            cb();
          }
        };
        var radS = Radisk({ file: dir2, chunk: 500, until: 1, store: store2 });
        var readDone = false, splitDone = false, updateDone = false;

        function maybeFinish(){
          if(!readDone || !splitDone || !updateDone){ return }
          radS('a_after', 'after_value', function(errAfter){
            try{ expect(errAfter).to.not.be.ok(); }catch(e){ return done(e); }
            delete Radisk.has[dir2];
            var radReload = Radisk({ file: dir2, chunk: 500, until: 1, store: store2 });
            radReload('a_0000', function(e0, v0){
              radReload('a_after', function(e1, v1){
                radReload('z_0025', function(e2, v2){
                  try{
                    expect(e0).to.not.be.ok();
                    expect(e1).to.not.be.ok();
                    expect(e2).to.not.be.ok();
                    expect(v0).to.be('fresh_updated_v2');
                    expect(v1).to.be('after_value');
                    expect(v2).to.be('val_25_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx');
                    var dirKey = encodeURIComponent(String.fromCharCode(28));
                    var active = [];
                    Radix.map(JSON.parse(raw2[dirKey]), function(v, k){ if(v){ active.push(k); } });
                    active.sort();
                    function home(k){
                      var h = '!';
                      for(var fi = 0; fi < active.length; fi++){
                        if(active[fi] <= k){ h = active[fi]; }
                      }
                      return h;
                    }
                    var mislocated = 0;
                    Object.keys(raw2).forEach(function(ef){
                      if(ef === dirKey){ return }
                      var fname = decodeURIComponent(ef);
                      Radix.map(JSON.parse(raw2[ef]), function(v, k){
                        if(home(k) !== fname){ mislocated++; }
                      });
                    });
                    expect(mislocated).to.be(0);
                    done();
                  }catch(e){
                    done(e);
                  }
                });
              });
            });
          });
        }

        triggerMidSplitRead = function(){
          radS('a_0000', function(errRead){
            try{ expect(errRead).to.not.be.ok(); }catch(e){ return done(e); }
            readDone = true;
            maybeFinish();
          });
          setTimeout(function(){
            radS('a_0000', 'fresh_updated_v2', function(errUpd){
              try{ expect(errUpd).to.not.be.ok(); }catch(e){ return done(e); }
              updateDone = true;
              maybeFinish();
            });
          }, 30);
        };

        radS('a_0000', 'initial_v1', function(errInit){
          try{ expect(errInit).to.not.be.ok(); }catch(e){ return done(e); }
          var n = 30, pending = n;
          for(var i = 0; i < n; i++){
            var k = (i < 15 ? 'a_' : 'z_') + ('0000' + i).slice(-4);
            var v = 'val_' + i + '_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
            radS(k, v, function(errW){
              try{ expect(errW).to.not.be.ok(); }catch(e){ return done(e); }
              if(--pending === 0){
                splitDone = true;
                maybeFinish();
              }
            });
          }
        });
      }
    });

    // Multi-wave burst interleaved across split ranges + concurrent overwrites + point/range reads + partition audit thanks to @SEBK4C & @mblaney
    it('in-memory async mock: multi-wave burst across splits preserves all 300 keys with zero mislocated duplicates', function(done){
      var dir = 'rad_mem_multiwave_' + (++seq);
      var raw = {};
      var store = {
        get: function(f, cb){
          setTimeout(function(){ cb(null, raw[f]); }, 2);
        },
        put: function(f, d, cb){
          setTimeout(function(){ raw[f] = d; cb(null, 1); }, 10);
        },
        list: function(cb){
          Object.keys(raw).forEach(function(k){ cb(k); });
          cb();
        }
      };
      var rad = Radisk({ file: dir, chunk: 500, until: 1, store: store });
      var waves = 6;
      var perWave = 50;
      var total = waves * perWave;
      var expected = {};
      var pendingWrites = total + waves * 5;
      var pendingReads = waves * 2;

      function tryFinish(){
        if(pendingWrites > 0 || pendingReads > 0){ return }
        setTimeout(function(){
          delete Radisk.has[dir];
          var rad2 = Radisk({ file: dir, chunk: 500, until: 1, store: store });
          var keys = Object.keys(expected);
          var rp = keys.length;
          var missing = [];
          keys.forEach(function(rk){
            rad2(rk, function(err, val){
              if(err || val !== expected[rk]){ missing.push(rk); }
              if(--rp === 0){
                try{
                  expect(missing).to.be.eql([]);
                  // Partition & duplicate audit directly against backing files
                  var dirKey = encodeURIComponent(String.fromCharCode(28));
                  var activeFiles = [];
                  Radix.map(JSON.parse(raw[dirKey]), function(v, k){
                    if(v){ activeFiles.push(k); }
                  });
                  activeFiles.sort();
                  function home(k){
                    var h = '!';
                    for(var fi = 0; fi < activeFiles.length; fi++){
                      if(activeFiles[fi] <= k){ h = activeFiles[fi]; }
                    }
                    return h;
                  }
                  var seen = {};
                  var mislocated = 0;
                  var dupes = 0;
                  var unparsable = 0;
                  var onDiskCount = 0;
                  Object.keys(raw).forEach(function(ef){
                    if(ef === dirKey){ return }
                    var fname = decodeURIComponent(ef);
                    var parsed;
                    try{ parsed = JSON.parse(raw[ef]); }catch(e){ unparsable++; return; }
                    Radix.map(parsed, function(v, k){
                      onDiskCount++;
                      if(home(k) !== fname){ mislocated++; }
                      if(seen[k]){ dupes++; }
                      seen[k] = v;
                    });
                  });
                  expect(unparsable).to.be(0);
                  expect(mislocated).to.be(0);
                  expect(dupes).to.be(0);
                  expect(onDiskCount).to.be(total);
                  done();
                }catch(e){
                  done(e);
                }
              }
            });
          });
        }, 30);
      }

      for(var w = 0; w < waves; w++){
        (function(waveIdx){
          setTimeout(function(){
            for(var i = 0; i < perWave; i++){
              var idx = i * waves + waveIdx;
              var k = 'm_' + ('0000' + idx).slice(-4);
              var v = 'val_' + idx + '_w' + waveIdx + '_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
              expected[k] = v;
              rad(k, v, function(err){
                expect(err).to.not.be.ok();
                if(--pendingWrites === 0){ tryFinish(); }
              });
            }
            for(var u = 0; u < 5; u++){
              var uk = 'm_' + ('0000' + (u * 54)).slice(-4);
              var uv = 'upd_w' + waveIdx + '_' + u + '_yyyyyyyyyyyyyyyyyyyyyyyyyyyy';
              expected[uk] = uv;
              rad(uk, uv, function(errUpd){
                expect(errUpd).to.not.be.ok();
                if(--pendingWrites === 0){ tryFinish(); }
              });
            }
            rad('m_' + ('0000' + (waveIdx * 40)).slice(-4), function(errRead){
              expect(errRead).to.not.be.ok();
              if(--pendingReads === 0){ tryFinish(); }
            });
            rad('m_01', function(errRange){
              expect(errRange).to.not.be.ok();
              if(--pendingReads === 0){ tryFinish(); }
            });
          }, waveIdx * 18);
        })(w);
      }
    });
  });

});

}());
