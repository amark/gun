/*
  Unified High-Concurrency Load, Benchmark & New Edge-Case Suite
  (Works in BOTH Node Mocha and Browser Mocha: test/rad/unified.html)

  Configure scale:
    Node:    BENCH_SCALE=2 mocha --exit test/rad/unified-bench.js
    Browser: test/rad/unified.html?suite=bench&scale=2
*/
;(function(){
  var isBrowser = ('undefined' !== typeof window && 'undefined' !== typeof document);
  var root = isBrowser ? window : global;
  var M = isBrowser ? (root.uni && root.uni.mock) : require('./mock');
  var Gun = M.Gun, Radix = M.Radix, Radisk = M.Radisk, Rmem = M.Rmem, RadMix = M.RadMix;
  var expect = isBrowser ? root.expect : require('../expect');
  var u;

  var cleanupStores = M.cleanupStores, readNode = M.readNode, putNode = M.putNode, asStr = M.asStr;
  var radRead = M.radRead, radWrite = M.radWrite, auditPartitions = M.auditPartitions, activeBackends = M.activeBackends;
  function nextId(tag){ return M.nextId(tag, 'uni_b_'); }
  function createEnv(kind){ return M.createEnv(kind, { pre: 'uni_b_', bench: true }); }
  function openGun(opt){
    return M.openGun({
      file: opt.file, store: opt.store, chunk: opt.chunk || 4096,
      until: u !== opt.until ? opt.until : 5,
      corruptedFile: u !== opt.corruptedFile ? opt.corruptedFile : false,
      max: opt.max
    });
  }

  function getScale(){
    var s = 1;
    try{
      if(isBrowser){
        if(root.uni && root.uni.size){ s = parseInt(root.uni.size, 10); }
        else {
          var m = /[?&]scale=(\d+)/.exec(location.search || ''); // safe: single digit run, O(n)
          if(m){ s = parseInt(m[1], 10); }
        }
      } else if(process && process.env && process.env.BENCH_SCALE){
        s = parseInt(process.env.BENCH_SCALE, 10);
      }
    }catch(e){}
    return (s > 0 && isFinite(s)) ? s : 1;
  }

  function nowMs(){
    if(!isBrowser && 'undefined' !== typeof process && process.hrtime && process.hrtime.bigint){
      return Number(process.hrtime.bigint()) / 1e6;
    }
    if('undefined' !== typeof performance && performance && performance.now){
      return performance.now();
    }
    return +new Date;
  }

  function pct(arr, p){
    if(!arr.length){ return 0; }
    var s = arr.slice().sort(function(a, b){ return a - b; });
    return +(s[Math.min(s.length - 1, Math.floor(p * s.length))] || 0).toFixed(2);
  }

  function rpad(s, n){
    s = '' + s;
    while(s.length < n){ s += ' '; }
    return s;
  }
  function lpad(s, n){
    s = '' + s;
    while(s.length < n){ s = ' ' + s; }
    return s;
  }

  function emitLog(text){
    console.log(text);
    if(isBrowser){
      try{
        var el = document.getElementById('log');
        if(el){ el.textContent += text + '\n'; }
      }catch(e){}
    }
  }

  function logBench(rows, scale){
    var hdr = [
      rpad('Backend', 24),
      lpad('Puts', 6),
      lpad('WriteMs', 9),
      lpad('Puts/s', 8),
      lpad('Props/s', 9),
      lpad('Files', 7),
      lpad('p50/p95/p99(ms)', 19),
      lpad('Reads/s', 9),
      lpad('WarmSpd', 9),
      'Audit'
    ].join(' | ');
    var line = new Array(hdr.length + 1).join('-');
    emitLog('\n=== UNIFIED RAD BENCHMARK (scale=' + scale + ') ===');
    emitLog(hdr);
    emitLog(line);
    for(var i = 0; i < rows.length; i++){
      var r = rows[i];
      var pStr = r.p50 + '/' + r.p95 + '/' + r.p99;
      emitLog([
        rpad(r.backend, 24),
        lpad(r.puts, 6),
        lpad(r.writeMs, 9),
        lpad(r.putsPerSec, 8),
        lpad(r.propsPerSec, 9),
        lpad(r.files, 7),
        lpad(pStr, 19),
        lpad(r.readsPerSec, 9),
        lpad(r.warmSpeedup || '-', 9),
        r.audit
      ].join(' | '));
    }
    emitLog(line);
    emitLog('BENCH_JSON:' + JSON.stringify(rows));
    if(isBrowser){
      try{
        window.uni = window.uni || {};
        window.uni.rows = rows;
        if('function' === typeof window.uni.draw){
          window.uni.draw(rows, scale);
        }
      }catch(e){}
    }
  }

  describe('Unified RAD High-Concurrency Benchmarks & New Edge Cases (Node + Browser)', function(){
    this.timeout(1000 * 120);
    var envs = [];
    function reg(e){ envs.push(e); return e; }
    afterEach(function(){
      while(envs.length){
        try{ envs.pop().cleanup(); }catch(e){}
      }
    });

    it('Suite 1: high-concurrency Todo + Social + Deep Tree burst, cold restart & partition audit benchmark across unified backends', function(done){
      var scale = getScale();
      var N_TODO = 60 * scale;
      var N_SOCIAL = 60 * scale;
      var N_POST = 60 * scale;
      var N_CMT = 120 * scale;
      var N_DM = 30 * scale;
      var N_TREES = 6 * scale;
      var TREE_DEPTH = 12;
      var N_READERS = 20 * scale;
      var list = activeBackends();
      var rows = [];
      var chain = Promise.resolve();

      var edgeKeys = [
        'CON', 'con', 'PRN', 'aux.txt', 'NUL', 'com1', 'LPT9.data',
        'foo.', '..bar', 'report.tmp', 'REPORT.TMP'
      ];
      var nfc = 'caf\u00e9', nfd = 'cafe\u0301', emoji = '\ud83d\ude80_mix', lone = 'bad\uD800pair\uDC00end';
      var bigProp = new Array(701).join('Z');

      list.forEach(function(kind){
        chain = chain.then(function(){
          var env = reg(createEnv(kind));
          var gun = openGun({ file: env.file, store: env.makeStore(), chunk: 4096, until: 5 });

          var puts = [], expectedProps = 0, errCount = 0;
          var tW0 = nowMs();

          // 1. Concurrent Todo storm across 8 lists + hot-key concurrent toggles on first 10 todos
          var lists = {};
          for(var li = 0; li < 8; li++){ lists[li] = {}; }
          for(var ti = 0; ti < N_TODO; ti++){
            var tid = 'b_todo/item/' + ('000' + ti).slice(-3);
            lists[ti % 8]['k_' + ti] = { '#': tid };
            puts.push(putNode(gun, tid, { title: 'Todo_' + ti, done: (ti % 2 === 0), prio: ti % 5, notes: 'Note_' + ti }));
            expectedProps += 4;
          }
          for(var lIdx = 0; lIdx < 8; lIdx++){
            puts.push(putNode(gun, 'b_todo/list/' + lIdx, lists[lIdx]));
            expectedProps += Math.ceil(N_TODO / 8);
          }
          for(var hi = 0; hi < 30; hi++){
            var htId = 'b_todo/item/' + ('000' + (hi % 10)).slice(-3);
            var hWave = Math.floor(hi / 10) + 1;
            puts.push(putNode(gun, htId, { hotWave: hWave, toggled: (hWave % 2 === 1) }));
            expectedProps += 2;
          }

          // 2. Concurrent Social graph (MixedCase users, follows, posts, threaded comments, DMs)
          for(var ui = 0; ui < N_SOCIAL; ui++){
            var un = 'User_' + ui + '_Mix';
            var adj = {};
            for(var e = 1; e <= 4; e++){
              var tgt = 'User_' + ((ui + e) % N_SOCIAL) + '_Mix';
              adj[tgt] = { '#': 'b_social/u/' + tgt };
            }
            puts.push(putNode(gun, 'b_social/u/' + un, { name: un, followers: ui * 7, active: true }));
            puts.push(putNode(gun, 'b_social/follows/' + un, adj));
            expectedProps += 7;
          }
          for(var pi = 0; pi < N_POST; pi++){
            var au = 'User_' + (pi % N_SOCIAL) + '_Mix';
            puts.push(putNode(gun, 'b_social/post/P' + pi, { author: { '#': 'b_social/u/' + au }, body: 'Post_' + pi + '_text', likes: pi }));
            expectedProps += 3;
          }
          for(var ci = 0; ci < N_CMT; ci++){
            var postId = 'b_social/post/P' + (ci % N_POST);
            var parentId = (ci >= N_POST) ? ('b_social/cmt/C' + (ci - N_POST)) : postId;
            puts.push(putNode(gun, 'b_social/cmt/C' + ci, { post: { '#': postId }, parent: { '#': parentId }, text: 'Cmt_' + ci }));
            expectedProps += 3;
          }
          for(var di = 0; di < N_DM; di++){
            puts.push(putNode(gun, 'b_social/dm/D' + di, {
              from: { '#': 'b_social/u/User_' + di + '_Mix' },
              to: { '#': 'b_social/u/User_' + ((di + 1) % N_SOCIAL) + '_Mix' },
              msg: 'DM_' + di
            }));
            expectedProps += 3;
          }

          // 3. Concurrent Deep Trees with cyclic root backlinks
          for(var tr = 0; tr < N_TREES; tr++){
            for(var lv = 0; lv < TREE_DEPTH; lv++){
              var cur = 'b_tree/' + tr + '/L' + lv;
              var node = { depth: lv, tag: 'T' + tr + '_' + lv };
              if(lv + 1 < TREE_DEPTH){ node.child = { '#': 'b_tree/' + tr + '/L' + (lv + 1) }; }
              else { node.root = { '#': 'b_tree/' + tr + '/L0' }; }
              puts.push(putNode(gun, cur, node));
              expectedProps += 3;
            }
          }

          // 4. Adversarial boundary souls embedded into the live concurrent workload
          edgeKeys.forEach(function(ek, idx){
            puts.push(putNode(gun, ek, { ok: 'RES_' + idx + '_' + ek }));
            expectedProps += 1;
          });
          puts.push(putNode(gun, nfc, { form: 'NFC', val: 1 }));
          puts.push(putNode(gun, nfd, { form: 'NFD', val: 2 }));
          puts.push(putNode(gun, emoji, { kind: 'astral', val: 3 }));
          puts.push(putNode(gun, lone, { kind: 'surrogate', val: 4 }));
          puts.push(putNode(gun, 'fuzz/to,string', { tag: 'comma', n: 1 }));
          puts.push(putNode(gun, 'fuzz/toString', { tag: 'upper', toString: 'prop_ts', n: 2 }));
          puts.push(putNode(gun, 'fuzz/constructor', { tag: 'ctor', constructor: 'prop_ctor', n: 3 }));
          puts.push(putNode(gun, 'fuzz/hasOwnProperty', { tag: 'hasOwn', hasOwnProperty: 'prop_has', n: 4 }));
          puts.push(putNode(gun, 'fuzz/valueOf', { tag: 'valOf', valueOf: 'prop_vo', n: 5 }));
          puts.push(putNode(gun, 'oversize/node', { big: bigProp, s1: 'small1' }));
          expectedProps += 19;

          // 5. Simultaneous read-while-write contention during active splitting
          var rwReads = [];
          for(var ri = 0; ri < N_READERS; ri++){
            (function(idx){
              rwReads.push(new Promise(function(resolve){
                gun.get('b_todo/item/' + ('000' + (idx % N_TODO)).slice(-3)).once(function(){ resolve(); });
                setTimeout(resolve, 1500);
              }));
            }(ri));
          }

          return Promise.all(puts.concat(rwReads)).then(function(){
            var writeMs = nowMs() - tW0;
            // Allow queued idle flushers a short tick before cold restart
            return new Promise(function(res){ setTimeout(res, 60); }).then(function(){
              cleanupStores(env.file);
              var coldSt = env.makeStore();
              var gunCold = openGun({ file: env.file, store: coldSt, chunk: 4096, until: 5 });

              // Measure cold point-read latencies across entity types, deep tree, AND adversarial souls
              var sampleSouls = [];
              for(var s1 = 0; s1 < 12; s1++){
                var tiIdx = Math.floor((s1 * N_TODO) / 12);
                sampleSouls.push({ s: 'b_todo/item/' + ('000' + tiIdx).slice(-3), check: function(x){ return function(d){ return d.title === 'Todo_' + x; }; }(tiIdx) });
                var uIdx = Math.floor((s1 * N_SOCIAL) / 12);
                sampleSouls.push({ s: 'b_social/u/User_' + uIdx + '_Mix', check: function(x){ return function(d){ return d.name === 'User_' + x + '_Mix'; }; }(uIdx) });
              }
              for(var s2 = 0; s2 < 8; s2++){
                var cIdx = Math.floor((s2 * N_CMT) / 8);
                sampleSouls.push({ s: 'b_social/cmt/C' + cIdx, check: function(x){ return function(d){ return d.text === 'Cmt_' + x && !!d.parent && !!d.post; }; }(cIdx) });
              }
              for(var lv2 = 0; lv2 < TREE_DEPTH; lv2++){
                sampleSouls.push({ s: 'b_tree/0/L' + lv2, check: function(x){ return function(d){ return d.depth === x && (x + 1 < TREE_DEPTH ? (d.child && d.child['#'] === 'b_tree/0/L' + (x + 1)) : (d.root && d.root['#'] === 'b_tree/0/L0')); }; }(lv2) });
              }
              edgeKeys.forEach(function(ek, idx){
                sampleSouls.push({ s: ek, check: function(x, y){ return function(d){ return d.ok === 'RES_' + x + '_' + y; }; }(idx, ek) });
              });
              sampleSouls.push(
                { s: nfc, check: function(d){ return d.form === 'NFC' && d.val === 1; } },
                { s: nfd, check: function(d){ return d.form === 'NFD' && d.val === 2; } },
                { s: emoji, check: function(d){ return d.kind === 'astral' && d.val === 3; } },
                { s: lone, check: function(d){ return d.kind === 'surrogate' && d.val === 4; } },
                { s: 'fuzz/to,string', check: function(d){ return d.tag === 'comma' && d.n === 1; } },
                { s: 'fuzz/toString', check: function(d){ return d.tag === 'upper' && d.toString === 'prop_ts' && d.n === 2; } },
                { s: 'fuzz/constructor', check: function(d){ return d.tag === 'ctor' && d.constructor === 'prop_ctor' && d.n === 3; } },
                { s: 'fuzz/hasOwnProperty', check: function(d){ return d.tag === 'hasOwn' && d.hasOwnProperty === 'prop_has' && d.n === 4; } },
                { s: 'fuzz/valueOf', check: function(d){ return d.tag === 'valOf' && d.valueOf === 'prop_vo' && d.n === 5; } },
                { s: 'oversize/node', check: function(d){ return d.big === bigProp && d.s1 === 'small1'; } }
              );

              var readLat = [], tR0 = nowMs(), rChain = Promise.resolve();
              sampleSouls.forEach(function(item){
                rChain = rChain.then(function(){
                  var rs = nowMs();
                  return readNode(gunCold, item.s, item.check).then(function(){
                    readLat.push(nowMs() - rs);
                  }, function(err){
                    errCount++;
                    readLat.push(nowMs() - rs);
                    throw err;
                  });
                });
              });

              var warmSpeedup = '-';
              return rChain.then(function(){
                var coldTotalMs = nowMs() - tR0;
                // Measure warm cache read speedup on rfsmix after cold restart (Radisk RAM cache cleared; rfsmix fast cache hits!)
                if('rfsmix' === kind){
                  var slowBefore = env._slowReads();
                  cleanupStores(env.file);
                  var gunWarm = openGun({ file: env.file, store: env.makeStore(), chunk: 4096, until: 5 });
                  var tWarm0 = nowMs(), wChain = Promise.resolve();
                  sampleSouls.forEach(function(item){
                    wChain = wChain.then(function(){ return readNode(gunWarm, item.s, item.check); });
                  });
                  return wChain.then(function(){
                    var warmMs = Math.max(0.1, nowMs() - tWarm0);
                    warmSpeedup = (coldTotalMs / warmMs).toFixed(2) + 'x';
                    expect(env._slowReads()).to.be(slowBefore); // fast cache absorbed all warm reads!
                    return coldTotalMs;
                  });
                }
                return coldTotalMs;
              }).then(function(coldTotalMs){
                var inst = Radisk.has[env.file];
                if(inst && inst.corrupted){ expect(inst.corrupted.totalCorrupted).to.be(0); }
                var auditSt = env.makeStore();
                var auditTarget = auditSt.list ? auditSt : (('rfsmix' === kind && auditSt.fast && auditSt.fast.list) ? auditSt.fast : auditSt);
                return auditPartitions(auditTarget).then(function(au){
                  if(env.hasList || ('rfsmix' === kind && auditSt.fast && auditSt.fast.list)){
                    expect(au.audit).to.be('PASS');
                  }
                  expect(errCount).to.be(0);
                  rows.push({
                    backend: env.kind,
                    puts: puts.length,
                    writeMs: +writeMs.toFixed(1),
                    putsPerSec: Math.round(puts.length / Math.max(0.001, writeMs / 1000)),
                    propsPerSec: Math.round(expectedProps / Math.max(0.001, writeMs / 1000)),
                    files: au.files,
                    p50: pct(readLat, 0.5),
                    p95: pct(readLat, 0.95),
                    p99: pct(readLat, 0.99),
                    readsPerSec: +(sampleSouls.length / Math.max(0.001, coldTotalMs / 1000)).toFixed(1),
                    warmSpeedup: warmSpeedup,
                    audit: au.audit
                  });
                });
              });
            });
          });
        });
      });

      // Small-chunk %1C rebuild + direct Radisk forward/reverse range queries across normal, case-folded, and hashed chunks
      chain = chain.then(function(){
        var rEnv = reg(createEnv(isBrowser ? 'ropfs' : 'rfs'));
        var gunE = openGun({ file: rEnv.file, store: rEnv.makeStore(), chunk: 180, until: 1 });
        return Promise.all(edgeKeys.map(function(ek, idx){
          return putNode(gunE, ek, { ok: 'RB_' + idx + '_' + ek, pad: new Array(80).join('w') });
        })).then(function(){
          var dirKey = encodeURIComponent(String.fromCharCode(28));
          cleanupStores(rEnv.file);
          var stR = rEnv.makeStore();
          return new Promise(function(resolve, reject){
            stR.put(dirKey, '{corrupt_reserved_dir', function(e){
              if(e){ return reject(new Error(String(e))); }
              var gunE2 = openGun({ file: rEnv.file, store: stR, chunk: 180, until: 1 });
              Promise.all(edgeKeys.map(function(ek, idx){
                return readNode(gunE2, ek, function(d){ return d.ok === 'RB_' + idx + '_' + ek; });
              })).then(function(){ resolve(); }, reject);
            });
          });
        }).then(function(){
          var rKey = nextId('range_rad'), rRangeEnv = reg(createEnv(isBrowser ? 'ropfs' : 'rfs'));
          var rInst = Radisk({ file: rKey, store: rRangeEnv.makeStore(), chunk: 180, until: 1, corruptedFile: false });
          var longA = new Array(151).join('M') + '_1', longB = new Array(151).join('Z') + '_2';
          var entries = [['r_a', 'v_a'], ['r_A', 'v_A'], ['r_b', 'v_b'], [longA, 'v_longA'], [longB, 'v_longB'], ['z_end', 'v_z']];
          return Promise.all(entries.map(function(pr){ return radWrite(rInst, pr[0], pr[1]); })).then(function(){
            cleanupStores(rKey);
            var rInst2 = Radisk({ file: rKey, store: rRangeEnv.makeStore(), chunk: 180, until: 1, corruptedFile: false });
            return new Promise(function(resolve, reject){
              var fwd = {}, rev = [];
              rInst2('', function(err, tree, info){
                if(err){ return reject(new Error(String(err))); }
                if(tree){ Radix.map(tree, function(v, k){ fwd[k] = v; }); }
                if(!info || !info.more){
                  try{
                    expect(fwd['r_A']).to.be('v_A'); expect(fwd['r_a']).to.be('v_a');
                    expect(fwd[longA]).to.be('v_longA'); expect(fwd[longB]).to.be('v_longB'); expect(fwd['z_end']).to.be('v_z');
                  }catch(ex){ return reject(ex); }
                  rInst2('', function(err2, rTree, rInfo){
                    if(err2){ return reject(new Error(String(err2))); }
                    if(rTree){ Radix.map(rTree, function(v, k){ rev.push(k); }, { reverse: 1 }); }
                    if(!rInfo || !rInfo.more){
                      cleanupStores(rKey);
                      try{
                        expect(rev[0]).to.be('z_end');
                        expect(rev.indexOf(longB) < rev.indexOf(longA)).to.be(true);
                        expect(rev.indexOf('r_a') < rev.indexOf('r_A')).to.be(true);
                        resolve();
                      }catch(ex){ reject(ex); }
                    }
                  }, { reverse: true, start: '!', end: '\uffff' });
                }
              }, { start: '!', end: '\uffff' });
            });
          });
        });
      });

      chain.then(function(){
        logBench(rows, scale);
        done();
      }, done);
    });

    it('Suite 2: holistic resilience — 3-tier cache, transient IO, YSON on/off parity, opt.max, EFAST/ERES ReDoS & O(N) .rad', function(done){
      // 1. 3-tier loosely-coupled cache stack: t1 (Rmem) -> t2 (OPFS/RFS) -> t3 (S3/IDB)
      var t2Env = reg(createEnv(isBrowser ? 'ropfs' : 'rfs'));
      var t3Env = reg(createEnv(isBrowser ? 'rindexed' : 'rs3'));
      var t1 = Rmem();
      t1.del = function(f, cb){ t1.put(f, u, cb); };
      var t2 = t2Env.makeStore(), t3 = t3Env.makeStore();
      var t2Gets = 0, t3Gets = 0, origT2Get = t2.get, origT3Get = t3.get;
      t2.get = function(f, cb){ t2Gets++; return origT2Get(f, cb); };
      t3.get = function(f, cb){ t3Gets++; return origT3Get(f, cb); };
      var tier123 = RadMix(t1, RadMix(t2, t3));

      var p = new Promise(function(resolve, reject){
        t3.put('deep_tier_k', 'T3_VAL', function(e){
          if(e){ return reject(e); }
          tier123.get('deep_tier_k', function(e1, v1){
            if(e1){ return reject(e1); }
            try{ expect(asStr(v1)).to.be('T3_VAL'); expect(t3Gets).to.be(1); }catch(ex){ return reject(ex); }
            setTimeout(function(){
              var t2Before = t2Gets, t3Before = t3Gets;
              tier123.get('deep_tier_k', function(e2, v2){
                try{
                  expect(asStr(v2)).to.be('T3_VAL');
                  expect(t2Gets).to.be(t2Before);
                  expect(t3Gets).to.be(t3Before);
                  t2.get('deep_tier_k', function(e3, v3){
                    try{
                      expect(asStr(v3)).to.be('T3_VAL');
                      expect(t3Gets).to.be(t3Before);
                      tier123.put('fanout_k', 'ALL_3', function(ep){
                        if(ep){ return reject(ep); }
                        tier123.del('fanout_k', function(ed){
                          if(ed){ return reject(ed); }
                          t3.get('fanout_k', function(eg, vg){
                            try{ expect(vg).to.be(u); resolve(); }catch(ex){ reject(ex); }
                          });
                        });
                      });
                    }catch(ex){ reject(ex); }
                  });
                }catch(ex){ reject(ex); }
              });
            }, 30);
          });
        });
      });

      // 2. Transient 1-shot store.put failure leaves r.disk & %1C uncorrupted; retry succeeds cleanly
      p = p.then(function(){
        var fEnv = reg(createEnv(isBrowser ? 'ropfs' : 'rfs'));
        var realSt = fEnv.makeStore(), failNext = true, fKey = nextId('flakey');
        var flakeyStore = {
          get: realSt.get, list: realSt.list, del: realSt.del, move: realSt.move,
          put: function(f, d, cb){
            if(failNext && '%' !== f[0]){ failNext = false; setTimeout(function(){ cb && cb('Simulated transient IO error'); }, 1); return; }
            return realSt.put(f, d, cb);
          }
        };
        var gunF = openGun({ file: fKey, store: flakeyStore, chunk: 4096, until: 1 });
        return new Promise(function(resolve){
          gunF.get('flakey/1').put({ ok: 'try1' }, function(ack){
            expect(ack && ack.err).to.be.ok();
            putNode(gunF, 'flakey/1', { ok: 'retry_ok' }).then(function(){
              cleanupStores(fKey);
              var gunF2 = openGun({ file: fKey, store: fEnv.makeStore(), chunk: 4096, until: 1 });
              readNode(gunF2, 'flakey/1', function(d){ return d.ok === 'retry_ok'; }).then(function(){
                cleanupStores(fKey);
                resolve();
              });
            });
          });
        });
      });

      // 3. YSON ON vs OFF parity (external JSON.parseAsync toggle incl. >1MB async parse + corrupt chunk) and direct YSON checks
      p = p.then(function(){
        var origY = JSON.parseAsync;
        var bigPad = new Array(1060000).join('Y');
        function verifyYsonMode(useYson){
          if(useYson && origY){ JSON.parseAsync = origY; } else if(!useYson){ delete JSON.parseAsync; }
          var yEnv = reg(createEnv(isBrowser ? 'ropfs' : 'rfs'));
          var g1 = openGun({ file: yEnv.file, store: yEnv.makeStore(), chunk: 180, until: 1 });
          return Promise.all([
            putNode(g1, 'ym/a', { v: 'OK_' + useYson, n: -150, ok: true }),
            putNode(g1, 'ym/b', { listLike: '[1,2]' })
          ]).then(function(){
            cleanupStores(yEnv.file);
            var st2 = yEnv.makeStore();
            return new Promise(function(resolve, reject){
              st2.put('z_bad_yson_chunk', '{"bad":{"":123GARBAGE}}', function(){
                st2.put('z_big_yson_chunk', JSON.stringify({ 'z_big_yson_chunk\x1bp': { '': { ':': bigPad, '>': 100 } } }), function(){
                  var g2 = openGun({ file: yEnv.file, store: st2, chunk: 180, max: 5000000, until: 1 });
                  Promise.all([
                    readNode(g2, 'ym/a', function(d){ return d.v === 'OK_' + useYson && d.n === -150 && d.ok === true; }),
                    readNode(g2, 'ym/b', function(d){ return d.listLike === '[1,2]'; }),
                    readNode(g2, 'z_big_yson_chunk', function(d){ return 'string' === typeof d.p && d.p.length === bigPad.length; }),
                    new Promise(function(res){ Radisk.has[yEnv.file]('z_bad_yson_chunk_k', function(e, v){ res(v); }); })
                  ]).then(function(res){
                    if(origY){ JSON.parseAsync = origY; }
                    expect(res[3]).to.be(u);
                    var inst = Radisk.has[yEnv.file];
                    expect(inst.corrupted && inst.corrupted.corrupted && inst.corrupted.corrupted['z_bad_yson_chunk']).to.be.ok();
                    resolve();
                  }, function(err){
                    if(origY){ JSON.parseAsync = origY; }
                    reject(err);
                  });
                });
              });
            });
          });
        }
        var chainY = verifyYsonMode(true).then(function(){ return verifyYsonMode(false); });
        if('function' === typeof JSON.parseAsync){
          chainY = chainY.then(function(){
            function parseP(txt){ return new Promise(function(resolve){ JSON.parseAsync(txt, function(err, data){ resolve({ err: err, data: data }); }); }); }
            var deepOpen = '', deepClose = '', deepObj = {}, cur = deepObj;
            for(var yi = 0; yi < 5000; yi++){ deepOpen += '{"a":'; deepClose += '}'; if(yi < 4200){ cur = cur.a = {}; } }
            var cyc = { a: 1 }; cyc.self = cyc;
            var strP = 'function' === typeof JSON.stringifyAsync ? Promise.all([
              new Promise(function(resolve){ JSON.stringifyAsync(cyc, function(err, s){ resolve({ err: err, s: s }); }); }),
              new Promise(function(resolve){ JSON.stringifyAsync(deepObj, function(err, s){ resolve({ err: err, s: s }); }); })
            ]) : Promise.resolve([]);
            return Promise.all([
              parseP('{"a":123GARBAGE}'), parseP('{"a":1e999}'), parseP('{a:1}'), parseP('{} GARBAGE'),
              parseP('{"a":"x\ny"}'), parseP('{"a":[1,]}'), parseP('{"a":1,}'), parseP('[,]'),
              parseP(deepOpen + '1' + deepClose), parseP('[ ]'), parseP('{"ok":true,"n":-1.5e2}'),
              parseP('{"a":"x\\ny"}'), strP
            ]).then(function(res){
              for(var bi = 0; bi < 8; bi++){ expect(res[bi].err).to.be.ok(); }
              expect(res[8].err).to.be(u); expect(res[8].data && res[8].data.a).to.be.ok();
              expect(res[9].err).to.be(u); expect(Array.isArray(res[9].data) && res[9].data.length === 0).to.be(true);
              expect(res[10].err).to.be(u); expect(res[10].data && res[10].data.ok === true && res[10].data.n === -150).to.be(true);
              expect(res[11].err).to.be(u); expect(res[11].data && res[11].data.a === 'x\ny').to.be(true);
              if(res[12].length){ expect(res[12][0].err).to.be.ok(); expect(res[12][1].err).to.be(u); }
            });
          });
        }
        return chainY;
      });

      // 4. opt.max rejection without r.disk poisoning, EFAST/ERES ReDoS linearity, and O(N) .rad decode
      p = p.then(function(){
        var mEnv = reg(createEnv(isBrowser ? 'ropfs' : 'rfs'));
        var gunM = openGun({ file: mEnv.file, store: mEnv.makeStore(), chunk: 180, max: 400, until: 1 });
        return putNode(gunM, 'max_pre', { ok: 1 }).then(function(){
          return new Promise(function(resolve, reject){
            gunM.get('max_big').put({ big: new Array(450).join('Z') }, function(ack){
              try{ expect(ack && ack.err).to.be.ok(); }catch(ex){ return reject(ex); }
              putNode(gunM, 'max_ok', { small: 'ok' }).then(function(){
                cleanupStores(mEnv.file);
                var gunM2 = openGun({ file: mEnv.file, store: mEnv.makeStore(), chunk: 180, max: 400, until: 1 });
                return Promise.all([
                  readNode(gunM2, 'max_pre', function(d){ return d.ok === 1; }),
                  readNode(gunM2, 'max_ok', function(d){ return d.small === 'ok'; })
                ]);
              }).then(resolve, reject);
            });
          });
        }).then(function(){
          var ERES = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i; // safe: anchored fixed literals, O(1)
          var kC = nextId('codec'), rawC = Object.create(null);
          var radC = Radisk({ file: kC, corruptedFile: false, store: {
            get: function(f, cb){ cb(u, rawC[f]); }, put: function(f, d, cb){ rawC[f] = d; cb && cb(u, 1); }, list: function(cb){ cb(); }
          } });
          expect(radC.enc('a\uD800') !== radC.enc('a\uFFFD')).to.be(true);
          expect(Radisk.hash('x\uDC00') !== Radisk.hash('x\uFFFD')).to.be(true);
          var tDeep = Radix(); tDeep(new Array(5001).join('p'), 'D5K');
          var seen5k = false, mapErr = false;
          Radix.map(tDeep, function(v){ if('D5K' === v){ seen5k = true; } });
          try{ Radix.map(tDeep, function(){ throw new Error('prop'); }); }catch(e){ mapErr = ('prop' === e.message); }
          expect(seen5k && mapErr).to.be(true);
          var t0 = nowMs(), evil = [new Array(5001).join('a'), new Array(5001).join(','), new Array(5001).join('%'), 'con.' + new Array(5001).join('x'), 'foo..tmp', 'CON.TXT'];
          for(var ei = 0; ei < evil.length; ei++){
            var enc = radC.enc(evil[ei]);
            expect(enc.length > 0 && enc.length <= 128 && !ERES.test(enc)).to.be(true);
          }
          expect((nowMs() - t0) < 250).to.be(true);
          cleanupStores(kC);
          if('function' !== typeof Radisk.encode){ return }
          var radKey = nextId('onrad'), lines = [];
          for(var ri = 0; ri < 4000; ri++){
            lines.push(Radisk.encode(0) + '#' + Radisk.encode('radk_' + ('0000' + ri).slice(-4)) + ':' + Radisk.encode('V' + ri));
          }
          var rawR = Object.create(null);
          rawR['%1C'] = JSON.stringify({ '!': { '': 1 } });
          rawR['!'] = lines.join('\n') + '\n';
          var radOn = Radisk({ file: radKey, corruptedFile: false, migrate: false, store: {
            get: function(f, cb){ cb(u, rawR[f]); }, put: function(f, d, cb){ rawR[f] = d; cb && cb(u, 1); }, list: function(cb){ cb(); }
          } });
          var tR0 = nowMs();
          return new Promise(function(resolve, reject){
            radOn('radk_0000', function(e0, v0){
              radOn('radk_3999', function(e2, v2){
                var ms = nowMs() - tR0; cleanupStores(radKey);
                try{ expect(e0 || e2).to.be(u); expect(v0).to.be('V0'); expect(v2).to.be('V3999'); expect(ms < 500).to.be(true); resolve(); }
                catch(ex){ reject(ex); }
              });
            });
          });
        });
      });

      p.then(function(){ done(); }, done);
    });
  });

  try{ module.exports = true; }catch(e){}
}());
