/*
  Unified Multi-Backend Migration, Self-Healing & Corruption Recovery Suite
  (Works in BOTH Node Mocha and Browser Mocha: test/rad/unified.html)

  ==============================================================================
  IMPOSSIBLE TO RECOVER DATA — DOCUMENTED PHYSICAL & CRYPTOGRAPHIC LIMITS
  ==============================================================================
  New Gun (lib/radisk.js + lib/radmigtmp.js + lib/store.js + unified Layer-3
  stores) heals & recovers every deterministically salvageable state from legacy
  releases (0.2019.627 .. 0.2020.1241) while failing CLOSED (quarantining corrupt
  files without collateral data loss). The following 7 categories are
  physically or mathematically IMPOSSIBLE for any storage engine to reconstruct:

  1. Physically truncated, zeroed, or overwritten chunk bytes where no intact
     replica or uncommitted .tmp staging copy exists on disk/S3/OPFS/IDB.
     -> New Gun quarantines the corrupt chunk to old_<name>_corrupted.files/,
        logs it in old_<name>_corrupted, removes the bad entry from %1C, and
        preserves all remaining sibling chunks and future writes cleanly.

  2. Simultaneous loss/corruption of %1C directory index AND a hashed ,~<sha256>
     overflow chunk whose first record cannot be parsed.
     -> Because SHA-256 is one-way, the key boundary cannot be inverted from
        "<prefix>,~<32-hex>" alone. New Gun MUST fail closed (never poisoning %1C
        with the raw hashed filename) and record the unrecoverable chunk.

  3. Un-acknowledged writes held only in volatile RAM before a hard SIGKILL,
     kernel panic, or closed browser tab before reaching storage.
     -> No disk/OPFS/IDB/S3 record was ever emitted to recover.

  4. Pre-upgrade case-insensitive filesystem overwrites already clobbered by an
     older version of Gun (e.g. 0.2020.1241 writing "Foo" then "foo" on macOS
     APFS or Windows NTFS before upgrading).
     -> The OS filesystem already replaced the older inode's bytes before the
        new bijective ,a case-folding codec ran. (Post-upgrade writes are safe.)

  5. Tampered or bit-flipped SEA cryptographic signatures or AES-GCM ciphertexts.
     -> Forging/re-signing without the user's private key is impossible; new Gun
        rejects invalid signatures without crashing healthy peers/accounts.

  6. Orphaned non-root chunks when BOTH %1C is lost/corrupt AND the active
     storage adapter lacks store.list (e.g. standalone RindexedDB in browsers).
     -> Without store.list, unknown IDB keys cannot be enumerated. Stacking
        OPFS or S3 via lib/rfsmix.js provides store.list so %1C can rebuild.

  7. Individual leaf properties inside a chunk whose value AND HAM state '>'
     were overwritten with malformed non-primitive bytes/objects.
     -> lib/store.js skips only the unreadable property (logging it cleanly via
        dare.corrupt) while preserving every healthy sibling property on the node.
  ==============================================================================
*/
;(function(){
  var isBrowser = ('undefined' !== typeof window && 'undefined' !== typeof document);
  var root = isBrowser ? window : global;
  var M = isBrowser ? (root.uni && root.uni.mock) : require('./mock');
  var Gun = M.Gun, Radix = M.Radix, Radisk = M.Radisk, RFS = M.RFS;
  var SNAPSHOTS = isBrowser ? root.GUN_UNIFIED_SNAPSHOTS : require('./unified-snapshots');
  var expect = isBrowser ? root.expect : require('../expect');
  var fsMod = isBrowser ? null : require('fs');
  var pathMod = isBrowser ? null : require('path');
  var osMod = isBrowser ? null : require('os');

  var CLEAN_ERAS = ['0.2019.627', '0.2019.1228', '0.2020.421', '0.2020.1241'];
  var TIMED_ERAS = ['0.2019.627-timed', '0.2019.1228-timed', '0.2020.421-timed', '0.2020.1241-timed'];
  var u;

  function pad2(n){ return (n < 10 ? '0' : '') + n; }
  var hasWebCrypto = M.hasWebCrypto, cleanupStores = M.cleanupStores, openGun = M.openGun;
  var putNode = M.putNode, radCall = M.radCall;
  var storeGet = M.storeGet, storePut = M.storePut, storeDel = M.storeDel, storeMove = M.storeMove, storeListAll = M.storeListAll;
  var asStr = M.asStr, decodeAuditKey = M.decodeAuditKey, walkRawChunk = M.walkRawChunk, activeBackendList = M.activeBackends;
  function nextId(tag){ return M.nextId(tag, 'uni_mig_'); }
  function readNode(gun, soul, check, timeoutMs){ return M.readNode(gun, soul, check, timeoutMs); }
  function createEnv(kind){ return M.createEnv(kind, { pre: 'uni_mig_' }); }

  function auditPartitionMap(rawMap){
    var dirRaw = asStr(rawMap['%1C']), partitions = [];
    if(dirRaw){
      walkRawChunk(dirRaw, function(v, k){ if(v){ partitions.push(k); } });
    }
    partitions.sort();
    var seen = Object.create(null), unparsable = 0, mislocated = 0, duplicates = 0, orphaned = 0;
    var fKeys = Object.keys(rawMap);
    for(var i = 0; i < fKeys.length; i++){
      var fn = fKeys[i], raw = asStr(rawMap[fn]);
      if('%1C' === fn || '.' === fn[0] || '.tmp' === fn.slice(-4)){ continue }
      var bound = decodeAuditKey(fn, raw);
      if('string' !== typeof bound){ unparsable++; continue }
      if('!' !== fn && partitions.length && partitions.indexOf(bound) < 0){ orphaned++; }
      var nextBound = u;
      for(var pi = 0; pi < partitions.length; pi++){
        if(partitions[pi] > bound){ nextBound = partitions[pi]; break; }
      }
      var ok = walkRawChunk(raw, function(val, k){
        if(seen[k]){ duplicates++; }
        seen[k] = fn;
        if(u !== nextBound && k >= nextBound){ mislocated++; }
      });
      if(!ok){ unparsable++; }
    }
    return { unparsable: unparsable, mislocated: mislocated, duplicates: duplicates, orphaned: orphaned };
  }

  function verifyCleanDataset(gun, snap, env){
    var meta = snap.meta, ver = meta.era;
    var USERS = ['Alice', 'Bob', 'Carol', 'Dave', 'Eve', 'Frank', 'Grace', 'Heidi', 'Ivan', 'Jules'];
    var p = Promise.resolve();

    // 1. Todo list items (00..11), updated HAM fields on 00, lists work/home/EmptyList, tombstone null on home.item_11
    p = p.then(function(){
      return readNode(gun, 'todo/item/00', function(d){
        return d.title === 'Task 0 Updated' && d.done === true && d.priority === 3 && d.notes === 'initial-note' && d.order === 0.5 && d.due === null;
      }).then(function(){
        return readNode(gun, 'todo/item/07', function(d){
          return d.title === 'Task 7 (' + ver + ')' && d.done === true && d.priority === 3 && d.order === 7.5;
        });
      }).then(function(){
        return readNode(gun, 'todo/list/work', function(d){
          return !!d.item_00 && !!d.item_05 && d.item_00['#'] === 'todo/item/00';
        });
      }).then(function(){
        return readNode(gun, 'todo/list/home', function(d){
          return !!d.item_06 && !!d.item_10 && d.item_11 === null;
        });
      }).then(function(){
        return readNode(gun, 'todo/list/EmptyList', function(d){
          return d.title === 'Empty' && d.count === 0;
        });
      });
    });

    // 2. Complex social network: MixedCase users, cyclic follows/followers, posts, threaded comments, DMs
    p = p.then(function(){
      var checks = [];
      for(var i = 0; i < USERS.length; i++){
        (function(idx){
          var nm = USERS[idx];
          checks.push(readNode(gun, 'social/u/' + nm, function(d){
            return d.name === nm && d.handle === '@' + nm.toLowerCase() && d.verified === (idx % 2 === 0) && d.score === idx * 10;
          }));
        }(i));
      }
      checks.push(readNode(gun, 'social/follows/Alice', function(d){
        return d.Bob && d.Bob['#'] === 'social/u/Bob' && d.Carol && d.Dave;
      }));
      checks.push(readNode(gun, 'social/followers/Alice', function(d){
        return d.Jules && d.Ivan && d.Heidi;
      }));
      checks.push(readNode(gun, 'social/post/P0', function(d){
        return d.author && d.author['#'] === 'social/u/Alice' && d.likes === 1 && d.body === 'Post 0 by Alice [' + ver + ']';
      }));
      checks.push(readNode(gun, 'social/post/P9', function(d){
        return d.author && d.author['#'] === 'social/u/Jules' && d.likes === 28;
      }));
      checks.push(readNode(gun, 'social/cmt/C9', function(d){
        return d.parent && d.parent['#'] === 'social/cmt/C8' && d.post && d.post['#'] === 'social/post/P9' && d.text === 'Reply #9';
      }));
      checks.push(readNode(gun, 'social/dm/Eve_Jules', function(d){
        return d.from && d.from['#'] === 'social/u/Eve' && d.to && d.to['#'] === 'social/u/Jules' && d.msg === 'DM Eve->Jules';
      }));
      return Promise.all(checks);
    });

    // 3. Deeply nested 10-level cyclic linked graph + 3-level inline nested object
    p = p.then(function(){
      var chain = [];
      for(var li = 0; li < 10; li++){
        (function(lvl){
          chain.push(readNode(gun, 'tree/L' + lvl, function(d){
            var sibOk = d.sib && d.sib['#'] === 'tree/L' + lvl + '/sib';
            var nextOk = (lvl < 9) ? (d.child && d.child['#'] === 'tree/L' + (lvl + 1)) : (d.leaf === true && d.root && d.root['#'] === 'tree/L0');
            return d.depth === lvl && d.label === 'Level_' + lvl && sibOk && nextOk;
          }));
          chain.push(readNode(gun, 'tree/L' + lvl + '/sib', function(d){
            return d.depth === lvl && d.tag === 'sib_' + lvl;
          }));
        }(li));
      }
      chain.push(new Promise(function(resolve, reject){
        var done = false, to = setTimeout(function(){ if(!done){ done = true; reject(new Error('Timeout deep/root inline')); } }, 5000);
        gun.get('deep/root').get('level1').get('level2').get('level3').on(function(d, k, m, ev){
          if(done || !d || d.label !== 'nested-inline-ok' || d.n !== 3){ return }
          done = true; clearTimeout(to); ev && ev.off(); resolve();
        });
      }));
      return Promise.all(chain);
    });

    // 4. Full-coverage fuzzy keys & values, .hidden dotfile, .tmp, >128B LongSoul, UpperCaseNode
    p = p.then(function(){
      return Promise.all([
        readNode(gun, 'fuzz/pair,a', function(d){ return d.tag === 'comma' && d.n === 1; }),
        readNode(gun, 'fuzz/pairA', function(d){ return d.tag === 'upper' && d.n === 2; }),
        readNode(gun, 'fuzz/a*b%20c?d&f=g+h', function(d){ return d.ok === true && d.raw === 'star*pct%20q?f=g+h'; }),
        readNode(gun, 'fuzz/unicode', function(d){ return d.mix === 'caf\u00e9 \ud83d\ude80 \u65e5\u672c\u8a9e' && d.nfc === 'caf\u00e9' && d.nfd === 'cafe\u0301'; }),
        readNode(gun, 'fuzz/ctrl', function(d){ return d.v === 'a\u001bb\u001cc\u001fd\n\t"\\end'; }),
        readNode(gun, 'fuzz/scalars', function(d){
          return d.zero === 0 && d.neg === -42.5 && d.big === 9007199254740991 && d.t === true && d.f === false && d.empty === '' && d.nil === null && 'string' === typeof d.blob && d.blob.length === 520;
        }),
        readNode(gun, 'fuzz/ctor', function(d){ return d.role === 'ctor' && d.safe === 1; }),
        readNode(gun, 'fuzz/hasOwn', function(d){ return d.role === 'hasOwn' && d.safe === 2; }),
        readNode(gun, 'fuzz/valOf', function(d){ return d.role === 'valOf' && d.safe === 3; }),
        readNode(gun, '.hidden/settings', function(d){ return d.secret === 'dot-ok' && d.active === true; }),
        readNode(gun, '.hidden/z', function(d){ return d.z === 1; }),
        readNode(gun, 'cache/doc', function(d){ return d['draft.tmp'] === 'tmp-prop-ok' && d.ok === 1; }),
        readNode(gun, 'cache/doc.tmp', function(d){ return d.val === 'dot-tmp-soul-ok'; }),
        readNode(gun, meta.longSoul, function(d){ return d.val === 'long-soul-ok' && d.era === ver; }),
        readNode(gun, meta.longSoul + '_B', function(d){ return d.val === 'long-soul-b-ok' && d.era === ver; }),
        readNode(gun, 'UpperCaseNode', function(d){ return d.val === 'UP_OK' && d.count === 9; }),
        readNode(gun, 'lowercase_node', function(d){ return d.val === 'LOW_OK' && d.count === 10; }),
        readNode(gun, 'config/app', function(d){ return d.era === ver && d.app === 'unified-test'; })
      ]);
    });

    // 5. SEA account authentication + encrypted/signed user graph read
    if(meta.seaPub && hasWebCrypto() && gun.user){
      p = p.then(function(){
        return readNode(gun, '~@uni_alice', function(d){ return !!d['~' + meta.seaPub]; });
      }).then(function(){
        return new Promise(function(resolve, reject){
          var uref = gun.user(), done = false;
          var to = setTimeout(function(){ if(!done){ done = true; reject(new Error('SEA auth timeout for ' + ver)); } }, 6000);
          uref.auth('uni_alice', 'unified-pass-2026!', function(ack){
            if(done){ return }
            if(ack && ack.err){ done = true; clearTimeout(to); return reject(new Error('SEA auth error: ' + ack.err)); }
            var p1Done = false, p2Done = false;
            uref.get('profile').on(function(d, k, m, ev){
              if(p1Done || !d || d.bio !== 'unified from ' + ver || d.role !== 'tester'){ return }
              p1Done = true; try{ ev && ev.off(); }catch(e){}
              if(p1Done && p2Done && !done){ done = true; clearTimeout(to); resolve(); }
            });
            uref.get('social').on(function(d, k, m, ev){
              if(p2Done || !d || d.handle !== '@uni_alice'){ return }
              p2Done = true; try{ ev && ev.off(); }catch(e){}
              if(p1Done && p2Done && !done){ done = true; clearTimeout(to); resolve(); }
            });
          });
        });
      });
    }

    // 6. Zero corrupt reports + post-upgrade writes survive cold restart + LongSoul hashes to ,~<sha256>
    p = p.then(function(){
      var inst = Radisk.has[env.file];
      expect(inst).to.be.ok();
      if(inst.corrupted){ expect(inst.corrupted.totalCorrupted).to.be(0); }
      return Promise.all([
        putNode(gun, 'todo/item/00', { title: 'PostUpgrade_' + ver, done: false }),
        putNode(gun, meta.longSoul + '_C', { val: 'new-hashed-ok', pad: new Array(200).join('C') })
      ]);
    }).then(function(){
      cleanupStores(env.file);
      var gun2 = openGun({ file: env.file, store: env.makeStore(), chunk: 1200, corruptedFile: env.corruptedFile });
      return Promise.all([
        readNode(gun2, 'todo/item/00', function(d){ return d.title === 'PostUpgrade_' + ver && d.order === 0.5; }),
        readNode(gun2, meta.longSoul + '_C', function(d){ return d.val === 'new-hashed-ok'; }),
        readNode(gun2, 'UpperCaseNode', function(d){ return d.val === 'UP_OK'; }),
        readNode(gun2, 'fuzz/pair,a', function(d){ return d.tag === 'comma'; }),
        readNode(gun2, 'fuzz/pairA', function(d){ return d.tag === 'upper'; })
      ]).then(function(){
        var inst2 = Radisk.has[env.file];
        if(inst2 && inst2.corrupted){ expect(inst2.corrupted.totalCorrupted).to.be(0); }
        if(env.inspectRaw){
          return env.inspectRaw().then(function(rawMap){
            var hashedKeys = Object.keys(rawMap).filter(function(k){ return k.indexOf(',~') >= 0; });
            expect(hashedKeys.length > 0).to.be(true);
            var au = auditPartitionMap(rawMap);
            expect(au.unparsable).to.be(0);
            expect(au.mislocated).to.be(0);
            expect(au.duplicates).to.be(0);
          });
        }
      });
    });

    return p;
  }

  describe('Unified Storage Backends: Layer-3 Contract, Multi-Era Upgrade & Healing (Node + Browser)', function(){
    this.timeout(0);
    function finish(chain, done){
      var settled = false, stop = M.watchIdle(15000, function(idle){
        if(settled){ return }
        settled = true;
        done(new Error('Stalled (idle ' + idle + 'ms)'));
      });
      chain.then(function(){ if(!settled){ settled = true; stop(); done(); } }, function(err){ if(!settled){ settled = true; stop(); done(err); } });
    }
    var envs = [];
    function reg(e){ envs.push(e); return e; }
    afterEach(function(){
      while(envs.length){
        try{ envs.pop().cleanup(); }catch(e){}
      }
    });

    it('1. Unified Layer-3 contract {get, put, list, del, move} across rfs, rs3, ropfs, rindexed, and rfsmix', function(done){
      var list = activeBackendList();
      var chain = Promise.resolve();
      list.forEach(function(kind){
        chain = chain.then(function(){
          var env = reg(createEnv(kind));
          var st = env.makeStore();
          return Promise.all([
            storePut(st, 'alpha', 'V1'),
            storePut(st, 'concurrent', 'C1'),
            storePut(st, 'concurrent', 'C2'),
            storePut(st, 'concurrent', 'C3'),
            storePut(st, ',upper', 'CASE_OK'),
            storePut(st, 'pref,~0123456789abcdef0123456789abcdef', 'HASH_OK')
          ]).then(function(){
            return Promise.all([
              storeGet(st, 'alpha'),
              storeGet(st, 'concurrent'),
              storeGet(st, ',upper'),
              storeGet(st, 'pref,~0123456789abcdef0123456789abcdef'),
              storeGet(st, 'missing_key_xyz')
            ]);
          }).then(function(vals){
            expect(asStr(vals[0])).to.be('V1');
            expect(asStr(vals[1])).to.be('C3');
            expect(asStr(vals[2])).to.be('CASE_OK');
            expect(asStr(vals[3])).to.be('HASH_OK');
            expect(vals[4]).to.be(u);
            if('function' === typeof st.list){
              return storeListAll(st).then(function(names){
                expect(names.indexOf('alpha') >= 0).to.be(true);
                expect(names.indexOf(',upper') >= 0).to.be(true);
                expect(names.indexOf('pref,~0123456789abcdef0123456789abcdef') >= 0).to.be(true);
              });
            }
          }).then(function(){
            return storeDel(st, 'concurrent').then(function(){
              return storeGet(st, 'concurrent');
            }).then(function(afterDel){
              expect(afterDel).to.be(u);
            });
          }).then(function(){
            return storePut(st, 'empty_k', '').then(function(){
              return storeGet(st, 'empty_k');
            }).then(function(ev){
              expect(asStr(ev)).to.be('');
              return new Promise(function(resolve, reject){
                var a = false, b = false;
                st.put('race_del', 'V', function(){ a = true; check(); });
                st.del('race_del', function(){ b = true; check(); });
                function check(){
                  if(!a || !b){ return }
                  storeGet(st, 'race_del').then(function(gv){
                    try{ expect(gv).to.be(u); resolve(); }catch(ex){ reject(ex); }
                  }, reject);
                }
              });
            }).then(function(){
              if('rfs' !== kind && 'rs3' !== kind && 'ropfs' !== kind){ return }
              return new Promise(function(resolve, reject){
                st.put('../evil_path', 'NO', function(eb){
                  try{ expect(eb).to.be.ok(); resolve(); }catch(ex){ reject(ex); }
                });
              });
            }).then(function(){
              if(isBrowser || 'rfs' !== kind){ return }
              var ext = pathMod.join(osMod.tmpdir(), 'uni-sym-' + nextId('s') + '.txt');
              fsMod.writeFileSync(ext, 'SECRET', 'utf8');
              try{ fsMod.symlinkSync(ext, pathMod.join(env.file, 'sym_skip')); }catch(e){ try{ fsMod.unlinkSync(ext); }catch(e2){} return; }
              return storeListAll(st).then(function(names){
                try{ fsMod.unlinkSync(ext); }catch(e3){}
                expect(names.indexOf('sym_skip')).to.be(-1);
              });
            });
          }).then(function(){
            if('function' !== typeof st.move){ return }
            return storeMove(st, 'alpha', 'alpha_moved').then(function(){
              return Promise.all([storeGet(st, 'alpha'), storeGet(st, 'alpha_moved')]);
            }).then(function(mv){
              expect(mv[0]).to.be(u);
              expect(asStr(mv[1])).to.be('V1');
              // Non-clobbering move MUST fail with EEXIST if target already exists!
              return storePut(st, 'alpha_target', 'KEEP_ME').then(function(){
                return new Promise(function(resolve, reject){
                  st.move('alpha_moved', 'alpha_target', function(err){
                    if(!err){ return reject(new Error('Expected non-clobbering move error when dst exists')); }
                    storeGet(st, 'alpha_target').then(function(v){
                      expect(asStr(v)).to.be('KEEP_ME');
                      resolve();
                    }, reject);
                  });
                });
              });
            });
          });
        });
      });

      // Verify rfsmix conditional move + cache backfill explicitly
      chain = chain.then(function(){
        var mixEnv = reg(createEnv('rfsmix'));
        var box = mixEnv.makeStore();
        if(!box.slow.list){ expect(box.list).to.be(u); } else { expect('function' === typeof box.list).to.be(true); }
        return storePut(box.slow, 'seed_slow', 'FROM_SLOW').then(function(){
          return storeGet(box, 'seed_slow');
        }).then(function(v1){
          expect(asStr(v1)).to.be('FROM_SLOW');
          var before = mixEnv._stats().slowReads;
          return new Promise(function(res){ setTimeout(res, 20); }).then(function(){
            return storeGet(box, 'seed_slow').then(function(v2){
              expect(asStr(v2)).to.be('FROM_SLOW');
              expect(mixEnv._stats().slowReads).to.be(before); // hit fast tier without re-reading slow!
            });
          });
        });
      });

      // Verify radmigtmp end-of-list attachment & idempotent double-load safety (e.g. bundled into rindexed + extra <script>)
      chain = chain.then(function(){
        expect(typeof Radisk.encode).to.be('function');
        expect(typeof Radisk.decode).to.be('function');
        if(isBrowser){
          expect(root.RadiskMigrate && root.RadiskMigrate._loaded).to.be(true);
          expect(Radisk.migrate).to.be(root.RadiskMigrate);
          return;
        }
        var vm = require('vm');
        var ctx = {
          setTimeout: setTimeout, clearTimeout: clearTimeout,
          setInterval: setInterval, clearInterval: clearInterval,
          console: console, navigator: {}, location: { protocol: 'http:' }
        };
        ctx.window = ctx.self = ctx.globalThis = ctx;
        var rootDir = pathMod.resolve(__dirname, '..', '..');
        ['gun.js', 'lib/radix.js', 'lib/radisk.js', 'lib/store.js', 'lib/rindexed.js', 'lib/radmigtmp.js', 'lib/radmigtmp.js'].forEach(function(rel){
          vm.runInNewContext(fsMod.readFileSync(pathMod.join(rootDir, rel), 'utf8'), ctx, { filename: rel });
        });
        expect(ctx.RadiskMigrate && ctx.RadiskMigrate._loaded).to.be(true);
        expect(ctx.Radisk.migrate).to.be(ctx.RadiskMigrate);
        expect(typeof ctx.Radisk.encode).to.be('function');
        expect(typeof ctx.Radisk.decode).to.be('function');
      });

      finish(chain, done);
    });

    it('2. Clean multi-era upgrade (0.2019.627..0.2020.1241) across ALL unified backends (rfs, rs3, ropfs, rindexed, rfsmix)', function(done){
      expect(SNAPSHOTS).to.be.ok();
      var list = activeBackendList();
      var chain = Promise.resolve();
      list.forEach(function(kind){
        CLEAN_ERAS.forEach(function(era){
          chain = chain.then(function(){
            var env = reg(createEnv(kind));
            var snap = SNAPSHOTS[era];
            return env.seed(snap.files).then(function(){
              var gun = openGun({ file: env.file, store: env.makeStore(), chunk: snap.meta.chunk, corruptedFile: env.corruptedFile });
              return verifyCleanDataset(gun, snap, env).catch(function(err){
                throw new Error('[' + kind + '/' + era + '] ' + (err && err.message ? err.message : err));
              });
            });
          });
        });
      });

      finish(chain, done);
    });

    it('3. Poorly-timed crash bursts & organic YSON undefined corruption heal cleanly across unified backends', function(done){
      expect(SNAPSHOTS).to.be.ok();
      var list = activeBackendList();
      var chain = Promise.resolve();

      // 3a. Poorly-timed bursts across all 4 eras on every unified backend
      list.forEach(function(kind){
        TIMED_ERAS.forEach(function(era){
          chain = chain.then(function(){
            var env = reg(createEnv(kind));
            var snap = SNAPSHOTS[era], meta = snap.meta;
            return env.seed(snap.files, env.supportsTmps ? snap.tmps : null).then(function(){
              var gun = openGun({ file: env.file, store: env.makeStore(), chunk: meta.chunk, corruptedFile: env.corruptedFile });
              var inst = Radisk.has[env.file];

              var expectAll = (env.hasList && !env.isBrowserIdbSlow) || !(meta.orphanedFiles && meta.orphanedFiles.length);
              if(!expectAll){
                // Standalone rindexed lacks store.list so orphaned chunks not referenced in %1C cannot be discovered (documented Limit #6).
                return putNode(gun, 'base/social/00', { _idb_post: 1 }).then(function(){
                  return readNode(gun, 'base/social/00', function(d){ return d._idb_post === 1; });
                });
              }

              // Baseline nodes untouched during storm read immediately on boot
              var baseChecks = [];
              (meta.healthyBaseIds || []).forEach(function(id){
                if(id === 'base/todo/00' || id === 'base/todo/01' || id === 'base/todo/02'){ return }
                baseChecks.push(readNode(gun, id, function(d){ return 'string' === typeof d.title || 'string' === typeof d.name; }));
              });

              return Promise.all(baseChecks).then(function(){
                // Sweep every chunk boundary once to flush & evict all mislocated keys and resolve HAM winners
                var seen = { '!heal': 1 }, sweep = ['!heal'];
                return new Promise(function(resolve){
                  inst.find.ready(function(){
                    if(inst.list){
                      Radix.map(inst.list, function(v, fk){
                        if(!v || fk === '!'){ return }
                        var soul = fk.split(String.fromCharCode(27))[0];
                        if(soul && !seen[soul]){ seen[soul] = 1; sweep.push(soul); }
                      });
                    }
                    Object.keys(meta.healthyStorm || {}).forEach(function(s){
                      if(!seen[s]){ seen[s] = 1; sweep.push(s); }
                    });
                    resolve();
                  });
                }).then(function(){
                  return Promise.all(sweep.map(function(s){ return putNode(gun, s, { _heal_uni: 1 }); }));
                }).then(function(){
                  return new Promise(function(res){ setTimeout(res, 80); });
                }).then(function(){
                  cleanupStores(env.file);
                  var gun2 = openGun({ file: env.file, store: env.makeStore(), chunk: meta.chunk, corruptedFile: env.corruptedFile });
                  var stormIds = Object.keys(meta.healthyStorm || {});
                  return Promise.all(stormIds.map(function(id){
                    var exp = meta.healthyStorm[id];
                    return readNode(gun2, id, function(d){
                      var ks = Object.keys(exp);
                      for(var i = 0; i < ks.length; i++){ if(d[ks[i]] !== exp[ks[i]]){ return false } }
                      return d._heal_uni === 1;
                    });
                  })).then(function(){
                    if(env.inspectRaw){
                      return env.inspectRaw().then(function(rawMap){
                        var au = auditPartitionMap(rawMap);
                        expect(au.mislocated).to.be(0);
                        expect(au.duplicates).to.be(0);
                      });
                    }
                  });
                });
              });
            });
          });
        });
      });

      // 3b. Organic 0.2020.1241 YSON "undefined" branch repair across all unified backends (tested with JSON.parseAsync toggled on & off)
      list.forEach(function(kind){
        chain = chain.then(function(){
          var env = reg(createEnv(kind));
          var snap = SNAPSHOTS['0.2020.1241-yson'];
          var origY = JSON.parseAsync, offY = ('rfs' === kind || 'ropfs' === kind);
          return env.seed(snap.files).then(function(){
            if(offY){ delete JSON.parseAsync; }
            var gun = openGun({ file: env.file, store: env.makeStore(), chunk: 500000, corruptedFile: env.corruptedFile });
            var inst = Radisk.has[env.file];
            return readNode(gun, 'ysonnode', function(d){
              return d.k0 === 0 && d.k1845 === 1845 && d.trigger === 1;
            }).then(function(){
              if(offY && origY){ JSON.parseAsync = origY; }
              expect(inst.corrupted).to.be.ok();
              expect(inst.corrupted.totalRepaired > 0).to.be(true);
              expect(inst.corrupted.totalCorrupted).to.be(0);
            }, function(err){
              if(offY && origY){ JSON.parseAsync = origY; }
              throw err;
            });
          });
        });
      });

      // 3c. Explicit .tmp recovery (base, parent, and useSame dot-delimited .tmp) on Node rfs
      if(!isBrowser){
        chain = chain.then(function(){
          var env = reg(createEnv('rfs'));
          var baseTmpTree = Radix();
          baseTmpTree('todo/from_base_tmp\x1btitle', { ':': 'TMP_BASE_OK', '>': 500 });
          var parentTmpTree = Radix();
          parentTmpTree('todo/from_parent_tmp\x1btitle', { ':': 'TMP_PARENT_OK', '>': 500 });
          var useTree = Radix();
          useTree('z_tmp\x1btitle', { ':': 'TMP_USE_OK', '>': 500 });
          var dirTmp = Radix(); dirTmp('!', 1); dirTmp('z', 1);
          var origTree = Radix();
          origTree('todo/orig\x1btitle', { ':': 'ORIG_OK', '>': 100 });
          var zTree = Radix();
          zTree('z_ok\x1btitle', { ':': 'Z_OK', '>': 100 });
          var tmps = {
            base: {
              'base_todo-a1b.tmp': JSON.stringify(baseTmpTree.$),
              '%1C.abc1.tmp': JSON.stringify(dirTmp.$),
              'z.xyz9.tmp': JSON.stringify(useTree.$)
            },
            parent: { 'ANY-fromparent-c2d.tmp': JSON.stringify(parentTmpTree.$) }
          };
          var dirKey = encodeURIComponent(String.fromCharCode(28));
          var files = {};
          files[dirKey] = JSON.stringify({ '!': { '': 1 } });
          files['!'] = JSON.stringify(origTree.$);
          files['z'] = JSON.stringify(zTree.$);
          return env.seed(files, tmps).then(function(){
            try{
              var tD = new Date(Date.now() - 2000), tZ = new Date(Date.now() - 5000);
              fsMod.utimesSync(pathMod.join(env.file, '%1C.abc1.tmp'), tD, tD);
              fsMod.utimesSync(pathMod.join(env.file, 'z.xyz9.tmp'), tZ, tZ);
            }catch(e){}
            var gun = openGun({ file: env.file, store: env.makeStore(), chunk: 1200, corruptedFile: env.corruptedFile });
            return Promise.all([
              readNode(gun, 'todo/orig', function(d){ return d.title === 'ORIG_OK'; }),
              readNode(gun, 'todo/from_base_tmp', function(d){ return d.title === 'TMP_BASE_OK'; }),
              readNode(gun, 'todo/from_parent_tmp', function(d){ return d.title === 'TMP_PARENT_OK'; }),
              readNode(gun, 'z_ok', function(d){ return d.title === 'Z_OK'; }),
              readNode(gun, 'z_tmp', function(d){ return d.title === 'TMP_USE_OK'; })
            ]).then(function(){
              var inst = Radisk.has[env.file];
              expect(inst.corrupted && inst.corrupted.totalRepaired >= 4).to.be(true);
              expect(inst.corrupted.totalCorrupted).to.be(0);
              expect(fsMod.existsSync(pathMod.join(env.file, '%1C.abc1.tmp'))).to.be(false);
              expect(fsMod.existsSync(pathMod.join(env.file, 'z.xyz9.tmp'))).to.be(false);
            });
          });
        });
      }

      // 3d. Legacy sub-root (< '!') chunk folding into '!' across all unified backends (Node + Browser)
      list.forEach(function(kind){
        chain = chain.then(function(){
          var env = reg(createEnv(kind));
          var dirKey = encodeURIComponent(String.fromCharCode(28));
          var lowATree = Radix();
          lowATree(' alpha\x1bv', { ':': 'LOW_A_OLD', '>': 100 });
          lowATree(' alpha\x1bkeep', { ':': 'KEEP_A', '>': 100 });
          var lowBTree = Radix();
          lowBTree(' Beta\x1bv', { ':': 'LOW_B_OK', '>': 200 });
          var rootTree = Radix();
          rootTree(' alpha\x1bv', { ':': 'LOW_A_NEWER', '>': 300 });
          rootTree('a_root\x1bv', { ':': 'ROOT_OK', '>': 100 });
          var midTree = Radix();
          midTree('m_node\x1bv', { ':': 'M_OK', '>': 100 });
          var files = Object.create(null);
          files[dirKey] = JSON.stringify({ ' alpha': { '': 1 }, ' Beta': { '': 1 }, '!': { '': 1 }, m: { '': 1 } });
          files['%20alpha'] = JSON.stringify(lowATree.$);
          files['%20Beta'] = JSON.stringify(lowBTree.$);
          files['!'] = JSON.stringify(rootTree.$);
          files['m'] = JSON.stringify(midTree.$);

          return env.seed(files).then(function(){
            var gun = openGun({ file: env.file, store: env.makeStore(), chunk: 1200, corruptedFile: env.corruptedFile });
            return Promise.all([
              readNode(gun, ' alpha', function(d){ return d.v === 'LOW_A_NEWER' && d.keep === 'KEEP_A'; }),
              readNode(gun, ' Beta', function(d){ return d.v === 'LOW_B_OK'; }),
              readNode(gun, 'a_root', function(d){ return d.v === 'ROOT_OK'; }),
              readNode(gun, 'm_node', function(d){ return d.v === 'M_OK'; })
            ]).then(function(){
              var inst = Radisk.has[env.file];
              expect(inst.corrupted).to.be.ok();
              expect(inst.corrupted.totalRepaired > 0).to.be(true);
              expect(inst.corrupted.totalCorrupted).to.be(0);
              return Promise.all([
                putNode(gun, ' alpha', { v: 'LOW_A_POST' }),
                putNode(gun, ' Beta', { v: 'LOW_B_POST' })
              ]);
            }).then(function(){
              cleanupStores(env.file);
              var gun2 = openGun({ file: env.file, store: env.makeStore(), chunk: 1200, corruptedFile: env.corruptedFile });
              return Promise.all([
                readNode(gun2, ' alpha', function(d){ return d.v === 'LOW_A_POST' && d.keep === 'KEEP_A'; }),
                readNode(gun2, ' Beta', function(d){ return d.v === 'LOW_B_POST'; })
              ]).then(function(){
                if(env.inspectRaw){
                  return env.inspectRaw().then(function(rawMap){
                    expect(rawMap['%20alpha']).to.be(u);
                    expect(rawMap['%20Beta']).to.be(u);
                    expect(rawMap['%20,beta']).to.be(u);
                    var au = auditPartitionMap(rawMap);
                    expect(au.unparsable).to.be(0);
                    expect(au.mislocated).to.be(0);
                    expect(au.duplicates).to.be(0);
                    expect(au.orphaned).to.be(0);
                  });
                }
              });
            });
          });
        });
      });

      finish(chain, done);
    });

    it('4. Fail-closed verification on impossible-to-recover corruptions across unified backends', function(done){
      var list = activeBackendList();
      var chain = Promise.resolve();
      var badHashed = 'badhashprefix,~0123456789abcdef0123456789abcdef';
      var deepHashed = 'deepbad,~fedcba9876543210fedcba9876543210';
      var deepOpen = '', deepClose = '';
      for(var di = 0; di < 2500; di++){ deepOpen += '{"a":'; deepClose += '}'; }

      list.forEach(function(kind){
        // 4a. Physically corrupted middle chunk (JSON & .rad) + corrupt & 2500-deep hashed ,~ chunks during %1C rebuild + symlink quarantine safety
        chain = chain.then(function(){
          var env = reg(createEnv(kind));
          var dirKey = encodeURIComponent(String.fromCharCode(28));
          var seed = Object.create(null);
          seed[dirKey] = '{corrupt_dir_json';
          var rootTree = Radix();
          rootTree('healthy/todo\x1btitle', { ':': 'Survived', '>': 100 });
          rootTree('healthy/mix\x1bok', { ':': 'goodProp', '>': 100 });
          rootTree('healthy/mix\x1bbad', 'not-a-valid-rad-property-record');
          seed['!'] = JSON.stringify(rootTree.$);
          seed['m_bad_json'] = '{truncated_json_no_closing_brace';
          seed['n_bad_rad'] = String.fromCharCode(31) + '+-99#corrupt' + String.fromCharCode(31);
          seed[badHashed] = '{corrupt_hashed_chunk';
          seed[deepHashed] = deepOpen + '{"":"V"}' + deepClose;
          var zTree = Radix();
          zTree('z_ok/healthy\x1bv', { ':': 'Z_SURVIVED', '>': 100 });
          seed['z_ok'] = JSON.stringify(zTree.$);

          return env.seed(seed).then(function(){
            var gun = openGun({ file: env.file, store: env.makeStore(), chunk: 1200, corruptedFile: env.corruptedFile });
            var inst = Radisk.has[env.file];
            return readNode(gun, 'healthy/todo', function(d){ return d.title === 'Survived'; }).then(function(){
              return readNode(gun, 'healthy/mix', function(d){ return d.ok === 'goodProp' && u === d.bad; });
            }).then(function(){
              // Healthy root survived; now check listable rebuild & hashed fail-closed isolation (incl. 2500-deep emin)
              expect(inst.corrupted).to.be.ok();
              expect(inst.corrupted.totalCorrupted >= 1).to.be(true);
              if(env.hasList && !env.isBrowserIdbSlow){
                expect(inst.corrupted.corrupted[badHashed]).to.be.ok();
                return readNode(gun, 'z_ok/healthy', function(d){ return d.v === 'Z_SURVIVED'; }).then(function(){
                  if(env.inspectRaw){
                    return env.inspectRaw().then(function(rawMap){
                      expect((rawMap[dirKey] || '').indexOf(badHashed)).to.be(-1);
                      expect((rawMap[dirKey] || '').indexOf(deepHashed)).to.be(-1);
                    });
                  }
                });
              }
            }).then(function(){
              // Corrupt middle chunks fail closed without throwing or blocking new writes
              return radCall(inst, 'm_bad_json_probe').then(function(mv){
                expect(mv).to.be(u);
                return radCall(inst, 'n_bad_rad_probe');
              }).then(function(nv){
                expect(nv).to.be(u);
                return putNode(gun, 'after/corrupt', { ok: 1 });
              }).then(function(){
                return readNode(gun, 'after/corrupt', function(d){ return d.ok === 1; });
              }).then(function(){
                if('rfs' === kind && !isBrowser){
                  var extQ = pathMod.join(osMod.tmpdir(), 'uni-qsym-' + nextId('q') + '.txt');
                  fsMod.writeFileSync(extQ, 'SECRET_Q', 'utf8');
                  try{ fsMod.symlinkSync(extQ, pathMod.join(env.file, 'sym_q')); inst.corrupt('sym_q', 'sym test'); }catch(e){}
                  return new Promise(function(resolve){ setTimeout(resolve, 40); }).then(function(){
                    try{ fsMod.unlinkSync(extQ); }catch(e2){}
                    expect(fsMod.existsSync(env.corruptedFile)).to.be(true);
                    var rep = JSON.parse(fsMod.readFileSync(env.corruptedFile, 'utf8'));
                    expect(rep.corrupted.m_bad_json).to.be.ok();
                    expect(fsMod.existsSync(rep.corrupted.m_bad_json.quarantined)).to.be(true);
                    if(rep.corrupted.sym_q){ expect(rep.corrupted.sym_q.quarantined).to.be(u); }
                  });
                }
              });
            });
          });
        });
      });

      // 4b. Tampered SEA signature/payload fails verification without crashing healthy sibling graph data
      if(hasWebCrypto() && SNAPSHOTS['0.2020.1241'] && SNAPSHOTS['0.2020.1241'].meta.seaPub){
        chain = chain.then(function(){
          var snap = SNAPSHOTS['0.2020.1241'], pub = snap.meta.seaPub;
          var env = reg(createEnv('rs3'));
          var tampered = Object.create(null);
          var ks = Object.keys(snap.files);
          for(var i = 0; i < ks.length; i++){
            var v = snap.files[ks[i]];
            if(v.indexOf('unified from 0.2020.1241') >= 0){
              v = v.replace('unified from 0.2020.1241', 'TAMPERED_VALUE_ATTACK');
            }
            tampered[ks[i]] = v;
          }
          return env.seed(tampered).then(function(){
            var gun = openGun({ file: env.file, store: env.makeStore(), chunk: snap.meta.chunk, corruptedFile: false });
            return Promise.all([
              readNode(gun, 'todo/item/07', function(d){ return d.title === 'Task 7 (0.2020.1241)'; }),
              readNode(gun, 'social/u/Alice', function(d){ return d.name === 'Alice'; })
            ]).then(function(){
              return new Promise(function(resolve, reject){
                var gotTampered = false;
                gun.get('~' + pub).get('profile').on(function(d){
                  if(d && 'TAMPERED_VALUE_ATTACK' === d.bio){ gotTampered = true; }
                });
                setTimeout(function(){
                  if(gotTampered){ return reject(new Error('Accepted tampered SEA signature payload!')); }
                  resolve();
                }, 250);
              });
            });
          });
        });
      }

      finish(chain, done);
    });
  });

  try{ module.exports = true; }catch(e){}
}());
