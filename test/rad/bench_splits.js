// Gun + Radisk bulk split & integrity benchmark, thanks to @SEBK4C
// Runs directly with Node using only built-in modules and the repo's own Gun/Radisk/RFS
// Optional env vars: PERSONS=1000 EDGES=5 CHUNK=32768 READ_SAMPLES=50

var fs = require('fs');
var path = require('path');
var os = require('os');
var assert = require('assert');

var Gun = require('../../index');
var Radisk = require('../../lib/radisk');

var PERSONS = +(process.env.PERSONS || 1000);
var EDGES_PER_PERSON = +(process.env.EDGES || 5);
var CHUNK = +(process.env.CHUNK || 32768);
var READ_SAMPLES = Math.min(PERSONS, +(process.env.READ_SAMPLES || 50));

var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'radata-bench-'));
var audited = false;

process.on('exit', function(code){
	try{ fs.rmSync(dir, { recursive: true, force: true }); }catch(e){}
	if(code === 0 && !audited){
		console.error('ERROR: exited before benchmark audit completed');
		process.exitCode = 1;
	}
});

function nowMs(){
	return Number(process.hrtime.bigint()) / 1e6;
}

function pct(arr, p){
	var s = arr.slice().sort(function(a, b){ return a - b; });
	return +(s[Math.min(s.length - 1, Math.floor(p * s.length))] || 0).toFixed(2);
}

var gun = Gun({
	file: dir,
	chunk: CHUNK,
	radisk: true,
	localStorage: false,
	multicast: false,
	axe: false,
	peers: []
});

var totalPuts = PERSONS * 2 + 1; // person + knows + people index
var totalEdges = PERSONS * EDGES_PER_PERSON;
var pending = totalPuts;
var doneResolve;
var allAcked = new Promise(function(res){ doneResolve = res; });

function ack(a){
	if(a && a.err){
		console.error('PUT ERROR:', a.err);
		process.exit(1);
	}
	if(--pending === 0){ doneResolve(); }
}

var tWrite0 = nowMs();
var index = {};

for(var i = 0; i < PERSONS; i++){
	var id = 'p' + i;
	var adj = {};
	for(var e = 1; e <= EDGES_PER_PERSON; e++){
		var target = 'p' + ((i + e) % PERSONS);
		adj[target] = { '#': target };
	}
	gun.get(id).put({
		name: 'Person_' + i,
		age: 20 + (i % 50),
		city: 'City_' + (i % 20),
		knows: { '#': id + '/knows' }
	}, ack);

	gun.get(id + '/knows').put(adj, ack);
	index[id] = { '#': id };
}

gun.get('people').put(index, ack);

