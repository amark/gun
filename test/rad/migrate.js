var root;
var Gun;
(function(){
  var env;
  if(typeof global !== 'undefined'){ env = global }
  if(typeof window !== 'undefined'){ env = window }
  root = env.window? env.window : global;
  if(root.Gun){
    root.Gun = root.Gun;
    root.Gun.TESTING = true;
  } else {
    root.Gun = require('../../gun');
    root.Gun.TESTING = true;
    require('../../lib/store');
    require('../../lib/rfs');
    require('../../lib/radmigtmp');
  }

  try{ var expect = global.expect = require('../expect') }catch(e){}
}(this));

;(function(){
Gun = root.Gun;

var Radix = (Gun.window && Gun.window.Radix) || require('../../lib/radix');
var Radisk = (Gun.window && Gun.window.Radisk) || require('../../lib/radisk');
var lag; try{ lag = require('../lag'); }catch(e){}
lag = lag || (root && root.lag) || { ms: function(n){ return n }, wait: function(n){ return new Promise(function(ok){ setTimeout(ok, n) }) } };

describe('Upgrade & corruption recovery (0.2020.1241)', function(){
  this.timeout(1000 * 15);
  var upgSeq = 0;

  it('rebuilds corrupted %1C directory (truncated JSON & non-object root) without crashing', function(done){
    function runCase(badDirRaw, next){
      var raw = {};
      var dirKey = encodeURIComponent(String.fromCharCode(28));
      raw[dirKey] = badDirRaw;
      raw['!'] = JSON.stringify({ a_1: { '': 'alpha' } });
      raw['p500'] = JSON.stringify({ p501: { '': 'bravo' } });
      var dir = 'rad_mig_bad_dir_' + (++upgSeq);
      var store = {
        get: function(f, cb){ setTimeout(function(){ cb(null, raw[f]); }, 2); },
        put: function(f, d, cb){ setTimeout(function(){ raw[f] = d; cb(null, 1); }, 2); },
        list: function(cb){ Object.keys(raw).forEach(function(k){ cb(k); }); cb(); }
      };
      var rad = Radisk({ file: dir, chunk: 500, until: 1, store: store, corruptedFile: false });
      rad('a_1', function(e1, v1){
        rad('p501', function(e2, v2){
          expect(e1).to.not.be.ok();
          expect(e2).to.not.be.ok();
          expect(v1).to.be('alpha');
          expect(v2).to.be('bravo');
          expect(rad.corrupted).to.be.ok();
          expect(rad.corrupted.totalCorrupted).to.be.above(0);
          expect(rad.corrupted.repaired[String.fromCharCode(28)]).to.be.ok();
          expect(JSON.parse(raw[dirKey]).p500).to.be.ok();
          next();
        });
      });
    }

    runCase('{broken', function(){
      runCase('null', done);
    });
  });

  it('quarantines corrupt chunks and persists old_<name>_corrupted across restarts', function(done){
    if(Gun.window){
      var raw = {};
      var dir = 'rad_mig_browser_persist_' + (++upgSeq);
      var lsKey = 'old_' + dir + '_corrupted';
      try{ Gun.window.localStorage && Gun.window.localStorage.removeItem(lsKey); }catch(e){}
      var dirKey = encodeURIComponent(String.fromCharCode(28));
      raw[dirKey] = JSON.stringify({ '!': { '': 1 }, p500: { '': 1 }, p800: { '': 1 } });
      raw['!'] = JSON.stringify({ a_1: { '': 'ok_a' } });
      raw['p500'] = '{bad_json';
      raw['p800'] = JSON.stringify({ p801: { '': 'ok_p801' } });
      var store = {
        get: function(f, cb){ setTimeout(function(){ cb(null, raw[f]); }, 2); },
        put: function(f, d, cb){ setTimeout(function(){ raw[f] = d; cb(null, 1); }, 2); },
        list: function(cb){ Object.keys(raw).forEach(function(k){ cb(k); }); cb(); }
      };
      var rad1 = Radisk({ file: dir, chunk: 500, until: 1, store: store });
      rad1('a_1', function(e1, v1){
        expect(v1).to.be('ok_a');
        rad1('p501', function(e2, v2){
          expect(e2).to.not.be.ok();
          expect(v2).to.be(undefined);
          rad1('p801', function(e3, v3){
            expect(v3).to.be('ok_p801');
            expect(rad1.corrupted.restarts).to.be(1);
            expect(rad1.corrupted.corrupted.p500).to.be.ok();

            delete Radisk.has[dir];
            var curDir = JSON.parse(raw[dirKey]);
            curDir.p900 = { '': 1 };
            raw[dirKey] = JSON.stringify(curDir);
            raw['p900'] = '{bad_900';

            var rad2 = Radisk({ file: dir, chunk: 500, until: 1, store: store });
            rad2('p901', function(e4, v4){
              expect(e4).to.not.be.ok();
              expect(v4).to.be(undefined);
              expect(rad2.corrupted.restarts).to.be(2);
              expect(rad2.corrupted.corrupted.p500).to.be.ok();
              expect(rad2.corrupted.corrupted.p900).to.be.ok();
              try{ Gun.window.localStorage && Gun.window.localStorage.removeItem(lsKey); }catch(e){}
              done();
            });
          });
        });
      });
      return;
    }

    var fs = require('fs');
    var path = require('path');
    var os = require('os');
    var RFS = require('../../lib/rfs');

    var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-corrupt-persist-'));
    var cPath = path.join(path.dirname(dir), 'old_' + path.basename(dir) + '_corrupted');
    var qDir = cPath + '.files';
    function cleanUp(){
      delete Radisk.has[dir];
      try{ fs.rmSync(dir, { recursive: true, force: true }); }catch(e){}
      try{ fs.rmSync(qDir, { recursive: true, force: true }); }catch(e){}
      try{ if(fs.existsSync(cPath)){ fs.unlinkSync(cPath); } }catch(e){}
    }

    try{
      var dirKey = encodeURIComponent(String.fromCharCode(28));
      var dirTree = { '!': { '': 1 }, p500: { '': 1 }, p600: { '': 1 }, p800: { '': 1 } };
      fs.writeFileSync(path.join(dir, dirKey), JSON.stringify(dirTree));
      fs.writeFileSync(path.join(dir, '!'), JSON.stringify({ a_1: { '': 'ok_a' } }));
      fs.writeFileSync(path.join(dir, 'p500'), '{bad_json');
      fs.writeFileSync(path.join(dir, 'p600'), String.fromCharCode(31) + '#broken' + String.fromCharCode(31));
      fs.writeFileSync(path.join(dir, 'p800'), JSON.stringify({ p801: { '': 'ok_p801' } }));

      var opt1 = { file: dir, chunk: 500, until: 1 };
      opt1.store = RFS(opt1);
      var rad1 = Radisk(opt1);

      rad1('a_1', function(e1, v1){
        expect(e1).to.not.be.ok();
        expect(v1).to.be('ok_a');
        rad1('p501', function(e2, v2){
          expect(e2).to.not.be.ok();
          expect(v2).to.be(undefined);
          rad1('p601', function(e3, v3){
            expect(e3).to.not.be.ok();
            expect(v3).to.be(undefined);
            rad1('p801', function(e4, v4){
              expect(e4).to.not.be.ok();
              expect(v4).to.be('ok_p801');
              rad1('p550', 'new_ok', function(e5){
                expect(e5).to.not.be.ok();
                expect(fs.existsSync(cPath)).to.be(true);
                var rep1 = JSON.parse(fs.readFileSync(cPath, 'utf8'));
                expect(rep1.restarts).to.be(1);
                expect(rep1.totalCorrupted >= 1).to.be(true);
                expect(rep1.corrupted.p500).to.be.ok();
                expect(rep1.corrupted.p500.quarantined).to.be.ok();
                expect(fs.existsSync(rep1.corrupted.p500.quarantined)).to.be(true);

                // Restart #2: inject another corrupt chunk 'p900'
                delete Radisk.has[dir];
                var curDir = JSON.parse(fs.readFileSync(path.join(dir, dirKey), 'utf8'));
                curDir.p900 = { '': 1 };
                fs.writeFileSync(path.join(dir, dirKey), JSON.stringify(curDir));
                fs.writeFileSync(path.join(dir, 'p900'), '{bad_900');

                var opt2 = { file: dir, chunk: 500, until: 1 };
                opt2.store = RFS(opt2);
                var rad2 = Radisk(opt2);
                rad2('p901', function(e6, v6){
                  expect(e6).to.not.be.ok();
                  expect(v6).to.be(undefined);
                  rad2('p550', function(e7, v7){
                    expect(e7).to.not.be.ok();
                    expect(v7).to.be('new_ok');
                    var rep2 = JSON.parse(fs.readFileSync(cPath, 'utf8'));
                    expect(rep2.restarts).to.be(2);
                    expect(rep2.corrupted.p500).to.be.ok();
                    expect(rep2.corrupted.p900).to.be.ok();
                    cleanUp();
                    done();
                  });
                });
              });
            });
          });
        });
      });
    }catch(err){
      cleanUp();
      done(err);
    }
  });

  it('self-heals legacy mislocated keys, YSON undefined branches, and preserves newer HAM timestamps', function(done){
    var raw = {};
    var dirKey = encodeURIComponent(String.fromCharCode(28));
    raw[dirKey] = JSON.stringify({ '!': { '': 1 }, p500: { '': 1 } });
    raw['!'] = JSON.stringify({
      a_1: { '': 'ok_a1' },
      'undefined': { garbage: { '': 'dropped_yson' } },
      p600: { '': { ':': 'older_val', '>': 100 } },
      p700: { '': { ':': 'rescued_val', '>': 150 } }
    });
    raw['p500'] = JSON.stringify({
      p600: { '': { ':': 'newer_val', '>': 200 } }
    });

    var dir = 'rad_mig_selfheal_' + (++upgSeq);
    var store = {
      get: function(f, cb){ setTimeout(function(){ cb(null, raw[f]); }, 2); },
      put: function(f, d, cb){ setTimeout(function(){ raw[f] = d; cb(null, 1); }, 2); },
      list: function(cb){ Object.keys(raw).forEach(function(k){ cb(k); }); cb(); }
    };
    var rad = Radisk({ file: dir, chunk: 4096, until: 1, store: store, corruptedFile: false });

    rad('a_2', 'ok_a2', function(err){
      expect(err).to.not.be.ok();
      delete Radisk.has[dir];
      var rad2 = Radisk({ file: dir, chunk: 4096, until: 1, store: store, corruptedFile: false });
      rad2('a_1', function(e1, v1){
        rad2('a_2', function(e2, v2){
          rad2('p600', function(e3, v3){
            rad2('p700', function(e4, v4){
              expect(e1).to.not.be.ok();
              expect(e2).to.not.be.ok();
              expect(e3).to.not.be.ok();
              expect(e4).to.not.be.ok();
              expect(v1).to.be('ok_a1');
              expect(v2).to.be('ok_a2');
              expect(v3).to.be.eql({ ':': 'newer_val', '>': 200 });
              expect(v4).to.be.eql({ ':': 'rescued_val', '>': 150 });
              var bangObj = JSON.parse(raw['!']);
              expect('undefined' in bangObj).to.be(false);
              expect('p600' in bangObj).to.be(false);
              expect('p700' in bangObj).to.be(false);
              expect(rad.corrupted).to.be.ok();
              expect(rad.corrupted.totalRepaired).to.be.above(0);
              done();
            });
          });
        });
      });
    });
  });

  it('skips corrupted Gun property values in lib/store.js without dropping healthy properties of the node', function(done){
    var raw = {};
    var esc = String.fromCharCode(27);
    var dirKey = encodeURIComponent(String.fromCharCode(28));
    raw[dirKey] = JSON.stringify({ '!': { '': 1 } });
    var tree = {};
    tree['badnode_people' + esc] = {
      a: { '': { ':': 'alice', '>': 100 } },
      b: { '': { ':': 'bob', '>': 100 } },
      c: { '': { ':': 'carol', '>': 100 } },
      bad_nostate: { '': { ':': 'corrupt1' } },
      bad_array: { '': { ':': [1, 2, 3], '>': 100 } }
    };
    raw['!'] = JSON.stringify(tree);

    var dir = 'rad_mig_storeprop_' + (++upgSeq);
    var store = {
      get: function(f, cb){ setTimeout(function(){ cb(null, raw[f]); }, 2); },
      put: function(f, d, cb){ setTimeout(function(){ raw[f] = d; cb(null, 1); }, 2); },
      list: function(cb){ Object.keys(raw).forEach(function(k){ cb(k); }); cb(); }
    };
    var prevTesting = Gun.TESTING;
    Gun.TESTING = false;
    var g;
    try{
      g = Gun({ file: dir, store: store, rfs: false, radisk: true, localStorage: false, axe: false, peers: [], corruptedFile: false });
    }finally{
      Gun.TESTING = prevTesting;
    }
    g.get('badnode_people').once(function(data){
      expect(data).to.be.ok();
      expect(data.a).to.be('alice');
      expect(data.b).to.be('bob');
      expect(data.c).to.be('carol');
      expect(data.bad_nostate).to.be(undefined);
      expect(data.bad_array).to.be(undefined);
      var inst = Radisk.has[dir];
      expect(inst.corrupted).to.be.ok();
      expect(inst.corrupted.totalCorrupted >= 2).to.be(true);
      done();
    });
  });

  it('rfs ignores stray .tmp files, dotfiles, and subdirectories during store.list & recovery', function(done){
    if(Gun.window){ return done(); }
    var fs = require('fs');
    var path = require('path');
    var os = require('os');
    var RFS = require('../../lib/rfs');

    var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-rfs-stray-'));
    var cPath = path.join(path.dirname(dir), 'old_' + path.basename(dir) + '_corrupted');
    function cleanUp(){
      delete Radisk.has[dir];
      try{ fs.rmSync(dir, { recursive: true, force: true }); }catch(e){}
      try{ if(fs.existsSync(cPath)){ fs.unlinkSync(cPath); } }catch(e){}
    }

    try{
      fs.writeFileSync(path.join(dir, '!'), JSON.stringify({ hello: { '': 'world' } }));
      fs.writeFileSync(path.join(dir, 'orphan.tmp'), '{not_valid');
      fs.writeFileSync(path.join(dir, '.DS_Store'), 'junk');
      fs.mkdirSync(path.join(dir, 'nested_dir'));

      var opt = { file: dir, chunk: 500, until: 1 };
      opt.store = RFS(opt);
      var rad = Radisk(opt);
      rad('hello', function(err, val){
        expect(err).to.not.be.ok();
        expect(val).to.be('world');
        var listKeys = [];
        Radix.map(rad.list, function(v, k){ if(v){ listKeys.push(k); } });
        expect(listKeys.indexOf('orphan.tmp')).to.be(-1);
        expect(listKeys.indexOf('.DS_Store')).to.be(-1);
        expect(listKeys.indexOf('nested_dir')).to.be(-1);
        cleanUp();
        done();
      });
    }catch(err){
      cleanUp();
      done(err);
    }
  });

  it('disables migration fast-path automatically on brand-new stores and after legacy files are verified/rewritten', function(done){
    // Part A: brand-new empty store disables mig.check immediately on init
    var freshRaw = {};
    var freshStore = {
      get: function(f, cb){ setTimeout(function(){ cb(null, freshRaw[f]); }, 2); },
      put: function(f, d, cb){ setTimeout(function(){ freshRaw[f] = d; cb(null, 1); }, 2); },
      list: function(cb){ Object.keys(freshRaw).forEach(function(k){ cb(k); }); cb(); }
    };
    var freshRad = Radisk({ file: 'rad_mig_fast_fresh_' + (++upgSeq), chunk: 500, until: 1, store: freshStore });
    freshRad('hello', 'world', function(err){
      expect(err).to.not.be.ok();
      expect(freshRad.mig).to.be.ok();
      expect(freshRad.mig.check).to.be(false);

      // Part B: upgraded store starts with mig.check=true and flips to false once all existing files are verified/rewritten
      var legRaw = {};
      var dirKey = encodeURIComponent(String.fromCharCode(28));
      legRaw[dirKey] = JSON.stringify({ '!': { '': 1 }, p500: { '': 1 } });
      legRaw['!'] = JSON.stringify({ a_1: { '': 'v1' } });
      legRaw['p500'] = JSON.stringify({ p501: { '': 'v2' } });
      var legStore = {
        get: function(f, cb){ setTimeout(function(){ cb(null, legRaw[f]); }, 2); },
        put: function(f, d, cb){ setTimeout(function(){ legRaw[f] = d; cb(null, 1); }, 2); },
        list: function(cb){ Object.keys(legRaw).forEach(function(k){ cb(k); }); cb(); }
      };
      var legRad = Radisk({ file: 'rad_mig_fast_leg_' + (++upgSeq), chunk: 500, until: 1, store: legStore });
      legRad('a_1', function(e1, v1){
        expect(e1).to.not.be.ok();
        expect(v1).to.be('v1');
        expect(legRad.mig.check).to.be(true);
        legRad('a_2', 'w1', function(e2){
          expect(e2).to.not.be.ok();
          expect(legRad.mig.check).to.be(true);
          legRad('p502', 'w2', function(e3){
            expect(e3).to.not.be.ok();
            expect(legRad.mig.check).to.be(false);
            done();
          });
        });
      });
    });
  });

  it('operates safely when migration hooks are disabled (opt.migrate: false)', function(done){
    var raw = {};
    var dirKey = encodeURIComponent(String.fromCharCode(28));
    raw[dirKey] = '{broken_dir';
    raw['!'] = JSON.stringify({ a_1: { '': 'alpha' } });
    raw['p500'] = '{bad_chunk';
    raw['p800'] = JSON.stringify({ p801: { '': 'charlie' } });
    var store = {
      get: function(f, cb){ setTimeout(function(){ cb(null, raw[f]); }, 2); },
      put: function(f, d, cb){ setTimeout(function(){ raw[f] = d; cb(null, 1); }, 2); },
      list: function(cb){ Object.keys(raw).forEach(function(k){ cb(k); }); cb(); }
    };
    var rad = Radisk({ file: 'rad_nomig_' + (++upgSeq), chunk: 500, until: 1, store: store, migrate: false });
    expect(rad.mig).to.not.be.ok();
    rad('a_1', function(e1, v1){
      expect(e1).to.not.be.ok();
      expect(v1).to.be('alpha');
      rad('p501', function(e2, v2){
        expect(e2).to.not.be.ok();
        expect(v2).to.be(undefined);
        rad('p801', function(e3, v3){
          expect(e3).to.not.be.ok();
          expect(v3).to.be('charlie');
          rad('p550', 'recovered', function(e4){
            expect(e4).to.not.be.ok();
            expect(rad.corrupted).to.be(undefined);
            rad('p550', function(e5, v5){
              expect(e5).to.not.be.ok();
              expect(v5).to.be('recovered');
              done();
            });
          });
        });
      });
    });
  });

  it('reconciles orphaned chunks in store.list, preserves tombstoned dir entries, and omits old_*_corrupted file when cleanly repaired', function(done){
    var esc = String.fromCharCode(27);
    var fChar = String.fromCharCode(28);
    var dirKey = encodeURIComponent(fChar);
    var raw = {};
    raw[dirKey] = JSON.stringify({ '!': { '': 1 }, p600: { '': 0 } });
    raw['!'] = JSON.stringify({ a_1: { '': 'alpha' } });
    raw['p500'] = JSON.stringify({ p501: { '': 'rescued' } });
    raw['p93%1Bname'] = JSON.stringify({ p94: { '': 'esc_rescued' } });
    raw['p600'] = '{still_corrupt_tombstoned';

    var getCalls = {};
    var dir = 'rad_mig_orphan_reconcile_' + (++upgSeq);
    var store = {
      get: function(f, cb){
        getCalls[f] = (getCalls[f] || 0) + 1;
        setTimeout(function(){ cb(null, raw[f]); }, 2);
      },
      put: function(f, d, cb){ setTimeout(function(){ raw[f] = d; cb(null, 1); }, 2); },
      list: function(cb){ Object.keys(raw).forEach(function(k){ cb(k); }); cb(); }
    };

    var rad = Radisk({ file: dir, chunk: 500, until: 1, store: store });
    rad('p501', function(e1, v1){
      expect(e1).to.not.be.ok();
      expect(v1).to.be('rescued');
      rad('p94', function(e2, v2){
        expect(e2).to.not.be.ok();
        expect(v2).to.be('esc_rescued');
        rad('p601', function(e3, v3){
          expect(e3).to.not.be.ok();
          expect(v3).to.be(undefined);
          expect(getCalls.p600).to.be(undefined);

          var savedDir = Radix();
          savedDir.$ = JSON.parse(raw[dirKey]);
          expect(savedDir('p500')).to.be(1);
          expect(savedDir.unit).to.be(1);
          expect(savedDir('p93' + esc + 'name')).to.be(1);
          expect(savedDir.unit).to.be(1);
          expect(savedDir('p600')).to.be(0);
          expect(savedDir.unit).to.be(1);
          expect(rad.corrupted).to.be.ok();
          expect(rad.corrupted.totalRepaired >= 1).to.be(true);
          expect(rad.corrupted.totalCorrupted).to.be(0);

          if(Gun.window){ return done(); }

          var fs = require('fs');
          var path = require('path');
          var os = require('os');
          var RFS = require('../../lib/rfs');
          var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rad-orphan-rfs-'));
          var cPath = path.join(path.dirname(tmpDir), 'old_' + path.basename(tmpDir) + '_corrupted');
          function cleanUp(){
            delete Radisk.has[tmpDir];
            try{ fs.rmSync(tmpDir, { recursive: true, force: true }); }catch(e){}
            try{ if(fs.existsSync(cPath)){ fs.unlinkSync(cPath); } }catch(e){}
          }
          try{
            fs.writeFileSync(path.join(tmpDir, dirKey), JSON.stringify({ '!': { '': 1 }, p600: { '': 0 } }));
            fs.writeFileSync(path.join(tmpDir, '!'), JSON.stringify({ a_1: { '': 'alpha' } }));
            fs.writeFileSync(path.join(tmpDir, 'p500'), JSON.stringify({ p501: { '': 'rescued_rfs' } }));
            fs.writeFileSync(path.join(tmpDir, 'p600'), '{still_corrupt_tombstoned');

            var opt = { file: tmpDir, chunk: 500, until: 1 };
            opt.store = RFS(opt);
            var radRfs = Radisk(opt);
            radRfs('p501', function(re1, rv1){
              expect(re1).to.not.be.ok();
              expect(rv1).to.be('rescued_rfs');
              radRfs('p601', function(re2, rv2){
                expect(re2).to.not.be.ok();
                expect(rv2).to.be(undefined);
                expect(radRfs.corrupted).to.be.ok();
                expect(radRfs.corrupted.totalRepaired >= 1).to.be(true);
                expect(radRfs.corrupted.totalCorrupted).to.be(0);
                expect(fs.existsSync(cPath)).to.be(false);
                cleanUp();
                done();
              });
            });
          }catch(err){
            cleanUp();
            done(err);
          }
        });
      });
    });
  });
});

  var isBrowser = !!Gun.window;
  var SNAPSHOTS = null;
  try{ SNAPSHOTS = require('./old/snapshots'); }catch(e){}
  if(!SNAPSHOTS && isBrowser){
    SNAPSHOTS = Gun.window.RAD_OLD_SNAPSHOTS || null;
  }

  var HISTORICAL_ERAS = ['0.2019.627', '0.2019.1228', '0.2020.421', '0.2020.1241'];
  var ALL_ERAS = HISTORICAL_ERAS.concat(['current']);
  var JSON_ERAS = ['0.2019.1228', '0.2020.421', '0.2020.1241', 'current'];
  var DIRTY_ERAS = ['0.2019.627-dirty', '0.2019.1228-dirty', '0.2020.421-dirty', '0.2020.1241-dirty'];

  var fsMod, pathMod, osMod, RFSMod, execFileFn, spawnFn;
  if(!isBrowser){
    fsMod = require('fs');
    pathMod = require('path');
    osMod = require('os');
    RFSMod = require('../../lib/rfs');
    execFileFn = require('child_process').execFile;
    spawnFn = require('child_process').spawn;
  }

  function pad2(n){ return (n < 10 ? '0' : '') + n; }

  function rmTree(p){
    if(!p || !fsMod || !fsMod.existsSync(p)){ return }
    if(fsMod.rmSync){
      try{ fsMod.rmSync(p, { recursive: true, force: true }); return }catch(e){}
    }
    var st = fsMod.statSync(p);
    if(st.isDirectory()){
      var entries = fsMod.readdirSync(p);
      for(var i = 0; i < entries.length; i++){
        rmTree(pathMod.join(p, entries[i]));
      }
      try{ fsMod.rmdirSync(p); }catch(e){}
    } else {
      try{ fsMod.unlinkSync(p); }catch(e){}
    }
  }

  function cloneFiles(obj){
    var out = {};
    var keys = Object.keys(obj || {});
    for(var i = 0; i < keys.length; i++){
      out[keys[i]] = obj[keys[i]];
    }
    return out;
  }

  function cloneProps(obj){
    var out = {};
    var keys = Object.keys(obj || {});
    for(var i = 0; i < keys.length; i++){
      out[keys[i]] = obj[keys[i]];
    }
    return out;
  }

  function makeRng(seed){
    var a = seed >>> 0;
    return function(){
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul ? Math.imul(a ^ (a >>> 15), 1 | a) : (((a ^ (a >>> 15)) * (1 | a)) | 0);
      t = (t + (Math.imul ? Math.imul(t ^ (t >>> 7), 61 | t) : (((t ^ (t >>> 7)) * (61 | t)) | 0))) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function repeatStr(str, count){
    var out = '';
    for(var i = 0; i < count; i++){ out += str; }
    return out;
  }

  function openGun(opts){
    var prev = Gun.TESTING;
    Gun.TESTING = false;
    try{
      return Gun(opts);
    }finally{
      Gun.TESTING = prev;
    }
  }

  function resetInstanceCache(dir){
    delete Radisk.has[dir];
    if(RFSMod){ delete RFSMod[dir]; }
  }

  function readOne(gun, soul, check, timeoutMs){
    return new Promise(function(res, rej){
      var done = false;
      var to = setTimeout(function(){
        if(done){ return }
        done = true;
        rej(new Error('Timeout reading ' + soul));
      }, timeoutMs || 4000);
      gun.get(soul).on(function(d, k, m, ev){
        if(done || !d || (check && !check(d))){ return }
        done = true;
        clearTimeout(to);
        ev && ev.off();
        res(cloneProps(d));
      });
    });
  }

  function putAck(gun, soul, val){
    return new Promise(function(res, rej){
      var settled = false;
      var to = setTimeout(function(){
        if(settled){ return }
        settled = true;
        rej(new Error('Timeout writing ' + soul));
      }, 4000);
      gun.get(soul).put(val, function(ack){
        if(settled){ return }
        settled = true;
        clearTimeout(to);
        if(ack && ack.err){ rej(new Error(ack.err)); return }
        res(ack);
      });
    });
  }

  var memSeq = 0;
  function makeMemStore(raw){
    return {
      get: function(f, cb){
        var has = Object.prototype.hasOwnProperty.call(raw, f);
        setTimeout(function(){ cb(null, has ? raw[f] : undefined); }, 1);
      },
      put: function(f, d, cb){
        setTimeout(function(){ raw[f] = d; cb(null, 1); }, 1);
      },
      list: function(cb){
        var keys = Object.keys(raw);
        for(var i = 0; i < keys.length; i++){ cb(keys[i]); }
        cb();
      }
    };
  }

  var CURRENT_SNAP = null;
  var currentSnapPromise = null;
  function ensureCurrentSnapshot(){
    if(CURRENT_SNAP){ return Promise.resolve(CURRENT_SNAP); }
    if(currentSnapPromise){ return currentSnapPromise; }
    currentSnapPromise = (function(){
      var raw = {};
      var dir = 'rad_mig_current_base_' + (++memSeq);
      var store = makeMemStore(raw);
      var gun = openGun({ file: dir, chunk: 1024, until: 1, store: store, rfs: false, radisk: true, localStorage: false, multicast: false, axe: false, peers: [], corruptedFile: false });
      var writes = [];
      var pplIndex = {};
      for(var i = 0; i < 24; i++){
        var id = 'p' + pad2(i);
        var nextId = 'p' + pad2((i + 1) % 24);
        var adj = {};
        for(var e = 1; e <= 3; e++){
          var tgt = 'p' + pad2((i + e) % 24);
          adj[tgt] = { '#': tgt };
        }
        pplIndex[id] = { '#': id };
        writes.push(putAck(gun, id, {
          name: 'Person_' + i,
          age: 20 + i,
          ok: (i % 2 === 0),
          empty: null,
          ratio: i + 0.5,
          tricky: 'line1\nline2\t"q"\u001fc\\end',
          link: { '#': nextId }
        }));
        writes.push(putAck(gun, id + '/knows', adj));
      }
      writes.push(putAck(gun, 'people', pplIndex));
      writes.push(putAck(gun, 'special/key*with%chars', {
        val: 'star%2A&pct%1B',
        unicode: 'caf\u00e9 \ud83d\ude80 \u65e5\u672c\u8a9e',
        zero: 0,
        falsy: false,
        emptyStr: ''
      }));
      writes.push(putAck(gun, 'config/app', { theme: 'dark', limit: 42, era: 'current' }));
      return Promise.all(writes).then(function(){
        return new Promise(function(res){ setTimeout(res, 30); });
      }).then(function(){
        delete Radisk.has[dir];
        CURRENT_SNAP = {
          meta: { era: 'current', kind: 'standard', count: 24, edges: 3, seaPub: null },
          files: cloneFiles(raw)
        };
        return CURRENT_SNAP;
      });
    }());
    return currentSnapPromise;
  }

  function getSnapshot(era){
    if('current' === era){ return CURRENT_SNAP; }
    return SNAPSHOTS && SNAPSHOTS[era];
  }

  function setupSnapshotEnv(era, mutateFn){
    var snap = getSnapshot(era);
    if(!snap){
      throw new Error('Missing snapshot for era: ' + era);
    }
    if(!isBrowser){
      if('current' !== era){
        var srcDir = ('old2020json' === era) ? pathMod.join(__dirname, 'old2020json') : pathMod.join(__dirname, 'old', era);
        if(!fsMod.existsSync(srcDir)){
          throw new Error('Missing on-disk snapshot dir: ' + srcDir);
        }
        var dirEntries = fsMod.readdirSync(srcDir).sort();
        var snapKeys = Object.keys(snap.files).sort();
        expect(dirEntries.filter(function(f){ return '.' !== f[0] && '.tmp' !== f.slice(-4); })).to.eql(snapKeys);
      }

      var dir = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'rad-mig-' + era.replace(/[^a-z0-9]/gi, '_') + '-'));
      var cPath = pathMod.join(pathMod.dirname(dir), 'old_' + pathMod.basename(dir) + '_corrupted');
      var files = cloneFiles(snap.files);
      if(mutateFn){ mutateFn(files, dir); }
      var fKeys = Object.keys(files);
      for(var i = 0; i < fKeys.length; i++){
        var fk = fKeys[i];
        var fVal = files[fk];
        if(null === fVal || undefined === fVal){ continue }
        fsMod.writeFileSync(pathMod.join(dir, fk), fVal, 'utf8');
      }
      return {
        meta: snap.meta,
        dir: dir,
        cPath: cPath,
        gunOpts: function(extra){
          var o = { file: dir, chunk: 1024, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] };
          if(extra){
            var ek = Object.keys(extra);
            for(var ei = 0; ei < ek.length; ei++){ o[ek[ei]] = extra[ek[ei]]; }
          }
          return o;
        },
        assertCorruptFileExists: function(expected){
          expect(fsMod.existsSync(cPath)).to.be(expected);
          if(expected){
            var rep = JSON.parse(fsMod.readFileSync(cPath, 'utf8'));
            expect(rep.totalCorrupted).to.be.above(0);
            return rep;
          }
          return null;
        },
        cleanUp: function(){
          resetInstanceCache(dir);
          rmTree(dir);
          rmTree(cPath + '.files');
          try{ if(fsMod.existsSync(cPath)){ fsMod.unlinkSync(cPath); } }catch(e){}
        }
      };
    }

    var bDir = 'rad_mig_snap_' + era + '_' + (++memSeq);
    var lsKey = 'old_' + bDir + '_corrupted';
    try{ Gun.window.localStorage && Gun.window.localStorage.removeItem(lsKey); }catch(e){}
    var memFiles = cloneFiles(snap.files);
    if(mutateFn){ mutateFn(memFiles, bDir); }
    var store = makeMemStore(memFiles);
    return {
      meta: snap.meta,
      dir: bDir,
      cPath: lsKey,
      gunOpts: function(extra){
        var o = { file: bDir, chunk: 1024, until: 1, store: store, rfs: false, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] };
        if(extra){
          var ek = Object.keys(extra);
          for(var ei = 0; ei < ek.length; ei++){ o[ek[ei]] = extra[ek[ei]]; }
        }
        return o;
      },
      assertCorruptFileExists: function(expected){
        if(Gun.window && Gun.window.localStorage){
          var rawLs = Gun.window.localStorage.getItem(lsKey);
          expect(!!rawLs).to.be(expected);
          return rawLs ? JSON.parse(rawLs) : null;
        }
        return null;
      },
      cleanUp: function(){
        resetInstanceCache(bDir);
        try{ Gun.window.localStorage && Gun.window.localStorage.removeItem(lsKey); }catch(e){}
      }
    };
  }

  function verifyStandardDataset(gun, meta){
    var p = Promise.resolve();
    for(var i = 0; i < meta.count; i++){
      (function(idx){
        var id = 'p' + pad2(idx);
        p = p.then(function(){
          return readOne(gun, id, function(d){
            return d.name === 'Person_' + idx &&
              'undefined' !== typeof d.age &&
              'undefined' !== typeof d.ok &&
              'undefined' !== typeof d.empty &&
              'undefined' !== typeof d.ratio &&
              'undefined' !== typeof d.tricky &&
              !!d.link;
          }).then(function(d){
            expect(d.age).to.be(20 + idx);
            expect(d.ok).to.be(idx % 2 === 0);
            expect(d.empty).to.be(null);
            expect(d.ratio).to.be(idx + 0.5);
            expect(d.tricky).to.be('line1\nline2\t"q"\u001fc\\end');
            expect(d.link['#']).to.be('p' + pad2((idx + 1) % meta.count));
            return readOne(gun, id + '/knows', function(kd){
              for(var e = 1; e <= meta.edges; e++){
                if(!kd['p' + pad2((idx + e) % meta.count)]){ return false }
              }
              return true;
            });
          });
        });
      }(i));
    }
    return p.then(function(){
      return readOne(gun, 'people', function(d){
        for(var pi = 0; pi < meta.count; pi++){
          if(!d['p' + pad2(pi)]){ return false }
        }
        return true;
      });
    }).then(function(){
      return readOne(gun, 'special/key*with%chars', function(d){
        return d.val === 'star%2A&pct%1B' &&
          'undefined' !== typeof d.unicode &&
          'undefined' !== typeof d.zero &&
          'undefined' !== typeof d.falsy &&
          'undefined' !== typeof d.emptyStr;
      }).then(function(d){
        expect(d.unicode).to.be('caf\u00e9 \ud83d\ude80 \u65e5\u672c\u8a9e');
        expect(d.zero).to.be(0);
        expect(d.falsy).to.be(false);
        expect(d.emptyStr).to.be('');
      });
    }).then(function(){
      return readOne(gun, 'config/app', function(d){
        return d.era === meta.era && d.theme === 'dark' && d.limit === 42;
      });
    }).then(function(){
      if(!meta.seaPub){ return }
      return readOne(gun, '~@mig_alice', function(d){
        return !!d['~' + meta.seaPub];
      }).then(function(){
        return readOne(gun, '~' + meta.seaPub, function(d){
          return d.pub === meta.seaPub && !!d.auth && !!d.epub && !!d.profile;
        });
      });
    });
  }

  function parseRadForAudit(raw){
    var disk = Radix();
    var s = String.fromCharCode(31);
    function split(t){
      if(!t){ return }
      var i = t.indexOf(s);
      if(!t[i]){ return }
      var o = {}, b = Radisk.decode(t.slice(i), o);
      if(!o.i){ return }
      return [t.slice(0, i), b, t.slice(i + o.i)];
    }
    var tmp = split(raw), pre = [], prevLen;
    if(!tmp || 0 !== tmp[1]){ return null }
    while(tmp){
      prevLen = (tmp[2] || '').length;
      var i = tmp[1], k, v;
      tmp = split(tmp[2]) || '';
      if('#' === tmp[0] && 'string' === typeof tmp[1]){
        k = tmp[1];
        pre = pre.slice(0, i);
        if(i <= pre.length){ pre.push(k); }
      } else { return null }
      tmp = split(tmp[2]) || '';
      if('\n' === tmp[0]){ continue }
      if('=' === tmp[0] || ':' === tmp[0]){ v = tmp[1]; }
      if(undefined !== k && undefined !== v){ disk(pre.join(''), v); }
      tmp = split(tmp[2]);
      if(tmp && (tmp[2] || '').length >= prevLen){ break }
    }
    return disk;
  }

  function encodeRadTree(rad){
    var out = '';
    Radix.map(rad, function(val, key, k, pre){
      out += Radisk.encode(pre.length) + '#' + Radisk.encode(k) + (undefined === val ? '' : ':' + Radisk.encode(val)) + '\n';
    }, true);
    return out;
  }

  function walkRawFileKeys(raw, cb){
    var s = String.fromCharCode(31);
    if(!raw){ return false }
    if(raw[0] === s){
      var disk = parseRadForAudit(raw);
      if(!disk){ return false }
      Radix.map(disk, cb);
      return true;
    }
    if(raw[0] === '{'){
      try{
        var tree = JSON.parse(raw);
        if(!tree || 'object' !== typeof tree || Array.isArray(tree)){ return false }
        Radix.map(tree, cb);
        return true;
      }catch(e){ return false }
    }
    return false;
  }

  function auditNodeDir(dir){
    var entries = fsMod.readdirSync(dir).sort();
    var dirKeys = [];
    var listed = {};
    var dirFile = pathMod.join(dir, encodeURIComponent(String.fromCharCode(28)));
    if(fsMod.existsSync(dirFile)){
      walkRawFileKeys(fsMod.readFileSync(dirFile, 'utf8'), function(v, k){
        if(!v){ return }
        var dk = k;
        try{ dk = decodeURIComponent(k); }catch(e){}
        dirKeys.push(dk);
        listed[dk] = 1;
      });
    }
    dirKeys.sort();
    var mis = 0, dups = 0, orphans = 0, unparsable = 0, dataFiles = 0, seen = {};
    for(var fi = 0; fi < entries.length; fi++){
      var fn = entries[fi];
      if(fn === '%1C' || '.' === fn[0] || '.tmp' === fn.slice(-4)){ continue }
      var fp = pathMod.join(dir, fn);
      try{ if(!fsMod.statSync(fp).isFile()){ continue } }catch(e){ continue }
      dataFiles++;
      var dec = fn;
      try{ dec = decodeURIComponent(fn); }catch(e){}
      if(fn !== '!' && !listed[dec]){ orphans++; }
      var nextF = null;
      for(var di = 0; di < dirKeys.length; di++){
        if(dirKeys[di] > dec){ nextF = dirKeys[di]; break }
      }
      var ok = walkRawFileKeys(fsMod.readFileSync(fp, 'utf8'), function(v, k){
        if(seen[k]){ dups++; }
        seen[k] = fn;
        if(nextF && k >= nextF){ mis++; }
      });
      if(!ok){ unparsable++; }
    }
    return {
      mislocatedKeys: mis,
      duplicateKeys: dups,
      orphans: orphans,
      unparsable: unparsable,
      files: dataFiles
    };
  }

  describe('Real 2019, 2020 & current snapshots (test/rad/old/ & live)', function(){
    this.timeout(1000 * 35);

    before(function(done){
      ensureCurrentSnapshot().then(function(){ done(); }, done);
    });

    function runStandardEraUpgradeTest(era, done){
      if('current' !== era && !SNAPSHOTS){ return done(); }
      var env = setupSnapshotEnv(era);
      var meta = env.meta;
      var finished = false;
      function finish(err){
        if(finished){ return }
        finished = true;
        env.cleanUp();
        done(err);
      }

      var gun1 = openGun(env.gunOpts());
      verifyStandardDataset(gun1, meta).then(function(){
        env.assertCorruptFileExists(false);
        var writes = [putAck(gun1, 'p00', { name: 'Person_0_upgraded' })];
        for(var n = 0; n < 12; n++){
          writes.push(putAck(gun1, 'n' + pad2(n), {
            name: 'New_' + n,
            seq: n,
            payload: repeatStr('x', 80) + '_' + n
          }));
        }
        return Promise.all(writes);
      }).then(function(){
        resetInstanceCache(env.dir);
        var gun2 = openGun(env.gunOpts());
        return readOne(gun2, 'p00', function(d){
          return d.name === 'Person_0_upgraded' && d.age === 20 && 'undefined' !== typeof d.tricky;
        }).then(function(p0){
          expect(p0.tricky).to.be('line1\nline2\t"q"\u001fc\\end');
          return readOne(gun2, 'p23', function(d){ return d.name === 'Person_23' && d.age === 43; });
        }).then(function(){
          var np = Promise.resolve();
          for(var n = 0; n < 12; n++){
            (function(ni){
              np = np.then(function(){
                return readOne(gun2, 'n' + pad2(ni), function(d){
                  return d.name === 'New_' + ni && d.seq === ni && !!d.payload;
                });
              });
            }(n));
          }
          return np;
        }).then(function(){
          return readOne(gun2, 'config/app', function(d){ return d.era === meta.era; });
        }).then(function(){
          if(!isBrowser && 'current' === era){
            var da = auditNodeDir(env.dir);
            expect(da.unparsable).to.be(0);
            expect(da.orphans).to.be(0);
            expect(da.mislocatedKeys).to.be(0);
            expect(da.duplicateKeys).to.be(0);
          }
          env.assertCorruptFileExists(false);
        });
      }).then(function(){
        finish();
      }).catch(finish);
    }

    it('upgrades, writes splits, and cold-restarts real 0.2019.627 (.rad format + %1B %1C)', function(done){
      runStandardEraUpgradeTest('0.2019.627', done);
    });

    it('upgrades, writes splits, and cold-restarts real 0.2019.1228 (late-2019 JSON + %1B %1C + SEA)', function(done){
      runStandardEraUpgradeTest('0.2019.1228', done);
    });

    it('upgrades, writes splits, and cold-restarts real 0.2020.421 (early-2020 JSON + SEA)', function(done){
      runStandardEraUpgradeTest('0.2020.421', done);
    });

    it('upgrades, writes splits, and cold-restarts real 0.2020.1241 (npm release + SEA)', function(done){
      runStandardEraUpgradeTest('0.2020.1241', done);
    });

    it('round-trips, writes splits, and cold-restarts current active version cleanly with zero disk drift', function(done){
      runStandardEraUpgradeTest('current', done);
    });

    function runDirtyEraUpgradeTest(era, done){
      if(!SNAPSHOTS){ return done(); }
      var env = setupSnapshotEnv(era);
      var meta = env.meta;
      var finished = false;
      function finish(err){
        if(finished){ return }
        finished = true;
        env.cleanUp();
        done(err);
      }

      expect(meta.persistedNodeIds.length).to.be.above(0);
      expect(meta.orphanedFiles.length > 0 || meta.mislocatedKeys > 0 || meta.duplicateKeys > 0).to.be(true);

      var chunkSz = meta.chunk || 600;
      var gun1 = openGun(env.gunOpts({ chunk: chunkSz }));
      var chain = Promise.resolve();
      for(var i = 0; i < meta.persistedNodeIds.length; i++){
        (function(nid){
          var idx = parseInt(nid.slice(1), 10);
          chain = chain.then(function(){
            return readOne(gun1, nid, function(d){
              return 'string' === typeof d.name && 0 === d.name.indexOf('N_' + idx + '_w') &&
                'undefined' !== typeof d.wave && !!d.esc && !!d.pad;
            });
          });
        }(meta.persistedNodeIds[i]));
      }

      chain.then(function(){
        var inst = Radisk.has[env.dir];
        if(meta.orphanedFiles.length){
          expect(inst.corrupted).to.be.ok();
          expect(inst.corrupted.totalRepaired >= meta.orphanedFiles.length).to.be(true);
        }
        if(!meta.unparsableFiles.length){
          env.assertCorruptFileExists(false);
        }
        var writes = [];
        for(var wi = 0; wi < meta.count; wi++){
          writes.push(putAck(gun1, 'k' + pad2(wi), { a_mig: true, zz_mig: true }));
        }
        return Promise.all(writes);
      }).then(function(){
        return new Promise(function(res){ setTimeout(res, 120); });
      }).then(function(){
        if(!isBrowser){
          var diskAudit = auditNodeDir(env.dir);
          expect(diskAudit.mislocatedKeys).to.be(0);
          expect(diskAudit.duplicateKeys).to.be(0);
        }
        resetInstanceCache(env.dir);
        var gun2 = openGun(env.gunOpts({ chunk: chunkSz }));
        var firstId = meta.persistedNodeIds[0];
        var lastId = meta.persistedNodeIds[meta.persistedNodeIds.length - 1];
        return readOne(gun2, firstId, function(d){
          return 'string' === typeof d.name && true === d.a_mig && true === d.zz_mig;
        }).then(function(){
          return readOne(gun2, lastId, function(d){
            return 'string' === typeof d.name && true === d.a_mig && true === d.zz_mig;
          });
        }).then(function(){
          return putAck(gun2, 'post_dirty_new', { ok: 'healed' });
        }).then(function(){
          return readOne(gun2, 'post_dirty_new', function(d){ return d.ok === 'healed'; });
        });
      }).then(function(){
        if(!meta.unparsableFiles.length){
          env.assertCorruptFileExists(false);
        }
        finish();
      }).catch(finish);
    }

    it('upgrades and fully self-heals organically dirty 0.2019.627-dirty (.rad mislocated & duplicates)', function(done){
      runDirtyEraUpgradeTest('0.2019.627-dirty', done);
    });

    it('upgrades and fully self-heals organically dirty 0.2019.1228-dirty (JSON mislocated & duplicates via chained salvage)', function(done){
      runDirtyEraUpgradeTest('0.2019.1228-dirty', done);
    });

    it('upgrades and recovers organically SIGKILL-crashed 0.2020.421-dirty snapshot', function(done){
      runDirtyEraUpgradeTest('0.2020.421-dirty', done);
    });

    it('upgrades and reconciles organically burst-orphaned 0.2020.1241-dirty snapshot', function(done){
      runDirtyEraUpgradeTest('0.2020.1241-dirty', done);
    });

    it('handles high-concurrency multi-wave burst writes on current active version with zero mislocated, duplicate, or orphaned files', function(done){
      var dir, cPath, memStore = null, opts;
      if(!isBrowser){
        dir = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'rad-cur-burst-'));
        cPath = pathMod.join(pathMod.dirname(dir), 'old_' + pathMod.basename(dir) + '_corrupted');
        opts = { file: dir, chunk: 600, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] };
      } else {
        dir = 'rad_cur_burst_' + (++memSeq);
        cPath = 'old_' + dir + '_corrupted';
        try{ Gun.window.localStorage && Gun.window.localStorage.removeItem(cPath); }catch(e){}
        memStore = makeMemStore({});
        opts = { file: dir, chunk: 600, until: 1, store: memStore, rfs: false, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] };
      }
      var finished = false;
      function finish(err){
        if(finished){ return }
        finished = true;
        resetInstanceCache(dir);
        if(!isBrowser){
          rmTree(dir);
          rmTree(cPath + '.files');
          try{ if(fsMod.existsSync(cPath)){ fsMod.unlinkSync(cPath); } }catch(e){}
        } else {
          try{ Gun.window.localStorage && Gun.window.localStorage.removeItem(cPath); }catch(e){}
        }
        done(err);
      }

      var count = 35;
      var gun1 = openGun(opts);
      var wavePromises = [];
      for(var w = 0; w < 3; w++){
        (function(wave){
          wavePromises.push(new Promise(function(res, rej){
            setTimeout(function(){
              var batch = [];
              for(var i = 0; i < count; i++){
                var id = 'k' + pad2(i);
                var nextId = 'k' + pad2((i + 1) % count);
                var adj = {};
                adj[nextId] = { '#': nextId };
                batch.push(putAck(gun1, id, {
                  name: 'N_' + i + '_w' + wave,
                  wave: wave,
                  esc: 'a\\"b\\c\nd',
                  pad: 'zzzzzzzzzzzzzzzzzzzzzzzzzz'
                }));
                batch.push(putAck(gun1, id + '/knows', adj));
              }
              Promise.all(batch).then(res, rej);
            }, wave * 12);
          }));
        }(w));
      }

      Promise.all(wavePromises).then(function(){
        return new Promise(function(res){ setTimeout(res, 80); });
      }).then(function(){
        if(!isBrowser){
          var diskAudit = auditNodeDir(dir);
          expect(diskAudit.files).to.be.above(3);
          expect(diskAudit.unparsable).to.be(0);
          expect(diskAudit.orphans).to.be(0);
          expect(diskAudit.mislocatedKeys).to.be(0);
          expect(diskAudit.duplicateKeys).to.be(0);
          expect(fsMod.existsSync(cPath)).to.be(false);
        }
        resetInstanceCache(dir);
        var gun2 = openGun(opts);
        var rc = Promise.resolve();
        for(var i = 0; i < count; i++){
          (function(idx){
            rc = rc.then(function(){
              return readOne(gun2, 'k' + pad2(idx), function(d){
                return d.name === 'N_' + idx + '_w2' && d.wave === 2 && d.esc === 'a\\"b\\c\nd' && !!d.pad;
              });
            });
          }(i));
        }
        return rc.then(function(){
          return readOne(gun2, 'k00/knows', function(kd){ return !!kd.k01; });
        }).then(function(){
          return putAck(gun2, 'burst_post_ok', { ok: 'clean' });
        }).then(function(){
          return readOne(gun2, 'burst_post_ok', function(d){ return d.ok === 'clean'; });
        });
      }).then(function(){
        finish();
      }).catch(finish);
    });

    it('upgrades existing repo fixture test/rad/old2020json/ cleanly without modifying fixture', function(done){
      if(!SNAPSHOTS){ return done(); }
      var env = setupSnapshotEnv('old2020json');
      var finished = false;
      function finish(err){
        if(finished){ return }
        finished = true;
        env.cleanUp();
        done(err);
      }

      var gun = openGun(env.gunOpts());
      readOne(gun, 'test', function(d){ return d.paste === 'hello world!!!'; }).then(function(){
        return readOne(gun, '#', function(d){
          return d['uU0nuZNNPgilLlLX2n2r+sSE7+N6U4DukIj3rOLvzek='] === 'hello world';
        });
      }).then(function(){
        return readOne(gun, '~@testing123', function(d){
          return !!d['~6LHYiwdkGMqW45nTBKAjUNO_OyxIauOltwNKF-9mJCQ.yqQrGr1yC-N0VBahwYnbnt9D9Y05OoaQbcPneDzM-3A'];
        });
      }).then(function(){
        env.assertCorruptFileExists(false);
        finish();
      }).catch(finish);
    });

    it('authenticates and reads encrypted/signed SEA user profiles from 0.2019.1228, 0.2020.421, 0.2020.1241, and current in Node', function(done){
      if(isBrowser || !SNAPSHOTS){ return done(); }
      var seaWork = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'rad-mig-sea-auth-'));
      var eras = ['0.2019.1228', '0.2020.421', '0.2020.1241'];
      var dirs = [];
      for(var i = 0; i < eras.length; i++){
        var d = pathMod.join(seaWork, 'sea_' + eras[i]);
        fsMod.mkdirSync(d);
        var files = SNAPSHOTS[eras[i]].files;
        var fKeys = Object.keys(files);
        for(var fi = 0; fi < fKeys.length; fi++){
          fsMod.writeFileSync(pathMod.join(d, fKeys[fi]), files[fKeys[fi]], 'utf8');
        }
        dirs.push({ era: eras[i], dir: d });
      }
      var curDir = pathMod.join(seaWork, 'sea_current');
      fsMod.mkdirSync(curDir);
      dirs.push({ era: 'current', dir: curDir, createFirst: true });

      var script = [
        'var assert = require("assert");',
        'var fs = require("fs");',
        'var path = require("path");',
        'var repoRoot = process.argv[1];',
        'var items = JSON.parse(process.argv[2]);',
        'var Gun = require(path.join(repoRoot, "index.js"));',
        'var Radisk = require(path.join(repoRoot, "lib", "radisk.js"));',
        'var RFS = require(path.join(repoRoot, "lib", "rfs.js"));',
        'require(path.join(repoRoot, "sea.js"));',
        'function prepareCurrent(item){',
        '  if(!item.createFirst){ return Promise.resolve(); }',
        '  return new Promise(function(res, rej){',
        '    var gun = Gun({ file: item.dir, chunk: 1024, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
        '    var user = gun.user();',
        '    var settled = false;',
        '    var to = setTimeout(function(){ if(!settled){ settled = true; rej(new Error("SEA create timeout on " + item.era)); } }, 5000);',
        '    user.create("mig_alice", "correct-horse-battery-staple", function(cAck){',
        '      if(settled){ return }',
        '      if(cAck && cAck.err){ settled = true; clearTimeout(to); rej(new Error(item.era + " create: " + cAck.err)); return }',
        '      user.auth("mig_alice", "correct-horse-battery-staple", function(aAck){',
        '        if(settled){ return }',
        '        if(aAck && aAck.err){ settled = true; clearTimeout(to); rej(new Error(item.era + " auth1: " + aAck.err)); return }',
        '        user.get("profile").put({ bio: "hello from " + item.era, score: 77 }, function(){',
        '          setTimeout(function(){',
        '            if(settled){ return }',
        '            settled = true; clearTimeout(to);',
        '            delete Radisk.has[item.dir];',
        '            delete RFS[item.dir];',
        '            res();',
        '          }, 150);',
        '        });',
        '      });',
        '    });',
        '  });',
        '}',
        'function runOne(item){',
        '  return prepareCurrent(item).then(function(){',
        '    return new Promise(function(res, rej){',
        '      var gun = Gun({ file: item.dir, chunk: 1024, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
        '      var user = gun.user();',
        '      var settled = false;',
        '      var to = setTimeout(function(){ if(!settled){ settled = true; rej(new Error("SEA timeout on " + item.era)); } }, 5000);',
        '      user.auth("mig_alice", "correct-horse-battery-staple", function(ack){',
        '        if(settled){ return }',
        '        if(ack && ack.err){ settled = true; clearTimeout(to); rej(new Error(item.era + ": " + ack.err)); return }',
        '        user.get("profile").on(function(d, k, m, ev){',
        '          if(settled || !d || !d.bio || "undefined" === typeof d.score){ return }',
        '          settled = true; clearTimeout(to); ev && ev.off();',
        '          try{',
        '            assert.strictEqual(d.bio, "hello from " + item.era);',
        '            assert.strictEqual(d.score, 77);',
        '            var cPath = path.join(path.dirname(item.dir), "old_" + path.basename(item.dir) + "_corrupted");',
        '            assert(!fs.existsSync(cPath), "Unexpected corrupt report file: " + cPath);',
        '            res();',
        '          }catch(e){ rej(e); }',
        '        });',
        '      });',
        '    });',
        '  });',
        '}',
        'var chain = Promise.resolve();',
        'for(var i = 0; i < items.length; i++){',
        '  (function(it){ chain = chain.then(function(){ return runOne(it); }); }(items[i]));',
        '}',
        'chain.then(function(){ console.log("SEA_AUTH_ALL_OK"); process.exit(0); }).catch(function(e){ console.error(e); process.exit(1); });'
      ].join('\n');

      var repoRoot = pathMod.resolve(__dirname, '../..');
      execFileFn(process.execPath, ['-e', script, repoRoot, JSON.stringify(dirs)], {
        cwd: seaWork,
        encoding: 'utf8',
        timeout: 25000
      }, function(err, stdout, stderr){
        rmTree(seaWork);
        if(err){
          done(new Error('SEA child failed: ' + (stderr || stdout || err.message)));
          return;
        }
        expect(stdout.indexOf('SEA_AUTH_ALL_OK') !== -1).to.be(true);
        done();
      });
    });
  });

  describe('Seeded fuzz & troublemaker mutations across 2019, 2020 & current snapshots', function(){
    this.timeout(1000 * 45);

    before(function(done){
      ensureCurrentSnapshot().then(function(){ done(); }, done);
    });

    it('survives fuzzed real 0.2019.627 .rad files (targeted, dropped dir & 10 seeded mutations)', function(done){
      if(!SNAPSHOTS){ return done(); }
      var dirKey = encodeURIComponent(String.fromCharCode(28));
      var targetFile = 'p08%1Blink';
      var origTarget = SNAPSHOTS['0.2019.627'].files[targetFile];
      var radSep = String.fromCharCode(31);

      var cases = [
        { name: 'repeated_unclosed_sep', mutate: function(f){ f[targetFile] = repeatStr(radSep, 200) + 'abc'; } },
        { name: 'invalid_negative_depth', mutate: function(f){ f[targetFile] = radSep + '+-5' + radSep + '#' + radSep + '"bad' + radSep + ':' + radSep + '"\x1b"x\x1b>\x1b+1\x1b' + radSep + '\n'; } },
        { name: 'non_string_hash_key', mutate: function(f){ f[targetFile] = radSep + '+0' + radSep + '#' + radSep + '+99' + radSep + ':' + radSep + '"\x1b"x\x1b>\x1b+1\x1b' + radSep + '\n'; } },
        { name: 'mid_token_truncation', mutate: function(f){ f[targetFile] = origTarget.slice(0, 28); } },
        { name: 'zero_byte_chunk', mutate: function(f){ f[targetFile] = ''; } },
        { name: 'corrupted_rad_directory', mutate: function(f){ f[dirKey] = radSep + '+-1' + radSep + '#'; }, expectRepairedDir: true }
      ];

      var rng = makeRng(20190627);
      var chunkPool = Object.keys(SNAPSHOTS['0.2019.627'].files).filter(function(k){
        return k !== dirKey && k !== '!';
      });
      for(var s = 0; s < 10; s++){
        (function(trialSeed){
          var picked = chunkPool[trialSeed % chunkPool.length];
          cases.push({
            name: 'seeded_rad_' + trialSeed,
            probeKey: decodeURIComponent(picked) + '_probe',
            mutate: function(files){
              var pick = picked;
              var raw = files[pick] || '';
              var mode = Math.floor(rng() * 4);
              if(mode === 0){
                files[pick] = raw.slice(0, Math.max(1, Math.floor(raw.length * (0.1 + rng() * 0.6))));
              } else if(mode === 1){
                files[pick] = repeatStr(radSep, 50 + Math.floor(rng() * 120)) + 'tail';
              } else if(mode === 2){
                var cut = Math.floor(raw.length / 2);
                files[pick] = raw.slice(0, cut) + '\x00\xff' + radSep + 'bad' + raw.slice(cut + 3);
              } else {
                files[pick] = radSep + '+notanumber' + radSep + '#' + raw.slice(0, 40);
              }
              if(rng() < 0.5){
                files[dirKey] = (files[dirKey] || '').slice(0, 12);
              }
            },
            fuzzCheck: true
          });
        }(s));
      }

      var idx = 0;
      function nextCase(){
        if(idx >= cases.length){
          var dropEnv = setupSnapshotEnv('0.2019.627', function(f, dirPath){
            var parsed = parseRadForAudit(f[dirKey]);
            var reduced = Radix();
            Radix.map(parsed, function(v, k){
              if(v && (k === '!' || k < 'p10')){ reduced(k, 1); }
            });
            f[dirKey] = encodeRadTree(reduced);
            if(!isBrowser && dirPath){
              fsMod.writeFileSync(pathMod.join(dirPath, 'orphan.tmp'), '{broken_tmp');
              fsMod.writeFileSync(pathMod.join(dirPath, '.DS_Store'), 'junk');
              fsMod.mkdirSync(pathMod.join(dirPath, 'stray_subdir'));
            } else {
              f['orphan.tmp'] = '{broken_tmp';
              f['.DS_Store'] = 'junk';
            }
          });
          var dGun = openGun(dropEnv.gunOpts());
          verifyStandardDataset(dGun, dropEnv.meta).then(function(){
            var inst = Radisk.has[dropEnv.dir];
            expect(inst.corrupted).to.be.ok();
            expect(inst.corrupted.totalRepaired > 0).to.be(true);
            expect(inst.corrupted.totalCorrupted).to.be(0);
            dropEnv.assertCorruptFileExists(false);
            dropEnv.cleanUp();
            done();
          }).catch(function(err){
            dropEnv.cleanUp();
            done(err);
          });
          return;
        }
        var tc = cases[idx++];
        var env = setupSnapshotEnv('0.2019.627', tc.mutate);
        function finishCase(err){
          env.cleanUp();
          if(err){ return done(err); }
          nextCase();
        }
        var gun = openGun(env.gunOpts());
        var marker = 'fuzz_rad_' + idx;
        readOne(gun, 'p00', function(d){ return d.name === 'Person_0'; }).then(function(){
          return readOne(gun, 'p23', function(d){ return d.name === 'Person_23'; });
        }).catch(function(){
          // If the random fuzz pick happened to hit p00 or p23 itself, config/app in '!' must still work
          return readOne(gun, 'config/app', function(d){ return d.theme === 'dark'; });
        }).then(function(){
          return putAck(gun, marker, { ok: 'yes', n: idx });
        }).then(function(){
          return readOne(gun, marker, function(d){ return d.ok === 'yes' && d.n === idx; });
        }).then(function(){
          var inst = Radisk.has[env.dir];
          if(tc.expectRepairedDir){
            expect(inst.corrupted).to.be.ok();
            expect(inst.corrupted.totalCorrupted > 0).to.be(true);
            env.assertCorruptFileExists(true);
          } else {
            return new Promise(function(res){
              inst(tc.probeKey || 'p08\x1Blink_probe', function(){
                if(inst.corrupted && inst.corrupted.totalCorrupted > 0){
                  env.assertCorruptFileExists(true);
                } else if(!tc.fuzzCheck){
                  expect(inst.corrupted).to.be.ok();
                  expect(inst.corrupted.totalCorrupted > 0).to.be(true);
                }
                res();
              });
            });
          }
        }).then(function(){
          finishCase();
        }).catch(finishCase);
      }
      nextCase();
    });

    it('survives fuzzed JSON chunks, hardened yson, and orphan reconciliation across 0.2019.1228, 0.2020.421, 0.2020.1241, and current', function(done){
      if(!SNAPSHOTS){ return done(); }
      var dirKey = encodeURIComponent(String.fromCharCode(28));

      function testYsonDirect(){
        if(!isBrowser && !JSON.parseAsync){
          try{ require('../../lib/yson'); }catch(e){}
        }
        if(!JSON.parseAsync){ return Promise.resolve(); }
        var badYsonInputs = [
          '{"a":"unterminated',
          '"\u001fc\\end',
          '{"a":"\\x\x01bad"}',
          '}}]]garbage'
        ];
        var yp = Promise.resolve();
        for(var yi = 0; yi < badYsonInputs.length; yi++){
          (function(sample){
            yp = yp.then(function(){
              return new Promise(function(res){
                var settled = false;
                setTimeout(function(){ if(!settled){ settled = true; res(); } }, 500);
                JSON.parseAsync(sample, function(err){
                  if(settled){ return }
                  settled = true;
                  res(err);
                });
              });
            });
          }(badYsonInputs[yi]));
        }
        return yp;
      }

      function pickPool(era){
        var snap = getSnapshot(era);
        return Object.keys(snap.files).filter(function(k){
          return k !== dirKey && k !== '!' && 0 !== k.indexOf('~');
        }).sort();
      }

      var badBodies = [
        '{"p0":',
        '{"p0":{"0\x1b":{"bad":"unterminated',
        '{"p0":{}}TRAILING_JUNK',
        '\x00\xff\xfe\x01\x02',
        '12345',
        '[1,2,3]',
        'null'
      ];
      var targeted = [];
      for(var ei = 0; ei < JSON_ERAS.length; ei++){
        var jEra = JSON_ERAS[ei];
        var pool = pickPool(jEra);
        var tgt = pool[Math.min(2, pool.length - 1)];
        for(var bi = 0; bi < badBodies.length; bi++){
          targeted.push({ era: jEra, target: tgt, body: badBodies[bi] });
        }
      }

      var rng = makeRng(20201241);
      var seededSpecs = [];
      for(var sei = 0; sei < JSON_ERAS.length; sei++){
        (function(era){
          var ePool = pickPool(era);
          for(var t = 0; t < 4; t++){
            (function(trial){
              var pick = ePool[Math.floor(rng() * ePool.length)];
              var mode = Math.floor(rng() * 4);
              var corruptDir = rng() < 0.4;
              var frac = 0.2 + rng() * 0.5;
              seededSpecs.push({
                era: era,
                trial: seededSpecs.length,
                mutate: function(files){
                  var raw = files[pick] || '';
                  if(mode === 0){
                    files[pick] = raw.slice(0, Math.max(2, Math.floor(raw.length * frac)));
                  } else if(mode === 1){
                    files[pick] = raw + 'CORRUPT_TAIL';
                  } else if(mode === 2){
                    files[pick] = '{"bad\x01":"\\x' + repeatStr('A', 20);
                  } else {
                    files[pick] = '[]';
                  }
                  if(corruptDir){ files[dirKey] = '{bad_dir'; }
                }
              });
            }(t));
          }
        }(JSON_ERAS[sei]));
      }

      testYsonDirect().then(function(){
        var ti = 0;
        function nextTargeted(){
          if(ti >= targeted.length){
            return nextDroppedDir(0);
          }
          var spec = targeted[ti++];
          var tgtKey = spec.target;
          var probeKey = decodeURIComponent(tgtKey) + '_probe';
          var env = setupSnapshotEnv(spec.era, function(f){ f[tgtKey] = spec.body; });
          var gun = openGun(env.gunOpts());
          readOne(gun, 'config/app', function(d){ return d.theme === 'dark' && d.era === spec.era; }).then(function(){
            return new Promise(function(res){
              var inst = Radisk.has[env.dir];
              inst(probeKey, function(){
                expect(inst.corrupted).to.be.ok();
                expect(inst.corrupted.totalCorrupted > 0).to.be(true);
                env.assertCorruptFileExists(true);
                res();
              });
            });
          }).then(function(){
            env.cleanUp();
            nextTargeted();
          }).catch(function(err){
            env.cleanUp();
            done(err);
          });
        }

        function nextDroppedDir(di){
          if(di >= JSON_ERAS.length){
            return runSeededJson(0);
          }
          var era = JSON_ERAS[di];
          var env = setupSnapshotEnv(era, function(f, dirPath){
            var dTree = JSON.parse(f[dirKey]);
            var reduced = Radix();
            Radix.map(dTree, function(v, k){
              if(k === '!' || k < 'p10'){ reduced(k, v); }
            });
            f[dirKey] = JSON.stringify(reduced.$);
            if(!isBrowser && dirPath){
              fsMod.writeFileSync(pathMod.join(dirPath, 'orphan.tmp'), '{broken_tmp');
              fsMod.writeFileSync(pathMod.join(dirPath, '.DS_Store'), 'junk');
              fsMod.mkdirSync(pathMod.join(dirPath, 'stray_subdir'));
            } else {
              f['orphan.tmp'] = '{broken_tmp';
              f['.DS_Store'] = 'junk';
            }
          });
          var gun = openGun(env.gunOpts());
          verifyStandardDataset(gun, env.meta).then(function(){
            var inst = Radisk.has[env.dir];
            expect(inst.corrupted).to.be.ok();
            expect(inst.corrupted.totalRepaired > 0).to.be(true);
            expect(inst.corrupted.totalCorrupted).to.be(0);
            env.assertCorruptFileExists(false);
            env.cleanUp();
            nextDroppedDir(di + 1);
          }).catch(function(err){
            env.cleanUp();
            done(err);
          });
        }

        function runSeededJson(si){
          if(si >= seededSpecs.length){ return done(); }
          var sp = seededSpecs[si];
          var env = setupSnapshotEnv(sp.era, sp.mutate);
          var gun = openGun(env.gunOpts());
          var marker = 'fuzz_json_' + sp.trial;
          readOne(gun, 'config/app', function(d){ return d.theme === 'dark' && d.era === sp.era; }).then(function(){
            return putAck(gun, marker, { ok: 'json_yes', trial: sp.trial });
          }).then(function(){
            return readOne(gun, marker, function(d){ return d.ok === 'json_yes' && d.trial === sp.trial; });
          }).then(function(){
            var inst = Radisk.has[env.dir];
            if(inst.corrupted && inst.corrupted.totalCorrupted > 0){
              env.assertCorruptFileExists(true);
            }
            env.cleanUp();
            runSeededJson(si + 1);
          }).catch(function(err){
            env.cleanUp();
            done(err);
          });
        }

        nextTargeted();
      }).catch(done);
    });

    it('handles troublemaker payloads across all 5 versions (prototype-colliding keys, mixed HAM salvage, and bad leaf values)', function(done){
      if(!SNAPSHOTS){ return done(); }
      var esc = String.fromCharCode(27);

      // 3a: Prototype-colliding keys injected into chunk '!' across ALL 5 versions (with migrate on & off)
      function testProtoCollisions(era, enableMigrate){
        var env = setupSnapshotEnv(era, function(f){
          if('0.2019.627' === era){
            var badVal = Radisk.encode(esc + '"bad' + esc + '>' + esc + '+1' + esc);
            f['!'] = f['!'] +
              Radisk.encode(0) + '#' + Radisk.encode('constructor' + esc + 'a') + ':' + badVal + '\n' +
              Radisk.encode(0) + '#' + Radisk.encode('hasOwnProperty' + esc + 'a') + ':' + badVal + '\n' +
              Radisk.encode(0) + '#' + Radisk.encode('toString' + esc + 'a') + ':' + badVal + '\n' +
              Radisk.encode(0) + '#' + Radisk.encode('__proto__' + esc + 'a') + ':' + badVal + '\n';
            return;
          }
          // Embed raw JSON keys including __proto__ so JSON.parse creates own prototype-colliding keys
          var baseStr = JSON.stringify(JSON.parse(f['!']));
          f['!'] = baseStr.slice(0, -1) +
            ',"__proto__":{"a":{"":"bad"}},' +
            '"hasOwnProperty":{"":{"":1}},' +
            '"toString":{"":{"":1}},' +
            '"constructor":{"":{"":1}}}';
        });
        var gun = openGun(env.gunOpts({ migrate: enableMigrate }));
        return readOne(gun, 'config/app', function(d){ return d.theme === 'dark' && d.limit === 42 && d.era === era; }).then(function(){
          expect(({}).polluted).to.be(undefined);
          return putAck(gun, 'after_proto', { safe: 'ok_' + era });
        }).then(function(){
          return readOne(gun, 'after_proto', function(d){ return d.safe === 'ok_' + era; });
        }).then(function(){
          var inst = Radisk.has[env.dir];
          return new Promise(function(res, rej){
            inst('config/app_extra', { ':': 'written', '>': 999 }, function(err){
              if(err){ rej(err); return }
              inst('config/app_extra', function(rErr, rVal){
                if(rErr){ rej(rErr); return }
                expect(rVal[':']).to.be('written');
                res();
              });
            });
          });
        }).then(function(){
          env.cleanUp();
        }, function(err){
          env.cleanUp();
          throw err;
        });
      }

      // 3b: Mixed 2019-string vs 2020-object HAM conflict during mig.salvage
      function testMixedSalvage(){
        var fChar = String.fromCharCode(28);
        var dirKey = encodeURIComponent(fChar);
        var raw = {};
        raw[dirKey] = JSON.stringify({ '!': { '': 1 }, p500: { '': 1 } });
        raw['!'] = JSON.stringify({
          a_seed: { '': { ':': 'init', '>': 100 } },
          // Mislocated inside '!' (>= p500):
          // 1) newer 2019 string (ts=2000) should win over older 2020 object (ts=1000)
          'p501\u001bval': { '': esc + '"newer2019' + esc + '>' + esc + '+2000' + esc },
          // 2) older 2019 string (ts=500) must NOT overwrite newer 2020 object (ts=1500)
          'p502\u001bval': { '': esc + '"older2019' + esc + '>' + esc + '+500' + esc }
        });
        raw['p500'] = JSON.stringify({
          'p501\u001bval': { '': { ':': 'older2020', '>': 1000 } },
          'p502\u001bval': { '': { ':': 'newer2020', '>': 1500 } }
        });

        var dir = 'rad_mig_mixed_salvage_' + (++memSeq);
        var store = makeMemStore(raw);
        var rad = Radisk({ file: dir, chunk: 500, until: 1, store: store, corruptedFile: false });
        return new Promise(function(res, rej){
          rad('a_trigger', { ':': 'go', '>': 100 }, function(err){
            if(err){ rej(err); return }
            delete Radisk.has[dir];
            var rad2 = Radisk({ file: dir, chunk: 500, until: 1, store: store, corruptedFile: false });
            rad2('p501\u001bval', function(e1, v1){
              if(e1){ rej(e1); return }
              rad2('p502\u001bval', function(e2, v2){
                if(e2){ rej(e2); return }
                expect(v1).to.be(esc + '"newer2019' + esc + '>' + esc + '+2000' + esc);
                expect(v2[':']).to.be('newer2020');
                expect(v2['>']).to.be(1500);
                delete Radisk.has[dir];
                res();
              });
            });
          });
        });
      }

      // 3c: Non-finite timestamps, bad leaf values, missing '>' in 2019 strings, and atomic badProp reads across ALL 5 versions
      function testBadLeafAndAtomic(era){
        var isRad = ('0.2019.627' === era);
        var env = setupSnapshotEnv(era, function(f){
          if(isRad){
            f['!'] = f['!'] +
              Radisk.encode(0) + '#' + Radisk.encode('badmix' + esc) + '\n' +
              Radisk.encode(1) + '#' + Radisk.encode('good1') + ':' + Radisk.encode(esc + '"alpha' + esc + '>' + esc + '+100' + esc) + '\n' +
              Radisk.encode(1) + '#' + Radisk.encode('good2') + ':' + Radisk.encode(esc + '"beta' + esc + '>' + esc + '+100' + esc) + '\n' +
              Radisk.encode(1) + '#' + Radisk.encode('badInf') + ':' + Radisk.encode(esc + '"infVal' + esc + '>' + esc + '+Infinity' + esc) + '\n' +
              Radisk.encode(1) + '#' + Radisk.encode('badNegInf') + ':' + Radisk.encode(esc + '"negInfVal' + esc + '>' + esc + '+-Infinity' + esc) + '\n' +
              Radisk.encode(1) + '#' + Radisk.encode('badNaN') + ':' + Radisk.encode(esc + '"nanVal' + esc + '>' + esc + '+NaN' + esc) + '\n' +
              Radisk.encode(1) + '#' + Radisk.encode('badNoGt') + ':' + Radisk.encode(esc + '"missing_gt' + esc) + '\n' +
              Radisk.encode(1) + '#' + Radisk.encode('badPrim') + ':' + Radisk.encode(42) + '\n';
            return;
          }
          var tree = JSON.parse(f['!']);
          tree['badmix' + esc] = {
            good1: { '': { ':': 'alpha', '>': 100 } },
            good2: { '': { ':': 'beta', '>': 100 } },
            healedGt: { '': { ':': 'rescued_gt', 'undefined': 1700000000000 } },
            healedVal: { '': { 'undefined': 'rescued_val', '>': 1700000000000 } },
            badInf: { '': esc + '"infVal' + esc + '>' + esc + '+Infinity' + esc },
            badNegInf: { '': esc + '"negInfVal' + esc + '>' + esc + '+-Infinity' + esc },
            badNaN: { '': esc + '"nanVal' + esc + '>' + esc + '+NaN' + esc },
            badNoGt: { '': esc + '"missing_gt' + esc },
            badArr: { '': { ':': [1, 2, 3], '>': 100 } },
            badPrim: { '': 42 },
            badNullState: { '': { ':': 'x', '>': null } }
          };
          f['!'] = JSON.stringify(tree);
        });
        var gun = openGun(env.gunOpts());
        return readOne(gun, 'badmix', function(d){
          return d.good1 === 'alpha' && d.good2 === 'beta';
        }).then(function(d){
          expect(d.good1).to.be('alpha');
          expect(d.good2).to.be('beta');
          expect(d.badInf).to.be(undefined);
          expect(d.badNegInf).to.be(undefined);
          expect(d.badNaN).to.be(undefined);
          expect(d.badNoGt).to.be(undefined);
          expect(d.badPrim).to.be(undefined);
          if(!isRad){
            expect(d.healedGt).to.be('rescued_gt');
            expect(d.healedVal).to.be('rescued_val');
            expect(d.badArr).to.be(undefined);
            expect(d.badNullState).to.be(undefined);
          }

          var inst = Radisk.has[env.dir];
          var beforeCorrupt = inst.corrupted.totalCorrupted;
          expect(beforeCorrupt >= (isRad ? 5 : 7)).to.be(true);

          gun.get('badmix').get(isRad ? 'badInf' : 'badArr').once(function(){});
          return new Promise(function(res){
            setTimeout(function(){
              expect(inst.corrupted.totalCorrupted > beforeCorrupt).to.be(true);
              env.assertCorruptFileExists(true);
              env.cleanUp();
              res();
            }, 150);
          });
        }).catch(function(err){
          env.cleanUp();
          throw err;
        });
      }

      var chain = Promise.resolve();
      for(var pi = 0; pi < ALL_ERAS.length; pi++){
        (function(era){
          chain = chain.then(function(){
            return testProtoCollisions(era, true);
          }).then(function(){
            return testProtoCollisions(era, false);
          });
        }(ALL_ERAS[pi]));
      }
      chain = chain.then(function(){
        return testMixedSalvage();
      });
      for(var bi = 0; bi < ALL_ERAS.length; bi++){
        (function(era){
          chain = chain.then(function(){
            return testBadLeafAndAtomic(era);
          });
        }(ALL_ERAS[bi]));
      }
      chain.then(function(){ done(); }, done);
    });
  });

  describe('Corrupted SEA user accounts, no-list browser stores, multi-restart & stats mirroring', function(){
    this.timeout(1000 * 50);

    before(function(done){
      ensureCurrentSnapshot().then(function(){ done(); }, done);
    });

    it('handles corrupted SEA user auth, profile, and alias chunks without crashing while healthy users work across 2019, 2020, and current (Node SEA)', function(done){
      if(isBrowser || !SNAPSHOTS){ return done(); }
      var seaWork = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'rad-mig-sea-corrupt-'));

      function prepareEra(era, mutate){
        var d = pathMod.join(seaWork, 'sea_bad_' + era.replace(/[^a-z0-9]/gi, '_'));
        fsMod.mkdirSync(d);
        var files = cloneFiles(SNAPSHOTS[era].files);
        mutate(files, SNAPSHOTS[era].meta);
        var keys = Object.keys(files);
        for(var i = 0; i < keys.length; i++){
          fsMod.writeFileSync(pathMod.join(d, keys[i]), files[keys[i]], 'utf8');
        }
        return { era: era, dir: d, pub: SNAPSHOTS[era].meta.seaPub, checkReport: era !== '0.2020.1241' };
      }

      var curBadDir = pathMod.join(seaWork, 'sea_bad_current');
      fsMod.mkdirSync(curBadDir);

      var cases = [
        prepareEra('0.2019.1228', function(f, meta){
          var authChunk = Object.keys(f).filter(function(k){ return k !== '%1C' && (k.indexOf('~' + meta.seaPub + '%1Bauth') === 0 || f[k].indexOf('"auth"') !== -1); })[0] || ('~' + meta.seaPub + '%1Bauth');
          f[authChunk] = '{broken_auth_json';
        }),
        prepareEra('0.2020.1241', function(f, meta){
          var key = '~' + meta.seaPub + '%1Bauth';
          if(f[key]){
            var leafPath = '~' + meta.seaPub + '\u001bauth';
            // Replace with unparseable encrypted auth JSON payload inside valid radisk wrapper
            f[key] = JSON.stringify((function(){
              var r = Radix();
              r(leafPath, { ':': '{corrupt_ciphertext', '>': 1700000000000 });
              return r.$;
            }()));
          }
        }),
        prepareEra('0.2020.421', function(f, meta){
          var aliasChunk = Object.keys(f).filter(function(k){ return k !== '%1C' && (k.indexOf('~%40mig_alice') === 0 || f[k].indexOf('~@mig_alice') !== -1); })[0];
          if(aliasChunk){ f[aliasChunk] = '{broken_alias_chunk'; }
          var profChunk = Object.keys(f).filter(function(k){ return k !== '%1C' && f[k].indexOf('profile') !== -1; })[0];
          if(profChunk){ f[profChunk] = '{broken_profile_chunk'; }
        }),
        { era: 'current', dir: curBadDir, createAndCorrupt: true, checkReport: true }
      ];

      var script = [
        'var assert = require("assert");',
        'var fs = require("fs");',
        'var path = require("path");',
        'var repoRoot = process.argv[1];',
        'var items = JSON.parse(process.argv[2]);',
        'var Gun = require(path.join(repoRoot, "index.js"));',
        'var Radisk = require(path.join(repoRoot, "lib", "radisk.js"));',
        'var RFS = require(path.join(repoRoot, "lib", "rfs.js"));',
        'require(path.join(repoRoot, "sea.js"));',
        'function readNode(gun, soul, check){',
        '  return new Promise(function(res, rej){',
        '    var done = false;',
        '    var to = setTimeout(function(){ if(!done){ done = true; rej(new Error("Timeout reading " + soul)); } }, 3000);',
        '    gun.get(soul).on(function(d, k, m, ev){',
        '      if(done || !d || (check && !check(d))){ return }',
        '      done = true; clearTimeout(to); ev && ev.off(); res(Object.assign({}, d));',
        '    });',
        '  });',
        '}',
        'function prepareCurrentBad(item){',
        '  if(!item.createAndCorrupt){ return Promise.resolve(); }',
        '  return new Promise(function(res, rej){',
        '    var gun = Gun({ file: item.dir, chunk: 400, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
        '    var done = 0;',
        '    function checkBase(){',
        '      if(++done < 2){ return }',
        '      var user = gun.user();',
        '      user.create("mig_alice", "correct-horse-battery-staple", function(cAck){',
        '        if(cAck && cAck.err){ rej(new Error("current create: " + cAck.err)); return }',
        '        user.auth("mig_alice", "correct-horse-battery-staple", function(aAck){',
        '          if(aAck && aAck.err){ rej(new Error("current auth1: " + aAck.err)); return }',
        '          setTimeout(function(){',
        '            delete Radisk.has[item.dir];',
        '            delete RFS[item.dir];',
        '            var files = fs.readdirSync(item.dir).sort();',
        '            var picked = null;',
        '            for(var fi = 0; fi < files.length; fi++){',
        '              var fn = files[fi];',
        '              if(0 === fn.indexOf("~") && 0 !== fn.indexOf("~%40") && (fn.indexOf("%1Bauth") !== -1 || fn.indexOf("%1Bpub") !== -1 || fs.readFileSync(path.join(item.dir, fn), "utf8").indexOf("auth") !== -1)){',
        '                picked = fn; break;',
        '              }',
        '            }',
        '            assert(picked, "Expected current SEA chunk file to corrupt in " + files.join(","));',
        '            fs.writeFileSync(path.join(item.dir, picked), "{broken_current_auth", "utf8");',
        '            res();',
        '          }, 150);',
        '        });',
        '      });',
        '    }',
        '    gun.get("config/app").put({ theme: "dark", limit: 42, era: "current" }, checkBase);',
        '    gun.get("p00").put({ name: "Person_0" }, checkBase);',
        '  });',
        '}',
        'function runOne(item, idx){',
        '  return prepareCurrentBad(item).then(function(){',
        '    return new Promise(function(res, rej){',
        '      var gun = Gun({ file: item.dir, chunk: 1024, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
        '      var user = gun.user();',
        '      var authDone = false;',
        '      var to = setTimeout(function(){ if(!authDone){ authDone = true; afterBadAuth({ err: "timeout" }); } }, 2000);',
        '      user.auth("mig_alice", "correct-horse-battery-staple", function(ack){',
        '        if(authDone){ return }',
        '        authDone = true; clearTimeout(to);',
        '        afterBadAuth(ack);',
        '      }, { retries: 0 });',
        '      function afterBadAuth(ack){',
        '        try{',
        '          if(item.era === "0.2019.1228" || item.era === "0.2020.1241"){ assert(ack && ack.err, item.era + ": expected auth error for corrupted account"); }',
        '        }catch(e){ rej(e); return }',
        '        readNode(gun, "config/app", function(d){ return d.theme === "dark" && d.era === item.era; }).then(function(){',
        '          return readNode(gun, "p00", function(d){ return d.name === "Person_0"; });',
        '        }).then(function(){',
        '          if(item.checkReport){',
        '            var cPath = path.join(path.dirname(item.dir), "old_" + path.basename(item.dir) + "_corrupted");',
        '            assert(fs.existsSync(cPath), "Expected corrupt report file on " + item.era + ": " + cPath);',
        '            var rep = JSON.parse(fs.readFileSync(cPath, "utf8"));',
        '            assert(rep.totalCorrupted > 0);',
        '          }',
        '          return new Promise(function(resolveBob, rejectBob){',
        '            var u2 = gun.user();',
        '            u2.create("mig_bob_" + idx, "bob-strong-pass-99", function(cAck){',
        '              if(cAck && cAck.err){ rejectBob(new Error(cAck.err)); return }',
        '              u2.auth("mig_bob_" + idx, "bob-strong-pass-99", function(aAck){',
        '                if(!aAck || aAck.err){ rejectBob(new Error((aAck && aAck.err) || "bob auth fail")); return }',
        '                u2.get("profile").put({ bio: "bob_ok_" + idx }, function(){',
        '                  u2.get("profile").on(function(pd, pk, pm, ev){',
        '                    if(!pd || pd.bio !== "bob_ok_" + idx){ return }',
        '                    ev && ev.off(); resolveBob();',
        '                  });',
        '                });',
        '              });',
        '            });',
        '          });',
        '        }).then(res, rej);',
        '      }',
        '    });',
        '  });',
        '}',
        'var chain = Promise.resolve();',
        'for(var i = 0; i < items.length; i++){',
        '  (function(it, idx){ chain = chain.then(function(){ return runOne(it, idx); }); }(items[i], i));',
        '}',
        'chain.then(function(){ console.log("SEA_CORRUPT_ALL_OK"); process.exit(0); }).catch(function(e){ console.error(e); process.exit(1); });'
      ].join('\n');

      var repoRoot = pathMod.resolve(__dirname, '../..');
      execFileFn(process.execPath, ['-e', script, repoRoot, JSON.stringify(cases)], {
        cwd: seaWork,
        encoding: 'utf8',
        timeout: 30000
      }, function(err, stdout, stderr){
        rmTree(seaWork);
        if(err){
          done(new Error('Corrupt SEA child failed: ' + (stderr || stdout || err.message)));
          return;
        }
        expect(stdout.indexOf('SEA_CORRUPT_ALL_OK') !== -1).to.be(true);
        done();
      });
    });

    it('isolates SEA chunk corruption in graph mode cleanly across 0.2019.1228, 0.2020.421, 0.2020.1241, and current (Node & Browser)', function(done){
      if(!SNAPSHOTS){ return done(); }
      var seaEras = ['0.2019.1228', '0.2020.421', '0.2020.1241', 'current'];
      var dirKey = encodeURIComponent(String.fromCharCode(28));

      function runSeaGraph(idx){
        if(idx >= seaEras.length){ return done(); }
        var era = seaEras[idx];
        var snap = getSnapshot(era);
        var seaPub = snap.meta.seaPub || 'cur_pub_mock';
        var badAuthKey = '~' + seaPub + '%1Bauth';
        var probeKey = (snap.meta.seaPub && snap.files[badAuthKey]) || 'current' === era
          ? ('~' + seaPub + '\u001bauth')
          : '~@mig_alice\u001b~';

        var env = setupSnapshotEnv(era, function(f){
          if('current' === era){
            var dTree = JSON.parse(f[dirKey]);
            var dRad = Radix(); dRad.$ = dTree;
            dRad('~@mig_alice', 1);
            dRad('~' + seaPub + '\u001bauth', 1);
            f[dirKey] = JSON.stringify(dRad.$);
            var aliasRad = Radix();
            aliasRad('~@mig_alice\u001b~' + seaPub, { ':': { '#': '~' + seaPub }, '>': 1700000000000 });
            f['~%40mig_alice'] = JSON.stringify(aliasRad.$);
            f[badAuthKey] = '{corrupt_sea_auth';
            return;
          }
          if(f[badAuthKey]){ f[badAuthKey] = '{corrupt_sea_auth'; }
          else { f['~@mig_alice'] = '{corrupt_sea_alias'; }
        });

        var gun = openGun(env.gunOpts());
        readOne(gun, 'config/app', function(d){ return d.theme === 'dark' && d.era === era; }).then(function(){
          return readOne(gun, 'p23', function(d){ return d.name === 'Person_23'; });
        }).then(function(){
          return new Promise(function(res){
            var inst = Radisk.has[env.dir];
            inst(probeKey, function(){
              expect(inst.corrupted).to.be.ok();
              expect(inst.corrupted.totalCorrupted > 0).to.be(true);
              env.assertCorruptFileExists(true);
              res();
            });
          });
        }).then(function(){
          return putAck(gun, 'sea_after_corrupt', { ok: 'yes_' + era });
        }).then(function(){
          return readOne(gun, 'sea_after_corrupt', function(d){ return d.ok === 'yes_' + era; });
        }).then(function(){
          env.cleanUp();
          runSeaGraph(idx + 1);
        }).catch(function(err){
          env.cleanUp();
          done(err);
        });
      }
      runSeaGraph(0);
    });

    function makeNoListStore(raw){
      return {
        get: function(f, cb){
          var has = Object.prototype.hasOwnProperty.call(raw, f);
          setTimeout(function(){ cb(null, has ? raw[f] : undefined); }, 1);
        },
        put: function(f, d, cb){
          setTimeout(function(){ raw[f] = d; cb(null, 1); }, 1);
        }
      };
    }

    it('upgrades clean snapshots across all 5 versions without store.list (RindexedDB mode)', function(done){
      if(!SNAPSHOTS){ return done(); }

      function runEra(idx){
        if(idx >= ALL_ERAS.length){ return done(); }
        var era = ALL_ERAS[idx];
        var snap = getSnapshot(era);
        var raw = cloneFiles(snap.files);
        var store = makeNoListStore(raw);
        var dir = 'rad_mig_nolist_clean_' + era.replace(/[^a-z0-9]/gi, '_') + '_' + (++memSeq);
        var opts = { file: dir, chunk: 1024, until: 1, store: store, rfs: false, radisk: true, localStorage: false, multicast: false, axe: false, peers: [], corruptedFile: false };
        var gun1 = openGun(opts);
        readOne(gun1, 'config/app', function(d){ return d.era === era && d.theme === 'dark'; }).then(function(){
          return readOne(gun1, 'p00', function(d){ return d.name === 'Person_0' && 'undefined' !== typeof d.tricky; });
        }).then(function(){
          return readOne(gun1, 'p23', function(d){ return d.name === 'Person_23' && d.age === 43; });
        }).then(function(){
          return readOne(gun1, 'special/key*with%chars', function(d){
            return d.val === 'star%2A&pct%1B' && 'undefined' !== typeof d.emptyStr;
          });
        }).then(function(){
          var writes = [];
          for(var w = 0; w < 6; w++){
            writes.push(putAck(gun1, 'nl' + pad2(w), { idx: w, pad: repeatStr('n', 90) }));
          }
          return Promise.all(writes);
        }).then(function(){
          var inst1 = Radisk.has[dir];
          expect(!inst1.corrupted || inst1.corrupted.totalCorrupted === 0).to.be(true);
          delete Radisk.has[dir];
          var gun2 = openGun(opts);
          return readOne(gun2, 'p23', function(d){ return d.name === 'Person_23'; }).then(function(){
            var rc = Promise.resolve();
            for(var w = 0; w < 6; w++){
              (function(wi){
                rc = rc.then(function(){
                  return readOne(gun2, 'nl' + pad2(wi), function(d){ return d.idx === wi && !!d.pad; });
                });
              }(w));
            }
            return rc;
          });
        }).then(function(){
          delete Radisk.has[dir];
          runEra(idx + 1);
        }).catch(function(err){
          delete Radisk.has[dir];
          done(err);
        });
      }
      runEra(0);
    });

    it('survives corrupted %1C directory and corrupted chunk across all 5 versions without store.list (RindexedDB mode)', function(done){
      if(!SNAPSHOTS){ return done(); }
      var dirKey = encodeURIComponent(String.fromCharCode(28));

      function runCorruptNoList(idx){
        if(idx >= ALL_ERAS.length){ return done(); }
        var era = ALL_ERAS[idx];
        var isRad = ('0.2019.627' === era);
        var snap = getSnapshot(era);
        var raw = cloneFiles(snap.files);
        raw[dirKey] = isRad ? (String.fromCharCode(31) + '+-5#bad') : '{broken_dir_nolist';
        var dataKeys = Object.keys(raw).filter(function(k){ return k !== dirKey && k !== '!' && 0 !== k.indexOf('~'); }).sort();
        var badChunkKey = dataKeys[Math.min(2, dataKeys.length - 1)];
        raw[badChunkKey] = isRad ? '' : '{broken_chunk_nolist';
        var store = makeNoListStore(raw);
        var dir = 'rad_mig_nolist_corrupt_' + era.replace(/[^a-z0-9]/gi, '_') + '_' + (++memSeq);
        var opts = { file: dir, chunk: 1024, until: 1, store: store, rfs: false, radisk: true, localStorage: false, multicast: false, axe: false, peers: [], corruptedFile: false };
        var gun1 = openGun(opts);
        readOne(gun1, 'config/app', function(d){ return d.theme === 'dark'; }).catch(function(){
          // %1C could not rebuild without list(), so old chunks may not be indexed; verify crash immunity & fresh writes
        }).then(function(){
          return new Promise(function(res){
            var inst = Radisk.has[dir];
            inst(decodeURIComponent(badChunkKey) + '_probe', function(){
              expect(inst.corrupted).to.be.ok();
              expect(inst.corrupted.totalCorrupted > 0).to.be(true);
              res();
            });
          });
        }).then(function(){
          return putAck(gun1, 'nolist_fresh_' + idx, { ok: 'yes', num: 42 + idx });
        }).then(function(){
          delete Radisk.has[dir];
          var gun2 = openGun(opts);
          return readOne(gun2, 'nolist_fresh_' + idx, function(d){ return d.ok === 'yes' && d.num === 42 + idx; });
        }).then(function(){
          delete Radisk.has[dir];
          runCorruptNoList(idx + 1);
        }).catch(function(err){
          delete Radisk.has[dir];
          done(err);
        });
      }
      runCorruptNoList(0);
    });

    it('accumulates old_*_corrupted across 3 restarts and preserves tombstones across all 5 versions', function(done){
      if(!SNAPSHOTS){ return done(); }

      function runLifecycle(era){
        var dirKey = encodeURIComponent(String.fromCharCode(28));
        var snap = getSnapshot(era);
        var pool = Object.keys(snap.files).filter(function(k){
          return k !== dirKey && k !== '!' && k.indexOf('~') !== 0 && k.indexOf('p') === 0;
        }).sort();
        expect(pool.length >= 2).to.be(true);
        var fileA = pool[Math.min(pool.length - 2, 2)];
        var fileB = pool[Math.min(pool.length - 1, 6)];
        var probeA = decodeURIComponent(fileA) + '_probe';
        var probeB = decodeURIComponent(fileB) + '_probe';
        var keyA = decodeURIComponent(fileA);
        var keyB = decodeURIComponent(fileB);

        var env = setupSnapshotEnv(era, function(f){
          f[fileA] = (era === '0.2019.627') ? (String.fromCharCode(31) + '+-5#bad') : '{corrupt_a';
        });
        var tcAfterR1 = 0;

        // Restart 1: corrupt fileA -> quarantined + tombstoned 0 in %1C
        var gun1 = openGun(env.gunOpts());
        return readOne(gun1, 'config/app', function(d){ return d.theme === 'dark'; }).then(function(){
          return new Promise(function(res){
            var inst1 = Radisk.has[env.dir];
            inst1(probeA, function(){
              var rep1 = env.assertCorruptFileExists(true);
              if(rep1){
                expect(rep1.restarts).to.be(1);
                expect(rep1.corrupted[keyA]).to.be.ok();
              }
              expect(inst1.corrupted.restarts).to.be(1);
              expect(inst1.corrupted.corrupted[keyA]).to.be.ok();
              tcAfterR1 = inst1.corrupted.totalCorrupted;
              expect(tcAfterR1 > 0).to.be(true);
              res();
            });
          });
        }).then(function(){
          // Restart 2: no new corruption -> tombstoned fileA stays 0, totalCorrupted does NOT increase
          resetInstanceCache(env.dir);
          var gun2 = openGun(env.gunOpts());
          return readOne(gun2, 'config/app', function(d){ return d.theme === 'dark'; }).then(function(){
            return putAck(gun2, 'r2_new', { stage: 2 });
          }).then(function(){
            return new Promise(function(res){
              var inst2 = Radisk.has[env.dir];
              inst2(probeA, function(){
                expect(inst2.list(keyA)).to.be(0);
                var rep2 = env.assertCorruptFileExists(true);
                if(rep2){ expect(rep2.totalCorrupted).to.be(tcAfterR1); }
                if(inst2.corrupted){ expect(inst2.corrupted.totalCorrupted).to.be(tcAfterR1); }
                res();
              });
            });
          });
        }).then(function(){
          // Restart 3: corrupt fileB -> both fileA and fileB entries retained, restarts === 2
          if(!isBrowser){
            fsMod.writeFileSync(pathMod.join(env.dir, fileB), (era === '0.2019.627') ? '' : '{corrupt_b', 'utf8');
          }
          resetInstanceCache(env.dir);
          var gun3 = openGun(env.gunOpts());
          return readOne(gun3, 'r2_new', function(d){ return d.stage === 2; }).then(function(){
            return new Promise(function(res){
              var inst3 = Radisk.has[env.dir];
              if(isBrowser){
                inst3.corrupt(keyB, 'corrupt_b_browser', { keep: true });
                var repB = env.assertCorruptFileExists(true);
                if(repB){
                  expect(repB.restarts).to.be(2);
                  expect(repB.totalCorrupted > tcAfterR1).to.be(true);
                  expect(repB.corrupted[keyA]).to.be.ok();
                  expect(repB.corrupted[keyB]).to.be.ok();
                }
                res();
                return;
              }
              inst3(probeB, function(){
                var rep3 = env.assertCorruptFileExists(true);
                expect(rep3.restarts).to.be(2);
                expect(rep3.totalCorrupted > tcAfterR1).to.be(true);
                expect(rep3.corrupted[keyA]).to.be.ok();
                expect(rep3.corrupted[keyB]).to.be.ok();
                res();
              });
            });
          });
        }).then(function(){
          env.cleanUp();
        }, function(err){
          env.cleanUp();
          throw err;
        });
      }

      var chain = Promise.resolve();
      for(var ei = 0; ei < ALL_ERAS.length; ei++){
        (function(era){
          chain = chain.then(function(){ return runLifecycle(era); });
        }(ALL_ERAS[ei]));
      }
      chain.then(function(){ done(); }, done);
    });

    it('mirrors corruption stats into lib/stats.js stay.old_radata_corrupted across all 5 versions in Node', function(done){
      if(isBrowser || !SNAPSHOTS){ return done(); }
      var repoRoot = pathMod.resolve(__dirname, '../..');
      var tmpParent = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'rad-stats-wrap-'));
      var entries = [];
      var cleanupFiles = [];

      for(var ei = 0; ei < ALL_ERAS.length; ei++){
        var era = ALL_ERAS[ei];
        var safe = era.replace(/[^a-z0-9]/gi, '_');
        var baseName = 'radmigstats_' + process.pid + '_' + (++memSeq) + '_' + safe;
        var dataDir = pathMod.join(tmpParent, baseName);
        var statsFile = pathMod.join(repoRoot, 'stats.' + baseName);
        var cPath = pathMod.join(tmpParent, 'old_' + baseName + '_corrupted');
        cleanupFiles.push(statsFile);
        cleanupFiles.push(cPath);
        fsMod.mkdirSync(dataDir);
        var files = cloneFiles(getSnapshot(era).files);
        var pool = Object.keys(files).filter(function(k){ return k !== '%1C' && k !== '!' && k.indexOf('p') === 0; }).sort();
        var badChunk = pool[Math.min(2, pool.length - 1)];
        files[badChunk] = (era === '0.2019.627') ? (String.fromCharCode(31) + '+-5#bad') : '{corrupt_for_stats';
        var fKeys = Object.keys(files);
        for(var fk = 0; fk < fKeys.length; fk++){
          fsMod.writeFileSync(pathMod.join(dataDir, fKeys[fk]), files[fKeys[fk]], 'utf8');
        }
        entries.push({
          era: era,
          dataDir: dataDir,
          badProbe: decodeURIComponent(badChunk) + '_probe',
          statsFile: statsFile
        });
      }

      var script = [
        'var fs = require("fs");',
        'var repoRoot = process.argv[1];',
        'var entries = JSON.parse(process.argv[2]);',
        'var Gun = require(require("path").join(repoRoot, "index.js"));',
        'var Radisk = require(require("path").join(repoRoot, "lib", "radisk.js"));',
        'var readyCount = 0;',
        'entries.forEach(function(item){',
        '  var gun = Gun({ file: item.dataDir, chunk: 1024, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
        '  var inst = Radisk.has[item.dataDir];',
        '  gun.get("config/app").on(function(d, k, m, ev){',
        '    if(!d || d.theme !== "dark"){ return }',
        '    ev && ev.off();',
        '    inst(item.badProbe, function(){ readyCount++; });',
        '  });',
        '});',
        'var tries = 0;',
        'var iv = setInterval(function(){',
        '  tries++;',
        '  var ok = 0;',
        '  for(var i = 0; i < entries.length; i++){',
        '    var sf = entries[i].statsFile;',
        '    if(fs.existsSync(sf)){',
        '      try{',
        '        var st = JSON.parse(fs.readFileSync(sf, "utf8"));',
        '        if(st && st.stay && st.stay.old_radata_corrupted && st.stay.old_radata_corrupted.totalCorrupted >= 1){ ok++; }',
        '      }catch(e){}',
        '    }',
        '  }',
        '  if(ok === entries.length){',
        '    clearInterval(iv);',
        '    console.log("STATS_ALL_MIRROR_OK:" + ok);',
        '    process.exit(0);',
        '    return;',
        '  }',
        '  if(tries > 80){ clearInterval(iv); console.error("MIRROR_TIMEOUT:" + ok + "/" + entries.length + " ready=" + readyCount); process.exit(2); }',
        '}, 200);'
      ].join('\n');

      execFileFn(process.execPath, ['-e', script, repoRoot, JSON.stringify(entries)], {
        cwd: tmpParent,
        encoding: 'utf8',
        timeout: 22000
      }, function(err, stdout, stderr){
        rmTree(tmpParent);
        for(var ci = 0; ci < cleanupFiles.length; ci++){
          try{ if(fsMod.existsSync(cleanupFiles[ci])){ fsMod.unlinkSync(cleanupFiles[ci]); } }catch(e){}
        }
        if(err){
          done(new Error('Stats mirror child failed: ' + (stderr || stdout || err.message)));
          return;
        }
        expect(stdout.indexOf('STATS_ALL_MIRROR_OK:' + ALL_ERAS.length) !== -1).to.be(true);
        done();
      });
    });
  });

  describe('SIGKILL & SIGTERM crash durability (active version & mid-upgrade across all versions)', function(){
    this.timeout(1000 * 60);

    function runChildWithSignal(script, env, signal, killAfterGoMs){
      return new Promise(function(resolve){
        var child = spawnFn(process.execPath, ['-e', script], {
          env: Object.assign({}, process.env, env),
          stdio: ['ignore', 'pipe', 'pipe']
        });
        var out = '', err = '', armed = false, timer = null;
        var safety = setTimeout(function(){
          try{ child.kill('SIGKILL'); }catch(e){}
        }, 9000);
        child.stdout.on('data', function(d){
          out += d;
          if(!armed && null !== killAfterGoMs && undefined !== killAfterGoMs && out.indexOf('GO_WRITE') !== -1){
            armed = true;
            timer = setTimeout(function(){
              try{ child.kill(signal || 'SIGKILL'); }catch(e){}
            }, killAfterGoMs);
          }
        });
        child.stderr.on('data', function(d){ err += d; });
        child.on('exit', function(code, sig){
          clearTimeout(safety);
          if(timer){ clearTimeout(timer); }
          resolve({ code: code, sig: sig, out: out, err: err, armed: armed });
        });
      });
    }

    it('survives repeated mid-split SIGKILL and SIGTERM crashes on current active version (migrate on & off)', function(done){
      if(isBrowser){ return done(); }
      var repoRoot = pathMod.resolve(__dirname, '../..');
      var tmpRoot = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'rad-active-sigkill-'));
      var finished = false;
      function finish(err){
        if(finished){ return }
        finished = true;
        rmTree(tmpRoot);
        done(err);
      }

      var writerScript = [
        'var fs = require("fs");',
        'var Gun = require(process.env.REPO);',
        'var gun = Gun({ file: process.env.DIR, radisk: true, localStorage: false, multicast: false, axe: false, chunk: 600, until: 1, migrate: process.env.MIG !== "0" });',
        'var prefix = process.env.PREFIX, waves = +process.env.WAVES, per = +process.env.PER, log = process.env.LOG;',
        'var total = waves * per, doneCount = 0;',
        'process.stdout.write("GO_WRITE\\n");',
        'function fireWave(w){',
        '  for(var i = 0; i < per; i++){',
        '    (function(idx){',
        '      var id = prefix + "w" + w + "_" + ("000" + idx).slice(-3);',
        '      var val = "v_" + id + "_" + new Array(45).join("x");',
        '      gun.get(id).put({ v: val, n: idx, w: w }, function(ack){',
        '        if(ack && !ack.err){',
        '          fs.appendFileSync(log, id + "\\n");',
        '          if(++doneCount === total){ console.log("ALL_ACKED " + doneCount); process.exit(0); }',
        '        }',
        '      });',
        '    }(i));',
        '  }',
        '  if(w + 1 < waves){ setTimeout(function(){ fireWave(w + 1); }, 8); }',
        '}',
        'fireWave(0);'
      ].join('\n');

      var verifyScript = [
        'var fs = require("fs");',
        'var Gun = require(process.env.REPO);',
        'var gun = Gun({ file: process.env.DIR, radisk: true, localStorage: false, multicast: false, axe: false, chunk: 600, until: 1, migrate: process.env.MIG !== "0" });',
        'var rawIds = fs.readFileSync(process.env.LOG, "utf8").trim().split("\\n").filter(Boolean);',
        'var seen = {}, list = [];',
        'for(var i = 0; i < rawIds.length; i++){ if(!seen[rawIds[i]]){ seen[rawIds[i]] = 1; list.push(rawIds[i]); } }',
        'var left = list.length, miss = 0;',
        'if(!left){ console.log("VERIFIED 0 0"); process.exit(0); }',
        'var to = setTimeout(function(){ console.error("VERIFY_TIMEOUT left=" + left); process.exit(2); }, 5000);',
        'list.forEach(function(id){',
        '  gun.get(id).once(function(d){',
        '    if(!d || "string" !== typeof d.v || 0 !== d.v.indexOf("v_" + id + "_")){ miss++; }',
        '    if(--left === 0){ clearTimeout(to); console.log("VERIFIED " + list.length + " " + miss); process.exit(miss ? 1 : 0); }',
        '  });',
        '});'
      ].join('\n');

      var sweepScript = [
        'var Gun = require(process.env.REPO);',
        'var souls = JSON.parse(process.env.SOULS);',
        'var gun = Gun({ file: process.env.DIR, radisk: true, localStorage: false, multicast: false, axe: false, chunk: 600, until: 1 });',
        'var left = souls.length;',
        'if(!left){ process.exit(0); }',
        'var to = setTimeout(function(){ process.exit(2); }, 5000);',
        'souls.forEach(function(s){',
        '  gun.get(s).put({ _sweep: 1 }, function(ack){',
        '    if(ack && ack.err){ clearTimeout(to); process.exit(1); return }',
        '    if(--left === 0){ setTimeout(function(){ clearTimeout(to); console.log("SWEEP_OK"); process.exit(0); }, 80); }',
        '  });',
        '});'
      ].join('\n');

      function runMode(migFlag){
        var modeDir = pathMod.join(tmpRoot, 'mode_mig_' + migFlag);
        var dataDir = pathMod.join(modeDir, 'data');
        var ackLog = pathMod.join(modeDir, 'acked.txt');
        var cPath = pathMod.join(modeDir, 'old_data_corrupted');
        fsMod.mkdirSync(modeDir, { recursive: true });
        fsMod.writeFileSync(ackLog, '');

        return runChildWithSignal(writerScript, {
          REPO: repoRoot, DIR: dataDir, PREFIX: 'base_', WAVES: '2', PER: '20', LOG: ackLog, MIG: migFlag
        }, null, null).then(function(baseRes){
          expect(baseRes.code).to.be(0);
          var rounds = ('1' === migFlag) ? 8 : 6;
          var sigkilled = 0, sigtermed = 0;

          function nextRound(r){
            if(r >= rounds){
              return Promise.resolve().then(function(){
                expect(sigkilled > 0).to.be(true);
                expect(fsMod.existsSync(cPath)).to.be(false);
                if('1' !== migFlag){ return }

                var afterInitAudit = auditNodeDir(dataDir);
                expect(afterInitAudit.orphans).to.be(0);
                expect(afterInitAudit.unparsable).to.be(0);

                var sweepSouls = [], seenSoul = {};
                var files = fsMod.readdirSync(dataDir).sort();
                for(var fi = 0; fi < files.length; fi++){
                  var fn = files[fi];
                  if('%1C' === fn || '.' === fn[0] || '.tmp' === fn.slice(-4)){ continue }
                  var firstSoul = null;
                  walkRawFileKeys(fsMod.readFileSync(pathMod.join(dataDir, fn), 'utf8'), function(v, k){
                    if(firstSoul){ return true }
                    var s = k.split(String.fromCharCode(27))[0];
                    if(s && !seenSoul[s]){ firstSoul = s; seenSoul[s] = 1; }
                  });
                  if(firstSoul){ sweepSouls.push(firstSoul); }
                }

                return runChildWithSignal(sweepScript, {
                  REPO: repoRoot, DIR: dataDir, SOULS: JSON.stringify(sweepSouls)
                }, null, null).then(function(swRes){
                  expect(swRes.code).to.be(0);
                  var sweepAudit = auditNodeDir(dataDir);
                  expect(sweepAudit.unparsable).to.be(0);
                  expect(sweepAudit.orphans).to.be(0);
                  expect(sweepAudit.mislocatedKeys).to.be(0);
                  expect(sweepAudit.duplicateKeys).to.be(0);
                  expect(fsMod.existsSync(cPath)).to.be(false);
                  return runChildWithSignal(verifyScript, {
                    REPO: repoRoot, DIR: dataDir, LOG: ackLog, MIG: migFlag
                  }, null, null).then(function(fv){
                    expect(fv.code).to.be(0);
                  });
                });
              });
            }

            var sig = (r % 4 === 3) ? 'SIGTERM' : 'SIGKILL';
            var delay = 2 + ((r * 6) % 24);
            return runChildWithSignal(writerScript, {
              REPO: repoRoot, DIR: dataDir, PREFIX: 'r' + r + '_', WAVES: '6', PER: '20', LOG: ackLog, MIG: migFlag
            }, sig, delay).then(function(cRes){
              if('SIGKILL' === cRes.sig){ sigkilled++; }
              if('SIGTERM' === cRes.sig){ sigtermed++; }
              var a = auditNodeDir(dataDir);
              expect(a.unparsable).to.be(0);
              return runChildWithSignal(verifyScript, {
                REPO: repoRoot, DIR: dataDir, LOG: ackLog, MIG: migFlag
              }, null, null);
            }).then(function(vRes){
              expect(vRes.code).to.be(0);
              return nextRound(r + 1);
            });
          }

          return nextRound(0);
        });
      }

      runMode('1').then(function(){
        return runMode('0');
      }).then(function(){
        finish();
      }).catch(finish);
    });

    it('survives mid-upgrade SIGKILL crashes across all 8 historical snapshots and old2020json', function(done){
      if(isBrowser || !SNAPSHOTS){ return done(); }
      var repoRoot = pathMod.resolve(__dirname, '../..');
      var upgTmp = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'rad-upg-sigkill-'));
      var snapNames = HISTORICAL_ERAS.concat(DIRTY_ERAS).concat(['old2020json']);
      var finished = false;
      function finish(err){
        if(finished){ return }
        finished = true;
        rmTree(upgTmp);
        done(err);
      }

      var upgWriter = [
        'var Gun = require(process.env.REPO);',
        'var gun = Gun({ file: process.env.DIR, radisk: true, localStorage: false, multicast: false, axe: false, chunk: +process.env.CHUNK, until: 1 });',
        'var ids = JSON.parse(process.env.IDS);',
        'process.stdout.write("GO_WRITE\\n");',
        'ids.forEach(function(id){ gun.get(id).put({ _sig: +process.env.ROUND }); });',
        'for(var i = 0; i < 30; i++){',
        '  gun.get("upg_" + process.env.ROUND + "_" + i).put({ seq: i, pad: new Array(40).join("z") });',
        '}'
      ].join('\n');

      var upgVerify = [
        'var assert = require("assert");',
        'var Gun = require(process.env.REPO);',
        'var gun = Gun({ file: process.env.DIR, radisk: true, localStorage: false, multicast: false, axe: false, chunk: +process.env.CHUNK, until: 1 });',
        'var spec = JSON.parse(process.env.SPEC);',
        'var ids = spec.ids, left = ids.length, miss = 0;',
        'var extraCheck = (spec.kind === "standard" || spec.kind === "old2020json") ? 1 : 0;',
        'var totalWait = left + extraCheck;',
        'var to = setTimeout(function(){ console.error("UPG_VERIFY_TIMEOUT left=" + totalWait); process.exit(2); }, 6000);',
        'function hit(ok){',
        '  if(!ok){ miss++; }',
        '  if(--totalWait === 0){ clearTimeout(to); console.log("UPG_VERIFIED " + miss); process.exit(miss ? 1 : 0); }',
        '}',
        'ids.forEach(function(id){',
        '  var answered = false;',
        '  gun.get(id).on(function(d, k, m, ev){',
        '    if(answered || !d){ return }',
        '    if(spec.kind === "old2020json"){ if(d.paste === "hello world!!!"){ answered = true; ev && ev.off(); hit(true); } return }',
        '    if("string" === typeof d.name){ answered = true; ev && ev.off(); hit(true); }',
        '  });',
        '});',
        'if(extraCheck){',
        '  var eAns = false;',
        '  if(spec.kind === "standard"){',
        '    gun.get("config/app").on(function(d, k, m, ev){ if(!eAns && d && d.era === spec.era && d.theme === "dark"){ eAns = true; ev && ev.off(); hit(true); } });',
        '  } else {',
        '    gun.get("#").on(function(d, k, m, ev){ if(!eAns && d && d["uU0nuZNNPgilLlLX2n2r+sSE7+N6U4DukIj3rOLvzek="] === "hello world"){ eAns = true; ev && ev.off(); hit(true); } });',
        '  }',
        '}'
      ].join('\n');

      function runSnap(si){
        if(si >= snapNames.length){ return Promise.resolve(); }
        var name = snapNames[si];
        var snap = getSnapshot(name);
        var meta = snap.meta;
        var caseDir = pathMod.join(upgTmp, 'case_' + si);
        var dataDir = pathMod.join(caseDir, 'data');
        var cPath = pathMod.join(caseDir, 'old_data_corrupted');
        fsMod.mkdirSync(dataDir, { recursive: true });
        var fKeys = Object.keys(snap.files);
        for(var fk = 0; fk < fKeys.length; fk++){
          fsMod.writeFileSync(pathMod.join(dataDir, fKeys[fk]), snap.files[fKeys[fk]], 'utf8');
        }

        var ids = [];
        if('standard' === meta.kind){
          for(var pi = 0; pi < meta.count; pi++){ ids.push('p' + pad2(pi)); }
        } else if('dirty' === meta.kind){
          ids = meta.persistedNodeIds.slice();
        } else {
          ids = ['test'];
        }
        var chunkSz = meta.chunk || 600;
        var kills = 0;

        function killRound(r){
          if(r >= 2){ return Promise.resolve(); }
          return runChildWithSignal(upgWriter, {
            REPO: repoRoot, DIR: dataDir, CHUNK: String(chunkSz), ROUND: String(r), IDS: JSON.stringify(ids)
          }, 'SIGKILL', 3 + r * 10).then(function(res){
            if('SIGKILL' === res.sig){ kills++; }
            return killRound(r + 1);
          });
        }

        return killRound(0).then(function(){
          expect(kills > 0).to.be(true);
          var a = auditNodeDir(dataDir);
          expect(a.unparsable).to.be(0);
          return runChildWithSignal(upgVerify, {
            REPO: repoRoot,
            DIR: dataDir,
            CHUNK: String(chunkSz),
            SPEC: JSON.stringify({ kind: meta.kind, era: meta.era, ids: ids })
          }, null, null);
        }).then(function(vRes){
          expect(vRes.code).to.be(0);
          if(!meta.unparsableFiles || !meta.unparsableFiles.length){
            expect(fsMod.existsSync(cPath)).to.be(false);
          }
          return runSnap(si + 1);
        });
      }

      runSnap(0).then(function(){ finish(); }).catch(finish);
    });
  });

  describe('Legacy dot-prefix encoding survival & migration (%2E)', function(){
    this.timeout(1000 * 15);

    function resetStore(dir){
      if(Radisk.has){ delete Radisk.has[dir]; }
      if(!isBrowser && RFSMod && RFSMod.stores){ delete RFSMod.stores[dir]; }
    }

    function radProm(rad, key){
      return new Promise(function(resolve, reject){
        rad(key, function(err, val){
          if(err){ return reject(new Error(String(err))); }
          resolve(val);
        });
      });
    }

    it('survives, migrates, and quarantines legacy dot-prefixed chunk files (.foo, .rad, ., ..) under %2E encoding', function(done){
      var dirKey = encodeURIComponent(String.fromCharCode(28));
      var sep = String.fromCharCode(31);
      var rad2019Chunk = sep + '+0' + sep + '#' + sep + '".rad2019_k' + sep + ':' + sep + '"dot_rad_ok' + sep + '\n';
      var tmpDirs = [];

      function cleanAll(){
        for(var i = 0; i < tmpDirs.length; i++){
          rmTree(tmpDirs[i]);
        }
      }

      (async function(){
        // 1-4: Real filesystem (rfs) survival, eager migration, %1C loss recovery, idempotency, quarantine, and migrate:false
        if(!isBrowser){
          var dotTmp = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'rad-dot-mig-'));
          tmpDirs.push(dotTmp);
          var dataDir = pathMod.join(dotTmp, 'data');
          fsMod.mkdirSync(dataDir, { recursive: true });
          fsMod.writeFileSync(pathMod.join(dataDir, dirKey), JSON.stringify({
            '!': { '': 1 },
            '.alpha': { '': 1 },
            '.rad2019': { '': 1 },
            '.bad': { '': 1 }
          }));
          fsMod.writeFileSync(pathMod.join(dataDir, '!'), JSON.stringify({ '!ok': { '': 'root_ok' } }));
          fsMod.writeFileSync(pathMod.join(dataDir, '.alpha'), JSON.stringify({ '.alpha_k': { '': 'dot_json_ok' } }));
          fsMod.writeFileSync(pathMod.join(dataDir, '.rad2019'), rad2019Chunk);
          fsMod.writeFileSync(pathMod.join(dataDir, '.bad'), '{broken_dot_json');

          resetStore(dataDir);
          var opt1 = { file: dataDir, chunk: 500, until: 1 };
          opt1.store = RFSMod(opt1);
          var rad1 = Radisk(opt1);

          expect(await radProm(rad1, '!ok')).to.be('root_ok');
          expect(await radProm(rad1, '.alpha_k')).to.be('dot_json_ok');
          expect(await radProm(rad1, '.rad2019_k')).to.be('dot_rad_ok');
          expect(await radProm(rad1, '.bad_k')).to.be(undefined);

          expect(fsMod.existsSync(pathMod.join(dataDir, '%2Ealpha'))).to.be(true);
          expect(fsMod.existsSync(pathMod.join(dataDir, '%2Erad2019'))).to.be(true);
          expect(fsMod.existsSync(pathMod.join(dataDir, '%2Ebad'))).to.be(false);
          expect(rad1.corrupted).to.be.ok();
          expect(rad1.corrupted.repaired['.alpha']).to.be.ok();
          expect(rad1.corrupted.repaired['.rad2019']).to.be.ok();
          expect(rad1.corrupted.corrupted['.bad']).to.be.ok();
          expect(rad1.corrupted.corrupted['.bad'].quarantined).to.be.ok();
          expect(fsMod.readFileSync(rad1.corrupted.corrupted['.bad'].quarantined, 'utf8')).to.be('{broken_dot_json');

          // 2. Cold restart after corrupting %1C: migrated %2E* chunks survive store.list + rebuildDir
          resetStore(dataDir);
          fsMod.writeFileSync(pathMod.join(dataDir, dirKey), '{corrupt_dir');
          var opt2 = { file: dataDir, chunk: 500, until: 1 };
          opt2.store = RFSMod(opt2);
          var rad2 = Radisk(opt2);

          expect(await radProm(rad2, '.alpha_k')).to.be('dot_json_ok');
          expect(await radProm(rad2, '.rad2019_k')).to.be('dot_rad_ok');
          expect(await radProm(rad2, '!ok')).to.be('root_ok');

          // 3. Idempotent second restart: no redundant repair increment for already-migrated %2Ealpha
          resetStore(dataDir);
          var opt3 = { file: dataDir, chunk: 500, until: 1 };
          opt3.store = RFSMod(opt3);
          var rad3 = Radisk(opt3);
          expect(await radProm(rad3, '.alpha_k')).to.be('dot_json_ok');
          expect(rad3.corrupted).to.be(undefined);
          var persistedRep = JSON.parse(fsMod.readFileSync(pathMod.join(dotTmp, 'old_data_corrupted'), 'utf8'));
          expect(persistedRep.repaired['.alpha'].count).to.be(1);
          expect(persistedRep.repaired['.rad2019'].count).to.be(1);
          resetStore(dataDir);

          // 4. opt.migrate: false must disable migration cleanly without crashing or writing %2Ero while healthy chunks read
          var roTmp = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'rad-dot-ro-'));
          tmpDirs.push(roTmp);
          var roDir = pathMod.join(roTmp, 'data');
          fsMod.mkdirSync(roDir, { recursive: true });
          fsMod.writeFileSync(pathMod.join(roDir, dirKey), JSON.stringify({ '!': { '': 1 }, '.ro': { '': 1 } }));
          fsMod.writeFileSync(pathMod.join(roDir, '!'), JSON.stringify({ '!ok': { '': 'ro_healthy' } }));
          fsMod.writeFileSync(pathMod.join(roDir, '.ro'), JSON.stringify({ '.ro_k': { '': 'ro_ok' } }));
          resetStore(roDir);
          var optRo = { file: roDir, chunk: 500, until: 1, migrate: false };
          optRo.store = RFSMod(optRo);
          var radRo = Radisk(optRo);
          expect(radRo.mig).to.not.be.ok();
          expect(await radProm(radRo, '!ok')).to.be('ro_healthy');
          expect(await radProm(radRo, '.ro_k')).to.be(undefined);
          expect(fsMod.existsSync(pathMod.join(roDir, '%2Ero'))).to.be(false);
          resetStore(roDir);

          // 5a. rfs with missing '.' entry in %1C must not fail with Invalid file name!
          var missingDotTmp = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'rad-dot-miss-'));
          tmpDirs.push(missingDotTmp);
          var mdDir = pathMod.join(missingDotTmp, 'data');
          fsMod.mkdirSync(mdDir, { recursive: true });
          fsMod.writeFileSync(pathMod.join(mdDir, dirKey), JSON.stringify({ '!': { '': 1 }, '.': { '': 1 } }));
          fsMod.writeFileSync(pathMod.join(mdDir, '!'), JSON.stringify({ '!k': { '': 'ok_after_dot' } }));
          resetStore(mdDir);
          var optMd = { file: mdDir, chunk: 500, until: 1 };
          optMd.store = RFSMod(optMd);
          var radMd = Radisk(optMd);
          expect(await radProm(radMd, '.')).to.be(undefined);
          expect(await radProm(radMd, '!k')).to.be('ok_after_dot');
          resetStore(mdDir);
        }

        // 5b. Non-FS / browser store with literal '.' and '..' legacy chunks
        var raw = Object.create(null);
        raw[dirKey] = JSON.stringify({ '!': { '': 1 }, '.': { '': 1 }, '..': { '': 1 } });
        raw['!'] = JSON.stringify({ '!a': { '': 'ok' } });
        raw['.'] = JSON.stringify({ '.': { '': 'single_dot_ok' } });
        raw['..'] = JSON.stringify({ '..': { '': 'double_dot_ok' } });
        var memName = 'rad_dot_mem_' + (+new Date);
        delete Radisk.has[memName];
        var memStore = {
          get: function(f, cb){ setTimeout(function(){ cb(null, raw[f]); }, 1); },
          put: function(f, d, cb){ setTimeout(function(){ raw[f] = d; cb(null, 1); }, 1); },
          list: function(cb){ Object.keys(raw).forEach(function(k){ cb(k); }); cb(); }
        };
        var radMem = Radisk({ file: memName, chunk: 500, until: 1, store: memStore, corruptedFile: false });
        expect(await radProm(radMem, '.')).to.be('single_dot_ok');
        expect(await radProm(radMem, '..')).to.be('double_dot_ok');
        expect(raw['%2E']).to.be.ok(); // '.' -> %2E (leading dot escaped)
        expect(raw['%2E%2E']).to.be.ok(); // handles lib/radisk.js#29 : '..' -> %2E%2E (case-safe codec also escapes the TRAILING dot; Windows strips trailing dots/spaces, so 'foo.'/'..' would otherwise collide)
        delete Radisk.has[memName];
      }()).then(function(){
        cleanAll();
        done();
      }, function(err){
        cleanAll();
        done(err);
      });
    });

    it('heals, merges (respecting HAM state), and cleans up .tmp files in both current folder and parent folder', function(done){
      if(isBrowser){ return done(); }
      var tmpRoot = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'rad-tmp-heal-'));
      var dataDir = pathMod.join(tmpRoot, 'data');
      fsMod.mkdirSync(dataDir, { recursive: true });
      var dirKey = encodeURIComponent(String.fromCharCode(28));

      (async function(){
        // Committed disk state in dataDir
        var baseTree = Radix();
        baseTree('k_newer_in_tmp', { ':': 'older_on_disk', '>': 100 });
        baseTree('k_stale_in_tmp', { ':': 'newer_on_disk', '>': 150 });
        fsMod.writeFileSync(pathMod.join(dataDir, dirKey), JSON.stringify({ '!': { '': 1 } }));
        fsMod.writeFileSync(pathMod.join(dataDir, '!'), JSON.stringify(baseTree.$));

        // 1. Valid & broken .tmp files ONE FOLDER UP (tmpRoot = path.dirname(dataDir))
        var parentTmpTree = Radix();
        parentTmpTree('k_from_parent_tmp', { ':': 'healed_parent', '>': 100 });
        parentTmpTree('k_newer_in_tmp', { ':': 'newer_from_tmp', '>': 200 });
        parentTmpTree('k_stale_in_tmp', { ':': 'stale_from_tmp', '>': 50 });
        var pValid = pathMod.join(tmpRoot, 'data-!-a1b.tmp');
        var pBroken = pathMod.join(tmpRoot, 'data-!-bad.tmp');
        var pUnrelated = pathMod.join(tmpRoot, 'otherstore-!-xyz.tmp');
        fsMod.writeFileSync(pValid, JSON.stringify(parentTmpTree.$));
        fsMod.writeFileSync(pBroken, '{half_written_parent');
        fsMod.writeFileSync(pUnrelated, JSON.stringify({ other: { '': 1 } }));

        // 2. Valid & broken .tmp files INSIDE current folder (dataDir)
        var baseTmpTree = Radix();
        baseTmpTree('k_from_base_tmp', { ':': 'healed_base', '>': 120 });
        var bValid = pathMod.join(dataDir, '!-c2d.tmp');
        var bBroken = pathMod.join(dataDir, 'broken_inner.tmp');
        fsMod.writeFileSync(bValid, JSON.stringify(baseTmpTree.$));
        fsMod.writeFileSync(bBroken, '{half_written_base');

        resetStore(dataDir);
        var opt = { file: dataDir, chunk: 500, until: 1 };
        opt.store = RFSMod(opt);
        var rad = Radisk(opt);

        var vParent = await radProm(rad, 'k_from_parent_tmp');
        var vBase = await radProm(rad, 'k_from_base_tmp');
        var vNewer = await radProm(rad, 'k_newer_in_tmp');
        var vStale = await radProm(rad, 'k_stale_in_tmp');

        expect(vParent && vParent[':']).to.be('healed_parent');
        expect(vBase && vBase[':']).to.be('healed_base');
        expect(vNewer && vNewer[':']).to.be('newer_from_tmp');
        expect(vStale && vStale[':']).to.be('newer_on_disk');

        expect(fsMod.existsSync(pValid)).to.be(false);
        expect(fsMod.existsSync(pBroken)).to.be(false);
        expect(fsMod.existsSync(bValid)).to.be(false);
        expect(fsMod.existsSync(bBroken)).to.be(false);
        expect(fsMod.existsSync(pUnrelated)).to.be(true);

        expect(rad.corrupted).to.be.ok();
        expect(rad.corrupted.totalCorrupted).to.be(0);
        expect(rad.corrupted.totalRepaired >= 3).to.be(true);

        // 3. Bursty reads & writes (batch: 1) arriving mid-init while .tmp healing is in flight + mid-heal crash recovery
        resetStore(dataDir);
        var crashTmpTree = Radix();
        crashTmpTree('k_crash_a', { ':': 'from_crash_tmp_a', '>': 300 });
        crashTmpTree('z_crash_b', { ':': 'from_crash_tmp_b', '>': 300 });
        var pCrashTmp = pathMod.join(tmpRoot, 'data-!-cr1.tmp');
        fsMod.writeFileSync(pCrashTmp, JSON.stringify(crashTmpTree.$));

        // Simulate mid-heal write failure on first attempt: .tmp file must NOT be unlinked
        var failOpt = { file: dataDir, chunk: 500, until: 1 };
        var realRfs = RFSMod(failOpt);
        var putCalls = 0;
        failOpt.store = {
          get: realRfs.get,
          list: realRfs.list,
          put: function(f, d, cb){
            if(++putCalls === 1){ return cb('Simulated mid-heal crash/IO failure'); }
            realRfs.put(f, d, cb);
          }
        };
        var radFail = Radisk(failOpt);
        await radProm(radFail, 'k_newer_in_tmp');
        expect(fsMod.existsSync(pCrashTmp)).to.be(true);

        // Next restart with concurrent burst writes (batch: 1) + concurrent reads during .tmp heal
        resetStore(dataDir);
        var burstOpt = { file: dataDir, chunk: 500, until: 5, batch: 1 };
        burstOpt.store = RFSMod(burstOpt);
        var radBurst = Radisk(burstOpt);

        var w1Prom = new Promise(function(resolve, reject){
          radBurst('k_burst_1', { ':': 'burst_v1', '>': 400 }, function(err){ err ? reject(err) : resolve(1); });
        });
        var w2Prom = new Promise(function(resolve, reject){
          setTimeout(function(){
            radBurst('k_burst_2', { ':': 'burst_v2', '>': 401 }, function(err){ err ? reject(err) : resolve(1); });
          }, 0);
        });
        var rCrashAProm = radProm(radBurst, 'k_crash_a');
        var rCrashBProm = radProm(radBurst, 'z_crash_b');

        await Promise.all([w1Prom, w2Prom, rCrashAProm, rCrashBProm]);
        expect((await rCrashAProm)[':']).to.be('from_crash_tmp_a');
        expect((await rCrashBProm)[':']).to.be('from_crash_tmp_b');
        expect((await radProm(radBurst, 'k_burst_1'))[':']).to.be('burst_v1');
        expect((await radProm(radBurst, 'k_burst_2'))[':']).to.be('burst_v2');
        expect(fsMod.existsSync(pCrashTmp)).to.be(false);

        // 4. Real souls/keys/chunk filenames ending in '.tmp' (e.g. 'foo.tmp', '.tmp') must encode to '%2Etmp',
        //    migrate pre-upgrade 'foo.tmp' chunks to 'foo%2Etmp' instead of deleting them, and survive %1C rebuild
        var dotTmpKeyDir = pathMod.join(tmpRoot, 'dot_tmp_keys');
        fsMod.mkdirSync(dotTmpKeyDir, { recursive: true });
        fsMod.writeFileSync(pathMod.join(dotTmpKeyDir, dirKey), JSON.stringify({ '!': { '': 1 }, 'foo.tmp': { '': 1 } }));
        fsMod.writeFileSync(pathMod.join(dotTmpKeyDir, '!'), JSON.stringify({ '!a': { '': 'root_val' } }));
        fsMod.writeFileSync(pathMod.join(dotTmpKeyDir, 'foo.tmp'), JSON.stringify({ 'foo.tmp': { '': 'real_foo_tmp_val' } }));

        resetStore(dotTmpKeyDir);
        var dtkOpt = { file: dotTmpKeyDir, chunk: 12, until: 1 };
        dtkOpt.store = RFSMod(dtkOpt);
        var radDtk = Radisk(dtkOpt);
        expect(await radProm(radDtk, 'foo.tmp')).to.be('real_foo_tmp_val');
        expect(fsMod.existsSync(pathMod.join(dotTmpKeyDir, 'foo%2Etmp'))).to.be(true);

        // Write a new key 'z.tmp' that forces a split creating a new chunk boundary ending in '.tmp'
        await new Promise(function(resolve, reject){
          radDtk('z.tmp', 'new_z_tmp_val', function(err){ err ? reject(err) : resolve(); });
        });
        expect(await radProm(radDtk, 'z.tmp')).to.be('new_z_tmp_val');

        // Corrupt %1C and cold-restart: both 'foo%2Etmp' and 'z%2Etmp' must survive store.list rebuild
        resetStore(dotTmpKeyDir);
        fsMod.writeFileSync(pathMod.join(dotTmpKeyDir, dirKey), '{corrupt_dir');
        var dtkOpt2 = { file: dotTmpKeyDir, chunk: 12, until: 1 };
        dtkOpt2.store = RFSMod(dtkOpt2);
        var radDtk2 = Radisk(dtkOpt2);
        expect(await radProm(radDtk2, 'foo.tmp')).to.be('real_foo_tmp_val');
        expect(await radProm(radDtk2, 'z.tmp')).to.be('new_z_tmp_val');
        resetStore(dotTmpKeyDir);

        // 5. Non-FS / S3-like store where store.list hangs (never calls cb) + custom non-HAM opt.compare hook
        var s3Raw = Object.create(null);
        var s3Tree = Radix();
        s3Tree('k_custom', { val: 'old_custom', ver: 1 });
        s3Tree('z_stray', { val: 'new_stray', ver: 5 });
        var zTree = Radix();
        zTree('z_stray', { val: 'old_stray', ver: 2 });
        s3Raw[dirKey] = JSON.stringify({ '!': { '': 1 }, 'z': { '': 1 } });
        s3Raw['!'] = JSON.stringify(s3Tree.$);
        s3Raw['z'] = JSON.stringify(zTree.$);
        var s3File = 'rad_data_s3_hang_' + (+new Date);
        var s3Store = {
          get: function(f, cb){ setTimeout(function(){ cb(null, s3Raw[f]); }, 1); },
          put: function(f, d, cb){ setTimeout(function(){ s3Raw[f] = d; cb(null, 1); }, 1); },
          list: function(){ /* intentionally never calls cb, like rs3.js when list is disabled/commented */ }
        };
        s3Store.list.wait = 25;
        var radS3 = Radisk({
          file: s3File,
          chunk: 500,
          until: 1,
          store: s3Store,
          corruptedFile: false,
          compare: function(ex, inc){
            if(!ex){ return inc; }
            return (inc && ex && inc.ver > ex.ver) ? inc : ex;
          }
        });
        expect((await radProm(radS3, 'k_custom')).val).to.be('old_custom');
        await new Promise(function(resolve, reject){
          radS3('k_custom', { val: 'updated_custom', ver: 3 }, function(err){ err ? reject(err) : resolve(); });
        });
        expect((await radProm(radS3, 'z_stray')).val).to.be('new_stray');
        resetStore(s3File);

        // 6. Real lib/rs3.js store.list: paginated listObjectsV2, early stop, and error recovery + Radisk %1C rebuild
        if(!isBrowser){
          var RS3 = require('../../lib/rs3');
          var rs3Name = 'rad_data_rs3_' + (+new Date);
          var s3Buckets = Object.create(null);
          s3Buckets[rs3Name + '/!'] = JSON.stringify({ '!s3': { '': 's3_root_ok' } });
          s3Buckets[rs3Name + '/p100'] = JSON.stringify({ 'p100_k': { '': 's3_p100_ok' } });
          s3Buckets[rs3Name + '/p200'] = JSON.stringify({ 'p200_k': { '': 's3_p200_ok' } });
          var listCalls = 0, failListOnce = false;
          var mockS3Client = {
            putObject: function(params, cb){
              s3Buckets[params.Key] = params.Body;
              setTimeout(function(){ cb(null, {}); }, 1);
            },
            getObject: function(params, cb){
              setTimeout(function(){
                if(!Object.prototype.hasOwnProperty.call(s3Buckets, params.Key)){
                  return cb({ code: 'NoSuchKey' });
                }
                cb(null, { Body: s3Buckets[params.Key] });
              }, 1);
            },
            listObjectsV2: function(params, cb){
              listCalls++;
              setTimeout(function(){
                if(failListOnce){
                  failListOnce = false;
                  return cb(new Error('Simulated S3 listObjectsV2 error'));
                }
                if(!params.ContinuationToken){
                  cb(null, {
                    IsTruncated: true,
                    NextContinuationToken: 'page2',
                    Contents: [{ Key: rs3Name + '/!' }, { Key: rs3Name + '/p100' }]
                  });
                } else {
                  cb(null, {
                    IsTruncated: false,
                    Contents: [{ Key: rs3Name + '/p200' }]
                  });
                }
              }, 1);
            }
          };
          var rs3Store = RS3({ file: rs3Name, rfs: false, s3: { bucket: 'test-bucket', s3: mockS3Client } });

          // 6a. Error recovery on store.list: must invoke final cb() and clear queue so next list works
          failListOnce = true;
          var errListed = [];
          await new Promise(function(resolve){
            rs3Store.list(function(key){
              if(!key){ return resolve(); }
              errListed.push(key);
            });
          });
          expect(errListed.length).to.be(0);

          // 6b. Early stop when callback returns truthy on page 1 (must not fetch page 2)
          listCalls = 0;
          var earlyKeys = [];
          await new Promise(function(resolve){
            rs3Store.list(function(key){
              if(key){
                earlyKeys.push(key);
                return true;
              }
            });
            setTimeout(resolve, lag.ms(10));
          });
          expect(earlyKeys).to.eql(['!']);
          expect(listCalls).to.be(1);

          // 6c. Full paginated list rebuilds missing %1C in Radisk across page 1 + page 2
          var radRs3 = Radisk({ file: rs3Name, chunk: 500, until: 1, store: rs3Store, corruptedFile: false });
          expect(await radProm(radRs3, '!s3')).to.be('s3_root_ok');
          expect(await radProm(radRs3, 'p100_k')).to.be('s3_p100_ok');
          expect(await radProm(radRs3, 'p200_k')).to.be('s3_p200_ok');
          if(RS3.stores){ delete RS3.stores[rs3Name]; }
          resetStore(rs3Name);
        }
      }()).then(function(){
        resetStore(dataDir);
        rmTree(tmpRoot);
        done();
      }, function(err){
        resetStore(dataDir);
        rmTree(tmpRoot);
        done(err);
      });
    });
  });

  if(typeof require === 'function' && typeof window === 'undefined'){ require('./unified-migrate.js'); }
}());
