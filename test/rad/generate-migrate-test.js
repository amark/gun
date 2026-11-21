'use strict';

/*
  Generate real historical RAD on-disk datasets & ES5 snapshot bundle in test/rad/old/
  using authentic npm peer versions (0.2019.627, 0.2019.1228, 0.2020.421, 0.2020.1241).

  Usage:
    node test/rad/generate-migrate-test.js          # regenerate test/rad/old/* & verify readback
    node test/rad/generate-migrate-test.js --live   # run live upgrade verification (no repo writes)
*/

var fs = require('fs');
var path = require('path');
var os = require('os');
var assert = require('assert');
var cp = require('child_process');
var execFileSync = cp.execFileSync;
var RadixLib = require(path.resolve(__dirname, '../../lib/radix'));
var RadiskLib = require(path.resolve(__dirname, '../../lib/radisk'));

var RAD_TEST_DIR = __dirname;
var REPO_ROOT = path.resolve(RAD_TEST_DIR, '../..');
var GITHUB_INDEX = path.join(REPO_ROOT, 'index.js');
var OLD_DIR = path.join(RAD_TEST_DIR, 'old');
var OLD2020_DIR = path.join(RAD_TEST_DIR, 'old2020json');
var CACHE_DIR = path.join(os.tmpdir(), 'gun-migrate-peers-cache');

var STANDARD_ERAS = ['0.2019.627', '0.2019.1228', '0.2020.421', '0.2020.1241'];
var PERSON_COUNT = 24;
var EDGE_COUNT = 3;
var DIRTY_COUNT_DEFAULT = 35;
var DIRTY_COUNT_1241 = 40;

function pad2(n){
  return (n < 10 ? '0' : '') + n;
}

function ensureDir(dir){
  try{
    fs.mkdirSync(dir, { recursive: true });
  }catch(e){
    if(!fs.existsSync(dir)){ fs.mkdirSync(dir); }
  }
}

function rmDir(dir){
  if(!dir || !fs.existsSync(dir)){ return }
  if(fs.rmSync){
    fs.rmSync(dir, { recursive: true, force: true });
    return;
  }
  var items = fs.readdirSync(dir);
  for(var i = 0; i < items.length; i++){
    var p = path.join(dir, items[i]);
    if(fs.statSync(p).isDirectory()){ rmDir(p); }
    else { fs.unlinkSync(p); }
  }
  fs.rmdirSync(dir);
}

function resolvePeer(ver){
  if('current' === ver){
    return REPO_ROOT;
  }
  if('0.2020.1241' === ver){
    var sibling = path.resolve(REPO_ROOT, '../npm');
    var siblingPkg = path.join(sibling, 'package.json');
    if(fs.existsSync(siblingPkg)){
      try{
        var meta = JSON.parse(fs.readFileSync(siblingPkg, 'utf8'));
        if(meta && '0.2020.1241' === meta.version){
          return sibling;
        }
      }catch(e){}
    }
  }
  var installRoot = path.join(CACHE_DIR, 'gun_' + ver);
  var modDir = path.join(installRoot, 'node_modules', 'gun');
  var modPkg = path.join(modDir, 'package.json');
  if(fs.existsSync(modPkg)){
    return modDir;
  }
  ensureDir(installRoot);
  var pkgFile = path.join(installRoot, 'package.json');
  if(!fs.existsSync(pkgFile)){
    fs.writeFileSync(pkgFile, JSON.stringify({ name: 'gun-peer-cache-' + ver, private: true }));
  }
  execFileSync('npm', ['install', '--no-save', '--silent', '--no-audit', '--no-fund', 'gun@' + ver], {
    cwd: installRoot,
    encoding: 'utf8',
    timeout: 120000
  });
  assert(fs.existsSync(modPkg), 'Failed to install gun@' + ver + ' into ' + modDir);
  return modDir;
}

function runNodeScript(script, cwd, args){
  return execFileSync(process.execPath, ['-e', script].concat(args || []), {
    cwd: cwd,
    encoding: 'utf8',
    timeout: 60000
  });
}

