'use strict';

/*
  Generate unified real-world + fuzz + poorly-timed corruption + YSON historical snapshots
  from real Gun npm releases (0.2019.627, 0.2019.1228, 0.2020.421, 0.2020.1241)
  into test/rad/unified-snapshots.js (ES5 UMD bundle for both Node & Browser tests).

  Usage:
    node test/rad/unified-generate.js          # regenerate test/rad/unified-snapshots.js
    node test/rad/unified-generate.js --live   # run live write -> upgrade check in /tmp

  SECURITY: NOTE any use of child_process , exec , etc. deserves extra review, especially since this file will try to make external network requests. In this case, we really do want to pull old GUN copies & save data for migration tests, however this file / related files + any changes should always be reviewed. Last looked at: 2026-12-02
*/

var fs = require('fs');
var path = require('path');
var os = require('os');
var assert = require('assert');
var cp = require('child_process');
var execFileSync = cp.execFileSync; // NOTE: 

var RadixLib = require(path.resolve(__dirname, '../../lib/radix'));
var RadiskLib = require(path.resolve(__dirname, '../../lib/radisk'));

var RAD_TEST_DIR = __dirname;
var REPO_ROOT = path.resolve(RAD_TEST_DIR, '../..');
var GITHUB_INDEX = path.join(REPO_ROOT, 'index.js');
var OUT_BUNDLE = path.join(RAD_TEST_DIR, 'unified-snapshots.js');
var CACHE_DIR = path.join(os.tmpdir(), 'gun-migrate-peers-cache');

var ERAS = ['0.2019.627', '0.2019.1228', '0.2020.421', '0.2020.1241'];
var LONG_SOUL = 'LongSoul_' + new Array(146).join('X'); // > 128B MAXNAME so new Radisk hashes it via ,~<sha256>

function pad2(n){ return (n < 10 ? '0' : '') + n; }

function ensureDir(dir){
  try{ fs.mkdirSync(dir, { recursive: true }); }
  catch(e){ if(!fs.existsSync(dir)){ fs.mkdirSync(dir); } }
}

function rmDir(dir){
  if(!dir || !fs.existsSync(dir)){ return }
  if(fs.rmSync){ fs.rmSync(dir, { recursive: true, force: true }); return; }
  var items = fs.readdirSync(dir);
  for(var i = 0; i < items.length; i++){
    var p = path.join(dir, items[i]);
    if(fs.statSync(p).isDirectory()){ rmDir(p); } else { fs.unlinkSync(p); }
  }
  fs.rmdirSync(dir);
}

function msleep(ms){
  try{ Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); return; }catch(e){}
  var end = Date.now() + ms;
  while(Date.now() < end){}
}