allAcked.then(function(){
	var writeMs = nowMs() - tWrite0;

	setTimeout(function(){
		try{
			// 1. Direct on-disk audit (SEBK4C/gun-bench radisk_audit + radisk_missing logic)
			var rawFiles = fs.readdirSync(dir);
			var dataFiles = rawFiles.filter(function(f){ return f !== '%1C' && f.slice(-4) !== '.tmp'; });
			var sortedPartitions = dataFiles.map(decodeURIComponent).sort();

			function home(k){
				var h = '!';
				for(var fi = 0; fi < sortedPartitions.length; fi++){
					if(sortedPartitions[fi] <= k){ h = sortedPartitions[fi]; }
				}
				return h;
			}

			var names = new Set();
			var people = new Set();
			var edges = new Set();
			var seenKeys = new Map();
			var unparsable = 0;
			var mislocated = 0;
			var duplicates = 0;

			for(var di = 0; di < dataFiles.length; di++){
				var rf = dataFiles[di];
				var fname = decodeURIComponent(rf);
				var raw = fs.readFileSync(path.join(dir, rf), 'utf8');
				var tree;
				try{ tree = JSON.parse(raw); }catch(e){ unparsable++; continue; }

				(function walk(n, pre){
					if(!n || typeof n !== 'object'){ return }
					var keys = Object.keys(n);
					for(var ki = 0; ki < keys.length; ki++){
						var k = keys[ki];
						if(k === ''){ continue }
						var v = n[k];
						var full = pre + k;
						if(v && typeof v === 'object' && ('' in v)){
							if(home(full) !== fname){ mislocated++; }
							if(seenKeys.has(full)){ duplicates++; }
							seenKeys.set(full, fname);
							var parts = full.split('\x1b');
							if(parts[1] === 'name'){ names.add(parts[0]); }
							if(parts[0] === 'people' && parts[1]){ people.add(parts[1]); }
							if(parts[0].slice(-6) === '/knows' && parts[1]){ edges.add(full); }
						}
						walk(v, full);
					}
				}(tree, ''));
			}

			// 2. Cold-cache point-read latency sample
			delete Radisk.has[dir];
			var gun2 = Gun({
				file: dir,
				chunk: CHUNK,
				radisk: true,
				localStorage: false,
				multicast: false,
				axe: false,
				peers: []
			});

			var readLat = [];
			var readErrors = 0;
			var rIdx = 0;
			var tRead0 = nowMs();

			(function nextRead(){
				if(rIdx >= READ_SAMPLES){
					var readMs = nowMs() - tRead0;
					var mem = process.memoryUsage();
					var stats = {
						config: { persons: PERSONS, edges_per_person: EDGES_PER_PERSON, chunk: CHUNK },
						perf: {
							write_ms: +writeMs.toFixed(1),
							puts_acked: totalPuts,
							puts_per_sec: Math.round(totalPuts / (writeMs / 1000)),
							edges_per_sec: Math.round(totalEdges / (writeMs / 1000)),
							read_samples: READ_SAMPLES,
							read_total_ms: +readMs.toFixed(1),
							reads_per_sec: +(READ_SAMPLES / (readMs / 1000)).toFixed(1),
							read_p50_ms: pct(readLat, 0.5),
							read_p99_ms: pct(readLat, 0.99),
							rss_mb: +(mem.rss / 1048576).toFixed(1),
							heap_used_mb: +(mem.heapUsed / 1048576).toFixed(1)
						},
						audit: {
							files: rawFiles.length,
							data_files: dataFiles.length,
							unparsable: unparsable,
							persons_with_name_on_disk: names.size,
							people_index_keys_on_disk: people.size,
							edges_on_disk: edges.size,
							mislocated_keys: mislocated,
							duplicate_keys: duplicates,
							read_sample_errors: readErrors
						}
					};
					console.log(JSON.stringify(stats, null, 2));

					assert.strictEqual(unparsable, 0);
					assert.strictEqual(names.size, PERSONS);
					assert.strictEqual(people.size, PERSONS);
					assert.strictEqual(edges.size, totalEdges);
					assert.strictEqual(mislocated, 0);
					assert.strictEqual(duplicates, 0);
					assert.strictEqual(readErrors, 0);

					audited = true;
					process.exit(0);
					return;
				}
				var sampleId = 'p' + Math.floor((rIdx * PERSONS) / READ_SAMPLES);
				rIdx++;
				var rs = nowMs();
				var doneThis = false;
				var to = setTimeout(function(){
					if(doneThis){ return }
					doneThis = true;
					readErrors++;
					readLat.push(nowMs() - rs);
					nextRead();
				}, 2000);
				gun2.get(sampleId).on(function(d, k, msg, ev){
					if(doneThis){ ev && ev.off(); return }
					if(!d || d.name !== ('Person_' + sampleId.slice(1))){ return }
					doneThis = true;
					clearTimeout(to);
					ev && ev.off();
					readLat.push(nowMs() - rs);
					nextRead();
				});
			}());
		}catch(err){
			console.error(err);
			process.exit(1);
		}
	}, 50);
});
