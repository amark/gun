/*
  Shared Storage Mocks, Harness Utilities & Partition Audit Helpers
  Used by both test/rad/unified-migrate.js and test/rad/unified-bench.js (Node + Browser).
*/
;(function(){
  var isBrowser = ('undefined' !== typeof window && 'undefined' !== typeof document);
  var root = isBrowser ? window : global;
  var u, seq = 0, noop = function(){};

  var Gun, Radix, Radisk, Rmem, RFS, RS3, Rindexed, Ropfs, RadMix;
  var fsMod, pathMod, osMod;

  if(isBrowser){
    Gun = root.Gun;
    Radix = root.Radix || (Gun && Gun.Radisk && Gun.Radisk.Radix);
    Radisk = root.Radisk;
    Rmem = root.Rmem;
    RS3 = root.RS3;
    Rindexed = root.RindexedDB;
    Ropfs = root.Ropfs;
    RadMix = root.RadMix;
  } else {
    fsMod = require('fs');
    pathMod = require('path');
    osMod = require('os');
    Gun = require('../../gun');
    try{ require('../../sea'); }catch(e){}
    Radix = require('../../lib/radix');
    Radisk = require('../../lib/radisk');
    require('../../lib/store');
    require('../../lib/radmigtmp');
    Rmem = require('../../lib/rmem');
    RFS = require('../../lib/rfs');
    RS3 = require('../../lib/rs3');
    Rindexed = require('../../lib/rindexed');
    Ropfs = require('../../lib/ropfs');
    RadMix = require('../../lib/rfsmix');
  }

  function hasWebCrypto(){
    try{
      if(isBrowser){
        return !!(window.crypto && window.crypto.subtle && (!window.location || 'file:' !== window.location.protocol));
      }
      if(Gun && Gun.SEA){ return true; }
      var c = require('crypto');
      return !!(c && (c.webcrypto || c.subtle));
    }catch(e){ return false }
  }

  function hasRealIDB(){
    try{ return isBrowser && ('undefined' !== typeof indexedDB) && !!indexedDB && (!location || 'file:' !== location.protocol); }
    catch(e){ return false }
  }

  function hasRealOPFS(){
    try{ return isBrowser && ('undefined' !== typeof navigator) && !!navigator.storage && 'function' === typeof navigator.storage.getDirectory && (!location || 'file:' !== location.protocol); }
    catch(e){ return false }
  }

  function nextId(tag, pre){
    return (pre || 'uni_') + tag + '_' + (new Date().getTime().toString(36)) + '_' + (++seq);
  }

  function cleanupStores(fileKey){
    try{ if(Radisk && Radisk.has){ delete Radisk.has[fileKey]; } }catch(e){}
    try{ if(RFS && RFS.stores){ delete RFS.stores[fileKey]; } }catch(e){}
    try{ if(RS3 && RS3.stores){ delete RS3.stores[fileKey]; } }catch(e){}
    try{ if(Rindexed && Rindexed.stores){ delete Rindexed.stores[fileKey]; } }catch(e){}
    try{ if(Ropfs && Ropfs.stores){ delete Ropfs.stores[fileKey]; } }catch(e){}
    if(isBrowser && window.localStorage){
      try{ window.localStorage.removeItem('old_' + fileKey + '_corrupted'); }catch(e){}
    }
  }

  function tapStore(st){
    if(!st || st._beat){ return st }
    st._beat = 1;
    ['get', 'put', 'del', 'move', 'list'].forEach(function(m){
      var fn = st[m];
      if('function' !== typeof fn){ return }
      st[m] = function(){
        var args = Array.prototype.slice.call(arguments);
        var last = args.length - 1;
        if('function' === typeof args[last]){
          var cb = args[last];
          args[last] = function(){ beat(); return cb.apply(this, arguments); };
        }
        return fn.apply(this, args);
      };
    });
    return st;
  }

  // Explicitly ensure Gun.TESTING is false during isolated Gun instantiation so lib/store.js does NOT hijack opt.file -> 'radatatest'
  function openGun(opt){
    var prev = Gun.TESTING;
    Gun.TESTING = false;
    try{
      var cfg = {
        file: opt.file,
        store: tapStore(opt.store),
        chunk: opt.chunk || 1200,
        until: u !== opt.until ? opt.until : 1,
        radisk: true,
        localStorage: false,
        multicast: false,
        axe: false,
        peers: [],
        rfs: false,
        opfs: false
      };
      if(u !== opt.corruptedFile){ cfg.corruptedFile = opt.corruptedFile; }
      if(u !== opt.migrate){ cfg.migrate = opt.migrate; }
      if(u !== opt.max){ cfg.max = opt.max; }
      return Gun(cfg);
    } finally {
      Gun.TESTING = prev;
    }
  }

  var lastBeat = Date.now();
  function beat(){ lastBeat = Date.now(); }

  function watchIdle(idleMs, onTimeout){
    var start = Date.now(), cap = idleMs * 10, stopped = false, to;
    function tick(){
      if(stopped){ return }
      var now = Date.now(), idle = now - lastBeat;
      if(idle < idleMs && (now - start) < cap){
        to = setTimeout(tick, idleMs - idle);
        return;
      }
      stopped = true;
      onTimeout(idle);
    }
    to = setTimeout(tick, idleMs);
    return function(){ stopped = true; clearTimeout(to); };
  }

  function readNode(gun, soul, check, timeoutMs){
    return new Promise(function(resolve, reject){
      var done = false, last;
      var stop = watchIdle(timeoutMs || 8000, function(idle){
        if(done){ return }
        done = true;
        reject(new Error('Timeout reading "' + soul + '" (idle ' + idle + 'ms, last: ' + (last ? JSON.stringify(last) : 'none') + ')'));
      });
      gun.get(soul).on(function(d, k, m, ev){
        if(done || !d){ return }
        beat();
        last = d;
        if(check && !check(d)){ return }
        done = true;
        stop();
        try{ ev && ev.off(); }catch(e){}
        var copy = {}, ks = Object.keys(d);
        for(var i = 0; i < ks.length; i++){ copy[ks[i]] = d[ks[i]]; }
        resolve(copy);
      });
    });
  }

  function putNode(gun, soul, data, timeoutMs){
    return new Promise(function(resolve, reject){
      var done = false;
      var stop = watchIdle(timeoutMs || 8000, function(idle){
        if(done){ return }
        done = true;
        reject(new Error('Timeout putting "' + soul + '" (idle ' + idle + 'ms)'));
      });
      gun.get(soul).put(data, function(ack){
        if(done){ return }
        beat();
        done = true;
        stop();
        if(ack && ack.err){ return reject(new Error(String(ack.err))); }
        resolve(ack);
      });
    });
  }

  function radRead(rad, key){
    return new Promise(function(resolve, reject){
      rad(key, function(err, val){
        if(err){ return reject(new Error(String(err))); }
        resolve(val);
      });
    });
  }

  function radWrite(rad, key, val){
    return new Promise(function(resolve, reject){
      rad(key, val, function(err, ok){
        if(err){ return reject(new Error(String(err))); }
        resolve(ok);
      });
    });
  }

  function storeGet(store, f){
    return new Promise(function(resolve, reject){
      store.get(f, function(err, d){
        beat();
        if(err){ return reject(new Error(String(err))); }
        resolve(d);
      });
    });
  }

  function storePut(store, f, d){
    return new Promise(function(resolve, reject){
      store.put(f, d, function(err, ok){
        beat();
        if(err){ return reject(new Error(String(err))); }
        resolve(ok);
      });
    });
  }

  function storeDel(store, f){
    return new Promise(function(resolve, reject){
      if(!store.del){ return resolve(); }
      store.del(f, function(err){
        beat();
        if(err){ return reject(new Error(String(err))); }
        resolve();
      });
    });
  }

  function storeMove(store, a, b){
    return new Promise(function(resolve, reject){
      if(!store.move){ return reject(new Error('No store.move')); }
      store.move(a, b, function(err){
        beat();
        if(err){ return reject(new Error(String(err))); }
        resolve();
      });
    });
  }

  function storeListAll(store){
    return new Promise(function(resolve, reject){
      if(!store.list){ return resolve(null); }
      var out = [], finished = false;
      store.list(function(name, err){
        if(finished){ return }
        beat();
        if(err){ finished = true; reject(err); return; }
        if(!name){ finished = true; resolve(out); return; }
        out.push(name);
      });
    });
  }

  // Spec-faithful asynchronous mock IndexedDB driving REAL lib/rindexed.js in Node or file:// browser
  function createMockIDB(opt){
    var ms = (opt && u !== opt.ms) ? opt.ms : 1;
    var dbs = Object.create(null);
    return {
      open: function(name){
        var req = { result: null, onupgradeneeded: null, onsuccess: null, onerror: null };
        setTimeout(function(){
          var fresh = !dbs[name];
          var data = dbs[name] || (dbs[name] = Object.create(null));
          req.result = {
            createObjectStore: function(s){ if(!data[s]){ data[s] = Object.create(null); } },
            close: function(){},
            transaction: function(stores){
              var sName = Array.isArray(stores) ? stores[0] : stores;
              var tx = { onsuccess: null, onabort: null, onerror: null };
              tx.objectStore = function(sn){
                var map = data[sn || sName] || (data[sn || sName] = Object.create(null));
                return {
                  put: function(val, key){
                    var r = { onsuccess: null, onabort: null, onerror: null };
                    setTimeout(function(){ map['' + key] = val; r.onsuccess && r.onsuccess({ target: r }); }, ms);
                    return r;
                  },
                  get: function(key){
                    var r = { result: u, onsuccess: null, onabort: null, onerror: null };
                    setTimeout(function(){ r.result = map['' + key]; r.onsuccess && r.onsuccess({ target: r }); }, ms);
                    return r;
                  },
                  'delete': function(key){
                    var r = { onsuccess: null, onabort: null, onerror: null };
                    setTimeout(function(){ delete map['' + key]; r.onsuccess && r.onsuccess({ target: r }); }, ms);
                    return r;
                  }
                };
              };
              return tx;
            }
          };
          if(fresh && req.onupgradeneeded){ req.onupgradeneeded({ target: req }); }
          req.onsuccess && req.onsuccess({ target: req });
        }, ms);
        return req;
      },
      _dump: function(name){ return dbs[name]; }
    };
  }

  // Spec-faithful asynchronous OPFS mock driving REAL lib/ropfs.js in Node or file:// browser
  // Intentionally simulates Chromium's overwrite-on-fh.move(to) behavior to prove lib/ropfs.js blocks EEXIST.
  function createMockOPFSRoot(opt){
    var ms = (opt && u !== opt.ms) ? opt.ms : 1;
    var dirs = Object.create(null);
    function mkDomErr(name, msg){ var e = new Error(msg || name); e.name = name; return e; }
    function tick(fn){ if(ms){ setTimeout(fn, ms); } else { fn(); } }
    function makeDirHandle(files){
      return {
        kind: 'directory',
        getFileHandle: function(name, opts){
          return new Promise(function(resolve, reject){
            tick(function(){
              var exists = Object.prototype.hasOwnProperty.call(files, name);
              if(!exists){
                if(opts && opts.create){ files[name] = ''; }
                else { return reject(mkDomErr('NotFoundError', name + ' not found')); }
              }
              resolve({
                kind: 'file',
                name: name,
                createWritable: function(){
                  return Promise.resolve({
                    _buf: '',
                    write: function(d){ this._buf += ('' + d); return Promise.resolve(); },
                    close: function(){ files[name] = this._buf; return Promise.resolve(); },
                    abort: function(){ return Promise.resolve(); }
                  });
                },
                getFile: function(){
                  var cur = Object.prototype.hasOwnProperty.call(files, name) ? files[name] : null;
                  if(null === cur){ return Promise.reject(mkDomErr('NotFoundError', 'gone')); }
                  return Promise.resolve({ text: function(){ return Promise.resolve(cur); } });
                },
                move: function(newName){
                  return new Promise(function(res, rej){
                    tick(function(){
                      if(!Object.prototype.hasOwnProperty.call(files, name)){
                        return rej(mkDomErr('NotFoundError', 'gone'));
                      }
                      var txt = files[name];
                      delete files[name];
                      files[newName] = txt; // intentional Chromium overwrite semantics if caller didn't guard
                      res();
                    });
                  });
                }
              });
            });
          });
        },
        removeEntry: function(name){
          return new Promise(function(resolve, reject){
            tick(function(){
              if(!Object.prototype.hasOwnProperty.call(files, name)){
                return reject(mkDomErr('NotFoundError', name + ' missing'));
              }
              delete files[name];
              resolve();
            });
          });
        },
        entries: function(){
          var ks = Object.keys(files), idx = 0;
          return {
            next: function(){
              return new Promise(function(resolve){
                setTimeout(function(){
                  if(idx >= ks.length){ return resolve({ done: true, value: u }); }
                  var k = ks[idx++];
                  resolve({ done: false, value: [k, { kind: 'file', name: k }] });
                }, 0);
              });
            }
          };
        }
      };
    }
    return {
      getDirectoryHandle: function(sub){
        if(!dirs[sub]){ dirs[sub] = Object.create(null); }
        return Promise.resolve(makeDirHandle(dirs[sub]));
      },
      getFileHandle: function(){
        return Promise.reject(mkDomErr('NotFoundError', 'root'));
      },
      removeEntry: function(sub){
        delete dirs[sub];
        return Promise.resolve();
      }
    };
  }

  // Paginated S3 client mock used by Node's real lib/rs3.js and browser paginated S3 adapter
  function createPaginatedS3Client(opt){
    var ms = (opt && u !== opt.ms) ? opt.ms : 1;
    var page = (opt && opt.page) || 4;
    var objects = Object.create(null);
    return {
      _objects: objects,
      putObject: function(params, cb){
        objects[params.Key] = params.Body;
        setTimeout(function(){ cb && cb(null, { ETag: '"1"' }); }, ms);
      },
      getObject: function(params, cb){
        setTimeout(function(){
          if(!Object.prototype.hasOwnProperty.call(objects, params.Key)){
            return cb && cb({ code: 'NoSuchKey' });
          }
          cb && cb(null, { Body: objects[params.Key] });
        }, ms);
      },
      deleteObject: function(params, cb){
        delete objects[params.Key];
        setTimeout(function(){ cb && cb(null, {}); }, ms);
      },
      listObjectsV2: function(params, cb){
        setTimeout(function(){
          var pfx = (params && params.Prefix) || '';
          var keys = Object.keys(objects).filter(function(k){ return !pfx || 0 === k.indexOf(pfx); }).sort();
          var start = params && params.ContinuationToken ? parseInt(params.ContinuationToken, 10) : 0;
          var slice = keys.slice(start, start + page);
          var hasMore = (start + page) < keys.length;
          cb && cb(null, {
            IsTruncated: hasMore,
            NextContinuationToken: hasMore ? String(start + page) : u,
            Contents: slice.map(function(k){ return { Key: k }; })
          });
        }, ms);
      }
    };
  }

  function asStr(v){
    return (v && 'string' !== typeof v && 'function' === typeof v.toString) ? v.toString('utf8') : v;
  }

  function walkObj(node, pre, cb){
    if(!node || 'object' !== typeof node){ return }
    var ks = Object.keys(node);
    for(var i = 0; i < ks.length; i++){
      var k = ks[i];
      if('' === k){ cb(node[k], pre); continue; }
      walkObj(node[k], pre + k, cb);
    }
  }

  function parseRadStr(raw){
    var disk = Radix(), s = String.fromCharCode(31);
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
      } else {
        return null;
      }
      tmp = split(tmp[2]) || '';
      if('\n' === tmp[0]){ continue }
      if('=' === tmp[0] || ':' === tmp[0]){ v = tmp[1]; }
      if(u !== k && u !== v){ disk(pre.join(''), v); }
      tmp = split(tmp[2]);
      if(tmp && (tmp[2] || '').length >= prevLen){ break }
    }
    return disk;
  }

  function walkRawChunk(raw, cb){
    raw = asStr(raw);
    if(!raw){ return false }
    if(String.fromCharCode(31) === raw[0]){
      var disk = parseRadStr(raw);
      if(!disk){ return false }
      Radix.map(disk, cb);
      return true;
    }
    if('{' === raw[0]){
      try{
        var tree = JSON.parse(raw);
        if(!tree || 'object' !== typeof tree || Array.isArray(tree)){ return false }
        walkObj(tree, '', cb);
        return true;
      }catch(e){ return false }
    }
    return false;
  }

  function decodeAuditKey(file, raw){
    raw = asStr(raw);
    if(file.indexOf(',~') >= 0){
      var first = u;
      walkRawChunk(raw, function(v, k){ if(u === first || k < first){ first = k; } });
      return first;
    }
    var k = Radisk.dec(file);
    if('string' === typeof k){ return k }
    try{ return decodeURIComponent(file); }catch(e){ return file; }
  }

  function auditPartitionMap(rawMap){
    var dirRaw = asStr(rawMap['%1C']), partitions = [];
    if(dirRaw){
      walkRawChunk(dirRaw, function(v, k){ if(v){ partitions.push(k); } });
    }
    partitions.sort();
    var seen = Object.create(null), unparsable = 0, mislocated = 0, duplicates = 0, orphaned = 0, strayTmps = 0;
    var fKeys = Object.keys(rawMap);
    for(var i = 0; i < fKeys.length; i++){
      var fn = fKeys[i], raw = asStr(rawMap[fn]);
      if('.tmp' === fn.slice(-4)){ strayTmps++; continue; }
      if('%1C' === fn || '.' === fn[0]){ continue }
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
    return { unparsable: unparsable, mislocated: mislocated, duplicates: duplicates, orphaned: orphaned, strayTmps: strayTmps };
  }

  function auditPartitions(store){
    return storeListAll(store).then(function(names){
      if(!names){ return { files: 'n/a', audit: 'skipped(no-list)' }; }
      var rawMap = Object.create(null), strayTmps = 0;
      return Promise.all(names.map(function(n){
        if('.tmp' === n.slice(-4)){ strayTmps++; return Promise.resolve(); }
        return new Promise(function(res){
          store.get(n, function(err, d){ if(!err && u !== d){ rawMap[n] = d; } res(); });
        });
      })).then(function(){
        var r = auditPartitionMap(rawMap);
        r.strayTmps = strayTmps;
        r.files = names.length;
        r.audit = (r.unparsable + r.mislocated + r.duplicates + r.orphaned + r.strayTmps === 0)
          ? 'PASS'
          : ('FAIL(u=' + r.unparsable + ',m=' + r.mislocated + ',d=' + r.duplicates + ',o=' + r.orphaned + ',t=' + r.strayTmps + ')');
        return r;
      });
    }, function(){
      return { files: 'err', audit: 'FAIL(list)' };
    });
  }

  function createEnv(kind, opt){
    opt = opt || {};
    var file = nextId(kind, opt.pre || 'uni_');
    var fast = !!opt.bench;
    var ms = fast ? 0 : 1;
    if('rfs' === kind){
      var dir = fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'gun-' + file + '-'));
      var parent = pathMod.dirname(dir), bname = pathMod.basename(dir);
      var cFile = pathMod.join(parent, 'old_' + bname + '_corrupted');
      var qDir = cFile + '.files';
      return {
        kind: 'rfs',
        hasList: true,
        supportsTmps: true,
        file: dir,
        corruptedFile: fast ? false : cFile,
        makeStore: function(){
          cleanupStores(dir);
          return RFS({ file: dir, fsync: false });
        },
        seed: function(files, tmps){
          var ks = Object.keys(files);
          for(var i = 0; i < ks.length; i++){
            fsMod.writeFileSync(pathMod.join(dir, ks[i]), files[ks[i]], 'utf8');
          }
          if(tmps && tmps.base){
            var bk = Object.keys(tmps.base);
            for(var bi = 0; bi < bk.length; bi++){
              fsMod.writeFileSync(pathMod.join(dir, bk[bi]), tmps.base[bk[bi]], 'utf8');
            }
          }
          if(tmps && tmps.parent){
            var pk = Object.keys(tmps.parent);
            for(var pi = 0; pi < pk.length; pi++){
              var nm = pk[pi].replace(/^[^-]+-/, bname + '-');
              fsMod.writeFileSync(pathMod.join(parent, nm), tmps.parent[pk[pi]], 'utf8');
            }
          }
          return Promise.resolve();
        },
        inspectRaw: function(){
          var out = Object.create(null);
          if(!fsMod.existsSync(dir)){ return Promise.resolve(out); }
          var entries = fsMod.readdirSync(dir);
          for(var i = 0; i < entries.length; i++){
            var fn = entries[i];
            if(fsMod.statSync(pathMod.join(dir, fn)).isFile()){
              out[fn] = fsMod.readFileSync(pathMod.join(dir, fn), 'utf8');
            }
          }
          return Promise.resolve(out);
        },
        cleanup: function(){
          cleanupStores(dir);
          try{ fsMod.rmSync(dir, { recursive: true, force: true }); }catch(e){}
          try{ fsMod.rmSync(qDir, { recursive: true, force: true }); }catch(e){}
          try{ if(fsMod.existsSync(cFile)){ fsMod.unlinkSync(cFile); } }catch(e){}
        }
      };
    }

    if('rs3' === kind){
      var s3c = createPaginatedS3Client({ ms: ms, page: fast ? 16 : 4 });
      var s3Pre = file + '/';
      return {
        kind: 'rs3',
        hasList: true,
        file: file,
        corruptedFile: false,
        makeStore: function(){
          cleanupStores(file);
          return RS3({ file: file, rfs: false, s3: { bucket: 'uni-bucket', s3: s3c } });
        },
        seed: function(files){
          var ks = Object.keys(files);
          for(var i = 0; i < ks.length; i++){ s3c._objects[s3Pre + ks[i]] = files[ks[i]]; }
          return Promise.resolve();
        },
        inspectRaw: function(){
          var out = Object.create(null), ks = Object.keys(s3c._objects);
          for(var i = 0; i < ks.length; i++){
            if(0 === ks[i].indexOf(s3Pre)){ out[ks[i].slice(s3Pre.length)] = s3c._objects[ks[i]]; }
          }
          return Promise.resolve(out);
        },
        cleanup: function(){ cleanupStores(file); }
      };
    }

    if('rindexed' === kind){
      var realIdb = hasRealIDB();
      var mockIdb = realIdb ? null : createMockIDB({ ms: ms });
      return {
        kind: 'rindexed' + (realIdb ? '(real)' : '(mock)'),
        hasList: false,
        file: file,
        corruptedFile: false,
        makeStore: function(){
          cleanupStores(file);
          return Rindexed(realIdb ? { file: file } : { file: file, indexedDB: mockIdb });
        },
        seed: function(files){
          var st = this.makeStore();
          var ks = Object.keys(files);
          return Promise.all(ks.map(function(k){ return storePut(st, k, files[k]); }));
        },
        cleanup: function(){
          cleanupStores(file);
          if(realIdb){ try{ indexedDB.deleteDatabase(file); }catch(e){} }
        }
      };
    }

    if('ropfs' === kind){
      var realOpfs = hasRealOPFS();
      var mockOpfs = realOpfs ? null : createMockOPFSRoot({ ms: ms });
      var subName = Ropfs.dir(file);
      return {
        kind: 'ropfs' + (realOpfs ? '(real)' : '(mock)'),
        hasList: true,
        file: file,
        corruptedFile: false,
        makeStore: function(){
          cleanupStores(file);
          return Ropfs(realOpfs ? { file: file } : { file: file, opfs: mockOpfs });
        },
        seed: function(files){
          var st = this.makeStore();
          var ks = Object.keys(files);
          return Promise.all(ks.map(function(k){ return storePut(st, k, files[k]); }));
        },
        inspectRaw: function(){
          var st = this.makeStore();
          return storeListAll(st).then(function(list){
            var out = Object.create(null);
            if(!list){ return out; }
            return Promise.all(list.map(function(fn){
              return storeGet(st, fn).then(function(d){ out[fn] = d; });
            })).then(function(){ return out; });
          });
        },
        cleanup: function(){
          cleanupStores(file);
          if(realOpfs){
            try{ navigator.storage.getDirectory().then(function(r){ return r.removeEntry(subName, { recursive: true }); }).catch(function(){}); }catch(e){}
          } else {
            try{ mockOpfs.removeEntry(subName); }catch(e){}
          }
        }
      };
    }

    if('rfsmix' === kind){
      var slowEnv = createEnv(isBrowser ? 'rindexed' : 'rs3', opt);
      var fastDir = !isBrowser ? fsMod.mkdtempSync(pathMod.join(osMod.tmpdir(), 'gun-mixfast-' + file + '-')) : null;
      var fastFile = !isBrowser ? fastDir : (file + '_fast');
      var realOpfsFast = isBrowser && hasRealOPFS();
      var mockOpfsFast = isBrowser && !realOpfsFast ? createMockOPFSRoot({ ms: ms }) : null;
      var fastSub = Ropfs.dir(fastFile);
      var fastReads = 0, slowReads = 0;

      return {
        kind: isBrowser ? ('rfsmix(ropfs->rindexed' + (realOpfsFast ? '-real' : '-mock') + ')') : 'rfsmix(rfs->rs3)',
        hasList: !isBrowser,
        isBrowserIdbSlow: isBrowser,
        file: file + '_mix',
        corruptedFile: false,
        _stats: function(){ return { fastReads: fastReads, slowReads: slowReads }; },
        _slowReads: function(){ return slowReads; },
        makeStore: function(){
          var fastSt, slowSt = slowEnv.makeStore();
          if(!isBrowser){
            cleanupStores(fastDir);
            fastSt = RFS({ file: fastDir, fsync: false });
          } else {
            cleanupStores(fastFile);
            fastSt = Ropfs(realOpfsFast ? { file: fastFile } : { file: fastFile, opfs: mockOpfsFast });
          }
          var origFastGet = fastSt.get, origSlowGet = slowSt.get;
          fastSt.get = function(f, cb){ fastReads++; return origFastGet(f, cb); };
          slowSt.get = function(f, cb){ slowReads++; return origSlowGet(f, cb); };
          return RadMix(fastSt, slowSt);
        },
        seed: function(files){
          return slowEnv.seed(files);
        },
        cleanup: function(){
          cleanupStores(file + '_mix');
          cleanupStores(fastFile);
          slowEnv.cleanup();
          if(!isBrowser){
            try{ fsMod.rmSync(fastDir, { recursive: true, force: true }); }catch(e){}
          } else if(realOpfsFast){
            try{ navigator.storage.getDirectory().then(function(r){ return r.removeEntry(fastSub, { recursive: true }); }).catch(function(){}); }catch(e){}
          } else if(mockOpfsFast){
            try{ mockOpfsFast.removeEntry(fastSub); }catch(e){}
          }
        }
      };
    }

    throw new Error('Unknown backend: ' + kind);
  }

  function activeBackends(){
    return isBrowser
      ? ['ropfs', 'rindexed', 'rs3', 'rfsmix']
      : ['rfs', 'rs3', 'ropfs', 'rindexed', 'rfsmix'];
  }

  var M = {
    isBrowser: isBrowser,
    Gun: Gun,
    Radix: Radix,
    Radisk: Radisk,
    Rmem: Rmem,
    RFS: RFS,
    RS3: RS3,
    Rindexed: Rindexed,
    Ropfs: Ropfs,
    RadMix: RadMix,
    hasWebCrypto: hasWebCrypto,
    hasRealIDB: hasRealIDB,
    hasRealOPFS: hasRealOPFS,
    nextId: nextId,
    cleanupStores: cleanupStores,
    openGun: openGun,
    beat: beat,
    watchIdle: watchIdle,
    readNode: readNode,
    putNode: putNode,
    radRead: radRead,
    radCall: radRead,
    radWrite: radWrite,
    storeGet: storeGet,
    storePut: storePut,
    storeDel: storeDel,
    storeMove: storeMove,
    storeListAll: storeListAll,
    createMockIDB: createMockIDB,
    createMockOPFSRoot: createMockOPFSRoot,
    createPaginatedS3Client: createPaginatedS3Client,
    asStr: asStr,
    walkObj: walkObj,
    parseRadStr: parseRadStr,
    walkRawChunk: walkRawChunk,
    decodeAuditKey: decodeAuditKey,
    auditPartitionMap: auditPartitionMap,
    auditPartitions: auditPartitions,
    createEnv: createEnv,
    activeBackends: activeBackends
  };

  if(isBrowser){
    (root.uni = root.uni || {}).mock = M;
  } else {
    module.exports = M;
  }
}());