function writeStandardEraWithPeer(ver, modDir, outDir, workDir){
  rmDir(outDir);
  ensureDir(outDir);
  var script = [
    'var modDir = process.argv[1];',
    'var dataDir = process.argv[2];',
    'var ver = process.argv[3];',
    'var count = parseInt(process.argv[4], 10);',
    'var edges = parseInt(process.argv[5], 10);',
    'var Gun = require(modDir);',
    'try{ if(!Gun.SEA){ require(require("path").join(modDir, "sea")); } }catch(e){}',
    'function pad(n){ return (n < 10 ? "0" : "") + n; }',
    'var gun = Gun({ file: dataDir, chunk: 1024, until: 5, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'function putOne(ref, val){',
    '  return new Promise(function(res){',
    '    var settled = false;',
    '    var to = setTimeout(function(){ if(!settled){ settled = true; res(); } }, 400);',
    '    ref.put(val, function(){',
    '      if(settled){ return }',
    '      settled = true; clearTimeout(to); res();',
    '    });',
    '  });',
    '}',
    'function run(){',
    '  var chain = Promise.resolve();',
    '  var pplIndex = {};',
    '  for(var i = 0; i < count; i++){',
    '    (function(idx){',
    '      var id = "p" + pad(idx);',
    '      var nextId = "p" + pad((idx + 1) % count);',
    '      var adj = {};',
    '      for(var e = 1; e <= edges; e++){',
    '        var tgt = "p" + pad((idx + e) % count);',
    '        adj[tgt] = { "#": tgt };',
    '      }',
    '      pplIndex[id] = { "#": id };',
    '      chain = chain.then(function(){',
    '        return putOne(gun.get(id), {',
    '          name: "Person_" + idx,',
    '          age: 20 + idx,',
    '          ok: (idx % 2 === 0),',
    '          empty: null,',
    '          ratio: idx + 0.5,',
    '          tricky: "line1\\nline2\\t\\"q\\"\\u001fc\\\\end",',
    '          link: { "#": nextId }',
    '        });',
    '      }).then(function(){',
    '        return putOne(gun.get(id + "/knows"), adj);',
    '      });',
    '    }(i));',
    '  }',
    '  return chain.then(function(){',
    '    return putOne(gun.get("people"), pplIndex);',
    '  }).then(function(){',
    '    return putOne(gun.get("special/key*with%chars"), {',
    '      val: "star%2A&pct%1B",',
    '      unicode: "caf\\u00e9 \\ud83d\\ude80 \\u65e5\\u672c\\u8a9e",',
    '      zero: 0,',
    '      falsy: false,',
    '      emptyStr: ""',
    '    });',
    '  }).then(function(){',
    '    return putOne(gun.get("config/app"), { theme: "dark", limit: 42, era: ver });',
    '  }).then(function(){',
    '    return new Promise(function(res){',
    '      if(!gun.user){ res(null); return }',
    '      var user = gun.user();',
    '      var done = false;',
    '      setTimeout(function(){ if(!done){ done = true; res(null); } }, 5000);',
    '      user.create("mig_alice", "correct-horse-battery-staple", function(cAck){',
    '        if(done || (cAck && cAck.err)){ if(!done){ done = true; res(null); } return }',
    '        user.auth("mig_alice", "correct-horse-battery-staple", function(aAck){',
    '          if(done || (aAck && aAck.err)){ if(!done){ done = true; res(null); } return }',
    '          var pub = aAck && aAck.sea && aAck.sea.pub ? aAck.sea.pub : null;',
    '          user.get("profile").put({ bio: "hello from " + ver, score: 77 }, function(){',
    '            setTimeout(function(){ if(!done){ done = true; res(pub); } }, 350);',
    '          });',
    '        });',
    '      });',
    '    });',
    '  }).then(function(seaPub){',
    '    setTimeout(function(){',
    '      console.log("GEN_META:" + JSON.stringify({ era: ver, seaPub: seaPub }));',
    '      process.exit(0);',
    '    }, 350);',
    '  });',
    '}',
    'run().catch(function(err){ console.error(err); process.exit(1); });'
  ].join('\n');

  var out = runNodeScript(script, workDir, [modDir, outDir, ver, String(PERSON_COUNT), String(EDGE_COUNT)]);
  var lines = out.trim().split('\n');
  for(var i = lines.length - 1; i >= 0; i--){
    if(0 === lines[i].indexOf('GEN_META:')){
      return JSON.parse(lines[i].slice('GEN_META:'.length));
    }
  }
  throw new Error('Missing GEN_META output for ' + ver + ': ' + out);
}

function msleep(ms){
  try{
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    return;
  }catch(e){}
  var end = Date.now() + ms;
  while(Date.now() < end){}
}

function parseRadStr(raw){
  var disk = RadixLib();
  var s = String.fromCharCode(31);
  function split(t){
    if(!t){ return }
    var i = t.indexOf(s);
    if(!t[i]){ return }
    var o = {}, b = RadiskLib.decode(t.slice(i), o);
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
    if(undefined !== k && undefined !== v){ disk(pre.join(''), v); }
    tmp = split(tmp[2]);
    if(tmp && (tmp[2] || '').length >= prevLen){ break }
  }
  return disk;
}

function walkRadixObj(node, prefix, cb){
  if(!node || 'object' !== typeof node){ return }
  var keys = Object.keys(node);
  for(var i = 0; i < keys.length; i++){
    var k = keys[i];
    if('' === k){
      cb(node[k], prefix);
      continue;
    }
    walkRadixObj(node[k], prefix + k, cb);
  }
}

function walkRawRadix(raw, cb){
  var s = String.fromCharCode(31);
  if(!raw){ return false }
  if(raw[0] === s){
    var disk = parseRadStr(raw);
    if(!disk){ return false }
    RadixLib.map(disk, cb);
    return true;
  }
  if(raw[0] === '{'){
    try{
      var tree = JSON.parse(raw);
      if(!tree || 'object' !== typeof tree || Array.isArray(tree)){ return false }
      walkRadixObj(tree, '', cb);
      return true;
    }catch(e){ return false }
  }
  return false;
}

function countUndefBranchesInRaw(raw){
  if(!raw || raw[0] !== '{'){ return 0 }
  try{
    var tree = JSON.parse(raw);
    if(!tree || 'object' !== typeof tree){ return 0 }
    var stack = [tree], n = 0;
    while(stack.length){
      var cur = stack.pop();
      var keys = Object.keys(cur);
      for(var i = 0; i < keys.length; i++){
        var k = keys[i];
        if('' === k){
          var lf = cur[k];
          if(lf && 'object' === typeof lf && !Array.isArray(lf) && Object.prototype.hasOwnProperty.call(lf, 'undefined')){
            n++;
          }
          continue;
        }
        if('undefined' === k){ n++; continue }
        if(cur[k] && 'object' === typeof cur[k] && !Array.isArray(cur[k])){
          stack.push(cur[k]);
        }
      }
    }
    return n;
  }catch(e){ return 0 }
}

function extractNameValue(v, esc){
  if(v && 'object' === typeof v){ return v[':']; }
  if('string' === typeof v && 0 === v.indexOf(esc)){
    var gt = v.lastIndexOf('>');
    if(gt >= 0){
      return RadiskLib.decode(v.slice(0, gt), null, esc);
    }
  }
  return undefined;
}

function auditDirtyDir(dir){
  var files = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
  var dirEntries = {};
  var dirList = [];
  var dirPath = path.join(dir, '%1C');
  var unparsable = [];
  if(fs.existsSync(dirPath)){
    var dirRaw = fs.readFileSync(dirPath, 'utf8');
    var parsedDir = walkRawRadix(dirRaw, function(v, k){
      if(!v){ return }
      var dk = k;
      try{ dk = decodeURIComponent(k); }catch(e){}
      dirEntries[dk] = 1;
      dirList.push(dk);
    });
    if(!parsedDir){ unparsable.push('%1C'); }
  }
  dirList.sort();

  var esc = String.fromCharCode(27);
  var persisted = {};
  var allChunkNodes = {};
  var orphaned = [];
  var mislocated = 0;
  var duplicates = 0;
  var undefBranches = 0;
  var seenKeys = {};

  for(var i = 0; i < files.length; i++){
    var fn = files[i];
    if('%1C' === fn || '.' === fn[0] || '.tmp' === fn.slice(-4)){ continue }
    var decoded = fn;
    try{ decoded = decodeURIComponent(fn); }catch(e){}
    if('!' !== fn && !dirEntries[decoded]){
      orphaned.push(fn);
    }
    var nextChunk = null;
    for(var di = 0; di < dirList.length; di++){
      if(dirList[di] > decoded){
        nextChunk = dirList[di];
        break;
      }
    }
    var raw = fs.readFileSync(path.join(dir, fn), 'utf8');
    undefBranches += countUndefBranchesInRaw(raw);
    var okParse = walkRawRadix(raw, function(v, k){
      if(seenKeys[k]){ duplicates++; }
      seenKeys[k] = fn;
      if(nextChunk && k >= nextChunk){ mislocated++; }
      var parts = k.split(esc);
      var soul = parts[0], prop = parts[1];
      if(!soul || 'string' !== typeof prop){ return }
      if(/^k\d\d$/.test(soul) && 'name' === prop){
        var nm = extractNameValue(v, esc);
        var idx = parseInt(soul.slice(1), 10);
        if('string' === typeof nm && 0 === nm.indexOf('N_' + idx + '_w')){
          persisted[soul] = 1;
          allChunkNodes[soul] = 1;
        }
      }
    });
    if(!okParse){ unparsable.push(fn); }
  }

  return {
    persistedNodeIds: Object.keys(persisted).sort(),
    allChunkNodeIds: Object.keys(allChunkNodes).sort(),
    orphanedFiles: orphaned,
    mislocatedKeys: mislocated,
    duplicateKeys: duplicates,
    undefBranches: undefBranches,
    unparsableFiles: unparsable
  };
}

function writeDirtyEraWithPeer(spec, modDir, outDir, workDir){
  var best = null;
  for(var attempt = 0; attempt < 5; attempt++){
    rmDir(outDir);
    ensureDir(outDir);
    var burstScript = [
      'var modDir = process.argv[1];',
      'var dataDir = process.argv[2];',
      'var chunkSz = parseInt(process.argv[3], 10);',
      'var count = parseInt(process.argv[4], 10);',
      'var withEdges = process.argv[5] === "1";',
      'var Gun = require(modDir);',
      'function pad(n){ return (n < 10 ? "0" : "") + n; }',
      'var gun = Gun({ file: dataDir, chunk: chunkSz, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
      'for(var w = 0; w < 3; w++){',
      '  (function(wave){',
      '    setTimeout(function(){',
      '      for(var i = 0; i < count; i++){',
      '        var id = "k" + pad(i);',
      '        var nextId = "k" + pad((i + 1) % count);',
      '        gun.get(id).put({',
      '          name: "N_" + i + "_w" + wave,',
      '          wave: wave,',
      '          esc: "a\\\\\\"b\\\\c\\nd",',
      '          pad: "zzzzzzzzzzzzzzzzzzzzzzzzzz"',
      '        });',
      '        if(withEdges){',
      '          var adj = {};',
      '          adj[nextId] = { "#": nextId };',
      '          gun.get(id + "/knows").put(adj);',
      '        }',
      '      }',
      '    }, wave * 15);',
      '  }(w));',
      '}',
      'setTimeout(function(){ process.exit(0); }, 850);'
    ].join('\n');

    if(spec.sigkill){
      var child = cp.spawn(process.execPath, [
        '-e', burstScript, modDir, outDir, String(spec.chunk), String(spec.count), spec.withEdges ? '1' : '0'
      ], { cwd: workDir, stdio: 'ignore' });
      var exited = false;
      child.on('exit', function(){ exited = true; });
      var start = Date.now();
      while(!exited && Date.now() - start < 1200){
        if(fs.existsSync(outDir) && fs.readdirSync(outDir).length >= 5){
          msleep(35 + attempt * 25);
          break;
        }
        msleep(15);
      }
      try{ child.kill('SIGKILL'); }catch(e){}
      msleep(60);
    } else {
      try{
        execFileSync(process.execPath, [
          '-e', burstScript, modDir, outDir, String(spec.chunk), String(spec.count), spec.withEdges ? '1' : '0'
        ], { cwd: workDir, encoding: 'utf8', timeout: 10000, stdio: 'pipe' });
      }catch(e){
        // Tolerate non-zero exit/crash from historical peers under stress.
      }
    }

    var audit = auditDirtyDir(outDir);
    best = audit;
    var ok = audit.persistedNodeIds.length >= 10 && spec.accept(audit);
    if(ok){ return audit; }
  }
  return best;
}

function copyDirFiles(src, dst){
  ensureDir(dst);
  var entries = fs.readdirSync(src);
  for(var i = 0; i < entries.length; i++){
    var f = entries[i];
    if('.' === f[0] || '.tmp' === f.slice(-4)){ continue }
    var sp = path.join(src, f);
    if(!fs.statSync(sp).isFile()){ continue }
    fs.writeFileSync(path.join(dst, f), fs.readFileSync(sp));
  }
}

function readSnapshotFilesFromDisk(dir){
  var files = {};
  var entries = fs.readdirSync(dir).sort();
  for(var i = 0; i < entries.length; i++){
    var f = entries[i];
    if('.' === f[0] || '.tmp' === f.slice(-4)){ continue }
    var fp = path.join(dir, f);
    if(!fs.statSync(fp).isFile()){ continue }
    files[f] = fs.readFileSync(fp, 'utf8');
  }
  return files;
}

function verifySnapshotWithGithub(snapshotName, srcDir, meta, workDir){
  var verifyDir = path.join(workDir, 'verify_' + snapshotName.replace(/[^a-z0-9]/gi, '_'));
  rmDir(verifyDir);
  copyDirFiles(srcDir, verifyDir);

  var script = [
    'var assert = require("assert");',
    'var fs = require("fs");',
    'var path = require("path");',
    'var githubIndex = process.argv[1];',
    'var verifyDir = process.argv[2];',
    'var meta = JSON.parse(process.argv[3]);',
    'var Gun = require(githubIndex);',
    'var chunkSz = meta.chunk || 1024;',
    'var gun = Gun({ file: verifyDir, chunk: chunkSz, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'function readOne(soul, check){',
    '  return new Promise(function(res, rej){',
    '    var done = false;',
    '    var to = setTimeout(function(){ if(!done){ done = true; rej(new Error("Timeout reading " + soul)); } }, 4000);',
    '    gun.get(soul).on(function(d, k, m, ev){',
    '      if(done || !d || (check && !check(d))){ return }',
    '      done = true; clearTimeout(to); ev && ev.off(); res(Object.assign({}, d));',
    '    });',
    '  });',
    '}',
    'function putOne(soul, val){',
    '  return new Promise(function(res, rej){',
    '    var done = false;',
    '    var to = setTimeout(function(){ if(!done){ done = true; rej(new Error("Timeout writing " + soul)); } }, 4000);',
    '    gun.get(soul).put(val, function(a){',
    '      if(done){ return }',
    '      done = true; clearTimeout(to);',
    '      if(a && a.err){ rej(new Error(a.err)); return }',
    '      res();',
    '    });',
    '  });',
    '}',
    'function pad(n){ return (n < 10 ? "0" : "") + n; }',
    'function run(){',
    '  if(meta.kind === "dirty"){',
    '    var chain = Promise.resolve();',
    '    for(var i = 0; i < meta.persistedNodeIds.length; i++){',
    '      (function(nid){',
    '        var idx = parseInt(nid.slice(1), 10);',
    '        chain = chain.then(function(){',
    '          return readOne(nid, function(d){ return "string" === typeof d.name && 0 === d.name.indexOf("N_" + idx + "_w") && "undefined" !== typeof d.wave && !!d.esc && !!d.pad; });',
    '        });',
    '      }(meta.persistedNodeIds[i]));',
    '    }',
    '    return chain.then(function(){',
    '      if(!meta.unparsableFiles.length){',
    '        var cPath = path.join(path.dirname(verifyDir), "old_" + path.basename(verifyDir) + "_corrupted");',
    '        assert(!fs.existsSync(cPath), "Unexpected corrupt report file: " + cPath);',
    '      }',
    '      var w = [];',
    '      for(var wi = 0; wi < meta.count; wi++){',
    '        w.push(putOne("k" + pad(wi), { a_mig: true, zz_mig: true }));',
    '      }',
    '      return Promise.all(w);',
    '    }).then(function(){',
    '      return new Promise(function(res){ setTimeout(res, 120); });',
    '    }).then(function(){',
    '      console.log("VERIFY_OK:" + meta.era + ":" + meta.persistedNodeIds.length);',
    '    });',
    '  }',
    '  if(meta.kind === "old2020json"){',
    '    return readOne("test", function(d){ return d.paste === "hello world!!!"; }).then(function(d){',
    '      assert.strictEqual(d.paste, "hello world!!!");',
    '      console.log("VERIFY_OK:old2020json");',
    '    });',
    '  }',
    '  var chain2 = Promise.resolve();',
    '  for(var p = 0; p < meta.count; p++){',
    '    (function(idx){',
    '      var id = "p" + pad(idx);',
    '      chain2 = chain2.then(function(){',
    '        return readOne(id, function(d){',
    '          return d.name === "Person_" + idx && "undefined" !== typeof d.tricky && "undefined" !== typeof d.ok && "undefined" !== typeof d.age && "undefined" !== typeof d.ratio && "undefined" !== typeof d.empty && !!d.link;',
    '        }).then(function(d){',
    '          assert.strictEqual(d.age, 20 + idx);',
    '          assert.strictEqual(d.ok, idx % 2 === 0);',
    '          assert.strictEqual(d.empty, null);',
    '          assert.strictEqual(d.ratio, idx + 0.5);',
    '          assert.strictEqual(d.tricky, "line1\\nline2\\t\\"q\\"\\u001fc\\\\end");',
    '          assert(d.link && d.link["#"] === "p" + pad((idx + 1) % meta.count));',
    '          return readOne(id + "/knows", function(kd){',
    '            for(var e = 1; e <= meta.edges; e++){',
    '              if(!kd["p" + pad((idx + e) % meta.count)]){ return false }',
    '            }',
    '            return true;',
    '          });',
    '        });',
    '      });',
    '    }(p));',
    '  }',
    '  return chain2.then(function(){',
    '    return readOne("people", function(d){',
    '      for(var pi = 0; pi < meta.count; pi++){ if(!d["p" + pad(pi)]){ return false } }',
    '      return true;',
    '    });',
    '  }).then(function(){',
    '    return readOne("special/key*with%chars", function(d){',
    '      return d.val === "star%2A&pct%1B" && "undefined" !== typeof d.zero && "undefined" !== typeof d.unicode && "undefined" !== typeof d.falsy && "undefined" !== typeof d.emptyStr;',
    '    }).then(function(d){',
    '      assert.strictEqual(d.unicode, "caf\\u00e9 \\ud83d\\ude80 \\u65e5\\u672c\\u8a9e");',
    '      assert.strictEqual(d.zero, 0);',
    '      assert.strictEqual(d.falsy, false);',
    '      assert.strictEqual(d.emptyStr, "");',
    '    });',
    '  }).then(function(){',
    '    return readOne("config/app", function(d){ return d.era === meta.era && d.theme === "dark" && d.limit === 42; }).then(function(d){',
    '      assert.strictEqual(d.theme, "dark");',
    '      assert.strictEqual(d.limit, 42);',
    '    });',
    '  }).then(function(){',
    '    if(!meta.seaPub){ return }',
    '    return readOne("~@mig_alice", function(d){ return d && !!d["~" + meta.seaPub]; }).then(function(){',
    '      return readOne("~" + meta.seaPub, function(d){ return d && d.pub === meta.seaPub && !!d.auth && !!d.epub && !!d.profile; });',
    '    });',
    '  }).then(function(){',
    '    var cPath = path.join(path.dirname(verifyDir), "old_" + path.basename(verifyDir) + "_corrupted");',
    '    assert(!fs.existsSync(cPath), "Unexpected corrupt report file: " + cPath);',
    '    console.log("VERIFY_OK:" + meta.era + ":" + meta.count);',
    '  });',
    '}',
    'run().then(function(){ process.exit(0); }).catch(function(e){ console.error(e); process.exit(1); });'
  ].join('\n');

  var out = runNodeScript(script, workDir, [GITHUB_INDEX, verifyDir, JSON.stringify(meta)]);
  assert(out.indexOf('VERIFY_OK:') !== -1, 'Verification failed for ' + snapshotName + ': ' + out);
  if('dirty' === meta.kind){
    var afterAudit = auditDirtyDir(verifyDir);
    assert.strictEqual(afterAudit.mislocatedKeys, 0, snapshotName + ' still has mislocatedKeys after flush: ' + JSON.stringify(afterAudit));
    assert.strictEqual(afterAudit.duplicateKeys, 0, snapshotName + ' still has duplicateKeys after flush: ' + JSON.stringify(afterAudit));
  }
  rmDir(verifyDir);
}

var DIRTY_SPECS = [
  {
    era: '0.2019.627-dirty',
    peer: '0.2019.627',
    chunk: 600,
    count: DIRTY_COUNT_DEFAULT,
    withEdges: false,
    sigkill: false,
    accept: function(a){ return a.mislocatedKeys > 0 && a.duplicateKeys > 0; }
  },
  {
    era: '0.2019.1228-dirty',
    peer: '0.2019.1228',
    chunk: 600,
    count: DIRTY_COUNT_DEFAULT,
    withEdges: false,
    sigkill: false,
    accept: function(a){ return a.mislocatedKeys > 0 && a.duplicateKeys > 0; }
  },
  {
    era: '0.2020.421-dirty',
    peer: '0.2020.421',
    chunk: 600,
    count: DIRTY_COUNT_DEFAULT,
    withEdges: false,
    sigkill: true,
    accept: function(a){ return a.orphanedFiles.length > 0 || a.mislocatedKeys > 0 || a.duplicateKeys > 0 || a.unparsableFiles.length > 0; }
  },
  {
    era: '0.2020.1241-dirty',
    peer: '0.2020.1241',
    chunk: 1024,
    count: DIRTY_COUNT_1241,
    withEdges: true,
    sigkill: false,
    accept: function(a){ return a.orphanedFiles.length > 0; }
  }
];

function generateSnapshots(){
  ensureDir(OLD_DIR);
  rmDir(path.join(OLD_DIR, '0.2020.1241-burst'));
  var workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-gen-mig-'));
  var bundle = {};
  try{
    for(var i = 0; i < STANDARD_ERAS.length; i++){
      var ver = STANDARD_ERAS[i];
      var modDir = resolvePeer(ver);
      var eraDir = path.join(OLD_DIR, ver);
      var genMeta = writeStandardEraWithPeer(ver, modDir, eraDir, workDir);
      var meta = {
        era: ver,
        kind: 'standard',
        count: PERSON_COUNT,
        edges: EDGE_COUNT,
        seaPub: genMeta.seaPub || null
      };
      verifySnapshotWithGithub(ver, eraDir, meta, workDir);
      bundle[ver] = {
        meta: meta,
        files: readSnapshotFilesFromDisk(eraDir)
      };
    }

    for(var di = 0; di < DIRTY_SPECS.length; di++){
      var spec = DIRTY_SPECS[di];
      var dirtyModDir = resolvePeer(spec.peer);
      var dirtyDir = path.join(OLD_DIR, spec.era);
      var dAudit = writeDirtyEraWithPeer(spec, dirtyModDir, dirtyDir, workDir);
      assert(spec.accept(dAudit), spec.era + ' failed to organically produce dirty artifacts: ' + JSON.stringify(dAudit));
      var dMeta = {
        era: spec.era,
        peer: spec.peer,
        kind: 'dirty',
        chunk: spec.chunk,
        count: spec.count,
        persistedNodeIds: dAudit.persistedNodeIds,
        allChunkNodeIds: dAudit.allChunkNodeIds,
        orphanedFiles: dAudit.orphanedFiles,
        mislocatedKeys: dAudit.mislocatedKeys,
        duplicateKeys: dAudit.duplicateKeys,
        undefBranches: dAudit.undefBranches,
        unparsableFiles: dAudit.unparsableFiles
      };
      verifySnapshotWithGithub(spec.era, dirtyDir, dMeta, workDir);
      bundle[spec.era] = {
        meta: dMeta,
        files: readSnapshotFilesFromDisk(dirtyDir)
      };
    }

    var old2020Meta = { era: 'old2020json', kind: 'old2020json' };
    verifySnapshotWithGithub('old2020json', OLD2020_DIR, old2020Meta, workDir);
    bundle.old2020json = {
      meta: old2020Meta,
      files: readSnapshotFilesFromDisk(OLD2020_DIR)
    };

    var outJs = [
      '/* Auto-generated by test/rad/generate-migrate-test.js from real Gun peer releases. DO NOT EDIT BY HAND. */',
      ';(function(){',
      '  var SNAPSHOTS = ' + JSON.stringify(bundle) + ';',
      '  try{ module.exports = SNAPSHOTS; }catch(e){}',
      '  if(\'undefined\' !== typeof window){ window.RAD_OLD_SNAPSHOTS = SNAPSHOTS; }',
      '}());',
      ''
    ].join('\n');
    fs.writeFileSync(path.join(OLD_DIR, 'snapshots.js'), outJs, 'utf8');

    var summary = {};
    var names = Object.keys(bundle);
    for(var ni = 0; ni < names.length; ni++){
      var nm = names[ni];
      summary[nm] = {
        files: Object.keys(bundle[nm].files).length,
        meta: bundle[nm].meta
      };
    }
    console.log(JSON.stringify(summary, null, 2));
  }finally{
    rmDir(workDir);
  }
}

function runLiveScale020201241(workDir){
  var npmModDir = resolvePeer('0.2020.1241');
  var radDir = path.join(workDir, 'live_npm_200');
  rmDir(radDir);

  var p1 = [
    'var modDir = process.argv[1];',
    'var radDir = process.argv[2];',
    'var Gun = require(modDir);',
    'var gun = Gun({ file: radDir, chunk: 8192, until: 5, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'var PERSONS = 200, EDGES = 3, index = {};',
    'function putSync(ref, val){',
    '  return new Promise(function(res, rej){',
    '    ref.put(val, function(a){ if(a && a.err){ rej(new Error(a.err)); return } res(); });',
    '  });',
    '}',
    '(function(){',
    '  var chain = Promise.resolve();',
    '  for(var w = 0; w < PERSONS; w += 20){',
    '    (function(start){',
    '      chain = chain.then(function(){',
    '        var batch = [];',
    '        for(var i = start; i < start + 20; i++){',
    '          var id = "p" + i;',
    '          var adj = {};',
    '          for(var e = 1; e <= EDGES; e++){',
    '            var t = "p" + ((i + e) % PERSONS);',
    '            adj[t] = { "#": t };',
    '          }',
    '          batch.push(putSync(gun.get(id), { name: "Person_" + i, age: 20 + i, knows: { "#": id + "/knows" } }));',
    '          batch.push(putSync(gun.get(id + "/knows"), adj));',
    '          index[id] = { "#": id };',
    '        }',
    '        return Promise.all(batch);',
    '      });',
    '    }(w));',
    '  }',
    '  chain.then(function(){',
    '    return putSync(gun.get("people"), index);',
    '  }).then(function(){',
    '    return putSync(gun.get("config/app"), { theme: "dark", limit: 42 });',
    '  }).then(function(){',
    '    setTimeout(function(){ console.log("PHASE1_OK"); process.exit(0); }, 150);',
    '  }).catch(function(e){ console.error(e); process.exit(1); });',
    '}());'
  ].join('\n');
  var out1 = runNodeScript(p1, workDir, [npmModDir, radDir]);
  assert(out1.indexOf('PHASE1_OK') !== -1, 'Live phase 1 failed: ' + out1);
  var npmFiles = fs.readdirSync(radDir).length;
  assert(npmFiles > 3, 'Expected splits under 0.2020.1241, got ' + npmFiles);

  var p2 = [
    'var assert = require("assert");',
    'var githubIndex = process.argv[1];',
    'var radDir = process.argv[2];',
    'var Gun = require(githubIndex);',
    'var gun = Gun({ file: radDir, chunk: 8192, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'function readOne(soul, check){',
    '  return new Promise(function(res, rej){',
    '    var done = false;',
    '    var to = setTimeout(function(){ if(!done){ done = true; rej(new Error("Timeout reading " + soul)); } }, 4000);',
    '    gun.get(soul).on(function(d, k, m, ev){',
    '      if(done || !d || (check && !check(d))){ return }',
    '      done = true; clearTimeout(to); ev && ev.off(); res(Object.assign({}, d));',
    '    });',
    '  });',
    '}',
    '(function(){',
    '  readOne("config/app", function(d){ return d.theme === "dark" && d.limit === 42; }).then(function(cfg){',
    '    assert.strictEqual(cfg.limit, 42);',
    '    return readOne("people", function(d){',
    '      for(var i = 0; i < 200; i++){ if(!d["p" + i]){ return false } }',
    '      return true;',
    '    });',
    '  }).then(function(){',
    '    var chain = Promise.resolve();',
    '    for(var i = 0; i < 200; i++){',
    '      (function(idx){',
    '        chain = chain.then(function(){',
    '          return readOne("p" + idx, function(d){ return d.name === "Person_" + idx && "undefined" !== typeof d.age && !!d.knows; }).then(function(p){',
    '            assert.strictEqual(p.age, 20 + idx);',
    '            return readOne("p" + idx + "/knows", function(kd){',
    '              return !!kd["p" + ((idx + 1) % 200)] && !!kd["p" + ((idx + 2) % 200)] && !!kd["p" + ((idx + 3) % 200)];',
    '            });',
    '          });',
    '        });',
    '      }(i));',
    '    }',
    '    return chain;',
    '  }).then(function(){',
    '    return new Promise(function(res, rej){',
    '      var pending = 100 * 2 + 1;',
    '      function ack(a){',
    '        if(a && a.err){ rej(new Error(a.err)); return }',
    '        if(--pending === 0){ res(); }',
    '      }',
    '      var index2 = {};',
    '      for(var i = 200; i < 300; i++){',
    '        var id = "p" + i;',
    '        var adj = {};',
    '        for(var e = 1; e <= 3; e++){',
    '          var t = "p" + (200 + ((i + e) % 100));',
    '          adj[t] = { "#": t };',
    '        }',
    '        gun.get(id).put({ name: "Person_" + i, age: 20 + i, knows: { "#": id + "/knows" } }, ack);',
    '        gun.get(id + "/knows").put(adj, ack);',
    '        index2[id] = { "#": id };',
    '      }',
    '      gun.get("people").put(index2, ack);',
    '    });',
    '  }).then(function(){',
    '    console.log("PHASE2_OK"); process.exit(0);',
    '  }).catch(function(e){ console.error(e); process.exit(1); });',
    '}());'
  ].join('\n');
  var out2 = runNodeScript(p2, workDir, [GITHUB_INDEX, radDir]);
  assert(out2.indexOf('PHASE2_OK') !== -1, 'Live phase 2 failed: ' + out2);

  var p3 = [
    'var assert = require("assert");',
    'var githubIndex = process.argv[1];',
    'var radDir = process.argv[2];',
    'var Gun = require(githubIndex);',
    'var gun = Gun({ file: radDir, chunk: 8192, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'function readOne(soul, check){',
    '  return new Promise(function(res, rej){',
    '    var done = false;',
    '    var to = setTimeout(function(){ if(!done){ done = true; rej(new Error("Timeout reading " + soul)); } }, 4000);',
    '    gun.get(soul).on(function(d, k, m, ev){',
    '      if(done || !d || (check && !check(d))){ return }',
    '      done = true; clearTimeout(to); ev && ev.off(); res(Object.assign({}, d));',
    '    });',
    '  });',
    '}',
    '(function(){',
    '  readOne("people", function(d){',
    '    for(var i = 0; i < 300; i++){ if(!d["p" + i]){ return false } }',
    '    return true;',
    '  }).then(function(){',
    '    var chain = Promise.resolve();',
    '    for(var i = 0; i < 300; i++){',
    '      (function(idx){',
    '        chain = chain.then(function(){',
    '          return readOne("p" + idx, function(d){ return d.name === "Person_" + idx && "undefined" !== typeof d.age && !!d.knows; }).then(function(p){',
    '            assert.strictEqual(p.age, 20 + idx);',
    '            return readOne("p" + idx + "/knows", function(kd){',
    '              for(var e = 1; e <= 3; e++){',
    '                var tgt = idx < 200 ? ("p" + ((idx + e) % 200)) : ("p" + (200 + ((idx + e) % 100)));',
    '                if(!kd[tgt]){ return false }',
    '              }',
    '              return true;',
    '            });',
    '          });',
    '        });',
    '      }(i));',
    '    }',
    '    return chain;',
    '  }).then(function(){',
    '    console.log("PHASE3_OK"); process.exit(0);',
    '  }).catch(function(e){ console.error(e); process.exit(1); });',
    '}());'
  ].join('\n');
  var out3 = runNodeScript(p3, workDir, [GITHUB_INDEX, radDir]);
  assert(out3.indexOf('PHASE3_OK') !== -1, 'Live phase 3 failed: ' + out3);

  var corruptPath = path.join(workDir, 'old_live_npm_200_corrupted');
  assert(!fs.existsSync(corruptPath), 'Clean upgrade should not create ' + corruptPath);

  return {
    npm_files: npmFiles,
    upgraded_files: fs.readdirSync(radDir).length,
    persons_verified: 300,
    edges_verified: 900,
    clean_no_corrupt_file: true
  };
}

function runLiveYsonUndefined020201241(workDir){
  var npmModDir = resolvePeer('0.2020.1241');
  var radDir = path.join(workDir, 'live_yson_undef');
  var candidates = [1848, 1849, 1850, 1852, 1855, 1858, 1861, 1865];
  var undefBefore = 0;
  for(var ci = 0; ci < candidates.length; ci++){
    var nKeys = candidates[ci];
    rmDir(radDir);
    var p1 = [
      'var Gun = require(process.argv[1]);',
      'var gun = Gun({ file: process.argv[2], chunk: 500000, until: 5, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
      'var obj = {};',
      'for(var i = 0; i < ' + nKeys + '; i++){ obj["k" + i] = i; }',
      'gun.get("ysonnode").put(obj);',
      'setTimeout(function(){ process.exit(0); }, 250);'
    ].join('\n');
    runNodeScript(p1, workDir, [npmModDir, radDir]);

    var p2 = [
      'var Gun = require(process.argv[1]);',
      'var gun = Gun({ file: process.argv[2], chunk: 500000, until: 5, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
      'gun.get("ysonnode").put({ trigger: 1 });',
      'setTimeout(function(){ process.exit(0); }, 250);'
    ].join('\n');
    runNodeScript(p2, workDir, [npmModDir, radDir]);

    var beforeRaw = fs.readFileSync(path.join(radDir, '!'), 'utf8');
    undefBefore = countUndefBranchesInRaw(beforeRaw);
    if(undefBefore > 0){ break }
  }
  assert(undefBefore > 0, 'Expected 0.2020.1241 yson to organically emit "undefined" branch');

  var p3 = [
    'var assert = require("assert");',
    'var fs = require("fs");',
    'var path = require("path");',
    'var Gun = require(process.argv[1]);',
    'var Radisk = require(process.argv[2]);',
    'var radDir = process.argv[3];',
    'var gun = Gun({ file: radDir, chunk: 500000, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'gun.get("ysonnode").on(function(d, k, m, ev){',
    '  if(!d || d.k0 !== 0 || d.k1845 !== 1845 || d.trigger !== 1){ return }',
    '  ev && ev.off();',
    '  assert.strictEqual(d.k1845, 1845);',
    '  var inst = Radisk.has[radDir];',
    '  assert(inst && inst.corrupted, "Expected repaired stats on yson node");',
    '  assert(inst.corrupted.totalRepaired > 0, "Expected totalRepaired > 0");',
    '  assert.strictEqual(inst.corrupted.totalCorrupted, 0);',
    '  var cPath = path.join(path.dirname(radDir), "old_" + path.basename(radDir) + "_corrupted");',
    '  assert(!fs.existsSync(cPath), "Clean self-heal should not write " + cPath);',
    '  console.log("YSON_HEAL_OK:" + inst.corrupted.totalRepaired);',
    '  process.exit(0);',
    '});',
    'setTimeout(function(){ console.error("TIMEOUT_YSON_HEAL"); process.exit(1); }, 5000);'
  ].join('\n');
  var out3 = runNodeScript(p3, workDir, [GITHUB_INDEX, path.join(REPO_ROOT, 'lib', 'radisk.js'), radDir]);
  assert(out3.indexOf('YSON_HEAL_OK:') !== -1, 'YSON heal verification failed: ' + out3);
  return {
    undef_branches_before: undefBefore,
    total_corrupted: 0,
    clean_no_corrupt_file: true
  };
}

function spawnChildWithSignal(script, env, signal, killAfterGoMs, cwd){
  return new Promise(function(resolve){
    var child = cp.spawn(process.execPath, ['-e', script], {
      cwd: cwd,
      env: Object.assign({}, process.env, env),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    var out = '', err = '', armed = false, timer = null;
    var safety = setTimeout(function(){
      try{ child.kill('SIGKILL'); }catch(e){}
    }, 8000);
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

function auditHealthyBases(dir){
  var files = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
  var esc = String.fromCharCode(27);
  var bases = {};
  var unparsable = [];
  for(var i = 0; i < files.length; i++){
    var fn = files[i];
    if('%1C' === fn || '.' === fn[0] || '.tmp' === fn.slice(-4)){ continue }
    var fp = path.join(dir, fn);
    if(!fs.statSync(fp).isFile()){ continue }
    var raw = fs.readFileSync(fp, 'utf8');
    var ok = walkRawRadix(raw, function(v, k){
      var parts = k.split(esc);
      var soul = parts[0], prop = parts[1];
      if(!soul || 'string' !== typeof prop){ return }
      if(/^b\d\d$/.test(soul) && 'name' === prop){
        var nm = extractNameValue(v, esc);
        if('string' === typeof nm && 0 === nm.indexOf('Base_')){
          bases[soul] = 1;
        }
      }
    });
    if(!ok){ unparsable.push(fn); }
  }
  return {
    healthyBaseIds: Object.keys(bases).sort(),
    unparsableFiles: unparsable
  };
}

function runLiveSigkillForPeer(ver, modDir, workDir){
  var pairDir = path.join(workDir, 'sigkill_' + ver.replace(/[^a-z0-9]/gi, '_'));
  var dataDir = path.join(pairDir, 'data');
  var ackLog = path.join(pairDir, 'acked.txt');
  var cPath = path.join(pairDir, 'old_data_corrupted');
  rmDir(pairDir);
  ensureDir(dataDir);
  fs.writeFileSync(ackLog, '');

  var isCurrent = ('current' === ver);

  var baseScript = [
    'var fs = require("fs");',
    'var Gun = require(process.env.MOD);',
    'var gun = Gun({ file: process.env.DIR, chunk: 600, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'var isCur = process.env.IS_CUR === "1", log = process.env.LOG, done = 0;',
    'function pad(n){ return (n < 10 ? "0" : "") + n; }',
    'for(var i = 0; i < 20; i++){',
    '  (function(idx){',
    '    var id = "b" + pad(idx);',
    '    gun.get(id).put({ name: "Base_" + idx, n: idx, pad: new Array(40).join("b") }, function(ack){',
    '      if(ack && !ack.err){',
    '        if(isCur){ fs.appendFileSync(log, id + "\\n"); }',
    '        if(++done === 20 && isCur){ setTimeout(function(){ console.log("BASE_OK"); process.exit(0); }, 40); }',
    '      }',
    '    });',
    '  }(i));',
    '}',
    'setTimeout(function(){ console.log("BASE_FLUSH"); process.exit(0); }, isCur ? 2500 : 450);'
  ].join('\n');

  var crashScript = [
    'var fs = require("fs");',
    'var Gun = require(process.env.MOD);',
    'var gun = Gun({ file: process.env.DIR, chunk: 600, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'var isCur = process.env.IS_CUR === "1", log = process.env.LOG, rnd = +process.env.ROUND;',
    'function pad(n){ return (n < 10 ? "0" : "") + n; }',
    'process.stdout.write("GO_WRITE\\n");',
    'function wave(w){',
    '  for(var i = 0; i < 20; i++){',
    '    (function(idx){',
    '      var id = "k" + pad(idx);',
    '      gun.get(id).put({ name: "K_" + rnd + "_" + w + "_" + idx, w: w, pad: new Array(40).join("k") }, function(ack){',
    '        if(isCur && ack && !ack.err){ try{ fs.appendFileSync(log, id + "\\n"); }catch(e){} }',
    '      });',
    '      if(idx < 5){ gun.get("b" + pad(idx)).put({ touched: w }); }',
    '    }(i));',
    '  }',
    '  if(w + 1 < 4){ setTimeout(function(){ wave(w + 1); }, 14); }',
    '}',
    'wave(0);',
    'setTimeout(function(){ process.exit(0); }, 2500);'
  ].join('\n');

  var recoverScript = [
    'var assert = require("assert");',
    'var fs = require("fs");',
    'var Gun = require(process.env.REPO);',
    'var gun = Gun({ file: process.env.DIR, chunk: 600, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'var ids = JSON.parse(process.env.IDS);',
    'var left = ids.length, miss = 0;',
    'function readChecks(cb){',
    '  if(!left){ cb(); return }',
    '  var to = setTimeout(function(){ console.error("RECOVER_TIMEOUT left=" + left); process.exit(2); }, 5000);',
    '  ids.forEach(function(id){',
    '    var answered = false;',
    '    gun.get(id).on(function(d, k, m, ev){',
    '      if(answered || !d || "string" !== typeof d.name){ return }',
    '      answered = true; ev && ev.off();',
    '      if(--left === 0){ clearTimeout(to); cb(); }',
    '    });',
    '  });',
    '}',
    'readChecks(function(){',
    '  var pend = 6;',
    '  for(var p = 0; p < 6; p++){',
    '    (function(pi){',
    '      gun.get("post_0" + pi).put({ name: "Post_" + pi, ok: 1 }, function(a){',
    '        if(a && a.err){ console.error(a.err); process.exit(1); return }',
    '        if(--pend === 0){ setTimeout(function(){ console.log("RECOVER_POST_OK"); process.exit(0); }, 60); }',
    '      });',
    '    }(p));',
    '  }',
    '});'
  ].join('\n');

  var coldVerifyScript = [
    'var assert = require("assert");',
    'var Gun = require(process.env.REPO);',
    'var gun = Gun({ file: process.env.DIR, chunk: 600, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'var ids = JSON.parse(process.env.IDS);',
    'for(var p = 0; p < 6; p++){ ids.push("post_0" + p); }',
    'var left = ids.length;',
    'var to = setTimeout(function(){ console.error("COLD_TIMEOUT left=" + left); process.exit(2); }, 5000);',
    'ids.forEach(function(id){',
    '  var answered = false;',
    '  gun.get(id).on(function(d, k, m, ev){',
    '    if(answered || !d || "string" !== typeof d.name){ return }',
    '    answered = true; ev && ev.off();',
    '    if(--left === 0){ clearTimeout(to); console.log("COLD_VERIFY_OK:" + ids.length); process.exit(0); }',
    '  });',
    '});'
  ].join('\n');

  var rounds = isCurrent
    ? [{ sig: 'SIGKILL', delay: 12 }, { sig: 'SIGKILL', delay: 24 }, { sig: 'SIGTERM', delay: 16 }]
    : [{ sig: 'SIGKILL', delay: 15 }, { sig: 'SIGKILL', delay: 28 }];

  var kills = 0;
  var sigterms = 0;
  var diskAudit = null;
  var verifyIds = [];

  return spawnChildWithSignal(baseScript, {
    MOD: modDir, DIR: dataDir, LOG: ackLog, IS_CUR: isCurrent ? '1' : '0'
  }, null, null, pairDir).then(function(){
    var chain = Promise.resolve();
    for(var r = 0; r < rounds.length; r++){
      (function(ri, spec){
        chain = chain.then(function(){
          return spawnChildWithSignal(crashScript, {
            MOD: modDir, DIR: dataDir, LOG: ackLog, IS_CUR: isCurrent ? '1' : '0', ROUND: String(ri)
          }, spec.sig, spec.delay, pairDir).then(function(res){
            if('SIGKILL' === res.sig){ kills++; }
            if('SIGTERM' === res.sig){ sigterms++; }
          });
        });
      }(r, rounds[r]));
    }
    return chain;
  }).then(function(){
    diskAudit = auditHealthyBases(dataDir);
    if(isCurrent){
      assert.strictEqual(diskAudit.unparsableFiles.length, 0, 'current should have 0 unparsable files after SIGKILL: ' + JSON.stringify(diskAudit));
      var rawAcked = fs.readFileSync(ackLog, 'utf8').trim().split('\n').filter(Boolean);
      var seenAck = {};
      for(var i = 0; i < rawAcked.length; i++){
        if(!seenAck[rawAcked[i]]){ seenAck[rawAcked[i]] = 1; verifyIds.push(rawAcked[i]); }
      }
      assert(verifyIds.length >= 20, 'current should verify at least 20 baseline acks, got ' + verifyIds.length);
    } else {
      verifyIds = diskAudit.healthyBaseIds;
      assert(verifyIds.length >= 10, ver + ' expected >= 10 healthy base IDs on disk after crash, got ' + verifyIds.length);
    }
    return spawnChildWithSignal(recoverScript, {
      REPO: GITHUB_INDEX, DIR: dataDir, IDS: JSON.stringify(verifyIds)
    }, null, null, pairDir);
  }).then(function(recRes){
    assert(recRes.out.indexOf('RECOVER_POST_OK') !== -1, ver + ' recovery failed: ' + recRes.err + ' ' + recRes.out);
    if(0 === diskAudit.unparsableFiles.length){
      assert(!fs.existsSync(cPath), ver + ' should not create ' + cPath + ' when 0 unparsable files');
    } else {
      assert(fs.existsSync(cPath), ver + ' should record unparsable files into ' + cPath);
    }
    return spawnChildWithSignal(coldVerifyScript, {
      REPO: GITHUB_INDEX, DIR: dataDir, IDS: JSON.stringify(verifyIds)
    }, null, null, pairDir);
  }).then(function(coldRes){
    assert(coldRes.out.indexOf('COLD_VERIFY_OK:') !== -1, ver + ' cold verify failed: ' + coldRes.err + ' ' + coldRes.out);
    return {
      sigkills: kills,
      sigterms: sigterms,
      unparsable_before: diskAudit.unparsableFiles.length,
      healthy_or_acked_verified: verifyIds.length,
      post_writes_verified: 6,
      clean_no_corrupt_file: 0 === diskAudit.unparsableFiles.length
    };
  });
}

function runLiveVerification(){
  var workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-live-mig-'));
  var liveEras = STANDARD_ERAS.concat(['current']);
  var results = {};
  for(var i = 0; i < liveEras.length; i++){
    var ver = liveEras[i];
    var modDir = resolvePeer(ver);
    var eraDir = path.join(workDir, 'live_' + ver);
    var genMeta = writeStandardEraWithPeer(ver, modDir, eraDir, workDir);
    var meta = {
      era: ver,
      kind: 'standard',
      count: PERSON_COUNT,
      edges: EDGE_COUNT,
      seaPub: genMeta.seaPub || null
    };
    verifySnapshotWithGithub(ver, eraDir, meta, workDir);
    results[ver] = {
      files: fs.readdirSync(eraDir).length,
      persons_verified: PERSON_COUNT,
      edges_verified: PERSON_COUNT * EDGE_COUNT,
      sea_node_verified: !!meta.seaPub,
      clean_no_corrupt_file: true
    };
  }

  var sigChain = Promise.resolve();
  for(var si = 0; si < liveEras.length; si++){
    (function(sVer){
      sigChain = sigChain.then(function(){
        var sMod = resolvePeer(sVer);
        return runLiveSigkillForPeer(sVer, sMod, workDir).then(function(stat){
          results[sVer + '_sigkill'] = stat;
        });
      });
    }(liveEras[si]));
  }

  sigChain.then(function(){
    results['0.2020.1241_200p_scale'] = runLiveScale020201241(workDir);
    results['0.2020.1241_yson_undefined'] = runLiveYsonUndefined020201241(workDir);
    console.log(JSON.stringify(results, null, 2));
    rmDir(workDir);
    process.exit(0);
  }).catch(function(err){
    rmDir(workDir);
    console.error(err);
    process.exit(1);
  });
}

if(process.argv.indexOf('--live') !== -1){
  runLiveVerification();
} else {
  generateSnapshots();
}
