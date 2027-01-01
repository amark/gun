var fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
var serve = require('../../lib/serve');

var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-bench-'));
var sub = path.join(tmp, 'sub');
var bigdir = path.join(tmp, 'bigdir');
fs.mkdirSync(sub, { recursive: true });
fs.mkdirSync(bigdir, { recursive: true });
for(var bi = 0; bi < 2000; bi++){ fs.writeFileSync(path.join(bigdir, 'f' + bi + '.txt'), ''); }
fs.writeFileSync(path.join(tmp, 'index.html'), '<html><body>' + 'a'.repeat(2000) + '</body></html>');
fs.writeFileSync(path.join(tmp, 'app.css'), 'body{color:#111}/*' + 'x'.repeat(8000) + '*/');
fs.writeFileSync(path.join(sub, 'page.html'), '<html><body>' + 'b'.repeat(2000) + '</body></html>');
fs.writeFileSync(path.join(tmp, 'big.bin'), Buffer.alloc(1024 * 1024, 65));
fs.writeFileSync(path.join(tmp, '.env'), 'SECRET=1');

var srv = http.createServer(serve(tmp));
var agent = new http.Agent({ keepAlive: true, maxSockets: 64 });
var port = 0, peak = { heap: 0, rss: 0 };

function mem(){
	var m = process.memoryUsage();
	if(m.heapUsed > peak.heap){ peak.heap = m.heapUsed; }
	if(m.rss > peak.rss){ peak.rss = m.rss; }
}

function hit(task){
	return new Promise(function(ok, fail){
		var t0 = process.hrtime.bigint();
		var req = http.request({
			hostname: '127.0.0.1',
			port: port,
			path: task.path,
			method: task.verb || 'GET',
			agent: agent
		}, function(res){
			var size = 0;
			res.on('data', function(chunk){ size += chunk.length; });
			res.on('end', function(){
				var dt = Number(process.hrtime.bigint() - t0) / 1e6;
				ok({ code: res.statusCode, bytes: size, ms: dt });
			});
		});
		req.on('error', fail);
		req.end();
	});
}

async function run(task){
	var warm = Math.min(50, Math.max(10, Math.floor(task.n / 10)));
	var wi = 0, i = 0, idx = 0, code = 0, bytes = 0, lat = new Float64Array(task.n);
	for(; wi < warm; wi++){ await hit(task); }
	var t0 = process.hrtime.bigint();
	async function work(){
		while(true){
			var k = idx++;
			if(k >= task.n){ return }
			var r = await hit(task);
			lat[k] = r.ms;
			code = r.code;
			bytes += r.bytes;
		}
	}
	var pool = [];
	for(i = 0; i < task.c; i++){ pool.push(work()); }
	await Promise.all(pool);
	var sec = Number(process.hrtime.bigint() - t0) / 1e9;
	mem();
	lat.sort();
	function pct(p){ return lat[Math.min(task.n - 1, Math.floor(task.n * p))].toFixed(2); }
	var rps = (task.n / sec).toFixed(0);
	var mbps = (bytes / 1048576 / sec).toFixed(2);
	console.log([
		task.name.padEnd(20),
		String(code).padEnd(5),
		rps.padStart(8),
		pct(0.50).padStart(7),
		pct(0.95).padStart(7),
		pct(0.99).padStart(7),
		mbps.padStart(8)
	].join(' | '));
}

srv.listen(0, '127.0.0.1', async function(){
	port = srv.address().port;
	var jobs = [
		{ name: 'GET /gun.js', path: '/gun.js', n: 2000, c: 32 },
		{ name: 'GET /app.css', path: '/app.css', n: 2000, c: 32 },
		{ name: 'GET /sub/page.html', path: '/sub/page.html', n: 2000, c: 32 },
		{ name: 'GET /gun/sea.js', path: '/gun/sea.js', n: 1000, c: 32 },
		{ name: 'GET /big.bin', path: '/big.bin', n: 150, c: 16 },
		{ name: 'GET /bigdir/', path: '/bigdir/', n: 100, c: 8 },
		{ name: 'GET /.env', path: '/.env', n: 2000, c: 32 },
		{ name: 'GET /missing.js', path: '/missing.js', n: 2000, c: 32 },
		{ name: 'OPTIONS /app.css', path: '/app.css', verb: 'OPTIONS', n: 2000, c: 32 }
	];
	try {
		console.log(['name'.padEnd(20), 'code'.padEnd(5), 'req/s'.padStart(8), 'p50ms'.padStart(7), 'p95ms'.padStart(7), 'p99ms'.padStart(7), 'MB/s'.padStart(8)].join(' | '));
		console.log('-'.repeat(77));
		for(var i = 0; i < jobs.length; i++){ await run(jobs[i]); }
		console.log('-'.repeat(77));
		console.log('peak heap: ' + (peak.heap / 1048576).toFixed(1) + ' MB | peak rss: ' + (peak.rss / 1048576).toFixed(1) + ' MB');
	} finally {
		agent.destroy();
		srv.close();
		fs.rmSync(tmp, { recursive: true, force: true });
	}
});