function resolvePeer(ver){
  if('current' === ver){ return REPO_ROOT; }
  if('0.2020.1241' === ver){
    var sibling = path.resolve(REPO_ROOT, '../npm');
    var siblingPkg = path.join(sibling, 'package.json');
    if(fs.existsSync(siblingPkg)){
      try{
        var meta = JSON.parse(fs.readFileSync(siblingPkg, 'utf8'));
        if(meta && '0.2020.1241' === meta.version){ return sibling; }
      }catch(e){}
    }
  }
  var installRoot = path.join(CACHE_DIR, 'gun_' + ver);
  var modDir = path.join(installRoot, 'node_modules', 'gun');
  var modPkg = path.join(modDir, 'package.json');
  if(fs.existsSync(modPkg)){ return modDir; }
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
    if('' === k){ cb(node[k], prefix); continue; }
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

function decodeLeafWithState(v, esc){
  if(v && 'object' === typeof v && ('number' === typeof v['>'])){
    return { val: v[':'], state: v['>'] };
  }
  if('string' === typeof v && 0 === v.indexOf(esc)){
    var gt = v.lastIndexOf('>');
    if(gt >= 0){
      return {
        val: RadiskLib.decode(v.slice(0, gt), null, esc),
        state: RadiskLib.decode(v.slice(gt + 1), null, esc)
      };
    }
  }
  return null;
}

function countUndefBranchesInRaw(raw){
  if(!raw || raw[0] !== '{'){ return 0 }
  try{
    var tree = JSON.parse(raw);
    if(!tree || 'object' !== typeof tree){ return 0 }
    var stack = [tree], n = 0;
    while(stack.length){
      var cur = stack.pop(), keys = Object.keys(cur);
      for(var i = 0; i < keys.length; i++){
        var k = keys[i];
        if('' === k){
          var lf = cur[k];
          if(lf && 'object' === typeof lf && !Array.isArray(lf) && Object.prototype.hasOwnProperty.call(lf, 'undefined')){ n++; }
          continue;
        }
        if('undefined' === k){ n++; continue; }
        if(cur[k] && 'object' === typeof cur[k] && !Array.isArray(cur[k])){ stack.push(cur[k]); }
      }
    }
    return n;
  }catch(e){ return 0 }
}

function writeCleanEraWithPeer(ver, modDir, outDir, workDir){
  rmDir(outDir);
  ensureDir(outDir);
  var script = [
    'var path = require("path");',
    'var modDir = process.argv[1];',
    'var dataDir = process.argv[2];',
    'var ver = process.argv[3];',
    'var longSoul = process.argv[4];',
    'var Gun = require(modDir);',
    'try{ if(!Gun.SEA){ require(path.join(modDir, "sea")); } }catch(e){}',
    'function pad(n){ return (n < 10 ? "0" : "") + n; }',
    'var gun = Gun({ file: dataDir, chunk: 1200, until: 5, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'function putOne(ref, val){',
    '  return new Promise(function(res){',
    '    var done = false;',
    '    var to = setTimeout(function(){ if(!done){ done = true; res(); } }, 600);',
    '    ref.put(val, function(){ if(done){ return } done = true; clearTimeout(to); setTimeout(res, 18); });',
    '  });',
    '}',
    'function wait(ms){ return new Promise(function(res){ setTimeout(res, ms); }); }',
    'var USERS = ["Alice", "Bob", "Carol", "Dave", "Eve", "Frank", "Grace", "Heidi", "Ivan", "Jules"];',
    'function run(){',
    '  var chain = Promise.resolve();',
    '  var workList = {}, homeList = {};',
    '  for(var ti = 0; ti < 12; ti++){',
    '    (function(idx){',
    '      var tid = "todo/item/" + pad(idx);',
    '      if(idx < 6){ workList["item_" + pad(idx)] = { "#": tid }; }',
    '      else { homeList["item_" + pad(idx)] = { "#": tid }; }',
    '      chain = chain.then(function(){',
    '        return putOne(gun.get(tid), {',
    '          title: "Task " + idx + " (" + ver + ")",',
    '          done: (idx % 2 === 1),',
    '          priority: idx % 4,',
    '          notes: (idx === 0 ? "initial-note" : ""),',
    '          due: null,',
    '          order: idx + 0.5',
    '        });',
    '      });',
    '    }(ti));',
    '  }',
    '  chain = chain.then(function(){ return putOne(gun.get("todo/list/work"), workList); });',
    '  chain = chain.then(function(){ return putOne(gun.get("todo/list/home"), homeList); });',
    '  chain = chain.then(function(){ return putOne(gun.get("todo/list/EmptyList"), { title: "Empty", count: 0 }); });',
    '  chain = chain.then(function(){ return wait(25); });',
    '  chain = chain.then(function(){ return putOne(gun.get("todo/item/00"), { title: "Task 0 Updated", done: true, priority: 3 }); });',
    '  chain = chain.then(function(){ return putOne(gun.get("todo/list/home"), { item_11: null }); });',
    '',
    '  for(var ui = 0; ui < USERS.length; ui++){',
    '    (function(idx){',
    '      var nm = USERS[idx], uid = "social/u/" + nm;',
    '      var fol = {}, flw = {};',
    '      for(var e = 1; e <= 3; e++){',
    '        var tgt = USERS[(idx + e) % USERS.length];',
    '        var src = USERS[(idx - e + USERS.length) % USERS.length];',
    '        fol[tgt] = { "#": "social/u/" + tgt };',
    '        flw[src] = { "#": "social/u/" + src };',
    '      }',
    '      chain = chain.then(function(){',
    '        return putOne(gun.get(uid), { name: nm, handle: "@" + nm.toLowerCase(), verified: (idx % 2 === 0), score: idx * 10 });',
    '      }).then(function(){',
    '        return putOne(gun.get("social/follows/" + nm), fol);',
    '      }).then(function(){',
    '        return putOne(gun.get("social/followers/" + nm), flw);',
    '      });',
    '    }(ui));',
    '  }',
    '',
    '  for(var pi = 0; pi < 10; pi++){',
    '    (function(idx){',
    '      var au = USERS[idx % USERS.length];',
    '      var lk = USERS[(idx + 1) % USERS.length];',
    '      chain = chain.then(function(){',
    '        return putOne(gun.get("social/post/P" + idx), {',
    '          author: { "#": "social/u/" + au },',
    '          body: "Post " + idx + " by " + au + " [" + ver + "]",',
    '          likes: (idx * 3) + 1,',
    '          topLiker: { "#": "social/u/" + lk }',
    '        });',
    '      }).then(function(){',
    '        var parent = idx > 0 ? ("social/cmt/C" + (idx - 1)) : ("social/post/P" + idx);',
    '        return putOne(gun.get("social/cmt/C" + idx), {',
    '          post: { "#": "social/post/P" + idx },',
    '          parent: { "#": parent },',
    '          author: { "#": "social/u/" + lk },',
    '          text: "Reply #" + idx',
    '        });',
    '      });',
    '    }(pi));',
    '  }',
    '',
    '  var dms = [["Alice", "Bob"], ["Bob", "Carol"], ["Carol", "Dave"], ["Eve", "Jules"]];',
    '  for(var dmi = 0; dmi < dms.length; dmi++){',
    '    (function(pair){',
    '      chain = chain.then(function(){',
    '        return putOne(gun.get("social/dm/" + pair[0] + "_" + pair[1]), {',
    '          from: { "#": "social/u/" + pair[0] },',
    '          to: { "#": "social/u/" + pair[1] },',
    '          msg: "DM " + pair[0] + "->" + pair[1]',
    '        });',
    '      });',
    '    }(dms[dmi]));',
    '  }',
    '',
    '  for(var li = 0; li < 10; li++){',
    '    (function(lvl){',
    '      var cur = "tree/L" + lvl, sib = "tree/L" + lvl + "/sib";',
    '      var obj = { depth: lvl, label: "Level_" + lvl, sib: { "#": sib } };',
    '      if(lvl < 9){ obj.child = { "#": "tree/L" + (lvl + 1) }; }',
    '      else { obj.root = { "#": "tree/L0" }; obj.leaf = true; }',
    '      chain = chain.then(function(){ return putOne(gun.get(cur), obj); });',
    '      chain = chain.then(function(){ return putOne(gun.get(sib), { depth: lvl, tag: "sib_" + lvl }); });',
    '    }(li));',
    '  }',
    '',
    '  chain = chain.then(function(){',
    '    return putOne(gun.get("deep/root"), { level1: { level2: { level3: { label: "nested-inline-ok", n: 3 } } } });',
    '  });',
    '',
    '  // Historical Gun pre-P7c radix trie collided on Object.prototype keys ("toString"/"constructor"/"hasOwnProperty"/"valueOf")',
    '  // when shared prefixes like "fuzz/" isolated those suffixes; SEA also reserves "#" in souls for content hashes.',
    '  // Those exact prototype-key & content-hash edge cases are tested against the NEW Gun engine in unified-bench.js.',
    '  chain = chain.then(function(){',
    '    return putOne(gun.get("fuzz/pair,a"), { tag: "comma", n: 1, pad: new Array(22).join("c") });',
    '  }).then(function(){',
    '    return putOne(gun.get("fuzz/pairA"), { tag: "upper", n: 2, pad: new Array(22).join("u") });',
    '  }).then(function(){',
    '    return putOne(gun.get("fuzz/a*b%20c?d&f=g+h"), { ok: true, raw: "star*pct%20q?f=g+h" });',
    '  }).then(function(){',
    '    return putOne(gun.get("fuzz/unicode"), { mix: "caf\\u00e9 \\ud83d\\ude80 \\u65e5\\u672c\\u8a9e", nfc: "caf\\u00e9", nfd: "cafe\\u0301" });',
    '  }).then(function(){',
    '    return putOne(gun.get("fuzz/ctrl"), { v: "a\\u001bb\\u001cc\\u001fd\\n\\t\\"\\\\end" });',
    '  }).then(function(){',
    '    return putOne(gun.get("fuzz/scalars"), { zero: 0, neg: -42.5, big: 9007199254740991, t: true, f: false, empty: "", nil: null, blob: new Array(521).join("B") });',
    '  }).then(function(){',
    '    return putOne(gun.get("fuzz/ctor"), { role: "ctor", safe: 1 });',
    '  }).then(function(){',
    '    return putOne(gun.get("fuzz/hasOwn"), { role: "hasOwn", safe: 2 });',
    '  }).then(function(){',
    '    return putOne(gun.get("fuzz/valOf"), { role: "valOf", safe: 3 });',
    '  }).then(function(){',
    '    return putOne(gun.get(".hidden/settings"), { secret: "dot-ok", active: true, pad: new Array(380).join("h") });',
    '  }).then(function(){',
    '    return putOne(gun.get(".hidden/z"), { z: 1, pad: new Array(380).join("z") });',
    '  }).then(function(){',
    '    return putOne(gun.get("cache/doc"), { "draft.tmp": "tmp-prop-ok", ok: 1, pad: new Array(380).join("d") });',
    '  }).then(function(){',
    '    return putOne(gun.get("cache/doc.tmp"), { val: "dot-tmp-soul-ok", pad: new Array(380).join("t") });',
    '  }).then(function(){',
    '    return putOne(gun.get(longSoul), { val: "long-soul-ok", era: ver, pad: new Array(600).join("L") });',
    '  }).then(function(){',
    '    return putOne(gun.get(longSoul + "_B"), { val: "long-soul-b-ok", era: ver, pad: new Array(600).join("M") });',
    '  }).then(function(){',
    '    return putOne(gun.get("UpperCaseNode"), { val: "UP_OK", count: 9, pad: new Array(22).join("U") });',
    '  }).then(function(){',
    '    return putOne(gun.get("lowercase_node"), { val: "LOW_OK", count: 10, pad: new Array(22).join("l") });',
    '  }).then(function(){',
    '    return putOne(gun.get("config/app"), { era: ver, app: "unified-test" });',
    '  });',
    '',
    '  return chain.then(function(){',
    '    return new Promise(function(res){',
    '      if(!gun.user || ver === "0.2019.627"){ res(null); return }',
    '      var user = gun.user(), settled = false;',
    '      setTimeout(function(){ if(!settled){ settled = true; res(null); } }, 6000);',
    '      user.create("uni_alice", "unified-pass-2026!", function(cAck){',
    '        if(settled || (cAck && cAck.err)){ if(!settled){ settled = true; res(null); } return }',
    '        user.auth("uni_alice", "unified-pass-2026!", function(aAck){',
    '          if(settled || (aAck && aAck.err)){ if(!settled){ settled = true; res(null); } return }',
    '          var pub = aAck && aAck.sea && aAck.sea.pub ? aAck.sea.pub : null;',
    '          user.get("profile").put({ bio: "unified from " + ver, role: "tester" }, function(){',
    '            user.get("social").put({ handle: "@uni_alice" }, function(){',
    '              setTimeout(function(){ if(!settled){ settled = true; res(pub); } }, 350);',
    '            });',
    '          });',
    '        });',
    '      });',
    '    });',
    '  }).then(function(seaPub){',
    '    setTimeout(function(){',
    '      console.log("GEN_CLEAN:" + JSON.stringify({ era: ver, seaPub: seaPub }));',
    '      process.exit(0);',
    '    }, 450);',
    '  });',
    '}',
    'run().catch(function(err){ console.error(err); process.exit(1); });'
  ].join('\n');

  var out = runNodeScript(script, workDir, [modDir, outDir, ver, LONG_SOUL]);
  var lines = out.trim().split('\n');
  for(var i = lines.length - 1; i >= 0; i--){
    if(0 === lines[i].indexOf('GEN_CLEAN:')){
      return JSON.parse(lines[i].slice('GEN_CLEAN:'.length));
    }
  }
  throw new Error('Missing GEN_CLEAN output for ' + ver + ': ' + out);
}

function readAllFilesAllowingHidden(dir){
  var files = {};
  if(!fs.existsSync(dir)){ return files; }
  var entries = fs.readdirSync(dir).sort();
  for(var i = 0; i < entries.length; i++){
    var fn = entries[i];
    if('.' === fn || '..' === fn || '.DS_Store' === fn){ continue }
    if('.tmp' === fn.slice(-4) && (fn.indexOf('-') >= 0)){ continue } // skip crash temp write files (stored separately)
    var fp = path.join(dir, fn);
    try{ if(!fs.statSync(fp).isFile()){ continue } }catch(e){ continue }
    files[fn] = fs.readFileSync(fp, 'utf8');
  }
  return files;
}

function readTmpFiles(dataDir){
  var base = path.resolve(dataDir), parent = path.dirname(base), bname = path.basename(base), pre = bname + '-';
  var tmps = { base: {}, parent: {} };
  if(fs.existsSync(base)){
    var be = fs.readdirSync(base).sort();
    for(var i = 0; i < be.length; i++){
      if('.tmp' === be[i].slice(-4) && be[i].indexOf('-') >= 0){
        try{ if(fs.statSync(path.join(base, be[i])).isFile()){ tmps.base[be[i]] = fs.readFileSync(path.join(base, be[i]), 'utf8'); } }catch(e){}
      }
    }
  }
  if(fs.existsSync(parent)){
    var pe = fs.readdirSync(parent).sort();
    for(var j = 0; j < pe.length; j++){
      if('.tmp' === pe[j].slice(-4) && 0 === pe[j].indexOf(pre)){
        try{ if(fs.statSync(path.join(parent, pe[j])).isFile()){ tmps.parent[pe[j]] = fs.readFileSync(path.join(parent, pe[j]), 'utf8'); } }catch(e){}
      }
    }
  }
  return tmps;
}

function auditTimedDir(dir){
  var files = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
  var dirEntries = {}, dirList = [], unparsable = [];
  var dirPath = path.join(dir, '%1C');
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
  var bestBySoul = {}; // soul -> { prop -> { state, val } }
  var orphaned = [], mislocated = 0, duplicates = 0, seenKeys = {}, strayTmps = [];

  for(var i = 0; i < files.length; i++){
    var fn = files[i];
    if('.' === fn || '..' === fn || '.DS_Store' === fn){ continue }
    if('.tmp' === fn.slice(-4) && fn.indexOf('-') >= 0){ strayTmps.push(fn); continue; }
    if('%1C' === fn || '.' === fn[0] || '.tmp' === fn.slice(-4)){ continue }
    var fp = path.join(dir, fn);
    if(!fs.statSync(fp).isFile()){ continue }

    var decoded = fn;
    try{ decoded = decodeURIComponent(fn); }catch(e){}
    if('!' !== fn && !dirEntries[decoded]){ orphaned.push(fn); }

    var nextChunk = null;
    for(var di = 0; di < dirList.length; di++){
      if(dirList[di] > decoded){ nextChunk = dirList[di]; break; }
    }

    var raw = fs.readFileSync(fp, 'utf8');
    var okParse = walkRawRadix(raw, function(v, k){
      if(seenKeys[k]){ duplicates++; }
      seenKeys[k] = fn;
      if(nextChunk && k >= nextChunk){ mislocated++; }
      var parts = k.split(esc);
      var soul = parts[0], prop = parts[1];
      if(!soul || 'string' !== typeof prop){ return }
      if(0 !== soul.indexOf('base/') && 0 !== soul.indexOf('storm/')){ return }
      var dec = decodeLeafWithState(v, esc);
      if(!dec || 'number' !== typeof dec.state || !isFinite(dec.state)){ return }
      if(!bestBySoul[soul]){ bestBySoul[soul] = {}; }
      var cur = bestBySoul[soul][prop];
      if(!cur || dec.state > cur.state){
        bestBySoul[soul][prop] = { state: dec.state, val: dec.val };
      }
    });
    if(!okParse){ unparsable.push(fn); }
  }

  var healthyBaseIds = [], healthyStorm = {};
  var souls = Object.keys(bestBySoul).sort();
  for(var si = 0; si < souls.length; si++){
    var s = souls[si], props = bestBySoul[s];
    if(0 === s.indexOf('base/todo/') && props.title && props.wave && 'number' === typeof props.wave.val && props.pad){
      healthyBaseIds.push(s);
      healthyStorm[s] = { title: props.title.val, wave: props.wave.val };
    } else if(0 === s.indexOf('base/social/') && props.name && props.handle && props.pad){
      healthyBaseIds.push(s);
      healthyStorm[s] = { name: props.name.val, handle: props.handle.val };
    } else if(0 === s.indexOf('storm/k') && props.label && props.wave && 'number' === typeof props.wave.val && props.pad){
      healthyStorm[s] = { label: props.label.val, wave: props.wave.val };
    } else if(0 === s.indexOf('storm/u/') && props.name && props.follows){
      healthyStorm[s] = { name: props.name.val };
    }
  }

  return {
    healthyBaseIds: healthyBaseIds,
    healthyStorm: healthyStorm,
    orphanedFiles: orphaned,
    mislocatedKeys: mislocated,
    duplicateKeys: duplicates,
    unparsableFiles: unparsable,
    strayTmps: strayTmps
  };
}

function writeTimedEraWithPeer(ver, modDir, outDir, workDir){
  var best = null;
  var baseScript = [
    'var Gun = require(process.argv[1]);',
    'var dir = process.argv[2];',
    'var gun = Gun({ file: dir, chunk: 512, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'function pad(n){ return (n < 10 ? "0" : "") + n; }',
    'for(var i = 0; i < 6; i++){',
    '  gun.get("base/todo/" + pad(i)).put({ title: "BaseTodo_" + i, wave: 0, done: false, pad: new Array(32).join("b") });',
    '  gun.get("base/social/" + pad(i)).put({ name: "BaseUser_" + i, handle: "@bu" + i, pad: new Array(32).join("s") });',
    '}',
    'setTimeout(function(){ process.exit(0); }, 450);'
  ].join('\n');

  var stormScript = [
    'var Gun = require(process.argv[1]);',
    'var dir = process.argv[2];',
    'var gun = Gun({ file: dir, chunk: 512, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
    'function pad(n){ return (n < 10 ? "0" : "") + n; }',
    'process.stdout.write("GO_STORM\\n");',
    'for(var w = 1; w <= 3; w++){',
    '  (function(wave){',
    '    setTimeout(function(){',
    '      for(var i = 0; i < 28; i++){',
    '        var id = "storm/k" + pad(i);',
    '        gun.get(id).put({ label: "S_" + i + "_w" + wave, wave: wave, pad: new Array(36).join("k") });',
    '        if(i < 5){',
    '          gun.get("storm/u/" + pad(i)).put({ name: "SU_" + i + "_w" + wave, follows: { "#": "storm/u/" + pad((i + 1) % 5) } });',
    '        }',
    '        if(i < 3){',
    '          gun.get("base/todo/" + pad(i)).put({ title: "BaseTodo_" + i + "_w" + wave, wave: wave, pad: new Array(32).join("b") });',
    '        }',
    '      }',
    '    }, (wave - 1) * 14);',
    '  }(w));',
    '}',
    'setTimeout(function(){ process.exit(0); }, 1500);'
  ].join('\n');

  for(var attempt = 0; attempt < 6; attempt++){
    rmDir(outDir);
    ensureDir(outDir);
    runNodeScript(baseScript, workDir, [modDir, outDir]);

    if(attempt % 2 === 1 && ver !== '0.2019.627'){
      // Un-awaited burst run cleanly exiting can still orphan/mislocate chunks without SIGKILL truncation; alternate with SIGKILL bursts
      try{
        execFileSync(process.execPath, ['-e', stormScript, modDir, outDir], { cwd: workDir, encoding: 'utf8', timeout: 8000, stdio: 'ignore' });
      }catch(e){}
    } else {
      var child = cp.spawn(process.execPath, ['-e', stormScript, modDir, outDir], {
        cwd: workDir, stdio: ['ignore', 'pipe', 'ignore']
      });
      var exited = false, armed = false;
      child.on('exit', function(){ exited = true; });
      child.stdout.on('data', function(d){
        if(!armed && String(d).indexOf('GO_STORM') >= 0){ armed = true; }
      });
      var start = Date.now();
      while(!exited && Date.now() - start < 900){
        if(armed && fs.existsSync(outDir) && fs.readdirSync(outDir).length >= 5){
          msleep(18 + attempt * 18);
          break;
        }
        msleep(10);
      }
      try{ child.kill('SIGKILL'); }catch(e){}
      msleep(60);
    }

    var audit = auditTimedDir(outDir);
    best = audit;
    var hasAnomaly = (audit.orphanedFiles.length > 0 || audit.mislocatedKeys > 0 || audit.duplicateKeys > 0 || audit.unparsableFiles.length > 0 || audit.strayTmps.length > 0);
    if(audit.healthyBaseIds.length >= 10 && Object.keys(audit.healthyStorm).length >= 14 && hasAnomaly){
      return audit;
    }
  }
  return best;
}

function writeYsonSnapshot(modDir, outDir, workDir){
  var candidates = [1848, 1849, 1850, 1852, 1855, 1858, 1861, 1865];
  for(var ci = 0; ci < candidates.length; ci++){
    var nKeys = candidates[ci];
    rmDir(outDir);
    ensureDir(outDir);
    var p1 = [
      'var Gun = require(process.argv[1]);',
      'var gun = Gun({ file: process.argv[2], chunk: 500000, until: 5, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
      'var obj = {};',
      'for(var i = 0; i < ' + nKeys + '; i++){ obj["k" + i] = i; }',
      'gun.get("ysonnode").put(obj);',
      'setTimeout(function(){ process.exit(0); }, 250);'
    ].join('\n');
    runNodeScript(p1, workDir, [modDir, outDir]);

    var p2 = [
      'var Gun = require(process.argv[1]);',
      'var gun = Gun({ file: process.argv[2], chunk: 500000, until: 5, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
      'gun.get("ysonnode").put({ trigger: 1 });',
      'setTimeout(function(){ process.exit(0); }, 250);'
    ].join('\n');
    runNodeScript(p2, workDir, [modDir, outDir]);

    var raw = fs.readFileSync(path.join(outDir, '!'), 'utf8');
    var undefBefore = countUndefBranchesInRaw(raw);
    if(undefBefore > 0){
      return { era: '0.2020.1241-yson', peer: '0.2020.1241', kind: 'yson', undefBefore: undefBefore, nKeys: nKeys };
    }
  }
  throw new Error('Failed to trigger 0.2020.1241 YSON undefined branch');
}

function verifyWithCurrentGun(files, tmps, meta, workDir){
  var verifyDir = path.join(workDir, 'v_' + meta.era.replace(/[^a-z0-9]/gi, '_'));
  rmDir(verifyDir);
  ensureDir(verifyDir);
  var fKeys = Object.keys(files);
  for(var i = 0; i < fKeys.length; i++){
    fs.writeFileSync(path.join(verifyDir, fKeys[i]), files[fKeys[i]], 'utf8');
  }
  if(tmps && tmps.base){
    var bKeys = Object.keys(tmps.base);
    for(var bi = 0; bi < bKeys.length; bi++){
      fs.writeFileSync(path.join(verifyDir, bKeys[bi]), tmps.base[bKeys[bi]], 'utf8');
    }
  }
  if(tmps && tmps.parent){
    var vp = path.dirname(verifyDir), vb = path.basename(verifyDir);
    var pKeys = Object.keys(tmps.parent);
    for(var pi = 0; pi < pKeys.length; pi++){
      var nm = pKeys[pi].replace(/^[^-]+-/, vb + '-');
      fs.writeFileSync(path.join(vp, nm), tmps.parent[pKeys[pi]], 'utf8');
    }
  }

  var script = [
    'var assert = require("assert");',
    'var Gun = require(process.argv[1]);',
    'var Radisk = require(process.argv[2]);',
    'var dir = process.argv[3];',
    'var meta = JSON.parse(process.argv[4]);',
    'var longSoul = process.argv[5];',
    'var gun = Gun({ file: dir, chunk: 900, until: 1, radisk: true, localStorage: false, multicast: false, axe: false, peers: [] });',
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
    'function run(){',
    '  if(meta.kind === "yson"){',
    '    return readOne("ysonnode", function(d){ return d.k0 === 0 && d.k1845 === 1845 && d.trigger === 1; }).then(function(){',
    '      var inst = Radisk.has[dir];',
    '      assert(inst && inst.corrupted && inst.corrupted.totalRepaired > 0 && inst.corrupted.totalCorrupted === 0);',
    '    });',
    '  }',
    '  if(meta.kind === "timed"){',
    '    var baseP = Promise.resolve();',
    '    (meta.healthyBaseIds || []).forEach(function(id){',
    '      if(id === "base/todo/00" || id === "base/todo/01" || id === "base/todo/02"){ return }',
    '      baseP = baseP.then(function(){',
    '        return readOne(id, function(d){ return "string" === typeof d.title || "string" === typeof d.name; });',
    '      });',
    '    });',
    '    return baseP.then(function(){',
    '      // Flush every chunk boundary once (including "!") to trigger mig.flush + mig.heal eviction of all mislocated/duplicate keys',
    '      var seen = { "!heal": 1 }, sweepSouls = ["!heal"];',
    '      var inst = Radisk.has[dir];',
    '      if(inst && inst.list){',
    '        Radisk.Radix.map(inst.list, function(v, fk){',
    '          if(!v || fk === "!"){ return }',
    '          var soul = fk.split(String.fromCharCode(27))[0];',
    '          if(soul && !seen[soul]){ seen[soul] = 1; sweepSouls.push(soul); }',
    '        });',
    '      }',
    '      Object.keys(meta.healthyStorm || {}).forEach(function(s){',
    '        if(!seen[s]){ seen[s] = 1; sweepSouls.push(s); }',
    '      });',
    '      return new Promise(function(res, rej){',
    '        var left = sweepSouls.length;',
    '        sweepSouls.forEach(function(s){',
    '          gun.get(s).put({ _heal_gen: 1 }, function(ack){',
    '            if(ack && ack.err){ rej(new Error(ack.err)); return }',
    '            if(--left === 0){ setTimeout(res, 180); }',
    '          });',
    '        });',
    '      });',
    '    }).then(function(){',
    '      var p = Promise.resolve(), ids = Object.keys(meta.healthyStorm);',
    '      ids.forEach(function(id){',
    '        var exp = meta.healthyStorm[id];',
    '        p = p.then(function(){',
    '          return readOne(id, function(d){',
    '            var ks = Object.keys(exp);',
    '            for(var i = 0; i < ks.length; i++){ if(d[ks[i]] !== exp[ks[i]]){ return false } }',
    '            return true;',
    '          });',
    '        });',
    '      });',
    '      return p;',
    '    });',
    '  }',
    '  return readOne("todo/item/00", function(d){ return d.title === "Task 0 Updated" && d.done === true && d.priority === 3; }).then(function(){',
    '    return readOne("todo/list/home", function(d){ return d.item_06 && d.item_11 === null; });',
    '  }).then(function(){',
    '    return readOne("social/u/Alice", function(d){ return d.name === "Alice" && d.handle === "@alice"; });',
    '  }).then(function(){',
    '    return readOne("tree/L9", function(d){ return d.depth === 9 && d.leaf === true && d.root && d.root["#"] === "tree/L0"; });',
    '  }).then(function(){',
    '    return new Promise(function(res, rej){',
    '      var done = false, to = setTimeout(function(){ if(!done){ done = true; rej(new Error("Timeout reading deep/root inline")); } }, 4000);',
    '      gun.get("deep/root").get("level1").get("level2").get("level3").on(function(d, k, m, ev){',
    '        if(done || !d || d.label !== "nested-inline-ok" || d.n !== 3){ return }',
    '        done = true; clearTimeout(to); ev && ev.off(); res();',
    '      });',
    '    });',
    '  }).then(function(){',
    '    return readOne("fuzz/pair,a", function(d){ return d.tag === "comma" && d.n === 1; });',
    '  }).then(function(){',
    '    return readOne("fuzz/pairA", function(d){ return d.tag === "upper" && d.n === 2; });',
    '  }).then(function(){',
    '    return readOne("fuzz/a*b%20c?d&f=g+h", function(d){ return d.ok === true && d.raw === "star*pct%20q?f=g+h"; });',
    '  }).then(function(){',
    '    return readOne("fuzz/unicode", function(d){ return d.nfc === "caf\\u00e9" && d.nfd === "cafe\\u0301"; });',
    '  }).then(function(){',
    '    return readOne("fuzz/ctrl", function(d){ return d.v === "a\\u001bb\\u001cc\\u001fd\\n\\t\\"\\\\end"; });',
    '  }).then(function(){',
    '    return readOne("fuzz/scalars", function(d){ return d.zero === 0 && d.neg === -42.5 && d.big === 9007199254740991 && d.t === true && d.f === false && d.empty === "" && d.nil === null; });',
    '  }).then(function(){',
    '    return readOne("fuzz/valOf", function(d){ return d.role === "valOf" && d.safe === 3; });',
    '  }).then(function(){',
    '    return readOne(".hidden/settings", function(d){ return d.secret === "dot-ok" && d.active === true; });',
    '  }).then(function(){',
    '    return readOne("cache/doc", function(d){ return d["draft.tmp"] === "tmp-prop-ok"; });',
    '  }).then(function(){',
    '    return readOne("cache/doc.tmp", function(d){ return d.val === "dot-tmp-soul-ok"; });',
    '  }).then(function(){',
    '    return readOne(longSoul, function(d){ return d.val === "long-soul-ok" && d.era === meta.era; });',
    '  }).then(function(){',
    '    return readOne("UpperCaseNode", function(d){ return d.val === "UP_OK" && d.count === 9; });',
    '  }).then(function(){',
    '    return readOne("lowercase_node", function(d){ return d.val === "LOW_OK" && d.count === 10; });',
    '  }).then(function(){',
    '    if(!meta.seaPub){ return }',
    '    return readOne("~@uni_alice", function(d){ return d && !!d["~" + meta.seaPub]; });',
    '  });',
    '}',
    'run().then(function(){ console.log("UNI_VERIFY_OK:" + meta.era); process.exit(0); }).catch(function(e){ console.error(e); process.exit(1); });'
  ].join('\n');

  var out = runNodeScript(script, workDir, [GITHUB_INDEX, path.join(REPO_ROOT, 'lib/radisk.js'), verifyDir, JSON.stringify(meta), LONG_SOUL]);
  assert(out.indexOf('UNI_VERIFY_OK:') !== -1, 'Verify failed for ' + meta.era + ': ' + out);
  rmDir(verifyDir);
}

function generateAll(){
  var workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-uni-gen-'));
  var bundle = {};
  try{
    for(var i = 0; i < ERAS.length; i++){
      var ver = ERAS[i];
      var modDir = resolvePeer(ver);

      var cleanDir = path.join(workDir, 'clean_' + ver);
      var cleanInfo = writeCleanEraWithPeer(ver, modDir, cleanDir, workDir);
      var cleanFiles = readAllFilesAllowingHidden(cleanDir);
      var cleanKeys = Object.keys(cleanFiles);
      var cleanMeta = {
        era: ver,
        kind: 'clean',
        chunk: 1200,
        longSoul: LONG_SOUL,
        seaPub: cleanInfo.seaPub || null,
        hasDotFile: cleanKeys.some(function(k){ return '.' === k[0]; }),
        hasTmpFile: cleanKeys.some(function(k){ return '.tmp' === k.slice(-4); }),
        hasLongFile: cleanKeys.some(function(k){ return k.indexOf('LongSoul_') >= 0; })
      };
      verifyWithCurrentGun(cleanFiles, null, cleanMeta, workDir);
      bundle[ver] = { meta: cleanMeta, files: cleanFiles };

      var timedDir = path.join(workDir, 'timed_' + ver);
      var tAudit = writeTimedEraWithPeer(ver, modDir, timedDir, workDir);
      var timedFiles = readAllFilesAllowingHidden(timedDir);
      var timedTmps = readTmpFiles(timedDir);
      var timedMeta = {
        era: ver + '-timed',
        peer: ver,
        kind: 'timed',
        chunk: 512,
        healthyBaseIds: tAudit.healthyBaseIds,
        healthyStorm: tAudit.healthyStorm,
        orphanedFiles: tAudit.orphanedFiles,
        mislocatedKeys: tAudit.mislocatedKeys,
        duplicateKeys: tAudit.duplicateKeys,
        unparsableFiles: tAudit.unparsableFiles,
        strayTmps: tAudit.strayTmps
      };
      verifyWithCurrentGun(timedFiles, timedTmps, timedMeta, workDir);
      bundle[ver + '-timed'] = { meta: timedMeta, files: timedFiles, tmps: timedTmps };
    }

    var ysonDir = path.join(workDir, 'yson_1241');
    var ysonMeta = writeYsonSnapshot(resolvePeer('0.2020.1241'), ysonDir, workDir);
    var ysonFiles = readAllFilesAllowingHidden(ysonDir);
    verifyWithCurrentGun(ysonFiles, null, ysonMeta, workDir);
    bundle['0.2020.1241-yson'] = { meta: ysonMeta, files: ysonFiles };

    if(process.argv.indexOf('--live') !== -1){
      console.log('LIVE_CHECK_OK');
      return;
    }

    var outJs = [
      '/* Auto-generated by test/rad/unified-generate.js from real Gun peer releases. DO NOT EDIT BY HAND. */',
      ';(function(){',
      '  var SNAPSHOTS = ' + JSON.stringify(bundle) + ';',
      '  try{ module.exports = SNAPSHOTS; }catch(e){}',
      '  if(\'undefined\' !== typeof window){ window.GUN_UNIFIED_SNAPSHOTS = SNAPSHOTS; }',
      '}());',
      ''
    ].join('\n');
    fs.writeFileSync(OUT_BUNDLE, outJs, 'utf8');

    var stats = {};
    var names = Object.keys(bundle);
    for(var ni = 0; ni < names.length; ni++){
      var nm = names[ni];
      stats[nm] = { files: Object.keys(bundle[nm].files).length, meta: bundle[nm].meta };
    }
    stats._bundleBytes = fs.statSync(OUT_BUNDLE).size;
    console.log(JSON.stringify(stats, null, 2));
  } finally {
    rmDir(workDir);
  }
}

generateAll();
