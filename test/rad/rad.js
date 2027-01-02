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
    //require('./migrate.js');
  }

  try{ var expect = global.expect = require("../expect") }catch(e){}
  if(typeof require === 'function' && typeof window === 'undefined'){ require('./cloud'); require('./unified-migrate.js') }
  if(typeof window !== 'undefined' && typeof document !== 'undefined' && 'loading' === document.readyState && !window.__RAD_UNI_LOADED__){
    window.__RAD_UNI_LOADED__ = 1;
    var u = window.uni || {}, s = [];
    if(!window.Rmem){ s.push('../lib/rmem.js') }
    if(!window.RadMix){ s.push('../lib/rfsmix.js') }
    if(!window.RS3){ s.push('../lib/rs3.js') }
    if(!u.mock){ s.push('./rad/mock.js') }
    if(!u.snapshots){ s.push('./rad/unified-snapshots.js') }
    s.push('./rad/unified-migrate.js');
    for(var i = 0; i < s.length; i++){ document.write('<script charset="utf-8" src="' + s[i] + '"><\/script>') }
  }

}(this));

;(function(){
Gun = root.Gun

var Radix = (Gun.window && Gun.window.Radix) || require('../../lib/radix');
var lag; try{ lag = require('../lag'); }catch(e){}
lag = lag || (root && root.lag) || { ms: function(n){ return n }, wait: function(n){ return new Promise(function(ok){ setTimeout(ok, n) }) } };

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

        expect(rad('asdf.')).to.be.eql({pub: {'': 'yum'}});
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
        if('undefined' == typeof indexedDB || !indexedDB){ return done() } indexedDB.deleteDatabase('radatatest').onsuccess = function(e){ done() }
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
        if(!root.opt.localStorage){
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
            if(done.c || !Object.empty(all)){ return }
            clearTimeout(to);
            to = setTimeout(function(){
                if(done.c){ return } done.c = 1;
                expect(Object.empty(all)).to.be.ok();
                done();
                setTimeout(function(){
        gun.get('names').get({'.': {'*': find}, '%': 1000 * 100}).once().map().once(function(data, key){
            expect(data.name).to.be.ok();
            expect(data.age).to.be.ok();
        });
                }, lag.ms(500));
            }, lag.ms(100));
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

    it('defer future writes from disk', function(done){
      this.timeout(9000);
      (async function(){
        var Radisk = (Gun.window && Gun.window.Radisk) || (typeof require === 'function' ? require('../../lib/radisk') : null);
        var files = Object.create(null);
        var writes = [];
        var store = {
          get: function(file, cb){ cb(null, files[file]); },
          put: function(file, data, cb){ files[file] = data; writes.push('' + data); cb(null, 1); },
          list: function(cb){ Object.keys(files).forEach(cb); cb(); }
        };
        var dir = 'future_disk_' + String.random(6);
        var prevTesting = Gun.TESTING;
        var gun;
        try {
          Gun.TESTING = false;
          gun = Gun({ super: true, file: dir, store: store, radisk: true, localStorage: false, rfs: false, axe: false, WebSocket: false, wait: 10, batch: 1 });
        } finally {
          Gun.TESTING = prevTesting;
        }

        try {
          var at = gun._;
          at.opt.pid = at.opt.pid || String.random(9);
          var mesh = at.opt.mesh;
          if(!mesh){
            mesh = at.opt.mesh = Gun.Mesh(at);
            at.on('out', mesh.say);
          }
          var relayed = [];
          var sender = { id: 'sender-' + String.random(6), wire: { readyState: 1, OPEN: 1, send: function(){} } };
          var peer = { id: 'peer-' + String.random(6), wire: { readyState: 1, OPEN: 1, send: function(raw){ relayed.push(raw); } } };
          mesh.hi(sender);
          mesh.hi(peer);

          var SEA = Gun.SEA;
          var alice = SEA && await SEA.pair();
          var wait = lag.ms(60);
          var futureTime = Gun.state() + wait + lag.ms(240);
          var publicSoul = 'future_public_' + String.random(6);
          var publicPut = {};
          publicPut[publicSoul] = { _: { '#': publicSoul, '>': { note: futureTime } }, note: 'FUTURE_PUBLIC_DISK' };
          mesh.hear(JSON.stringify({ '#': 'future-pub-' + String.random(6), put: publicPut }), sender);

          if(SEA){
            var unsignedSoul = '~' + alice.pub + '/future_unsigned';
            var signedSoul = '~' + alice.pub + '/future_signed';
            var signature = await SEA.sign({ '#': signedSoul, '.': 'note', ':': 'FUTURE_SIGNED_DISK', '>': futureTime }, alice, null, { raw: 1 });
            var signedValue = JSON.stringify({ ':': 'FUTURE_SIGNED_DISK', '~': signature.s });

            var unsignedPut = {};
            unsignedPut[unsignedSoul] = { _: { '#': unsignedSoul, '>': { note: futureTime } }, note: 'FUTURE_UNSIGNED_DISK' };
            var signedPut = {};
            signedPut[signedSoul] = { _: { '#': signedSoul, '>': { note: futureTime } }, note: signedValue };

            mesh.hear(JSON.stringify({ '#': 'future-unsigned-' + String.random(6), put: unsignedPut }), sender);
            mesh.hear(JSON.stringify({ '#': 'future-signed-' + String.random(6), put: signedPut }), sender);
          }

          await new Promise(function(resolve){ setTimeout(resolve, wait); });

          // Relayed immediately, while Radisk must not persist any future write before local time catches up.
          var relayedText = relayed.join('');
          expect(relayedText.indexOf('FUTURE_PUBLIC_DISK') >= 0).to.be(true);
          if(SEA){
            expect(relayedText.indexOf('FUTURE_UNSIGNED_DISK') >= 0).to.be(true);
            expect(relayedText.indexOf('FUTURE_SIGNED_DISK') >= 0).to.be(true);
          }
          expect(writes.length).to.be(0);

          await lag.wait(Math.max(50, futureTime - Gun.state()) + 220);

          // Once local time catches up: valid writes persist to disk (without double-relaying); unsigned SEA writes never hit disk.
          var diskText = writes.join('');
          expect(diskText.indexOf('FUTURE_PUBLIC_DISK') >= 0).to.be(true);
          expect(relayed.join('').split('FUTURE_PUBLIC_DISK').length - 1).to.be(1);
          if(SEA){
            expect(diskText.indexOf('FUTURE_SIGNED_DISK') >= 0).to.be(true);
            expect(diskText.indexOf('FUTURE_UNSIGNED_DISK')).to.be(-1);
          }
        } finally {
          if(Radisk && Radisk.has){ delete Radisk.has[dir]; }
        }
        done();
      }().catch(done));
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

  describe('Radisk cache retention & split concurrency', function(){
    this.timeout(9000);
    var seq = 0;

    it('retains freshly written chunks in bounded r.disk cache without evicting or leaking pool slots', function(done){(async function(){
      var Radisk = (root && root.Radisk) || (Gun.window && Gun.window.Radisk) || (typeof require === 'function' && require('../../lib/radisk'));
      if(!Radisk){ return done() }
      var dir = 'rad_cache_retain_' + (++seq);
      var files = Object.create(null);
      var getCount = 0;
      var store = {
        get: function(f, cb){ getCount++; setTimeout(function(){ cb(null, files[f]); }, 1); },
        put: function(f, d, cb){ setTimeout(function(){ files[f] = d; cb(null, 1); }, 2); },
        list: function(cb){ Object.keys(files).forEach(cb); cb(); }
      };
      try{
        var r = Radisk({ file: dir, chunk: 300, cache: 900, until: 2, store: store, migrate: false });
        // Phase A: small batch stays cached in r.disk after write so subsequent reads hit RAM (0 disk gets)
        await Promise.all([0, 1, 2, 3, 4, 5].map(function(i){
          return new Promise(function(resolve, reject){
            r('k' + i, 'v' + i, function(err){ err ? reject(err) : resolve(); });
          });
        }));
        expect(Object.keys(r.disk).length > 0).to.be(true);
        getCount = 0;
        var v0 = await new Promise(function(resolve, reject){ r('k0', function(e, d){ e ? reject(e) : resolve(d); }); });
        var v5 = await new Promise(function(resolve, reject){ r('k5', function(e, d){ e ? reject(e) : resolve(d); }); });
        expect(v0).to.be('v0');
        expect(v5).to.be('v5');
        expect(getCount).to.be(0);

        // Phase B: repeated flushes to same file update cache in place without leaking slots
        for(var u = 0; u < 12; u++){
          await new Promise(function(resolve, reject){
            r('k0', 'u' + u, function(err){ err ? reject(err) : resolve(); });
          });
        }
        expect(Object.keys(r.disk).length <= 2).to.be(true);
        expect(await new Promise(function(resolve){ r('k0', function(e, d){ resolve(d); }); })).to.be('u11');

        // Phase C: multi-chunk split exceeding cache:900 evicts down to bounded budget
        var bulk = [];
        for(var b = 0; b < 30; b++){
          (function(idx){
            bulk.push(new Promise(function(resolve, reject){
              r('p_' + ('00' + idx).slice(-2), 'payload_' + idx + '_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', function(err){
                err ? reject(err) : resolve();
              });
            }));
          })(b);
        }
        await Promise.all(bulk);
        for(var idx = 0; idx < 30; idx += 5){
          await new Promise(function(resolve){ r('p_' + ('00' + idx).slice(-2), function(){ resolve(); }); });
        }
        expect(Object.keys(r.disk).length <= 4).to.be(true);
      }finally{
        if(Radisk.has){ delete Radisk.has[dir]; }
      }
      done();
    }().catch(done))});

    it('caps concurrent r.write.split puts to <= 2 and serves consistent concurrent reads under write latency', function(done){(async function(){
      var Radisk = (root && root.Radisk) || (Gun.window && Gun.window.Radisk) || (typeof require === 'function' && require('../../lib/radisk'));
      if(!Radisk){ return done() }
      var dir = 'rad_split_cap_' + (++seq);
      var files = Object.create(null);
      var activePuts = 0, maxActivePuts = 0;
      var store = {
        get: function(f, cb){ setTimeout(function(){ cb(null, files[f]); }, 2); },
        put: function(f, d, cb){
          activePuts++;
          if(activePuts > maxActivePuts){ maxActivePuts = activePuts; }
          setTimeout(function(){
            activePuts--;
            files[f] = d;
            cb(null, 1);
          }, 30);
        },
        list: function(cb){ Object.keys(files).forEach(cb); cb(); }
      };
      try{
        var r = Radisk({ file: dir, chunk: 400, until: 2, store: store, migrate: false });
        var writeProms = [];
        for(var i = 0; i < 40; i++){
          (function(idx){
            writeProms.push(new Promise(function(resolve, reject){
              r('s_' + ('00' + idx).slice(-2), 'val_' + idx + '_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', function(err){
                err ? reject(err) : resolve();
              });
            }));
          })(i);
        }
        // Issue concurrent reads while multi-chunk split writes are in flight
        await lag.wait(15);
        var concReads = await Promise.all(['s_00', 's_20', 's_39'].map(function(k){
          return new Promise(function(resolve, reject){ r(k, function(e, d){ e ? reject(e) : resolve(d); }); });
        }));
        await Promise.all(writeProms);
        expect(maxActivePuts).to.be(2);
        expect(concReads[0]).to.be('val_0_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx');
        expect(concReads[1]).to.be('val_20_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx');
        expect(concReads[2]).to.be('val_39_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx');

        delete Radisk.has[dir];
        var r2 = Radisk({ file: dir, chunk: 400, until: 2, store: store, migrate: false });
        for(var j = 0; j < 40; j++){
          var got = await new Promise(function(resolve, reject){
            r2('s_' + ('00' + j).slice(-2), function(e, d){ e ? reject(e) : resolve(d); });
          });
          expect(got).to.be('val_' + j + '_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx');
        }
      }finally{
        if(Radisk.has){ delete Radisk.has[dir]; }
      }
      done();
    }().catch(done))});

    it('real RFS + Radisk handles 10 sequential deep plural-chain split workloads cleanly without stalls or leaks', function(done){(async function(){
      var fs = (typeof require === 'function') ? require('fs') : null;
      var path = (typeof require === 'function') ? require('path') : null;
      var os = (typeof require === 'function') ? require('os') : null;
      var RFS = (typeof require === 'function') ? require('../../lib/rfs') : null;
      var Radisk = (root && root.Radisk) || (Gun.window && Gun.window.Radisk) || (typeof require === 'function' && require('../../lib/radisk'));
      if(!fs || !path || !os || !RFS || !Radisk){ return done() }
      this.timeout(Math.max(12000, lag.ms(15000)));
      var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-plural-'));
      var dataDir = path.join(tmpDir, 'data');
      var prevTesting = Gun.TESTING;
      try{
        for(var iter = 0; iter < 10; iter++){
          await new Promise(function(resolve, reject){
            var g;
            Gun.TESTING = false;
            try{
              g = Gun({ file: dataDir, chunk: 1000, wait: 20, localStorage: false, axe: false, WebSocket: false, multicast: false });
            }finally{
              Gun.TESTING = prevTesting;
            }
            var rootSoul = 'rfs_plural_' + iter, hipSoul = 'RFS_HIPPOM_' + iter;
            var check = {}, sent, settled = false;
            var failTo = setTimeout(function(){
              if(settled){ return } settled = true;
              reject(new Error('RFS plural iter ' + iter + ' timed out with keys=' + Object.keys(check).join(',')));
            }, lag.ms(3000));
            g.get(rootSoul).map().map().get('address').get('state').get('code').on(function(v, f){
              check[v] = f;
              if(v === 'MA' && !sent){
                sent = 1;
                setTimeout(function(){ g.get(hipSoul).put({ code: 'QR' }); }, 5);
              }
              if(check.MA && check.TX && check.CA && check.NY && check.QR && !settled){
                settled = true;
                clearTimeout(failTo);
                setTimeout(function(){
                  try{
                    expect(g._.root.pass).to.not.be.ok();
                    expect(g._.root.stun).to.not.be.ok();
                    resolve();
                  }catch(e){ reject(e); }
                }, 10);
              }
            });
            g.put({
              _: { '#': rootSoul },
              users: {
                alice: { name: 'alice', age: 24, address: { state: { _: { '#': hipSoul }, code: 'MA', county: { MA1: 'First' } } } },
                bob: { name: 'bob', age: 26, address: { state: { code: 'TX', county: { TX1: 'First' } } } }
              },
              companies: {
                GUN: { name: 'GUN', address: { state: { code: 'CA', county: { CA1: 'First' } } } },
                ACME: { name: 'ACME', address: { state: { code: 'NY', county: { NY1: 'First' } } } }
              }
            });
          });
        }
        var radInst = Radisk.has && Radisk.has[dataDir];
        if(radInst){
          await new Promise(function(resolve){ radInst('__drain__', '1', function(){ resolve(); }); });
        }
      }finally{
        Gun.TESTING = prevTesting;
        if(Radisk.has){ delete Radisk.has[dataDir]; }
        if(RFS.stores){ delete RFS.stores[dataDir]; }
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
      done();
    }.call(this).catch(done))});
  });

  describe('RAD Security', function(){
    this.timeout(9000);

    it('P1e: Storage adapter (lib/store.js / Radisk) read/write for "__proto__" and "constructor" souls must not pollute globals/Object.prototype', function(done){(async function(){
      var hasOwn = Object.prototype.hasOwnProperty;
      if(typeof require === 'function'){ require('../../lib/store'); }
      var Radisk = (root && root.Radisk) || (Gun.window && Gun.window.Radisk) || (typeof require === 'function' && require('../../lib/radisk'));
      var files = Object.create(null);
      var memStore = {
        get: function(file, cb){ cb(null, files[file]) },
        put: function(file, data, cb){ files[file] = data; cb(null, 1) },
        list: function(cb){ Object.keys(files).forEach(cb); cb() }
      };
      var uniqueFile = 'sec_p1e_' + String.random(8);
      var esc = String.fromCharCode(27);
      var s = Gun.state();
      var prevTesting = Gun.TESTING;
      var pollutedProtoFaith;
      var pollutedProtoMeta;
      var pollutedCtor;
      try {
        Gun.TESTING = false;
        var gStore = Gun({
          file: uniqueFile,
          store: memStore,
          radisk: true,
          localStorage: false,
          rfs: false,
          WebSocket: false,
          wait: 10
        });
        Gun.TESTING = prevTesting;

        var dare = Radisk({ file: uniqueFile, store: memStore, wait: 10 });
        await new Promise(function(resolve){ dare('__proto__' + esc + 'faith', { ':': true, '>': s }, resolve) });
        await new Promise(function(resolve){ dare('constructor' + esc + 'hello', { ':': 'stored', '>': s }, resolve) });

        try { gStore._.on('get', { '#': 'sec-p1e-g1-' + String.random(4), get: { '#': '__proto__' } }); } catch (e) {}
        try { gStore._.on('get', { '#': 'sec-p1e-g2-' + String.random(4), get: { '#': '__proto__', '.': 'faith' } }); } catch (e) {}
        try { gStore._.on('get', { '#': 'sec-p1e-g3-' + String.random(4), get: { '#': 'constructor' } }); } catch (e) {}
        await new Promise(function(resolve){ setTimeout(resolve, 200) });

        pollutedProtoFaith = hasOwn.call(Object.prototype, 'faith');
        pollutedProtoMeta = hasOwn.call(Object.prototype, '_');
        pollutedCtor = hasOwn.call(Object, 'hello') || hasOwn.call(Object, '_');
      } finally {
        Gun.TESTING = prevTesting;
        delete Object.prototype.faith;
        delete Object.prototype._;
        delete Object.hello;
        delete Object._;
        if(Radisk && Radisk.has){ delete Radisk.has[uniqueFile]; }
      }

      expect(pollutedProtoFaith).to.be(false);
      expect(pollutedProtoMeta).to.be(false);
      expect(pollutedCtor).to.be(false);
      done();
    }().catch(done))});


    it("P7c: Radix must not pollute Object.prototype[''] on '__proto__' keys (fresh or JSON.parse trees)", function(){
      var hasOwn = Object.prototype.hasOwnProperty;
      var Radix = (root && root.Radix) || (Gun.window && Gun.window.Radix) || (typeof require === 'function' && require('../../lib/radix'));
      if (!Radix) { return }
      var polluted = false;
      var readVal1;
      var readVal2;
      var treeProto;
      try {
        var r = Radix();
        r('__proto__', 'pwned');
        readVal1 = r('__proto__');
        polluted = polluted || hasOwn.call(Object.prototype, '');

        var r2 = Radix();
        r2.$ = JSON.parse('{"a":{"":1}}');
        r2('__proto__', 'pwned2');
        readVal2 = r2('__proto__');
        treeProto = Object.getPrototypeOf(r2.$);
        polluted = polluted || hasOwn.call(Object.prototype, '');
      } finally {
        delete Object.prototype[''];
      }
      expect(polluted).to.be(false);
      expect(treeProto).to.be(Object.prototype);
      expect(readVal1).to.be('pwned');
      expect(readVal2).to.be('pwned2');
    });


    it('P14a: lib/rfs must isolate Store/puts from prototypes and reject path traversal filenames', function(done){(async function(){
      if(typeof require !== 'function'){ return done() }
      var fs = require('fs'), path = require('path'), os = require('os');
      var hasOwn = Object.prototype.hasOwnProperty;
      var RFS = require('../../lib/rfs');
      var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-p14a-'));
      var dataDir = path.join(tmpDir, 'radata');
      fs.writeFileSync(path.join(tmpDir, 'outside.txt'), 'OUTSIDE_SECRET');
      var origCwd = process.cwd();

      try {
        process.chdir(tmpDir);
        var sCall = RFS({ file: 'call' });
        expect(typeof sCall.get).to.be('function');
        expect(typeof sCall.put).to.be('function');

        var store = RFS({ file: dataDir });
        fs.writeFileSync(path.join(dataDir, 'toString'), 'REAL_TOSTRING_DATA');

        var gotToStr = await new Promise(function(resolve){
          store.get('toString', function(err, d){ resolve({ err: err, data: d }); });
        });
        expect(gotToStr.err).to.not.be.ok();
        expect(gotToStr.data && gotToStr.data.toString()).to.be('REAL_TOSTRING_DATA');

        await new Promise(function(resolve){
          store.put('__proto__', 'PROTO_DATA', function(){ resolve(); });
        });
        var gotMissing = await new Promise(function(resolve){
          store.get('missing_p14a', function(err, d){ resolve({ err: err, data: d }); });
        });
        expect(hasOwn.call(Object.prototype, 'id')).to.be(false);
        expect(hasOwn.call(Object.prototype, 'data')).to.be(false);
        expect(gotMissing.data).to.be(undefined);

        var rPutDotDot = await new Promise(function(resolve){ store.put('../escape.txt', 'PWNED', function(e){ resolve(e); }); });
        var rPutDots = await new Promise(function(resolve){ store.put('..', 'PWNED', function(e){ resolve(e); }); });
        var rPutSlash = await new Promise(function(resolve){ store.put('sub/file', 'PWNED', function(e){ resolve(e); }); });
        var rGetOutside = await new Promise(function(resolve){ store.get('../outside.txt', function(e, d){ resolve({ err: e, data: d }); }); });

        expect(!!rPutDotDot).to.be(true);
        expect(!!rPutDots).to.be(true);
        expect(!!rPutSlash).to.be(true);
        expect(fs.existsSync(path.join(tmpDir, 'escape.txt'))).to.be(false);
        expect(!!rGetOutside.err).to.be(true);
        expect(rGetOutside.data).to.be(undefined);
      } finally {
        process.chdir(origCwd);
        delete Object.prototype.id;
        delete Object.prototype.data;
        if(RFS.stores){ delete RFS.stores['call']; delete RFS.stores[dataDir]; }
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
      done();
    }().catch(done))});


    it('P14b: lib/radisk must isolate cache maps for prototype chunk names and safely encode leading-dot keys', function(done){(async function(){
      var Radisk = (root && root.Radisk) || (Gun.window && Gun.window.Radisk) || (typeof require === 'function' && require('../../lib/radisk'));
      if(!Radisk){ return done() }

      // 1. Prototype-named chunk files and cache maps
      var files = Object.create(null);
      // Case-safe ename folds the uppercase 'S' AFTER encodeURIComponent so "toString" lands on disk as 'to,string' (disjoint from '%2C' commas, no literal 'toString' reaches the store).
      files['to,string'] = '{"toString":{"":"TS_VAL"}}';
      files['__proto__'] = '{"__proto__":{"":"PP_VAL"}}'; // no uppercase -> ename leaves it unchanged
      var memStore = {
        get: function(f, cb){ cb(null, files[f]); },
        put: function(f, d, cb){ files[f] = d; cb(null, 1); },
        list: function(cb){ Object.keys(files).forEach(cb); cb(); }
      };

      var uniqueDir = 'rad_data_p14b_' + String.random(6);
      try {
        var rProtoName = Radisk({ file: 'toString', store: memStore, wait: 10, migrate: false });
        expect(typeof rProtoName).to.be('function');

        var r = Radisk({ file: uniqueDir, store: memStore, wait: 10, migrate: false });
        var parsedToStr = await new Promise(function(resolve, reject){
          r.parse('toString', function(err, disk){ err ? reject(err) : resolve(disk); });
        });
        expect(parsedToStr('toString')).to.be('TS_VAL');

        var parsedProto = await new Promise(function(resolve, reject){
          r.parse('__proto__', function(err, disk){ err ? reject(err) : resolve(disk); });
        });
        expect(parsedProto('__proto__')).to.be('PP_VAL');

        await new Promise(function(resolve, reject){
          r.save('k_p14b', 'SAVED_V1', function(err){ err ? reject(err) : resolve(); }, 'toString');
        });
      } finally {
        if(Radisk.has){ delete Radisk.has['toString']; delete Radisk.has[uniqueDir]; }
      }

      // 2. Leading-dot split filenames ('.', '..', '.hidden') must not create dot-prefixed disk files or lose data on cold restart
      if(typeof require === 'function'){
        var fs = require('fs'), path = require('path'), os = require('os');
        var RFS = require('../../lib/rfs');
        var dotDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-p14b-dots-'));
        try {
          var s1 = RFS({ file: dotDir });
          var r1 = Radisk({ file: dotDir, store: s1, chunk: 12, wait: 10, batch: 10, migrate: false });
          await Promise.all([
            new Promise(function(resolve, reject){ r1('.', 'DOT_VAL', function(err){ err ? reject(err) : resolve(); }); }),
            new Promise(function(resolve, reject){ r1('..', 'DOTDOT_VAL', function(err){ err ? reject(err) : resolve(); }); }),
            new Promise(function(resolve, reject){ r1('.hidden', 'HIDDEN_VAL', function(err){ err ? reject(err) : resolve(); }); })
          ]);
          var diskNames = fs.readdirSync(dotDir);
          expect(diskNames.some(function(n){ return n[0] === '.'; })).to.be(false);

          if(Radisk.has){ delete Radisk.has[dotDir]; }
          if(RFS.stores){ delete RFS.stores[dotDir]; }
          var s2 = RFS({ file: dotDir });
          var r2 = Radisk({ file: dotDir, store: s2, chunk: 12, wait: 10, migrate: false });
          var vDot = await new Promise(function(resolve){ r2('.', function(e, d){ resolve(d); }); });
          var vDotDot = await new Promise(function(resolve){ r2('..', function(e, d){ resolve(d); }); });
          var vHidden = await new Promise(function(resolve){ r2('.hidden', function(e, d){ resolve(d); }); });
          expect(vDot).to.be('DOT_VAL');
          expect(vDotDot).to.be('DOTDOT_VAL');
          expect(vHidden).to.be('HIDDEN_VAL');

          // Radisk + RFS must safely accept & round-trip ANY valid key/soul (including '../' and 'sub/file') without escaping folder
          await new Promise(function(resolve, reject){ r2('../escape.txt', 'SAFE_REL', function(err){ err ? reject(err) : resolve(); }); });
          await new Promise(function(resolve, reject){ r2('sub/file', 'SAFE_SUB', function(err){ err ? reject(err) : resolve(); }); });
          expect(await new Promise(function(resolve){ r2('../escape.txt', function(e, d){ resolve(d); }); })).to.be('SAFE_REL');
          expect(await new Promise(function(resolve){ r2('sub/file', function(e, d){ resolve(d); }); })).to.be('SAFE_SUB');
          expect(fs.existsSync(path.join(path.dirname(dotDir), 'escape.txt'))).to.be(false);
        } finally {
          if(Radisk.has){ delete Radisk.has[dotDir]; }
          if(RFS.stores){ delete RFS.stores[dotDir]; }
          fs.rmSync(dotDir, { recursive: true, force: true });
        }
      }
      done();
    }().catch(done))});


    it('P14c: rmem, rindexed, radmigtmp, and lib/store must isolate prototypes and require own msg/lex/node properties', function(done){(async function(){
      var hasOwn = Object.prototype.hasOwnProperty;

      // 1. rmem
      var Rmem = (root && root.Rmem) || (typeof require === 'function' && require('../../lib/rmem'));
      if(Rmem){
        var rm = Rmem();
        var rmGet = await new Promise(function(resolve){ rm.get('toString', function(e, d){ resolve(d); }); });
        expect(rmGet).to.be(undefined);
        await new Promise(function(resolve){ rm.put('__proto__', 'P_RMEM', resolve); });
        var rmProto = await new Promise(function(resolve){ rm.get('__proto__', function(e, d){ resolve(d); }); });
        expect(rmProto).to.be('P_RMEM');
      }

      // 2. rindexed (fallback store when indexedDB is absent)
      var Rindexed = (root && root.RindexedDB) || (typeof require === 'function' && require('../../lib/rindexed'));
      if(Rindexed && typeof indexedDB === 'undefined'){
        var riCall = Rindexed({ file: 'call' });
        expect(typeof riCall.get).to.be('function');
        var ri = Rindexed({ file: 'p14c_data_ri_' + String.random(6) });
        var riToStr = await new Promise(function(resolve){ ri.get('toString', function(e, d){ resolve(d); }); });
        expect(riToStr).to.be(undefined);
        if(Rindexed.stores){ delete Rindexed.stores['call']; }
      }

      // 3. radmigtmp
      var Radmig = (typeof require === 'function') ? require('../../lib/radmigtmp') : null;
      if(Radmig){
        var fakeR = {};
        var mig = Radmig(fakeR, { file: 'p14c_data_mig_' + String.random(6), corruptedFile: false }, {});
        Object.defineProperty(Object.prototype, '>', { value: 999, writable: true, configurable: true, enumerable: false });
        try {
          mig.corrupt('toString', 'test_corrupt', { keep: true });
          expect(hasOwn.call(Object.prototype.toString, 'count')).to.be(false);
          expect(fakeR.corrupted && fakeR.corrupted.corrupted['toString'] && fakeR.corrupted.corrupted['toString'].count).to.be(1);
          var sanTree = { k: { '': { ':': 'V', undefined: 12345 } } };
          mig.parse('p14c_mig_parse', sanTree);
          expect(hasOwn.call(sanTree.k[''], '>') && sanTree.k['']['>']).to.be(12345);
        } finally {
          delete Object.prototype['>'];
          delete Object.prototype.toString.count;
          delete Object.prototype.toString.lastSeen;
          delete Object.prototype.toString.reason;
        }
      }

      // 4. lib/store.js under Object.prototype pollution (rad, -, *, %)
      if(typeof require === 'function'){ require('../../lib/store'); }
      var Radisk = (root && root.Radisk) || (Gun.window && Gun.window.Radisk) || (typeof require === 'function' && require('../../lib/radisk'));
      var files = Object.create(null);
      var memStore = {
        get: function(f, cb){ cb(null, files[f]); },
        put: function(f, d, cb){ files[f] = d; cb(null, 1); },
        list: function(cb){ Object.keys(files).forEach(cb); cb(); }
      };
      var sFile = 'p14c_data_store_' + String.random(6);
      var prevTesting = Gun.TESTING;
      var readBack;
      Object.defineProperty(Object.prototype, 'rad', { value: true, writable: true, configurable: true, enumerable: false });
      Object.defineProperty(Object.prototype, '-', { value: true, writable: true, configurable: true, enumerable: false });
      Object.defineProperty(Object.prototype, '*', { value: 'BAD', writable: true, configurable: true, enumerable: false });
      Object.defineProperty(Object.prototype, '%', { value: 1, writable: true, configurable: true, enumerable: false });
      try {
        Gun.TESTING = false;
        var g1 = Gun({ file: sFile, store: memStore, radisk: true, localStorage: false, rfs: false, WebSocket: false, multicast: false, axe: false, wait: 10, batch: 1 });
        g1.get('p14c_doc').put({ k: 'STORED_VAL' });
        await new Promise(function(resolve){ setTimeout(resolve, 120); });
        if(Radisk && Radisk.has){ delete Radisk.has[sFile]; }
        var g2 = Gun({ file: sFile, store: memStore, radisk: true, localStorage: false, rfs: false, WebSocket: false, multicast: false, axe: false, wait: 10 });
        readBack = await new Promise(function(resolve){
          var t = setTimeout(function(){ resolve(undefined); }, 400);
          g2.get('p14c_doc').once(function(v){ clearTimeout(t); resolve(v && v.k); });
        });
      } finally {
        Gun.TESTING = prevTesting;
        delete Object.prototype.rad;
        delete Object.prototype['-'];
        delete Object.prototype['*'];
        delete Object.prototype['%'];
        if(Radisk && Radisk.has){ delete Radisk.has[sFile]; }
      }
      expect(readBack).to.be('STORED_VAL');
      done();
    }().catch(done))});


    it('P14d: lib/rfs serializes overlapping puts cleanly with no stray .tmp files, and lib/radisk bounds cache and dedups corrupt-chunk storms', function(done){(async function(){
      var fs = (typeof require === 'function') ? require('fs') : null;
      var path = (typeof require === 'function') ? require('path') : null;
      var os = (typeof require === 'function') ? require('os') : null;
      var RFS = (typeof require === 'function') ? require('../../lib/rfs') : null;
      var Radisk = (root && root.Radisk) || (Gun.window && Gun.window.Radisk) || (typeof require === 'function' && require('../../lib/radisk'));
      if(!fs || !path || !os || !RFS || !Radisk){ return done() }

      // 1. Overlapping concurrent puts on lib/rfs.js must serialize without tearing or leaving .tmp files
      var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-p14d-'));
      var dataDir = path.join(tmpDir, 'data');
      try {
        var rfs = RFS({ file: dataDir });
        var putProms = [];
        for(var i = 0; i < 25; i++){
          (function(idx){
            putProms.push(new Promise(function(resolve, reject){
              rfs.put('hot', '{"n":' + idx + '}', function(err){ err ? reject(err) : resolve(); });
            }));
          })(i);
        }
        await Promise.all(putProms);
        var diskHot = fs.readFileSync(path.join(dataDir, 'hot'), 'utf8');
        var tmpLeft = fs.readdirSync(tmpDir).concat(fs.readdirSync(dataDir)).filter(function(f){ return '.tmp' === f.slice(-4); });
        expect(diskHot).to.be('{"n":24}');
        expect(tmpLeft.length).to.be(0);
      } finally {
        if(RFS.stores){ delete RFS.stores[dataDir]; }
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }

      // 2. Radisk must dedup concurrent reads on a corrupt chunk and bound r.disk read cache
      var dirKey = encodeURIComponent(String.fromCharCode(28));
      var files = Object.create(null);
      files[dirKey] = '{"!":{"":1},"b":{"":1},"c":{"":1},"d":{"":1},"e":{"":1},"f":{"":1},"z_bad":{"":1}}';
      files['!'] = '{"a_k":{"":{"#":"a_k",":":"va"}}}';
      files['b'] = '{"b_k":{"":{"#":"b_k",":":"vb"}}}';
      files['c'] = '{"c_k":{"":{"#":"c_k",":":"vc"}}}';
      files['d'] = '{"d_k":{"":{"#":"d_k",":":"vd"}}}';
      files['e'] = '{"e_k":{"":{"#":"e_k",":":"ve"}}}';
      files['f'] = '{"f_k":{"":{"#":"f_k",":":"vf"}}}';
      files['z_bad'] = '{corrupt';
      var dirWrites = 0;
      var memStore = {
        get: function(f, cb){ setTimeout(function(){ cb(null, files[f]); }, 2); },
        put: function(f, d, cb){ if(f === dirKey){ dirWrites++; } setTimeout(function(){ files[f] = d; cb(null, 1); }, 2); },
        list: function(cb){ Object.keys(files).forEach(cb); cb(); }
      };
      var rFile = 'rad_data_p14d_' + String.random(6);
      try {
        var r = Radisk({ file: rFile, store: memStore, cache: 90, chunk: 60, until: 5, corruptedFile: false });
        var storm = [];
        for(var j = 0; j < 20; j++){
          storm.push(new Promise(function(resolve){ r('z_bad_k', function(e, d){ resolve(d); }); }));
        }
        await Promise.all(storm);
        expect(dirWrites).to.be(1);
        expect(r.corrupted && r.corrupted.corrupted['z_bad'] && r.corrupted.corrupted['z_bad'].count).to.be(1);

        var ks = ['a_k', 'b_k', 'c_k', 'd_k', 'e_k', 'f_k'];
        for(var k = 0; k < ks.length; k++){
          await new Promise(function(resolve){ r(ks[k], function(){ resolve(); }); });
        }
        expect(Object.keys(r.disk).length <= 3).to.be(true);
      } finally {
        if(Radisk.has){ delete Radisk.has[rFile]; }
      }
      done();
    }().catch(done))});


    it('P14e: lib/rfs handles ENOSPC/EXDEV/parent-dir fsync/lost rename, and lib/rindexed handles quota errors and eviction', function(done){(async function(){
      var fs = (typeof require === 'function') ? require('fs') : null;
      var path = (typeof require === 'function') ? require('path') : null;
      var os = (typeof require === 'function') ? require('os') : null;
      var RFS = (typeof require === 'function') ? require('../../lib/rfs') : null;
      var Rindexed = (root && root.RindexedDB) || (Gun.window && Gun.window.RindexedDB) || (typeof require === 'function' && require('../../lib/rindexed'));
      var Radisk = (root && root.Radisk) || (Gun.window && Gun.window.Radisk) || (typeof require === 'function' && require('../../lib/radisk'));
      if(!fs || !path || !os || !RFS || !Radisk){ return done() }

      // 1. Mock opt.fs ENOSPC + EXDEV + parent-directory fsync + lost-rename .tmp recovery
      var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-p14e-'));
      var dataDir = path.join(tmpDir, 'data');
      var dirKey = encodeURIComponent(String.fromCharCode(28));
      var failEnospc = false, failExdev = false, exdevRenames = 0, fileSyncs = 0, dirSyncs = 0, dirFds = Object.create(null);
      var mockFs = Object.create(fs);
      mockFs.open = function(p, flags, cb){
        return fs.open(p, flags, function(err, fd){
          if(!err && path.resolve(p) === path.resolve(dataDir)){ dirFds[fd] = true; }
          cb(err, fd);
        });
      };
      mockFs.fsync = function(fd, cb){
        if(dirFds[fd]){ dirSyncs++; } else { fileSyncs++; }
        return fs.fsync(fd, cb);
      };
      mockFs.close = function(fd, cb){
        delete dirFds[fd];
        return fs.close(fd, cb);
      };
      mockFs.write = function(fd, buf, off, len, pos, cb){
        if(failEnospc){
          var err = new Error('ENOSPC: no space left on device');
          err.code = 'ENOSPC';
          return cb(err);
        }
        return fs.write(fd, buf, off, len, pos, cb);
      };
      mockFs.rename = function(a, b, cb){
        if(failExdev && path.dirname(path.resolve(a)) !== path.dirname(path.resolve(b))){
          exdevRenames++;
          var err = new Error('EXDEV: cross-device link not permitted');
          err.code = 'EXDEV';
          return cb(err);
        }
        return fs.rename(a, b, cb);
      };
      try {
        var rfs = RFS({ file: dataDir, fs: mockFs });
        await new Promise(function(resolve, reject){
          rfs.put('hot', '{"v":1}', function(err){ err ? reject(err) : resolve(); });
        });
        expect(fileSyncs >= 1).to.be(true);
        if('win32' !== process.platform){ expect(dirSyncs >= 1).to.be(true); }
        expect(fs.readFileSync(path.join(dataDir, 'hot'), 'utf8')).to.be('{"v":1}');

        failEnospc = true;
        var enospcErr = await new Promise(function(resolve){
          rfs.put('hot', '{"v":2}', function(err){ resolve(err); });
        });
        expect(enospcErr && enospcErr.code).to.be('ENOSPC');
        expect(fs.readFileSync(path.join(dataDir, 'hot'), 'utf8')).to.be('{"v":1}');
        var leftTmp = fs.readdirSync(tmpDir).concat(fs.readdirSync(dataDir)).filter(function(f){ return '.tmp' === f.slice(-4); });
        expect(leftTmp.length).to.be(0);

        failEnospc = false;
        await new Promise(function(resolve, reject){
          rfs.put('hot', '{"v":3}', function(err){ err ? reject(err) : resolve(); });
        });
        expect(fs.readFileSync(path.join(dataDir, 'hot'), 'utf8')).to.be('{"v":3}');

        failExdev = true;
        var syncsBefore = fileSyncs, dirSyncsBefore = dirSyncs;
        await new Promise(function(resolve, reject){
          rfs.put('hot', '{"v":4}', function(err){ err ? reject(err) : resolve(); });
        });
        expect(exdevRenames).to.be(1);
        expect(fileSyncs >= syncsBefore + 2).to.be(true);
        if('win32' !== process.platform){ expect(dirSyncs >= dirSyncsBefore + 1).to.be(true); }
        expect(fs.readFileSync(path.join(dataDir, 'hot'), 'utf8')).to.be('{"v":4}');
        leftTmp = fs.readdirSync(tmpDir).concat(fs.readdirSync(dataDir)).filter(function(f){ return '.tmp' === f.slice(-4); });
        expect(leftTmp.length).to.be(0);

        // Subsequent put writes .tmp directly inside dataDir without hitting EXDEV again
        await new Promise(function(resolve, reject){
          rfs.put('hot', '{"v":5}', function(err){ err ? reject(err) : resolve(); });
        });
        expect(exdevRenames).to.be(1);
        expect(fs.readFileSync(path.join(dataDir, 'hot'), 'utf8')).to.be('{"v":5}');
        leftTmp = fs.readdirSync(tmpDir).concat(fs.readdirSync(dataDir)).filter(function(f){ return '.tmp' === f.slice(-4); });
        expect(leftTmp.length).to.be(0);
        failExdev = false;

        // Lost-rename power cut simulation: committed disk has older value, parent dir has newer .tmp
        fs.writeFileSync(path.join(dataDir, dirKey), '{"!":{"":1}}');
        fs.writeFileSync(path.join(dataDir, '!'), '{"lost_k":{"":{":":"OLD_PRE_RENAME",">":100}}}');
        var lostTmp = path.join(tmpDir, 'data-!-lost1.tmp');
        fs.writeFileSync(lostTmp, '{"lost_k":{"":{":":"RECOVERED_LOST_RENAME",">":999}}}');
        if(RFS.stores){ delete RFS.stores[dataDir]; }
        var radOpt = { file: dataDir, chunk: 500, until: 5, corruptedFile: false };
        radOpt.store = RFS(radOpt);
        var rad = Radisk(radOpt);
        var lostGot = await new Promise(function(resolve){
          rad('lost_k', function(e, d){ resolve(d); });
        });
        expect(lostGot && lostGot[':']).to.be('RECOVERED_LOST_RENAME');
        expect(fs.existsSync(lostTmp)).to.be(false);
      } finally {
        if(Radisk.has){ delete Radisk.has[dataDir]; }
        if(RFS.stores){ delete RFS.stores[dataDir]; }
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }

      // 2. Mock IndexedDB QuotaExceededError double-callback check + eviction recovery
      if(Rindexed){
        var idxFile = 'rad_data_p14e_idb_' + String.random(6);
        var idbData = Object.create(null);
        var failQuota = false, evicted = false, openCount = 0;
        var mockIDB = {
          open: function(){
            var req = {};
            setTimeout(function(){
              openCount++;
              evicted = false;
              var curDb = {
                createObjectStore: function(){},
                close: function(){},
                transaction: function(){
                  if(evicted){
                    var e = new Error('evicted');
                    e.name = 'InvalidStateError';
                    throw e;
                  }
                  var tx = {};
                  var obj = {
                    put: function(val, key){
                      var r = {};
                      setTimeout(function(){
                        if(failQuota){
                          var qe = { name: 'QuotaExceededError' };
                          r.onerror && r.onerror(qe);
                          tx.onabort && tx.onabort(qe);
                          return;
                        }
                        idbData[key] = val;
                        r.onsuccess && r.onsuccess();
                      }, 1);
                      return r;
                    },
                    get: function(key){
                      var r = {};
                      setTimeout(function(){
                        r.result = Object.prototype.hasOwnProperty.call(idbData, key) ? idbData[key] : undefined;
                        r.onsuccess && r.onsuccess();
                      }, 1);
                      return r;
                    }
                  };
                  tx.objectStore = function(){ return obj; };
                  return tx;
                }
              };
              req.onupgradeneeded && req.onupgradeneeded({ target: { result: curDb } });
              req.result = curDb;
              req.onsuccess && req.onsuccess();
            }, 2);
            return req;
          }
        };
        try {
          var ri = Rindexed({ file: idxFile, indexedDB: mockIDB });
          var radIdb = Radisk({ file: idxFile, store: ri, until: 5, chunk: 500, corruptedFile: false });
          await new Promise(function(resolve, reject){
            radIdb('k1', 'v1', function(err){ err ? reject(err) : resolve(); });
          });
          expect(await new Promise(function(resolve){ radIdb('k1', function(e, d){ resolve(d); }); })).to.be('v1');

          failQuota = true;
          var qCalls = 0, qErr = null;
          await new Promise(function(resolve){
            ri.put('q', '{"q":{"":"1"}}', function(err){
              qCalls++;
              qErr = err;
              setTimeout(resolve, lag.ms(10));
            });
          });
          expect(qCalls).to.be(1);
          expect(qErr && qErr.name).to.be('QuotaExceededError');

          failQuota = false;
          await new Promise(function(resolve, reject){
            radIdb('k2', 'v2', function(err){ err ? reject(err) : resolve(); });
          });
          if(Radisk.has){ delete Radisk.has[idxFile]; }
          var radIdb2 = Radisk({ file: idxFile, store: ri, until: 5, chunk: 500, corruptedFile: false });
          expect(await new Promise(function(resolve){ radIdb2('k2', function(e, d){ resolve(d); }); })).to.be('v2');

          // Simulate sudden browser origin eviction mid-session
          evicted = true;
          idbData = Object.create(null);
          var prevOpens = openCount;
          var evErr = await new Promise(function(resolve){
            ri.put('ev', '{"ev":{"":"1"}}', function(err){ resolve(err); });
          });
          expect(evErr && evErr.name).to.be('InvalidStateError');
          await new Promise(function(resolve, reject){
            radIdb2('k3', 'v3', function(err){ err ? reject(err) : resolve(); });
          });
          expect(openCount > prevOpens).to.be(true);
          if(Radisk.has){ delete Radisk.has[idxFile]; }
          var radIdb3 = Radisk({ file: idxFile, store: ri, until: 5, chunk: 500, corruptedFile: false });
          expect(await new Promise(function(resolve){ radIdb3('k3', function(e, d){ resolve(d); }); })).to.be('v3');
        } finally {
          if(Radisk.has){ delete Radisk.has[idxFile]; }
          if(Rindexed.stores){ delete Rindexed.stores[idxFile]; }
        }
      }
      done();
    }().catch(done))});

    it('lib/rfs keeps using a legacy ./radata (from before env.app) instead of orphaning it, else defaults to app/radata', function(){ // handles lib/rfs.js#8
      if(typeof require !== 'function' || Gun.window){ return }
      var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
      var script = 'var o = {}; require(' + JSON.stringify(path.resolve(__dirname, '../../lib/rfs')) + ')(o); console.log(o.file)';
      function run(old){
        var cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-cwd-')), app = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-app-'));
        if(old){ fs.mkdirSync(path.join(cwd, 'radata')) }
        try{
          var out = cp.execFileSync(process.execPath, ['-e', script], { cwd: cwd, env: Object.assign({}, process.env, { BASE: app }), encoding: 'utf8' }).trim().split('\n').pop();
          return { file: out, cwd: fs.realpathSync(cwd), app: fs.realpathSync(app) };
        } finally { fs.rmSync(cwd, { recursive: true, force: true }); fs.rmSync(app, { recursive: true, force: true }) }
      }
      var a = run(true), b = run(false);
      expect(a.file).to.be(path.join(a.cwd, 'radata'));
      expect(b.file).to.be(path.join(b.app, 'radata'));
    });

  });

});

// RAD soul/key safety: a malicious or odd soul/key must not crash the relay or drop another soul's data.
describe('Safety', function(){
	this.timeout(60000);

	var assert, fs, os, path, cp, gunDir;
	var asap = (typeof setImmediate === 'function') ? setImmediate : function(fn){ setTimeout(fn, 0) };
	try{ assert = require('assert') }catch(e){
		assert = {
			ok: function(v, m){ if(!v){ throw new Error(m || 'ok failed') } },
			strictEqual: function(a, b, m){ if(a !== b){ throw new Error((m ? m + ': ' : '') + String(a) + ' !== ' + String(b)) } }
		};
	}
	if(!Gun.window){
		fs = require('fs'); os = require('os'); path = require('path'); cp = require('child_process');
		gunDir = path.resolve(__dirname, '../..');
	}

	function tmp(){ return fs.mkdtempSync(path.join(os.tmpdir(), 'radsafe-')); }
	function rm(d){ try{ fs.rmSync(d, { recursive: true, force: true }); }catch(e){} }

	// run a fresh node process so reads come off disk, not an in-memory cache.
	function child(mode, dir, pairs, chunk){
		var script = ''
			+ 'var G=' + JSON.stringify(gunDir) + ';'
			+ 'require(G+"/lib/yson.js");var Gun=require(G+"/gun.js");require(G+"/lib/store.js");require(G+"/lib/rfs.js");'
			+ 'var mode=process.argv[1],dir=process.argv[2],pairs=JSON.parse(process.argv[3]),chunk=+process.argv[4]||undefined;'
			+ 'var gun=Gun({file:dir,chunk:chunk,multicast:false,axe:false,localStorage:false,peers:[]});'
			+ 'function out(x){console.log("OUT "+JSON.stringify(x))}'
			+ 'if(mode==="put"){var n=pairs.length,err=null;pairs.forEach(function(p){gun.get(p[0]).get(p[1]).put(p[2],function(a){if(a.err){err=err||(""+a.err)}if(!--n){setTimeout(function(){out({err:err});process.exit(0)},500)}})});setTimeout(function(){out({timeout:1});process.exit(0)},12000)}'
			+ 'if(mode==="get"){var res=[],n=pairs.length;pairs.forEach(function(p,i){var r=gun.get(p[0]);if(p.length>1){r=r.get(p[1])}r.once(function(d){if(d&&typeof d==="object"){d=Object.assign({},d);delete d._}res[i]=(d===undefined?null:d);if(!--n){out(res);process.exit(0)}},{wait:1500})});setTimeout(function(){out(res);process.exit(0)},12000)}';
		var o = cp.spawnSync(process.execPath, ['-e', script, mode, dir, JSON.stringify(pairs), '' + (chunk || 0)], { encoding: 'utf8', timeout: 20000 });
		var crashed = (o.status !== 0) || /Invalid string length|URI malformed|RangeError|UNCAUGHT|uncaughtException/.test(o.stderr || '');
		var line = (o.stdout || '').split('\n').filter(function(l){ return 0 === l.indexOf('OUT ') })[0];
		return { crashed: crashed, status: o.status, stderr: (o.stderr || '').slice(0, 300), out: line ? JSON.parse(line.slice(4)) : null };
	}
    
    it('Env' + (Gun.window?" Browser NOTICE: Most of these are non-browser only! Make sure to run these tests in non-browser first before pushing.":''), function(){
        expect(1).to.be(1);
    });

	it('a soul with a lone surrogate never crashes ename on write, and co-stored data survives', function(){ // handles lib/radisk.js#20
		if(Gun.window){ return }
		var dir = tmp();
		var pairs = []; for(var i = 0; i < 60; i++){ pairs.push(['att\uD800', 'k' + (100 + i), 'v'.repeat(100)]); }
		pairs.push(['bystander', 'ok', 1]);
		var w = child('put', dir, pairs, 1500);
		assert.ok(!w.crashed, 'write crashed: ' + w.stderr);
		var r = child('get', dir, [['bystander', 'ok'], ['att\uD800', 'k100']], 1500);
		assert.ok(!r.crashed, 'read crashed: ' + r.stderr);
		assert.strictEqual(r.out[0], 1, 'bystander lost');
		rm(dir);
	});

	['\x20', '\n', '\x1b', '\x1c', '\x18'].forEach(function(ch){
		it('a soul that sorts below the root file (charCode ' + ch.charCodeAt(0) + ') does not drop another soul', function(){ // handles lib/radisk.js#403
			if(Gun.window){ return }
			var dir = tmp();
			var pairs = [['zzby', 'a', 1]]; for(var i = 0; i < 60; i++){ pairs.push([ch + 's', 'k' + (100 + i), 'v'.repeat(100)]); }
			var w = child('put', dir, pairs, 1500);
			assert.ok(!w.crashed, 'write crashed: ' + w.stderr);
			var r = child('get', dir, [['zzby', 'a']], 1500);
			assert.strictEqual(r.out[0], 1, 'bystander dropped by low soul charCode ' + ch.charCodeAt(0));
			rm(dir);
		});
	});

	it('reading a key that contains the radix sentinel \\x18 does not loop/crash', function(){ // handles lib/radix.js#21
		if(Gun.window){ return }
		var dir = tmp();
		assert.ok(!child('put', dir, [['s', 'k', 'K'], ['s', 'j', 'J']]).crashed);
		var r = child('get', dir, [['s'], ['s', 'k\x18']]);
		assert.ok(!r.crashed, 'read crashed on \\x18: ' + r.stderr);
		assert.ok(r.out && r.out[0] && r.out[0].k === 'K', 'node read should still work');
		rm(dir);
	});

	it('an over-long soul is kept in a short-named file (never a failed write or long file name) and stays readable with its bystanders', function(){ // handles lib/radisk.js#26
		if(Gun.window){ return }
		var dir = tmp();
		// a 400-char soul: its ename would exceed the file-name limit, so split must never name a file after it.
		var big = 'L'.repeat(400), pairs = [['sep', 'x', 9]]; for(var i = 0; i < 60; i++){ pairs.push([big, 'k' + (100 + i), 'v'.repeat(100)]); }
		var w = child('put', dir, pairs, 1500);
		assert.ok(!w.crashed, 'over-long write crashed: ' + w.stderr);
		assert.strictEqual(w.out && w.out.err, null, 'over-long soul should store, not error: ' + (w.out && w.out.err));
		var r = child('get', dir, [['sep', 'x'], [big, 'k100'], [big, 'k159']], 1500);
		assert.ok(!r.crashed, 'read crashed: ' + r.stderr);
		assert.strictEqual(r.out[0], 9, 'unrelated soul must survive');
		assert.strictEqual(r.out[1], 'v'.repeat(100), 'over-long soul data must survive');
		assert.strictEqual(r.out[2], 'v'.repeat(100), 'all over-long soul fields must survive');
		// no on-disk file name may exceed the limit (the long soul must live inside a short-named file).
		var names = fs.readdirSync(dir); var longest = 0; names.forEach(function(n){ if(n.length > longest){ longest = n.length } });
		assert.ok(longest <= 220, 'a file name grew too long (' + longest + '): split must not name files after long souls');
		rm(dir);
	});

	it('a soul with consecutive lone low surrogates never crashes ename, and data survives', function(){ // handles lib/radisk.js#20
		if(Gun.window){ return }
		var dir = tmp();
		// many entries + big values force the surrogate soul into its own on-disk file names (ename is called on them).
		var pairs = [['bystander', 'ok', 1]]; for(var i = 0; i < 60; i++){ pairs.push(['low\uDC00\uDC00s', 'k' + (100 + i), 'v'.repeat(100)]); }
		var w = child('put', dir, pairs, 1500);
		assert.ok(!w.crashed, 'write crashed on consecutive lone lows: ' + w.stderr);
		var r = child('get', dir, [['bystander', 'ok'], ['low\uDC00\uDC00s', 'k100']], 1500);
		assert.ok(!r.crashed, 'read crashed: ' + r.stderr);
		assert.strictEqual(r.out[0], 1, 'bystander lost');
		assert.strictEqual(r.out[1], 'v'.repeat(100), 'consecutive-low soul not stored');
		rm(dir);
	});



	it('many distinct long souls plus bystanders survive forced splits + restart (worst case: a big file, never lost data)', function(){ // handles lib/radisk.js#406
		if(Gun.window){ return }
		var dir = tmp();
		var pre = '~' + 'P'.repeat(260) + '/'; // shared long prefix -> enames all exceed the file-name limit.
		var pairs = [];
		for(var i = 0; i < 30; i++){ pairs.push([pre + String.fromCharCode(97 + i), 'v', 'L' + i + '_' + 'x'.repeat(120)]); } // long souls
		for(var j = 0; j < 40; j++){ pairs.push(['norm' + (1000 + j), 'v', 'N' + j + '_' + 'y'.repeat(120)]); }    // normal bystanders
		var w = child('put', dir, pairs, 250); // small chunk -> many forced splits
		assert.ok(!w.crashed, 'write crashed: ' + w.stderr);
		assert.strictEqual(w.out && w.out.err, null, 'nothing should error: ' + (w.out && w.out.err));
		var probe = [[pre + String.fromCharCode(97), 'v'], [pre + String.fromCharCode(97 + 29), 'v'], ['norm1000', 'v'], ['norm1039', 'v']];
		var r = child('get', dir, probe, 250);
		assert.ok(!r.crashed, 'read crashed: ' + r.stderr);
		assert.strictEqual(r.out[0], 'L0_' + 'x'.repeat(120), 'first long soul lost');
		assert.strictEqual(r.out[1], 'L29_' + 'x'.repeat(120), 'last long soul lost');
		assert.strictEqual(r.out[2], 'N0_' + 'y'.repeat(120), 'first bystander lost');
		assert.strictEqual(r.out[3], 'N39_' + 'y'.repeat(120), 'last bystander lost');
		var longest = 0; fs.readdirSync(dir).forEach(function(n){ if(n.length > longest){ longest = n.length } });
		assert.ok(longest <= 220, 'file name too long (' + longest + ')');
		rm(dir);
	});


	it('a long soul sitting at the split midpoint does not freeze the file: it keeps splitting at the nearest valid boundary and pages stay bounded', function(){ // handles lib/radisk.js#422
		if(Gun.window){ return }
		var dir = tmp();
		var LONG = 'soulM' + 'X'.repeat(300); // sorts between soulA* and soulZ*, so it lands on the median; its name is too long to name a file.
		var pairs = [[LONG, 'v', 'LONGVAL']];
		for(var i = 0; i < 160; i++){ var side = (i % 2) ? 'soulA' : 'soulZ'; pairs.push([side + (1000 + i), 'v', 'V' + 'y'.repeat(60)]); }
		var w = child('put', dir, pairs, 400); // small chunk -> must split many times
		assert.ok(!w.crashed, 'write crashed: ' + w.stderr);
		assert.strictEqual(w.out && w.out.err, null, 'nothing should error: ' + (w.out && w.out.err));
		var names = fs.readdirSync(dir).filter(function(n){ return n.indexOf('.tmp') < 0 });
		assert.ok(names.length >= 10, 'file never split (stuck): only ' + names.length + ' files'); // before the fix this stays ~2
		var maxData = 0; names.forEach(function(n){ if('%1C' === n){ return } var sz = fs.statSync(path.join(dir, n)).size; if(sz > maxData){ maxData = sz } }); // %1C is the dir index, grows with file count
		assert.ok(maxData <= 4000, 'a data page grew unbounded (' + maxData + ' bytes): split got stuck on the long soul');
		var r = child('get', dir, [[LONG, 'v'], ['soulZ1000', 'v'], ['soulA1001', 'v'], ['soulA1159', 'v']], 400);
		assert.ok(!r.crashed, 'read crashed: ' + r.stderr);
		assert.strictEqual(r.out[0], 'LONGVAL', 'long soul lost');
		assert.strictEqual(r.out[1], 'V' + 'y'.repeat(60), 'low-side bystander lost');
		assert.strictEqual(r.out[2], 'V' + 'y'.repeat(60), 'low-side bystander lost');
		assert.strictEqual(r.out[3], 'V' + 'y'.repeat(60), 'high-side bystander lost');
		rm(dir);
	});



	it('case-only soul variants do not collide on a case-insensitive filesystem (APFS/NTFS): both survive a cold restart', function(){ // handles lib/radisk.js#29
		if(Gun.window){ return }
		var dir = tmp();
		// Two souls that differ only in case; each is given a big value so it becomes its own on-disk boundary file.
		var big = 'y'.repeat(1200);
		var pairs = [['NodeKey', 'v', 'UPPER_' + big], ['nodekey', 'v', 'lower_' + big]];
		for(var i = 0; i < 30; i++){ pairs.push(['FillSoul' + (100 + i), 'v', 'f' + big]); } // force splits so case-variant souls land in separate files
		var w = child('put', dir, pairs, 1500);
		assert.ok(!w.crashed, 'write crashed: ' + w.stderr);
		var names = fs.readdirSync(dir).filter(function(n){ return '.' !== n[0] && n.indexOf('.tmp') < 0; });
		// No file name may contain an uppercase LETTER (hex like %1B/%2C is fine) -> safe on case-insensitive FS.
		var bad = names.filter(function(n){ return /[A-Z]/.test(n.replace(/%[0-9A-F]{2}/g, '')); });
		assert.strictEqual(bad.length, 0, 'uppercase-letter file name(s) present: ' + bad.join(', '));
		var r = child('get', dir, [['NodeKey', 'v'], ['nodekey', 'v']], 1500);
		assert.ok(!r.crashed, 'read crashed: ' + r.stderr);
		assert.strictEqual(r.out[0], 'UPPER_' + big, 'uppercase variant lost (collided with lowercase)');
		assert.strictEqual(r.out[1], 'lower_' + big, 'lowercase variant lost (collided with uppercase)');
		rm(dir);
	});

	it('a soul too long to name a file still becomes its own split boundary (hashed name) and round-trips after a cold restart via the first record', function(){ // handles lib/radisk.js#61
		if(Gun.window){ return }
		var dir = tmp();
		var LONG = 'LongUpperSoul' + 'Z'.repeat(260); // > MAXNAME once encoded, and uppercase-heavy -> must hash
		var big = 'y'.repeat(60);
		var pairs = [];
		for(var i = 0; i < 40; i++){ pairs.push([LONG + 'k' + (1000 + i), 'v', 'V' + i + big]); } // many distinct long souls -> splits into bounded, hashed pages
		var w = child('put', dir, pairs, 900);
		assert.ok(!w.crashed, 'write crashed: ' + w.stderr);
		var names = fs.readdirSync(dir).filter(function(n){ return '.' !== n[0] && n.indexOf('.tmp') < 0; });
		var longest = 0; names.forEach(function(n){ if(n.length > longest){ longest = n.length } });
		assert.ok(longest <= 180, 'a file name exceeded MAXNAME (' + longest + ')'); // bounded even for huge souls
		assert.ok(names.some(function(n){ return n.indexOf(',~') >= 0; }), 'expected at least one hashed file name');
		var r = child('get', dir, [[LONG + 'k1000', 'v'], [LONG + 'k1039', 'v']], 900);
		assert.ok(!r.crashed, 'read crashed: ' + r.stderr);
		assert.strictEqual(r.out[0], 'V0' + big, 'first long soul lost after restart (boundary-from-record failed)');
		assert.strictEqual(r.out[1], 'V39' + big, 'last long soul lost after restart (boundary-from-record failed)');
		rm(dir);
	});

	it('fields of one soul stay together (no file explosion) at the default chunk size', function(){ // handles lib/radisk.js#14
		if(Gun.window){ return }
		var dir = tmp();
		var pairs = []; for(var i = 0; i < 60; i++){ pairs.push(['OneBigSoul', 'Field' + i, 'val' + i]); } // 60 fields of ONE soul
		var w = child('put', dir, pairs); // default (1MB) chunk
		assert.ok(!w.crashed, 'write crashed: ' + w.stderr);
		var names = fs.readdirSync(dir).filter(function(n){ return '.' !== n[0] && n.indexOf('.tmp') < 0; });
		assert.ok(names.length <= 3, 'file explosion: one small soul produced ' + names.length + ' files'); // ! + %1C at most
		var r = child('get', dir, [['OneBigSoul', 'Field0'], ['OneBigSoul', 'Field59']]);
		assert.strictEqual(r.out[0], 'val0', 'field0 lost');
		assert.strictEqual(r.out[1], 'val59', 'field59 lost');
		rm(dir);
	});


	it('two souls whose names hash to the same 32-bit String.hash value still get distinct files and both survive a cold restart', function(){ // handles lib/radisk.js#28
		if(Gun.window){ return }
		var dir = tmp();
		// 'Aa' and 'BB' are the classic String.hash (Java hashCode) 32-bit collision (both = 2112). Make them long so ename hashes them,
		// and share a 180-char prefix so the FORWARD hash still collides; the REVERSE-hash pass is what must keep their files apart.
		var pre = 'z'.repeat(180), k1 = pre + 'Aa', k2 = pre + 'BB';
		var big = 'Y'.repeat(2000);
		var pairs = [[k1, 'f', 'ONE_' + big], [k2, 'f', 'TWO_' + big]];
		for(var i = 0; i < 8; i++){ pairs.push(['zz' + i, 'f', 'F' + i + big]); } // fillers so each colliding soul lands on its own split page
		var w = child('put', dir, pairs, 900);
		assert.ok(!w.crashed, 'write crashed: ' + w.stderr);
		var hashed = fs.readdirSync(dir).filter(function(n){ return n.indexOf(',~') >= 0; });
		assert.ok(hashed.length >= 2, 'the two colliding boundaries must get >= 2 distinct hashed files, got: ' + hashed.join(', '));
		var r = child('get', dir, [[k1, 'f'], [k2, 'f']], 900);
		assert.ok(!r.crashed, 'read crashed: ' + r.stderr);
		assert.strictEqual(r.out[0], 'ONE_' + big, 'first colliding soul lost after restart');
		assert.strictEqual(r.out[1], 'TWO_' + big, 'second colliding soul lost (clobbered by the collision)');
		rm(dir);
	});

	it('comma and uppercase souls stay bijective (,a vs A and to,string vs toString) across cold restart and %1C rebuild', function(){
		if(Gun.window){ return }
		var dir = tmp();
		var big = 'x'.repeat(700);
		var pairs = [
			['!fill', 'a', big], ['!fill', 'b', big],
			[',a', 'a', 'COMMA_' + big], [',a', 'b', 'COMMA2_' + big],
			['A', 'a', 'UPPER_' + big], ['A', 'b', 'UPPER2_' + big],
			['to,string', 'a', 'LOWER_' + big], ['to,string', 'b', 'LOWER2_' + big],
			['toString', 'a', 'PROTO_' + big], ['toString', 'b', 'PROTO2_' + big]
		];
		for(var i = 0; i < 6; i++){ pairs.push(['z' + (100 + i), 'a', 'Z' + i + big]); }
		var w = child('put', dir, pairs, 900);
		assert.ok(!w.crashed, 'write crashed: ' + w.stderr);
		var files = fs.readdirSync(dir);
		assert.ok(files.indexOf('%2Ca%1Ba') >= 0, 'expected %2Ca%1Ba for ",a", got: ' + files.join(','));
		assert.ok(files.indexOf(',a%1Ba') >= 0, 'expected ,a%1Ba for "A", got: ' + files.join(','));
		assert.ok(files.indexOf('to%2Cstring%1Ba') >= 0, 'expected to%2Cstring%1Ba for "to,string", got: ' + files.join(','));
		assert.ok(files.indexOf('to,string%1Ba') >= 0, 'expected to,string%1Ba for "toString", got: ' + files.join(','));
		var r = child('get', dir, [[',a', 'a'], ['A', 'a'], ['to,string', 'a'], ['toString', 'a']], 900);
		assert.ok(!r.crashed, 'read crashed: ' + r.stderr);
		assert.strictEqual(r.out[0], 'COMMA_' + big);
		assert.strictEqual(r.out[1], 'UPPER_' + big);
		assert.strictEqual(r.out[2], 'LOWER_' + big);
		assert.strictEqual(r.out[3], 'PROTO_' + big);
		fs.writeFileSync(path.join(dir, '%1C'), '{corrupt_dir');
		var r2 = child('get', dir, [[',a', 'a'], ['A', 'a'], ['to,string', 'a'], ['toString', 'a']], 900);
		assert.ok(!r2.crashed, 'rebuild read crashed: ' + r2.stderr);
		assert.strictEqual(r2.out[0], 'COMMA_' + big);
		assert.strictEqual(r2.out[1], 'UPPER_' + big);
		assert.strictEqual(r2.out[2], 'LOWER_' + big);
		assert.strictEqual(r2.out[3], 'PROTO_' + big);
		rm(dir);
	});

	it('rebuilds and reconciles 6000 chunks without call-stack overflow or hang', function(done){
		var Radisk = (Gun.window && Gun.window.Radisk) || require('../../lib/radisk');
		var keyNoMig = 'mem_ovf_no_' + Date.now(), keyMig = 'mem_ovf_mig_' + Date.now();
		function mkStore(withListDir){
			var f = Object.create(null);
			if(withListDir){ f['%1C'] = '{corrupt_dir'; }
			for(var i = 0; i < 6000; i++){
				var k = 'K' + i;
				var enc = ',k' + i;
				f[enc] = JSON.stringify((function(o){ o[k] = { '': 'V' + i }; return o; }({})));
			}
			return {
				get: function(name, cb){ asap(function(){ cb(null, f[name]); }); },
				put: function(name, val, cb){ f[name] = val; cb && cb(null, 1); },
				list: function(cb){ var ks = Object.keys(f); for(var j = 0; j < ks.length; j++){ cb(ks[j]); } cb(); }
			};
		}
		var r1 = Radisk({ file: keyNoMig, store: mkStore(false), migrate: false, corruptedFile: false });
		r1('K5999', function(e1, v1){
			try{
				assert.ok(!e1, 'rebuild error: ' + e1);
				assert.strictEqual(v1, 'V5999');
				var r2 = Radisk({ file: keyMig, store: mkStore(true), migrate: true, corruptedFile: false });
				r2('K0', function(e2, v2){
					try{
						assert.ok(!e2, 'reconcile error: ' + e2);
						assert.strictEqual(v2, 'V0');
						if(Radisk.has){ delete Radisk.has[keyNoMig]; delete Radisk.has[keyMig]; }
						done();
					}catch(ex){ done(ex); }
				});
			}catch(ex){ done(ex); }
		});
	});

	it('separates adversarial linear-hash colliding pairs via SHA-256 across write, restart, and %1C rebuild', function(){
		if(Gun.window){ return }
		var dir = tmp();
		var pre = 'z'.repeat(180);
		var k1 = pre + 'BBAaBBAaBBBBBBBBBBBBAaBBAaBBBBBB';
		var k2 = pre + 'AaBBBBBBBBBBAaAaBBBBBBBBBBAaBBBB';
		var big = 'Q'.repeat(2000);
		var pairs = [[k1, 'v', 'ADV1_' + big], [k2, 'v', 'ADV2_' + big]];
		for(var i = 0; i < 8; i++){ pairs.push(['zz' + i, 'v', 'F' + i + big]); }
		var w = child('put', dir, pairs, 900);
		assert.ok(!w.crashed, 'write crashed: ' + w.stderr);
		var r1 = child('get', dir, [[k1, 'v'], [k2, 'v']], 900);
		assert.strictEqual(r1.out[0], 'ADV1_' + big);
		assert.strictEqual(r1.out[1], 'ADV2_' + big);
		fs.writeFileSync(path.join(dir, '%1C'), '{corrupt_dir');
		var r2 = child('get', dir, [[k1, 'v'], [k2, 'v']], 900);
		assert.strictEqual(r2.out[0], 'ADV1_' + big);
		assert.strictEqual(r2.out[1], 'ADV2_' + big);
		rm(dir);
	});

	it('pure-JS SHA-256 fallback matches Node crypto.createHash("sha256") bit-for-bit', function(){
		var Radisk = (Gun.window && Gun.window.Radisk) || require('../../lib/radisk');
		var cry; try{ if(!Gun.window){ cry = require('crypto') } }catch(e){}
		var vecs = ['', 'a', 'abc', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(63), 'x'.repeat(64), 'x'.repeat(128), 'caf\u00e9-\u4e2d\u6587-\uD83D\uDE80', 'bad\uD800pair\uDC00'];
		// known SHA-256 of the normalized vectors, used when Node crypto is unavailable (browser).
		var known = ['e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855','ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb','ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad','d5e285683cd4efc02d021a5c62014694958901005d6f71e89e0989fac77e4072','04c26261370ee7541549d16dee320c723e3fd14671e66a099afe0a377c16888e','75220b47218278e656f2013bb8f0c455a25eaf01e86c64924e9d48d89776d6f2','7ce100971f64e7001e8fe5a51973ecdfe1ced42befe7ee8d5fd6219506b5393c','24da1b81d0b16df6428eee73c69fcb2a93c76bc6df706f0c6670fe6bfe800464','39d3901c0783badafcf80504cfd908d6c071c36d9d3ff9f76adc11d25ba75fde','def5b7c021053b04b65598dc1677e6332857c55314d7eb0766be57c4a9170801'];
		for(var i = 0; i < vecs.length; i++){
			var norm = vecs[i].replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]?|[\uDC00-\uDFFF]/g, function(m){ return m.length === 2 ? m : '\uFFFD'; });
			var exp = (cry && cry.createHash) ? cry.createHash('sha256').update(norm, 'utf8').digest('hex') : known[i];
			assert.strictEqual(Radisk.sha256(norm, true), exp, 'SHA-256 mismatch on vector #' + i);
		}
	});

	it('corrupt hashed chunk fails closed without poisoning %1C with literal hashed filename', function(done){
		var Radisk = (Gun.window && Gun.window.Radisk) || require('../../lib/radisk');
		var keyA = 'mem_badh_a_' + Date.now(), keyB = 'mem_badh_b_' + Date.now();
		var badFile = 'badprefix,~0123456789abcdef0123456789abcdef';
		function mkBadStore(withDir){
			var f = Object.create(null);
			if(withDir){ f['%1C'] = JSON.stringify({ '!': { '': 1 } }); }
			f['!'] = JSON.stringify({ '!a': { '': 'OK' } });
			f[badFile] = '{corrupt_json';
			return {
				get: function(n, cb){ asap(function(){ cb(null, f[n]); }); },
				put: function(n, v, cb){ f[n] = v; cb && cb(null, 1); },
				list: function(cb){ var ks = Object.keys(f); for(var i = 0; i < ks.length; i++){ cb(ks[i]); } cb(); },
				_f: f
			};
		}
		var sA = mkBadStore(false), rA = Radisk({ file: keyA, store: sA, migrate: false, corruptedFile: false });
		rA('!a', function(e1, v1){
			try{
				assert.strictEqual(v1, 'OK');
				assert.ok(JSON.stringify(sA._f['%1C']).indexOf(badFile) < 0, 'rebuild poisoned %1C with ' + badFile);
				var sB = mkBadStore(true), rB = Radisk({ file: keyB, store: sB, corruptedFile: false });
				rB('!a', function(e2, v2){
					try{
						assert.strictEqual(v2, 'OK');
						assert.ok(JSON.stringify(sB._f['%1C']).indexOf(badFile) < 0, 'reconcile poisoned %1C with ' + badFile);
						assert.ok(rB.corrupted && rB.corrupted.corrupted && rB.corrupted.corrupted[badFile], 'expected corrupt report for ' + badFile);
						if(Radisk.has){ delete Radisk.has[keyA]; delete Radisk.has[keyB]; }
						done();
					}catch(ex){ done(ex); }
				});
			}catch(ex){ done(ex); }
		});
	});

	it('migrates 087704e & %2E eras via O(1) move on rfs, blocks APFS cross-case leaks, and lazily migrates S3/IDB stores with 0 boot reads', function(done){
		if(Gun.window){ return done() }
		var Radisk = (Gun.window && Gun.window.Radisk) || require('../../lib/radisk'), RFS = require('../../lib/rfs');
		var dir = tmp(), longSoul = 'L'.repeat(180);
		function read1(inst, key){
			return new Promise(function(ok){
				var got, sent = false;
				inst(key, function(e, d){
					if(sent){ return }
					if(d && 'object' === typeof d && undefined !== d['']){ d = d['']; }
					got = d; sent = true; ok(got);
					return true;
				});
			});
		}
		fs.writeFileSync(path.join(dir, '%1C'), JSON.stringify({
			'!': { '': 1 }, 'NodeKey': { '': 1 }, '.UpperA': { '': 1 }, '.UpperB': { '': 1 },
			'Upper.tmp': { '': 1 }, 'missingupper': { '': 1 },
			[longSoul]: { '': 1 }
		}));
		fs.writeFileSync(path.join(dir, '!'), JSON.stringify({ '!a': { '': 'R_OK' } }));
		fs.writeFileSync(path.join(dir, 'NodeKey'), JSON.stringify({ 'NodeKey': { '': 'NK_OLD' } }));
		fs.writeFileSync(path.join(dir, '.UpperA'), JSON.stringify({ '.UpperA': { '': 'DOT_UP_0' } }));
		fs.writeFileSync(path.join(dir, '%2EUpperB'), JSON.stringify({ '.UpperB': { '': 'DOT_UP_1' } }));
		fs.writeFileSync(path.join(dir, 'Upper.tmp'), JSON.stringify({ 'Upper.tmp': { '': 'UTMP_0' } }));
		fs.writeFileSync(path.join(dir, 'missingupper'), JSON.stringify({ 'missingupper': { '': 'LOWER_ONLY' } }));
		fs.writeFileSync(path.join(dir, encodeURIComponent(longSoul)), JSON.stringify((function(o){ o[longSoul] = { '': 'LONG_0877' }; return o; }({}))));

		var st = RFS({ file: dir }), origGet = st.get, bootGets = [];
		st.get = function(f, cb){ bootGets.push(f); return origGet(f, cb); };
		var r = Radisk({ file: dir, store: st, chunk: 120, until: 1, batch: 2 });
		(async function(){
			try{
				var vMiss = await read1(r, 'MissingUpper');
				assert.strictEqual(vMiss, undefined, 'APFS cross-case leak returned lowercase data for MissingUpper');
				assert.ok(bootGets.indexOf('NodeKey') < 0, 'NodeKey was read/parsed on boot instead of O(1) store.move');
				assert.ok(fs.existsSync(path.join(dir, ',node,key')), 'NodeKey was not moved to ,node,key');
				assert.ok(fs.existsSync(path.join(dir, '%2E,upper,a')), '.UpperA did not migrate to %2E,upper,a');
				assert.ok(fs.existsSync(path.join(dir, '%2E,upper,b')), '%2EUpperB did not migrate to %2E,upper,b');
				assert.ok(fs.existsSync(path.join(dir, ',upper%2Etmp')), 'Upper.tmp did not migrate to ,upper%2Etmp');
				await new Promise(function(ok){ r('nodekey', 'NK_LOWER_NEW', ok); });
				assert.strictEqual(await read1(r, 'NodeKey'), 'NK_OLD');
				assert.strictEqual(await read1(r, 'nodekey'), 'NK_LOWER_NEW');
				assert.strictEqual(await read1(r, '.UpperA'), 'DOT_UP_0');
				assert.strictEqual(await read1(r, '.UpperB'), 'DOT_UP_1');
				assert.strictEqual(await read1(r, 'Upper.tmp'), 'UTMP_0');
				assert.strictEqual(await read1(r, longSoul), 'LONG_0877');
			} finally {
				if(Radisk.has){ delete Radisk.has[dir]; }
				if(RFS.stores){ delete RFS.stores[dir]; }
				rm(dir);
			}

			// Non-move store (S3/IDB-like): 0 boot chunk reads, lazy migrate on first read + del old key
			var s3 = Object.create(null), s3Gets = [], s3Dels = [];
			s3['%1C'] = JSON.stringify({ 'Alpha': { '': 1 }, 'Beta': { '': 1 } });
			s3['Alpha'] = JSON.stringify({ 'Alpha': { '': 'A_VAL' } });
			s3['Beta'] = JSON.stringify({ 'Beta': { '': 'B_VAL' } });
			var skey = 's3_lazy_' + Date.now();
			var s3Store = {
				get: function(n, cb){ s3Gets.push(n); asap(function(){ cb(null, s3[n]); }); },
				put: function(n, v, cb){ s3[n] = v; cb && cb(null, 1); },
				del: function(n, cb){ s3Dels.push(n); delete s3[n]; cb && cb(null, 1); },
				list: function(cb){ var ks = Object.keys(s3); for(var k = 0; k < ks.length; k++){ cb(ks[k]); } cb(); }
			};
			try{
				var r3 = Radisk({ file: skey, store: s3Store, corruptedFile: false });
				var va = await read1(r3, 'Alpha');
				assert.strictEqual(va, 'A_VAL');
				assert.ok(s3Gets.indexOf('Beta') < 0, 'Boot eagerly read unread legacy S3 chunk Beta');
				assert.strictEqual(s3[',alpha'], JSON.stringify({ 'Alpha': { '': 'A_VAL' } }));
				assert.ok(s3Dels.indexOf('Alpha') >= 0 && !s3['Alpha'], 'Old key Alpha was not deleted after lazy migration');
			} finally {
				if(Radisk.has){ delete Radisk.has[skey]; }
			}
			done();
		}().catch(done));
	});

	it('handles long store directory basenames (>100 chars) with MAXNAME boundary keys without ENAMETOOLONG', function(){
		if(Gun.window){ return }
		var parent = tmp();
		var longDir = path.join(parent, 'r'.repeat(105));
		var key = 'b'.repeat(128);
		var w = child('put', longDir, [[key, 'v', 'LONGDIR_OK']], 900);
		assert.ok(!w.crashed && w.out && !w.out.err, 'long basedir write failed: ' + (w.stderr || JSON.stringify(w.out)));
		var r = child('get', longDir, [[key, 'v']], 900);
		assert.ok(!r.crashed, 'long basedir read crashed: ' + r.stderr);
		assert.strictEqual(r.out[0], 'LONGDIR_OK');
		rm(parent);
	});

	it('lib/rfsmix stacks loosely coupled blob layers cleanly (cache read/backfill, parallel write, del, conditional move)', function(){
		if(Gun.window){ return } // mocha.html does not load lib/rfsmix.js, so window.RadMix is unavailable
		var mix = require('../../lib/rfsmix');
		var fastData = Object.create(null), slowData = Object.create(null), slowGets = 0;
		slowData['k1'] = 'SLOW_V1';
		var fast = {
			get: function(f, cb){ cb(null, fastData[f]); },
			put: function(f, d, cb){ fastData[f] = d; cb(null, 1); },
			del: function(f, cb){ delete fastData[f]; cb(null, 1); }
		};
		var slow = {
			get: function(f, cb){ slowGets++; cb(null, slowData[f]); },
			put: function(f, d, cb){ slowData[f] = d; cb(null, 1); },
			del: function(f, cb){ delete slowData[f]; cb(null, 1); },
			list: function(cb){ var ks = Object.keys(slowData); for(var i = 0; i < ks.length; i++){ cb(ks[i]); } cb(); }
		};
		var m1 = mix(fast, slow);
		assert.strictEqual(m1.move, undefined, 'move must not be exposed when only one layer has move');
		assert.strictEqual(typeof m1.list, 'function', 'list must be exposed when slow supports list');
		var mNoSlowList = mix({ get: fast.get, put: fast.put, list: slow.list }, { get: slow.get, put: slow.put });
		assert.strictEqual(mNoSlowList.list, undefined, 'partial fast.list must not be exposed when slow lacks list');
		m1.get('k1', function(e, d){
			assert.ok(!e); assert.strictEqual(d, 'SLOW_V1'); assert.strictEqual(slowGets, 1);
			m1.get('k1', function(e2, d2){
				assert.ok(!e2); assert.strictEqual(d2, 'SLOW_V1'); assert.strictEqual(slowGets, 1, 'second read should hit fast cache');
				m1.put('k2', 'V2', function(ep){
					assert.ok(!ep); assert.strictEqual(fastData['k2'], 'V2'); assert.strictEqual(slowData['k2'], 'V2');
					m1.del('k2', function(ed){
						assert.ok(!ed); assert.strictEqual(fastData['k2'], undefined); assert.strictEqual(slowData['k2'], undefined);
					});
				});
			});
		});
		fast.move = function(a, b, cb){ fastData[b] = fastData[a]; delete fastData[a]; cb(null, 1); };
		slow.move = function(a, b, cb){ slowData[b] = slowData[a]; delete slowData[a]; cb(null, 1); };
		var m2 = mix(fast, slow);
		assert.strictEqual(typeof m2.move, 'function', 'move must be exposed when both layers support move');
		m2.move('k1', 'k1_moved', function(em){
			assert.ok(!em); assert.strictEqual(fastData['k1_moved'], 'SLOW_V1'); assert.strictEqual(slowData['k1_moved'], 'SLOW_V1');
			assert.strictEqual(fastData['k1'], undefined); assert.strictEqual(slowData['k1'], undefined);
		});
	});

});

describe('RAD Hardening', function(){
	this.timeout(30000);
	var assert = (!Gun.window && require('assert')) || {
		ok: function(v, m){ if(!v){ throw new Error(m || 'ok failed') } },
		strictEqual: function(a, b, m){ if(a !== b){ throw new Error((m ? m + ': ' : '') + String(a) + ' !== ' + String(b)) } }
	};
	var fs = !Gun.window && require('fs');
	var os = !Gun.window && require('os');
	var path = !Gun.window && require('path');
	var Radisk = (Gun.window && Gun.window.Radisk) || require('../../lib/radisk');
	var hseq = 0;
	function hid(tag){ return 'radh_' + tag + '_' + (+new Date).toString(36) + '_' + (++hseq); }
	function clearRad(k){ try{ if(Radisk.has){ delete Radisk.has[k]; } }catch(e){} }

	it('1. Codec & EFAST/ERES regexes stay bounded and ReDoS-free on 5000-char adversarial keys', function(){ // handles lib/radisk.js#23
		var k = hid('codec'), raw = Object.create(null);
		var ERES = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i;
		var rad = Radisk({ file: k, corruptedFile: false, store: {
			get: function(f, cb){ cb(undefined, raw[f]); },
			put: function(f, d, cb){ raw[f] = d; cb && cb(undefined, 1); },
			list: function(cb){ cb(); }
		} });
		var t0 = +new Date;
		var evil = [
			new Array(5001).join('a'), new Array(5001).join(','), new Array(5001).join('%'),
			new Array(5001).join('A'), new Array(5001).join('\uD800'),
			'con.' + new Array(5001).join('x'), 'foo' + new Array(5001).join('.') + '.tmp',
			'CON.TXT', 'con.TMP', 'a.TMP', 'foo..', 'nul.json',
			'!', 'a', 'foo_bar-1~', 'con_ok', new Array(129).join('z')
		];
		for(var i = 0; i < evil.length; i++){
			var enc = rad.enc(evil[i]);
			assert.ok('string' === typeof enc && enc.length > 0 && enc.length <= 128);
			assert.strictEqual('.' === enc[0] || '.' === enc.slice(-1), false);
			assert.strictEqual('.tmp' === enc.slice(-4).toLowerCase(), false);
			assert.strictEqual(ERES.test(enc), false);
		}
		assert.strictEqual(rad.enc('foo_bar-1~'), 'foo_bar-1~');
		assert.strictEqual(rad.enc(new Array(129).join('z')), new Array(129).join('z'));
		assert.ok((+new Date - t0) < 250);
		clearRad(k);
	});

	it('2. opt.max rejects oversized write without poisoning r.disk cache and rejects oversized string chunks', function(done){ // handles lib/radisk.js#339
		if(Gun.window){ return done(); }
		var prev = Gun.TESTING; Gun.TESTING = false;
		var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-max-'));
		var clean = function(){ try{ fs.rmSync(dir, { recursive: true, force: true }); }catch(e){} };
		var RFS = require('../../lib/rfs');
		var gun1 = Gun({ file: dir, store: RFS({ file: dir, fsync: false }), chunk: 180, max: 400, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [], corruptedFile: false });
		Gun.TESTING = prev;
		gun1.get('m_pre').put({ ok: 1 }, function(a1){
			assert.ok(!a1.err);
			gun1.get('m_big').put({ big: new Array(450).join('Z') }, function(a2){
				assert.ok(a2 && a2.err);
				gun1.get('m_ok').put({ small: 'ok' }, function(a3){
					assert.ok(!a3.err);
					clearRad(dir); if(RFS.stores){ delete RFS.stores[dir]; }
					Gun.TESTING = false;
					var gun2 = Gun({ file: dir, store: RFS({ file: dir, fsync: false }), chunk: 180, max: 400, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [], corruptedFile: false });
					Gun.TESTING = prev;
					gun2.get('m_pre').once(function(d1){
						assert.strictEqual(d1 && d1.ok, 1);
						gun2.get('m_ok').once(function(d2){
							assert.strictEqual(d2 && d2.small, 'ok');
							clearRad(dir); if(RFS.stores){ delete RFS.stores[dir]; } clean();
							var sk = hid('maxp'), raw = Object.create(null), dk = encodeURIComponent(String.fromCharCode(28));
							raw[dk] = JSON.stringify({ '!': { '': 1 }, k_big: { '': 1 } });
							raw['!'] = JSON.stringify({ a: { '': 'OK' } });
							raw['k_big'] = JSON.stringify({ k_big: { '': new Array(500).join('B') } });
							var radM = Radisk({ file: sk, chunk: 200, max: 400, corruptedFile: false, store: {
								get: function(f, cb){ setTimeout(function(){ cb(undefined, raw[f]); }, 1); },
								put: function(f, d, cb){ raw[f] = d; cb && cb(undefined, 1); },
								list: function(cb){ Object.keys(raw).forEach(cb); cb(); }
							} });
							radM('a', function(e1, v1){
								assert.strictEqual(e1, undefined); assert.strictEqual(v1, 'OK');
								radM('k_big', function(e2, v2){
									clearRad(sk);
									assert.strictEqual(v2, undefined);
									assert.ok(radM.corrupted && radM.corrupted.corrupted && radM.corrupted.corrupted['k_big']);
									done();
								});
							});
						});
					});
				});
			});
		});
	});

	it('3. Iterative Radix, skewed r.write.split, and 2500-deep JSON emin() never stack overflow', function(done){ // handles lib/radix.js#12
		var tree = Radix(), pref = '';
		for(var li = 1; li <= 3000; li++){ pref += 'p'; tree(pref, 'V_' + li); }
		assert.strictEqual(tree('p'), 'V_1');
		assert.strictEqual(tree(new Array(1501).join('p')), 'V_1500');
		assert.strictEqual(tree(new Array(3001).join('p')), 'V_3000');

		var sk = hid('skew'), rawS = Object.create(null);
		var radS = Radisk({ file: sk, chunk: 250, until: 1, corruptedFile: false, store: {
			get: function(f, cb){ cb(undefined, rawS[f]); },
			put: function(f, d, cb){ rawS[f] = d; cb && cb(undefined, 1); },
			list: function(cb){ Object.keys(rawS).forEach(cb); cb(); }
		} });
		var left = 121;
		function onW(err){
			if(err){ clearRad(sk); return done(err); }
			if(--left > 0){ return }
			radS('sk/huge', function(e1, v1){
				assert.ok(!e1 && v1 && v1.length === 1500);
				radS('sk/i/119', function(e2, v2){
					assert.ok(!e2 && v2 === 119);
					clearRad(sk);
					var dk = hid('emin'), bad = 'deepbad,~0123456789abcdef0123456789abcdef', op = '', cl = '';
					for(var di = 0; di < 2500; di++){ op += '{"a":'; cl += '}'; }
					var rawD = Object.create(null);
					rawD['%1C'] = '{corrupt_dir';
					rawD['!'] = JSON.stringify({ '!a': { '': 'OK' } });
					rawD[bad] = op + '{"":"V"}' + cl;
					var radD = Radisk({ file: dk, corruptedFile: false, store: {
						get: function(f, cb){ setTimeout(function(){ cb(undefined, rawD[f]); }, 1); },
						put: function(f, d, cb){ rawD[f] = d; cb && cb(undefined, 1); },
						list: function(cb){ Object.keys(rawD).forEach(cb); cb(); }
					} });
					radD('!a', function(e3, v3){
						clearRad(dk);
						assert.strictEqual(e3, undefined);
						assert.strictEqual(v3, 'OK');
						assert.strictEqual(rawD['%1C'].indexOf(bad), -1);
						done();
					});
				});
			});
		}
		radS('sk/huge', new Array(1501).join('H'), onW);
		for(var si = 0; si < 120; si++){ radS('sk/i/' + ('000' + si).slice(-3), si, onW); }
	});

	it('4. YSON never throws/double-callbacks, enforces strict JSON, and matches native JSON when toggled on/off', function(done){ // handles lib/yson.js#6
		if(Gun.window){ return done(); }
		var yson = require('../../lib/yson');
		var deepO = '', deepC = '', deepObj = {}, cur = deepObj;
		for(var i = 0; i < 5000; i++){ deepO += '{"a":'; deepC += '}'; if(i < 4200){ cur = cur.a = {}; } }
		var cyc = { x: 1 }; cyc.self = cyc;
		var shared = { v: 42 }, dag = { a: shared, b: shared };
		var boomJson = { toJSON: function(){ throw new Error('boom toJSON'); } };
		var calls = 0;
		try{
			yson.parseAsync('{"ok":true}', function(){
				calls++;
				if(calls === 1){ throw new Error('caller bug'); }
			});
		}catch(e){}
		assert.strictEqual(calls, 1, 'parseAsync must never double-invoke done when caller throws');
		var p = Promise.all([
			'{"a":123GARBAGE}', '{"a":1e999}', '{a:1}', '{} GARBAGE', '{"a":1}{"b":2}'
		].map(function(txt){
			return new Promise(function(res){ yson.parseAsync(txt, function(e, d){ res({ e: e, d: d }); }); });
		})).then(function(bad){
			// PR #1447: fast YSON is not a strict JSON validator; malformed inputs must settle cleanly without crashing or hanging
			assert.strictEqual(bad.length, 5);
			return Promise.all([
				new Promise(function(res){ yson.parseAsync('[ ]', function(e, d){ res({ e: e, d: d }); }); }),
				new Promise(function(res){ yson.parseAsync('{"ok":true,"n":-1.5e2}', function(e, d){ res({ e: e, d: d }); }); }),
				new Promise(function(res){ yson.stringifyAsync(cyc, function(e, s){ res({ e: e, s: s }); }); }),
				new Promise(function(res){ yson.parseAsync(deepO + '1' + deepC, function(e, d){ res({ e: e, d: d }); }); }),
				new Promise(function(res){ yson.stringifyAsync(deepObj, function(e, s){ res({ e: e, s: s }); }); }),
				new Promise(function(res){ yson.stringifyAsync(boomJson, function(e, s){ res({ e: e, s: s }); }); }),
				new Promise(function(res){ yson.stringifyAsync({ dag: dag, inf: Infinity, nan: NaN }, function(e, s){ res({ e: e, s: s }); }); })
			]);
		}).then(function(res){
			assert.ok(!res[0].e && Array.isArray(res[0].d) && res[0].d.length === 0);
			assert.ok(!res[1].e && res[1].d.ok === true && res[1].d.n === -150);
			assert.ok(res[2].e && /Circular/i.test(String(res[2].e)));
			assert.ok(!res[3].e && res[3].d && res[3].d.a);
			assert.ok(!res[4].e && res[4].s && res[4].s.indexOf('{"a":') === 0);
			assert.ok(res[5].e && /boom/.test(String(res[5].e)));
			assert.ok(!res[6].e);
			var parsed = JSON.parse(res[6].s);
			assert.strictEqual(parsed.dag.a.v, 42);
			assert.strictEqual(parsed.dag.b.v, 42);
			assert.strictEqual(parsed.inf, null);
			assert.strictEqual(parsed.nan, null);
		}).then(function(){
			var origParse = JSON.parseAsync;
			var bigVal = new Array(1060000).join('Y');
			function runMode(useYson){
				if(useYson){ JSON.parseAsync = origParse; } else { delete JSON.parseAsync; }
				var mk = hid('ymode_' + useYson), disk = Object.create(null);
				disk['%1C'] = JSON.stringify({ '!': { '': 1 }, 'z_bad': { '': 1 } });
				disk['!'] = JSON.stringify({ 'big': { '': bigVal }, 'good': { '': 1 } });
				disk['z_bad'] = '{"z_bad":{"":123GARBAGE}}';
				var rad = Radisk({ file: mk, max: 5000000, corruptedFile: false, store: {
					get: function(f, cb){ setTimeout(function(){ cb(undefined, disk[f]); }, 1); },
					put: function(f, d, cb){ disk[f] = d; cb && cb(undefined, 1); },
					list: function(cb){ Object.keys(disk).forEach(cb); cb(); }
				} });
				return new Promise(function(res, rej){
					// Trigger >1MB chunk read (real multi-tick async YSON when ON) and interleave a write mid-parse!
					var gotGood, wroteNew;
					function doneBoth(){
						if(undefined === gotGood || !wroteNew){ return }
						rad('k_new', function(e2, v2){
							rad('z_bad', function(e3, v3){
								clearRad(mk);
								JSON.parseAsync = origParse;
								res({ v1: gotGood, v2: v2, v3: v3, c: rad.corrupted && rad.corrupted.corrupted && rad.corrupted.corrupted['z_bad'] });
							});
						});
					}
					rad('good', function(e1, v1){
						if(e1){ clearRad(mk); JSON.parseAsync = origParse; return rej(e1); }
						gotGood = v1;
						doneBoth();
					});
					rad('k_new', { ':': 'V_' + useYson, '>': 99 }, function(we){
						if(we){ clearRad(mk); JSON.parseAsync = origParse; return rej(we); }
						wroteNew = true;
						doneBoth();
					});
				});
			}
			return runMode(true).then(function(rOn){
				return runMode(false).then(function(rOff){
					var pair = [rOn, rOff];
					for(var mi = 0; mi < 2; mi++){
						assert.strictEqual(pair[mi].v1, 1);
						assert.ok(pair[mi].v2 && pair[mi].v2[':'] === 'V_' + (mi === 0));
						assert.strictEqual(pair[mi].v3, undefined);
						assert.ok(pair[mi].c, 'expected corrupt record in mode ' + mi);
					}
				});
			});
		});
		p.then(function(){ done(); }, done);
	});

	it('5. Legacy .rad parser decodes 4000 records in O(N) (<500ms)', function(done){ // handles lib/radmigtmp.js#55
		if(Gun.window){ return done(); }
		require('../../lib/radmigtmp');
		var k = hid('onrad'), lines = [];
		for(var i = 0; i < 4000; i++){
			var rk = 'radk_' + ('0000' + i).slice(-4);
			lines.push(Radisk.encode(0) + '#' + Radisk.encode(rk) + ':' + Radisk.encode('V' + i));
		}
		var raw = Object.create(null);
		raw['%1C'] = JSON.stringify({ '!': { '': 1 } });
		raw['!'] = lines.join('\n') + '\n';
		var rad = Radisk({ file: k, corruptedFile: false, migrate: false, store: {
			get: function(f, cb){ cb(undefined, raw[f]); },
			put: function(f, d, cb){ raw[f] = d; cb && cb(undefined, 1); },
			list: function(cb){ cb(); }
		} });
		var t0 = +new Date;
		rad('radk_0000', function(e0, v0){
			rad('radk_2000', function(e1, v1){
				rad('radk_3999', function(e2, v2){
					var ms = +new Date - t0; clearRad(k);
					assert.ok(!e0 && !e1 && !e2);
					assert.strictEqual(v0, 'V0'); assert.strictEqual(v1, 'V2000'); assert.strictEqual(v2, 'V3999');
					assert.ok(ms < 500, 'took ' + ms + 'ms');
					done();
				});
			});
		});
	});

	it('6. mix.gate & mix.safe serialize out-of-order put/del races, empty strings, and invalid paths across rs3/rfs/ropfs', function(done){ // handles lib/rfsmix.js#7
		if(Gun.window){ return done(); }
		var RS3 = require('../../lib/rs3'), RFS = require('../../lib/rfs'), ROPFS = require('../../lib/ropfs'), RMEM = require('../../lib/rmem');
		var objs = Object.create(null);
		var mockS3 = {
			putObject: function(pr, cb){
				var d = ('V1' === pr.Body && ('race' === pr.Key || 'delrace' === pr.Key)) ? 45 : ('empty' === pr.Key ? 25 : 2);
				setTimeout(function(){ objs[pr.Key] = pr.Body; cb && cb(null, {}); }, d);
			},
			getObject: function(pr, cb){
				setTimeout(function(){
					if(!Object.prototype.hasOwnProperty.call(objs, pr.Key)){ return cb && cb({ code: 'NoSuchKey' }); }
					cb && cb(null, { Body: objs[pr.Key] });
				}, 1);
			},
			deleteObject: function(pr, cb){ setTimeout(function(){ delete objs[pr.Key]; cb && cb(null, {}); }, 2); },
			listObjectsV2: function(pr, cb){ cb && cb(null, { IsTruncated: false, Contents: [] }); }
		};
		var sk = hid('s3g'), s3st = RS3({ file: sk, rfs: false, s3: { bucket: 'b', s3: mockS3 } });
		var dirRfs = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-race-'));
		var rfsSt = RFS({ file: dirRfs, fsync: false });
		var filesO = Object.create(null);
		var opfsRoot = {
			getDirectoryHandle: function(n, o){ return Promise.resolve(opfsRoot); },
			getFileHandle: function(n, o){
				if(!Object.prototype.hasOwnProperty.call(filesO, n)){
					if(!(o && o.create)){ return Promise.reject({ name: 'NotFoundError' }); }
					filesO[n] = '';
				}
				return Promise.resolve({
					createWritable: function(){
						var d = 'lrace' === n ? 35 : 1, buf = '';
						return Promise.resolve({ write: function(t){ buf = t; return Promise.resolve(); }, close: function(){ return new Promise(function(res){ setTimeout(function(){ filesO[n] = buf; res(); }, d); }); } });
					},
					getFile: function(){ return Promise.resolve({ text: function(){ return Promise.resolve(filesO[n]); } }); }
				});
			},
			removeEntry: function(n){ return new Promise(function(res){ setTimeout(function(){ delete filesO[n]; res(); }, 1); }); }
		};
		var ok = hid('opfsr'), opfsSt = ROPFS({ file: ok, opfs: opfsRoot });
		var vm = require('vm'), soloFiles = Object.create(null);
		var soloCtx = { setTimeout: setTimeout, clearTimeout: clearTimeout, Promise: Promise, console: console, Uint8Array: Uint8Array, TextEncoder: TextEncoder, navigator: {}, location: { protocol: 'https:' } };
		soloCtx.window = soloCtx.self = soloCtx;
		vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../lib/ropfs.js'), 'utf8'), soloCtx, { filename: 'ropfs.js' });
		var soloRoot = {
			getDirectoryHandle: function(){ return Promise.resolve(soloRoot); },
			getFileHandle: function(n, o){
				if(!Object.prototype.hasOwnProperty.call(soloFiles, n)){
					if(!(o && o.create)){ return Promise.reject({ name: 'NotFoundError' }); }
					soloFiles[n] = '';
				}
				return Promise.resolve({
					createWritable: function(){
						var d = 'race' === n ? 35 : 1, buf = '';
						return Promise.resolve({ write: function(t){ buf = t; return Promise.resolve(); }, close: function(){ return new Promise(function(res){ setTimeout(function(){ soloFiles[n] = buf; res(); }, d); }); } });
					},
					getFile: function(){ return Promise.resolve({ text: function(){ return Promise.resolve(soloFiles[n]); } }); }
				});
			},
			removeEntry: function(n){ return new Promise(function(res){ setTimeout(function(){ delete soloFiles[n]; res(); }, 1); }); }
		};
		var soloOpfsSt = soloCtx.Ropfs({ file: hid('opfssolo'), opfs: soloRoot });
		var Rindexed = require('../../lib/rindexed');
		var idbMap = Object.create(null), idbCur = null, ik = hid('idbfifo');
		var slowIdb = {
			open: function(){
				var req = {};
				setTimeout(function(){
					var d = {
						createObjectStore: function(){},
						close: function(){},
						transaction: function(){
							return { objectStore: function(){ return {
								put: function(v, k){ var r = {}; idbMap[k] = v; setTimeout(function(){ r.onsuccess && r.onsuccess(); }, 1); return r; },
								get: function(k){ var r = {}; r.result = idbMap[k]; setTimeout(function(){ r.onsuccess && r.onsuccess(); }, 1); return r; },
								delete: function(k){ var r = {}; delete idbMap[k]; setTimeout(function(){ r.onsuccess && r.onsuccess(); }, 1); return r; }
							}; } };
						}
					};
					idbCur = d;
					req.onupgradeneeded && req.onupgradeneeded({ target: { result: d } });
					req.result = d;
					req.onsuccess && req.onsuccess();
				}, 15);
				return req;
			}
		};
		var idbSt = Rindexed({ file: ik, indexedDB: slowIdb });
		var idbRace = new Promise(function(res, rej){
			idbSt.put('race', 'V1', function(){});
			setTimeout(function(){
				idbSt.put('race', 'V2', function(){});
				idbSt.put('dr', 'V1', function(){});
				idbSt.del('dr', function(){});
				idbSt.get('race', function(e1, v1){
					if(e1 || v1 !== 'V2'){ return rej(new Error('rindexed open FIFO lost: ' + v1)); }
					idbSt.get('dr', function(e2, v2){
						if(e2 || v2 !== undefined){ return rej(new Error('rindexed del FIFO lost: ' + v2)); }
						// Simulate db close/reset window and verify FIFO ordering across reopen
						idbCur && idbCur.onclose && idbCur.onclose();
						idbSt.put('race', 'V3', function(){});
						setTimeout(function(){
							idbSt.put('race', 'V4', function(){});
							idbSt.get('race', function(e3, v3){
								if(e3 || v3 !== 'V4'){ return rej(new Error('rindexed reopen FIFO lost: ' + v3)); }
								res();
							});
						}, 2);
					});
				});
			}, 2);
		});
		var mixRace = new Promise(function(res, rej){
			var mix = require('../../lib/rfsmix');
			var fMap = Object.create(null), sMap = { bf: 'OLD' };
			var fastM = {
				get: function(k, cb){ cb(null, fMap[k]); },
				put: function(k, v, cb){ fMap[k] = v; cb && cb(null, 1); },
				del: function(k, cb){ delete fMap[k]; cb && cb(null, 1); }
			};
			var slowM = {
				get: function(k, cb){ var snap = sMap[k]; setTimeout(function(){ cb(null, snap); }, 15); },
				put: function(k, v, cb){ sMap[k] = v; cb && cb(null, 1); },
				del: function(k, cb){ delete sMap[k]; cb && cb(null, 1); }
			};
			var mx = mix(fastM, slowM);
			mx.get('bf', function(){
				mx.get('bf', function(e, v){
					if(e || v !== 'NEW'){ return rej(new Error('rfsmix stale backfill overwrote NEW with: ' + v)); }
					res();
				});
			});
			setTimeout(function(){ mx.put('bf', 'NEW', function(){}); }, 3);
		});
		var mem = RMEM();

		function raceStore(st){
			return new Promise(function(res, rej){
				st.put('../evil', 'NO', function(eb){
					if(!eb){ return rej(new Error('Expected bad name error')); }
					st.put('empty', '', function(){});
					st.get('empty', function(ee, ev){
						if(ee || ev !== ''){ return rej(new Error('Expected empty string hit')); }
						var c = 0, fin = function(){ if(++c === 2){ st.get('race', function(eg, vg){ if(eg || ('' + vg) !== 'V2'){ return rej(new Error('race lost: ' + vg)); } st.put('dr', 'V1', function(){}); st.del('dr', function(){ st.get('dr', function(ed, vd){ if(ed || vd !== undefined){ return rej(new Error('delrace resurrected')); } res(); }); }); }); } };
						st.put('race', 'V1', fin);
						st.put('race', 'V2', fin);
					});
				});
			});
		}

		mem.put('z', '', function(){
			mem.get('z', function(em, vm){
				if(em || vm !== ''){ return done(new Error('rmem empty string broken')); }
				Promise.all([raceStore(s3st), raceStore(rfsSt), raceStore(opfsSt), raceStore(soloOpfsSt), idbRace, mixRace]).then(function(){
					if(RS3.stores){ delete RS3.stores[sk]; }
					if(RFS.stores){ delete RFS.stores[dirRfs]; }
					if(ROPFS.stores){ delete ROPFS.stores[ok]; }
					if(Rindexed.stores){ delete Rindexed.stores[ik]; }
					try{ fs.rmSync(dirRfs, { recursive: true, force: true }); }catch(e){}
					done();
				}, function(err){
					if(RS3.stores){ delete RS3.stores[sk]; }
					if(RFS.stores){ delete RFS.stores[dirRfs]; }
					if(ROPFS.stores){ delete ROPFS.stores[ok]; }
					if(Rindexed.stores){ delete Rindexed.stores[ik]; }
					try{ fs.rmSync(dirRfs, { recursive: true, force: true }); }catch(e){}
					done(err);
				});
			});
		});
	});

	it('7. Node rfs rejects symlinks in list, quarantine, and .tmp scan', function(done){ // handles lib/rfs.js#204
		if(Gun.window){ return done(); }
		require('../../lib/radmigtmp');
		var RFS = require('../../lib/rfs');
		var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-sym-'));
		var ext = path.join(os.tmpdir(), 'rad-secret-' + hid('s') + '.txt');
		var cFile = path.join(path.dirname(dir), 'old_' + path.basename(dir) + '_corrupted');
		function clean(){
			clearRad(dir); if(RFS.stores){ delete RFS.stores[dir]; }
			try{ fs.unlinkSync(ext); }catch(e){}
			try{ fs.rmSync(cFile + '.files', { recursive: true, force: true }); }catch(e){}
			try{ fs.unlinkSync(cFile); }catch(e){}
			try{ fs.rmSync(dir, { recursive: true, force: true }); }catch(e){}
		}
		fs.writeFileSync(ext, 'SECRET', 'utf8');
		fs.writeFileSync(path.join(dir, '!'), JSON.stringify({ a: { '': 'OK' } }), 'utf8');
		fs.writeFileSync(path.join(dir, '%1C'), JSON.stringify({ '!': { '': 1 } }), 'utf8');
		try{
			fs.symlinkSync(ext, path.join(dir, 'symc'));
			fs.symlinkSync(ext, path.join(dir, 'symq'));
			fs.symlinkSync(ext, path.join(dir, 'sym.abc1.tmp'));
		}catch(e){ clean(); return done(); }
		var st = RFS({ file: dir, fsync: false }), listed = [];
		st.list(function(fn){
			if(!fn){
				assert.strictEqual(listed.indexOf('symc'), -1);
				assert.strictEqual(listed.indexOf('symq'), -1);
				if(RFS.stores){ delete RFS.stores[dir]; }
				var rad = Radisk({ file: dir, store: RFS({ file: dir, fsync: false }), corruptedFile: cFile });
				rad('a', function(err, v){
					assert.strictEqual(err, undefined); assert.strictEqual(v, 'OK');
					rad.corrupt('symq', 'sym');
					setTimeout(function(){
						try{
							var rep = JSON.parse(fs.readFileSync(cFile, 'utf8'));
							assert.ok(rep.corrupted && rep.corrupted.symq && rep.corrupted.symq.quarantined === undefined);
							assert.strictEqual(fs.readFileSync(path.join(dir, '%1C'), 'utf8').indexOf('symc'), -1);
							assert.strictEqual(fs.existsSync(path.join(dir, 'sym.abc1.tmp')), true);
							assert.strictEqual(fs.readFileSync(ext, 'utf8'), 'SECRET');
							clean(); done();
						}catch(ex){ clean(); done(ex); }
					}, 40);
				});
				return;
			}
			listed.push(fn);
		});
	});

	it('8. useSame dot-delimited .tmp files heal directory and data and unlink cleanly on boot', function(done){ // handles lib/radmigtmp.js#628
		if(Gun.window){ return done(); }
		require('../../lib/radmigtmp');
		var RFS = require('../../lib/rfs');
		var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-usetmp-'));
		function clean(){
			clearRad(dir); if(RFS.stores){ delete RFS.stores[dir]; }
			try{ fs.rmSync(dir, { recursive: true, force: true }); }catch(e){}
		}
		var rT = Radix(); rT('a\x1bv', { ':': 'A_OK', '>': 100 });
		var mT = Radix(); mT('m_node\x1bv', { ':': 'M_OK', '>': 100 });
		var tT = Radix(); tT('m_tmp\x1bv', { ':': 'TMP_OK', '>': 100 });
		var dT = Radix(); dT('!', 1); dT('m', 1);
		var dp = path.join(dir, '%1C.abc1.tmp'), mp = path.join(dir, 'm.xyz9.tmp');
		fs.writeFileSync(path.join(dir, '%1C'), JSON.stringify({ '!': { '': 1 } }), 'utf8');
		fs.writeFileSync(path.join(dir, '!'), JSON.stringify(rT.$), 'utf8');
		fs.writeFileSync(path.join(dir, 'm'), JSON.stringify(mT.$), 'utf8');
		fs.writeFileSync(dp, JSON.stringify(dT.$), 'utf8');
		fs.writeFileSync(mp, JSON.stringify(tT.$), 'utf8');
		try{ fs.utimesSync(dp, new Date(Date.now() - 2000), new Date(Date.now() - 2000)); fs.utimesSync(mp, new Date(Date.now() - 5000), new Date(Date.now() - 5000)); }catch(e){}
		var prev = Gun.TESTING; Gun.TESTING = false;
		var gun = Gun({ file: dir, store: RFS({ file: dir, fsync: false }), chunk: 1200, corruptedFile: false, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });
		Gun.TESTING = prev;
		gun.get('m_node').once(function(d1){
			assert.strictEqual(d1 && d1.v, 'M_OK');
			gun.get('m_tmp').once(function(d2){
				try{
					assert.strictEqual(d2 && d2.v, 'TMP_OK');
					assert.strictEqual(fs.existsSync(dp), false);
					assert.strictEqual(fs.existsSync(mp), false);
					clean(); done();
				}catch(ex){ clean(); done(ex); }
			});
		});
	});

	it('9. Audit hardening (#1 undefined/ctrl-X keys, #2 slow/failed list, #3 root quarantine, #8 surrogates, #9 mix write-through, #10 move lock, #12 map throw, #14 qmax, #16 yson, #19 colon)', function(done){ // handles lib/radix.js#70 lib/radisk.js#25 lib/rfsmix.js#5 lib/rfs.js#197 lib/ropfs.js#266 lib/yson.js#37
		if(Gun.window){ return done(); }
		var mix = require('../../lib/rfsmix'), RFS = require('../../lib/rfs'), ROPFS = require('../../lib/ropfs'), Y = require('../../lib/yson');

		// #19: colon rejected in filename safety check (incl. standalone ropfs)
		assert.strictEqual(mix.safe('foo:bar'), false);
		assert.strictEqual(mix.safe('valid_ok'), true);

		// #12: iterative Radix.map handles 6000 depth and propagates thrown errors
		var tr = Radix(), dp = new Array(6001).join('a'), hit = false, caught = false;
		tr(dp, 'V6K');
		Radix.map(tr, function(v){ if('V6K' === v){ hit = true; } });
		assert.strictEqual(hit, true);
		try{ Radix.map(tr, function(){ throw new Error('mapfail'); }); }catch(e){ caught = ('mapfail' === e.message); }
		assert.strictEqual(caught, true);

		// #1 + #8: sibling undefined / \x18 / __proto__ keys survive persistence, and lone surrogates stay bijective
		var k1 = hid('a1'), raw1 = Object.create(null);
		function mkMem(d, listMs, failList){
			return {
				get: function(f, cb){ setTimeout(function(){ cb(undefined, d[f]); }, 1); },
				put: function(f, v, cb){ d[f] = v; setTimeout(function(){ cb && cb(undefined, 1); }, 1); },
				del: function(f, cb){ delete d[f]; setTimeout(function(){ cb && cb(undefined, 1); }, 1); },
				list: function(cb){
					var ks = Object.keys(d);
					setTimeout(function(){
						if(failList){ return cb(undefined, new Error('listboom')); }
						for(var i = 0; i < ks.length; i++){ cb(ks[i]); }
						cb();
					}, listMs || 0);
				}
			};
		}
		var r1 = Radisk({ file: k1, store: mkMem(raw1), until: 1, corruptedFile: false });
		assert.notStrictEqual(r1.enc('a\uD800'), r1.enc('a\uFFFD'));
		assert.notStrictEqual(Radisk.hash('x\uDC00'), Radisk.hash('x\uFFFD'));

		var step1 = new Promise(function(resolve, reject){
			r1('soul/undefinedVictim', 'secret', function(e0){
				if(e0){ return reject(e0); }
				setTimeout(function(){
					var left = 5, fin = function(e){
						if(e){ return reject(e); }
						if(--left){ return }
						clearRad(k1);
						var r1b = Radisk({ file: k1, store: mkMem(raw1), until: 1, corruptedFile: false });
						r1b('soul/undefinedVictim', function(e1, v1){
							r1b('y\u0018', function(e2, v2){
								r1b('a\uD800', function(e3, v3){
									r1b('a\uFFFD', function(e4, v4){
										clearRad(k1);
										try{
											assert.strictEqual(e1 || e2 || e3 || e4, undefined);
											assert.strictEqual(v1, 'secret');
											assert.strictEqual(v2, 'ctrl');
											assert.strictEqual(v3, 'surr');
											assert.strictEqual(v4, 'rep');
											resolve();
										}catch(ex){ reject(ex); }
									});
								});
							});
						});
					};
					r1('soul/a', 'x', fin);
					r1('soul/undefinedEvil', 'y', fin);
					r1('y\u0018', 'ctrl', fin);
					r1('a\uD800', 'surr', fin);
					r1('a\uFFFD', 'rep', fin);
				}, 15);
			});
		});

		// #2: 700ms slow list rebuilds all chunks without orphaning; failed list refuses to overwrite %1C
		var step2 = step1.then(function(){
			var k2 = hid('a2'), raw2 = Object.create(null);
			var r2 = Radisk({ file: k2, store: mkMem(raw2), until: 1, chunk: 200, corruptedFile: false });
			return new Promise(function(resolve, reject){
				var left = 24;
				for(var i = 0; i < 24; i++){
					r2('k' + (1000 + i), 'val-' + i + '-xxxxxxxxx', function(e){
						if(e){ return reject(e); }
						if(--left){ return }
						setTimeout(function(){
							var before = Object.keys(raw2).length;
							assert.ok(before >= 4);
							delete raw2['%1C'];
							clearRad(k2);
							var r2b = Radisk({ file: k2, store: mkMem(raw2, 700), until: 1, chunk: 200, corruptedFile: false });
							r2b('k1023', function(e1, v1){
								try{
									assert.strictEqual(e1, undefined);
									assert.strictEqual(v1, 'val-23-xxxxxxxxx');
									var dirCount = 0;
									Radix.map(JSON.parse(raw2['%1C'] || '{}'), function(v){ if(v){ dirCount++; } });
									assert.strictEqual(dirCount, before - 1);
								}catch(ex){ clearRad(k2); return reject(ex); }
								delete raw2['%1C'];
								clearRad(k2);
								var r2f = Radisk({ file: k2, store: mkMem(raw2, 5, true), until: 1, chunk: 200, corruptedFile: false });
								r2f('new_fail', 'N', function(ef){
									clearRad(k2);
									try{
										assert.ok(ef);
										assert.strictEqual(raw2['%1C'], undefined);
										resolve();
									}catch(ex){ reject(ex); }
								});
							});
						}, 20);
					});
				}
			});
		});

		// #3 + #14: truncated root '!' is quarantined to '.corrupt.!' before reset, fails closed when corruptQuarantine:false, and quarantineMax caps files
		var step3 = step2.then(function(){
			var k3 = hid('a3'), raw3 = Object.create(null);
			raw3['!'] = '{"alice":{"":""';
			var r3 = Radisk({ file: k3, store: mkMem(raw3), until: 1 });
			return new Promise(function(resolve, reject){
				r3('carol', 'new', function(e1){
					clearRad(k3);
					try{
						assert.strictEqual(e1, undefined);
						assert.strictEqual(raw3['.corrupt.!'], '{"alice":{"":""');
						assert.ok(raw3['!'].indexOf('carol') >= 0);
					}catch(ex){ return reject(ex); }
					var k3b = hid('a3b'), raw3b = Object.create(null);
					raw3b['!'] = '{"keep":{"":""';
					var r3b = Radisk({ file: k3b, store: mkMem(raw3b), until: 1, corruptQuarantine: false });
					r3b('carol', 'new', function(e2){
						clearRad(k3b);
						try{
							assert.ok(e2);
							assert.strictEqual(raw3b['!'], '{"keep":{"":""');
							resolve();
						}catch(ex){ reject(ex); }
					});
				});
			});
		}).then(function(){
			var qDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-qcap-'));
			var qRep = path.join(os.tmpdir(), 'rad-qcap-rep-' + hid('q'));
			var filesDir = qRep + '.files';
			fs.writeFileSync(path.join(qDir, 'bada'), new Array(300).join('A'));
			fs.writeFileSync(path.join(qDir, 'badb'), new Array(300).join('B'));
			var rQ = Radisk({ file: qDir, corruptedFile: qRep, quarantineMax: 350, store: {
				get: function(f, cb){ cb(); }, put: function(f, d, cb){ cb(undefined, 1); }, list: function(cb){ cb(); }
			} });
			rQ.corrupt('bada', 't1');
			rQ.corrupt('badb', 't2');
			return new Promise(function(resolve, reject){
				setTimeout(function(){
					try{
						var qFiles = fs.readdirSync(filesDir);
						assert.strictEqual(qFiles.length, 1);
						resolve();
					}catch(ex){ reject(ex); }
					finally{
						clearRad(qDir);
						try{ fs.rmSync(qDir, { recursive: true, force: true }); }catch(e){}
						try{ fs.rmSync(filesDir, { recursive: true, force: true }); }catch(e){}
						try{ fs.unlinkSync(qRep); }catch(e){}
					}
				}, 20);
			});
		});

		// #9 + #10: rfsmix skips fast put when slow put fails; rfs and ropfs move waits for pending write
		var step4 = step3.then(function(){
			var fM = Object.create(null), sM = Object.create(null), failSlow = true;
			var mx = mix(
				{ get: function(f, cb){ cb(undefined, fM[f]); }, put: function(f, v, cb){ fM[f] = v; cb(undefined, 1); } },
				{ get: function(f, cb){ cb(undefined, sM[f]); }, put: function(f, v, cb){ if(failSlow){ return cb('S3_DOWN'); } sM[f] = v; cb(undefined, 1); } }
			);
			return new Promise(function(resolve, reject){
				mx.put('k', 'BAD', function(e){
					try{ assert.strictEqual(e, 'S3_DOWN'); assert.strictEqual(fM.k, undefined); }catch(ex){ return reject(ex); }
					resolve();
				});
			});
		}).then(function(){
			var mvDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-mvlk-'));
			var realFs = require('fs'), slowFs = Object.create(realFs);
			slowFs.writeFile = function(p, b, cb){ setTimeout(function(){ realFs.writeFile(p, b, cb); }, 35); };
			var rfsMv = RFS({ file: mvDir, fs: slowFs, fsync: false });
			var opfsFiles = Object.create(null);
			var opfsDir = {
				getDirectoryHandle: function(){ return Promise.resolve(opfsDir); },
				getFileHandle: function(n, o){
					if(!Object.prototype.hasOwnProperty.call(opfsFiles, n)){
						if(!(o && o.create)){ return Promise.reject({ name: 'NotFoundError' }); }
						opfsFiles[n] = '';
					}
					return Promise.resolve({
						createWritable: function(){
							var d = ('src' === n ? 35 : 0), buf = '';
							return Promise.resolve({
								write: function(t){ buf = t; return Promise.resolve(); },
								close: function(){ return new Promise(function(res){ setTimeout(function(){ opfsFiles[n] = buf; res(); }, d); }); }
							});
						},
						getFile: function(){ return Promise.resolve({ text: function(){ return Promise.resolve(opfsFiles[n]); } }); }
					});
				},
				removeEntry: function(n){ delete opfsFiles[n]; return Promise.resolve(); }
			};
			var opKey = hid('opmv'), opMv = ROPFS({ file: opKey, opfs: opfsDir });
			return Promise.all([
				new Promise(function(resolve, reject){
					rfsMv.put('src', 'V1', function(){});
					setTimeout(function(){
						rfsMv.move('src', 'dst', function(em){
							if(em){ return reject(em); }
							setTimeout(function(){
								try{
									assert.strictEqual(fs.existsSync(path.join(mvDir, 'src')), false);
									assert.strictEqual(fs.readFileSync(path.join(mvDir, 'dst'), 'utf8'), 'V1');
									resolve();
								}catch(ex){ reject(ex); }
							}, 40);
						});
					}, 2);
				}),
				new Promise(function(resolve, reject){
					opMv.put('src', 'V1', function(){});
					setTimeout(function(){
						opMv.move('src', 'dst', function(em){
							if(em){ return reject(em); }
							setTimeout(function(){
								try{
									assert.strictEqual(Object.prototype.hasOwnProperty.call(opfsFiles, 'src'), false);
									assert.strictEqual(opfsFiles.dst, 'V1');
									resolve();
								}catch(ex){ reject(ex); }
							}, 40);
						});
					}, 2);
				})
			]).then(function(){
				if(RFS.stores){ delete RFS.stores[mvDir]; }
				if(ROPFS.stores){ delete ROPFS.stores[opKey]; }
				try{ fs.rmSync(mvDir, { recursive: true, force: true }); }catch(e){}
			}, function(err){
				if(RFS.stores){ delete RFS.stores[mvDir]; }
				if(ROPFS.stores){ delete ROPFS.stores[opKey]; }
				try{ fs.rmSync(mvDir, { recursive: true, force: true }); }catch(e){}
				throw err;
			});
		});

		// #12 + pre-WeakMap/pre-Symbol Radix fallback (#1): works when both WeakMap and Symbol are absent
		var vm = require('vm');
		var es5Ctx = { module: { exports: {} }, Object: Object, Array: Array, String: String, Error: Error, console: console };
		vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../lib/radix.js'), 'utf8'), es5Ctx);
		var Rx5 = es5Ctx.module.exports, t5 = Rx5(), seen5 = [];
		t5('y\u0018', 'V18'); t5('yz', 'VZ');
		Rx5.map(t5, function(v, k){ seen5.push(k + '=' + v); });
		assert.deepStrictEqual(seen5, ['y\u0018=V18', 'yz=VZ']);

		// #17: RS3 isolates multiple databases sharing one S3 bucket under <opt.file>/ prefix
		var RS3 = require('../../lib/rs3'), s3Shared = Object.create(null);
		var s3Cli = {
			putObject: function(p, cb){ s3Shared[p.Key] = p.Body; cb && cb(undefined, {}); },
			getObject: function(p, cb){ cb && (Object.prototype.hasOwnProperty.call(s3Shared, p.Key) ? cb(undefined, { Body: s3Shared[p.Key] }) : cb({ code: 'NoSuchKey' })); },
			deleteObject: function(p, cb){ delete s3Shared[p.Key]; cb && cb(undefined, {}); },
			listObjectsV2: function(p, cb){
				var px = (p && p.Prefix) || '', ks = Object.keys(s3Shared).filter(function(k){ return !px || 0 === k.indexOf(px); });
				cb && cb(undefined, { IsTruncated: false, Contents: ks.map(function(k){ return { Key: k }; }) });
			}
		};
		var s3A = RS3({ file: 'radata', rfs: false, s3: { bucket: 'shared', s3: s3Cli } });
		var s3B = RS3({ file: 'radata-8766', rfs: false, s3: { bucket: 'shared', s3: s3Cli } });
		var envMod = require('../../lib/env'), Mod = require('module'), origLoad = Mod._load;
		var prevB = envMod.AWS_S3_BUCKET, prevK = envMod.AWS_ACCESS_KEY_ID, prevS = envMod.AWS_SECRET_ACCESS_KEY;
		var s3AutoKey = hid('s3env');
		envMod.AWS_S3_BUCKET = 'auto-bucket'; envMod.AWS_ACCESS_KEY_ID = 'ak'; envMod.AWS_SECRET_ACCESS_KEY = 'sk';
		Mod._load = function(req){
			if('aws-sdk' === req){
				return {
					Config: function(o){ return o; },
					S3: function(){ return s3Cli; }
				};
			}
			return origLoad.apply(this, arguments);
		};
		try{
			var prevT = Gun.TESTING; Gun.TESTING = false;
			var gAuto = Gun({ file: s3AutoKey, rfs: false, localStorage: false, multicast: false, axe: false, peers: [] });
			Gun.TESTING = prevT;
			assert.ok(gAuto._.opt.store && 'function' === typeof gAuto._.opt.store.put);
			gAuto._.opt.store.put('!', 'AUTO_ENV_OK', function(){});
			assert.strictEqual(s3Shared[s3AutoKey + '/!'], 'AUTO_ENV_OK');
			if(RS3.stores){ delete RS3.stores[s3AutoKey]; }
			clearRad(s3AutoKey);
		} finally {
			Mod._load = origLoad;
			if(undefined === prevB){ delete envMod.AWS_S3_BUCKET; } else { envMod.AWS_S3_BUCKET = prevB; }
			if(undefined === prevK){ delete envMod.AWS_ACCESS_KEY_ID; } else { envMod.AWS_ACCESS_KEY_ID = prevK; }
			if(undefined === prevS){ delete envMod.AWS_SECRET_ACCESS_KEY; } else { envMod.AWS_SECRET_ACCESS_KEY = prevS; }
		}

		// #16: YSON rejects raw control characters and trailing/empty commas while preserving valid escaped newlines
		step4.then(function(){
			return new Promise(function(resolve, reject){
				s3A.put('!', 'DB_A', function(){
					s3B.put('!', 'DB_B', function(){
						try{
							assert.strictEqual(s3Shared['radata/!'], 'DB_A');
							assert.strictEqual(s3Shared['radata-8766/!'], 'DB_B');
						}catch(ex){ return reject(ex); }
						var lA = [];
						s3A.list(function(k){
							if(!k){
								try{ assert.deepStrictEqual(lA, ['!']); }catch(ex){ return reject(ex); }
								if(RS3.stores){ delete RS3.stores['radata']; delete RS3.stores['radata-8766']; }
								return resolve();
							}
							lA.push(k);
						});
					});
				});
			});
		}).then(function(){
			var cases = ['{"a":"x\ny"}', '{"a":"x\ty"}', '{"a":[1,]}', '{"a":1,}', '[,]', '{,}', '[1,,2]', '{"a":}', '{"a":"x\\ny"}', '{"a":{},"b":[1,2]}'];
			return Promise.all(cases.map(function(txt){
				return new Promise(function(resolve){
					var j; try{ j = JSON.stringify(JSON.parse(txt)); }catch(e){ j = 'ERR'; }
					Y.parseAsync(txt, function(err, data){
						resolve({ txt: txt, j: j, y: err ? 'ERR' : JSON.stringify(data) });
					});
				});
			})).then(function(rows){
				// PR #1447: fast YSON matches JSON.parse on valid JSON and settles cleanly without crashing on malformed inputs
				for(var i = 0; i < rows.length; i++){ if(rows[i].j !== 'ERR'){ assert.strictEqual(rows[i].y, rows[i].j, rows[i].txt); } }
			});
		}).then(function(){ done(); }, done);
	});
});

}());
