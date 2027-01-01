var fs = require('fs');
var path = require('path');
var os = require('os');
var stream = require('stream');
var Gun = require('../../gun');
var serve = require('../../lib/serve');
require('../../lib/wire');
require('../../lib/ws');
require('../../lib/webrtc');
var expect = require('../expect');

describe('Wire, Serve, WS & WebRTC', function(){
	it('P13a: lib/serve must block path traversal, directory listing escapes, and inherited route lookups', function(done){(async function(){
		var gunRoot = path.resolve(__dirname, '../..');
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-p13a-'));
		var pubDir = path.join(base, 'pub');
		var pubSecretDir = path.join(base, 'pub_secret');
		fs.mkdirSync(pubDir);
		fs.mkdirSync(pubSecretDir);
		fs.writeFileSync(path.join(base, 'secret.txt'), 'TOP_SECRET');
		fs.writeFileSync(path.join(pubSecretDir, 's.txt'), 'SIBLING_SECRET');
		fs.writeFileSync(path.join(pubDir, 'hello.txt'), 'HELLO_OK');
		fs.writeFileSync(path.join(pubDir, 'index.html'), 'INDEX_OK');

		function callServe(fn, req){
			return new Promise(function(resolve){
				var chunks = [], status = 200, headers = {}, handled, settled = false;
				function finish(extra){
					if(settled){ return }
					settled = true;
					clearTimeout(timer);
					resolve(Object.assign({ handled: handled, statusCode: status, body: Buffer.concat(chunks).toString('utf8') }, extra || {}));
				}
				var timer = setTimeout(function(){ finish({ timedOut: true }); }, 200);
				var res = new stream.Writable({
					write: function(chunk, enc, cb){ chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)); cb(); }
				});
				res.setHeader = function(k, v){ headers[k] = v; };
				res.writeHead = function(s, h){ status = s; if(h){ Object.assign(headers, h); } };
				res.on('finish', function(){ finish(); });
				var nextCalled = false;
				handled = fn(req, res, function(){ nextCalled = true; return false; });
				if(handled === false || nextCalled){
					finish({ handled: false });
				}
			});
		}

		try {
			var relSecret = path.relative(gunRoot, path.join(base, 'secret.txt')).split(path.sep).join('/');
			var r1 = await callServe(serve, { url: '/gun/' + relSecret });
			var r2 = await callServe(serve, { url: '/gun/' + relSecret.replace(/\.\./g, '%2e%2e') });
			var r3 = await callServe(serve, { url: '/gun/../../' });
			var cdn = serve(pubDir);
			var r4 = await callServe(cdn, { url: '/%2e%2e/secret.txt' });
			var r5 = await callServe(cdn, { url: '/../pub_secret/s.txt' });
			var r6 = await callServe(serve, { url: '/toString', socket: { server: { route: {} } } });
			var r7 = await callServe(serve, { url: '/gun/gun.js' });
			var r8 = await callServe(cdn, { url: '/hello.txt' });

			expect(r1.body.indexOf('TOP_SECRET')).to.be(-1);
			expect(r2.body.indexOf('TOP_SECRET')).to.be(-1);
			expect(r3.body.indexOf('secret.txt')).to.be(-1);
			expect(r3.statusCode).to.be(403);
			expect(r4.body.indexOf('TOP_SECRET')).to.be(-1);
			expect(r5.body.indexOf('SIBLING_SECRET')).to.be(-1);
			expect(r6.handled).to.be(false);
			expect(r7.body.indexOf('Gun') !== -1).to.be(true);
			expect(r8.body).to.be('HELLO_OK');
		} finally {
			fs.rmSync(base, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('P13a2: lib/serve blocks symlinks/dotfiles, anchors gun routes, handles errors/redirects/HEAD/MIME, and skips Express passthrough CORS', function(done){(async function(){
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-p13a2-'));
		var pubDir = path.join(base, 'pub');
		var subDir = path.join(pubDir, 'sub');
		var dotDir = path.join(pubDir, '.git');
		var acmeDir = path.join(pubDir, '.well-known', 'acme-challenge');
		var gunDir = path.join(pubDir, '.pki');
		var pubSecretDir = path.join(base, 'pub_secret');
		var noIndexDir = path.join(base, 'noindex');
		var badIndexDir = path.join(base, 'badindex');
		fs.mkdirSync(subDir, { recursive: true });
		fs.mkdirSync(dotDir, { recursive: true });
		fs.mkdirSync(acmeDir, { recursive: true });
		fs.mkdirSync(gunDir, { recursive: true });
		fs.mkdirSync(pubSecretDir, { recursive: true });
		fs.mkdirSync(noIndexDir, { recursive: true });
		fs.mkdirSync(badIndexDir, { recursive: true });

		fs.writeFileSync(path.join(base, 'secret.txt'), 'TOP_SECRET');
		fs.writeFileSync(path.join(pubSecretDir, 's.txt'), 'SIBLING_SECRET');
		fs.writeFileSync(path.join(pubDir, 'hello.txt'), 'HELLO_OK');
		fs.writeFileSync(path.join(pubDir, 'index.html'), 'INDEX_OK');
		fs.writeFileSync(path.join(pubDir, '.env'), 'SECRET_ENV=1');
		fs.writeFileSync(path.join(dotDir, 'config'), 'GIT_SECRET');
		fs.writeFileSync(path.join(acmeDir, 'valid-token_123'), 'ACME_TOKEN_OK');
		fs.writeFileSync(path.join(acmeDir, '.secret'), 'ACME_DOT_SECRET');
		fs.writeFileSync(path.join(pubDir, '.well-known', 'other'), 'WK_OTHER_SECRET');
		fs.writeFileSync(path.join(gunDir, 'key.pem'), 'PRIVATE_KEY_SECRET');
		fs.writeFileSync(path.join(subDir, 'index.html'), 'SUB_INDEX_OK');
		fs.writeFileSync(path.join(subDir, '.hidden'), 'HIDDEN_SECRET');
		fs.symlinkSync(path.join(base, 'secret.txt'), path.join(pubDir, 'link_out.txt'));
		fs.symlinkSync(path.join(base, 'secret.txt'), path.join(acmeDir, 'link_escape'));
		fs.symlinkSync(pubSecretDir, path.join(pubDir, 'linkdir'));
		fs.symlinkSync(path.join(pubDir, '.env'), path.join(pubDir, 'link_env.txt'));
		fs.symlinkSync(path.join(pubDir, 'hello.txt'), path.join(pubDir, 'link_in.txt'));
		fs.symlinkSync(path.join(base, 'secret.txt'), path.join(badIndexDir, 'index.html'));

		function callServe(fn, req, noNext){
			return new Promise(function(resolve){
				var chunks = [], status = 200, headers = {}, handled, settled = false;
				function finish(extra){
					if(settled){ return }
					settled = true;
					clearTimeout(timer);
					resolve(Object.assign({ handled: handled, statusCode: status, headers: headers, body: Buffer.concat(chunks).toString('utf8') }, extra || {}));
				}
				var timer = setTimeout(function(){ finish({ timedOut: true }); }, 400);
				var res = new stream.Writable({
					write: function(chunk, enc, cb){ chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)); cb(); }
				});
				res.setHeader = function(k, v){ headers[k] = v; };
				res.writeHead = function(s, h){
					if(res.headersSent){ throw new Error('ERR_HTTP_HEADERS_SENT'); }
					res.headersSent = true;
					status = s;
					if(h){ Object.assign(headers, h); }
				};
				res.on('finish', function(){ finish(); });
				var nextCalled = false;
				if(noNext){
					handled = fn(req, res);
					if(handled === false){ finish({ handled: false }); }
					return;
				}
				handled = fn(req, res, function(){ nextCalled = true; return false; });
				if(handled === false || nextCalled){
					finish({ handled: false });
				}
			});
		}

		try {
			var cdn = serve(pubDir);
			var cdnNoIndex = serve(noIndexDir);
			var cdnBadIndex = serve(badIndexDir);

			// 1. Symlink escapes vs safe internal symlinks
			var s1 = await callServe(cdn, { url: '/link_out.txt' });
			var s2 = await callServe(cdn, { url: '/linkdir/s.txt' });
			var s3 = await callServe(cdn, { url: '/link_env.txt' });
			var s4 = await callServe(cdn, { url: '/link_in.txt' });
			var s5 = await callServe(cdnBadIndex, { url: '/' });
			expect(s1.statusCode).to.be(403);
			expect(s1.body.indexOf('TOP_SECRET')).to.be(-1);
			expect(s2.statusCode).to.be(403);
			expect(s2.body.indexOf('SIBLING_SECRET')).to.be(-1);
			expect(s3.statusCode).to.be(403);
			expect(s3.body.indexOf('SECRET_ENV')).to.be(-1);
			expect(s4.statusCode).to.be(200);
			expect(s4.body).to.be('HELLO_OK');
			expect(s5.statusCode).to.be(403);
			expect(s5.body.indexOf('TOP_SECRET')).to.be(-1);

			// 2. Dotfile blocking & /gun/ dir listing filtering
			var d1 = await callServe(cdn, { url: '/.env' });
			var d2 = await callServe(cdn, { url: '/.git/config' });
			var d3 = await callServe(cdn, { url: '/%2eenv' });
			var d4 = await callServe(cdn, { url: '/sub/.hidden' });
			var d5 = await callServe(serve, { url: '/gun/.gitignore' });
			var d6 = await callServe(serve, { url: '/gun/.git/HEAD' });
			var d7 = await callServe(serve, { url: '/gun/' });
			expect(d1.statusCode).to.be(403);
			expect(d2.statusCode).to.be(403);
			expect(d3.statusCode).to.be(403);
			expect(d4.statusCode).to.be(403);
			expect(d5.statusCode).to.be(403);
			expect(d6.statusCode).to.be(403);
			expect(d7.statusCode).to.be(200);
			expect((d7.headers['Content-Type'] || '').indexOf('text/plain')).to.be(0);
			expect(d7.body.indexOf('gun.js') !== -1).to.be(true);
			expect(d7.body.indexOf('lib') !== -1).to.be(true);
			expect(d7.body.indexOf('.git') === -1).to.be(true);

			// 2b. ACME HTTP-01 challenge allowance & dotfile/symlink hardening
			var a1 = await callServe(cdn, { url: '/.well-known/acme-challenge/valid-token_123' });
			var a2 = await callServe(cdn, { url: '/.well-known/acme-challenge/' });
			var a3 = await callServe(cdn, { url: '/.well-known/acme-challenge/.secret' });
			var a4 = await callServe(cdn, { url: '/.well-known/other' });
			var a5 = await callServe(cdn, { url: '/.pki/key.pem' });
			var a6 = await callServe(cdn, { url: '/.well-known/acme-challenge/link_escape' });
			expect(a1.statusCode).to.be(200);
			expect(a1.body).to.be('ACME_TOKEN_OK');
			expect(a2.statusCode).to.be(403);
			expect(a3.statusCode).to.be(403);
			expect(a4.statusCode).to.be(403);
			expect(a5.statusCode).to.be(403);
			expect(a6.statusCode).to.be(403);

			// 3. Gun path anchoring & query bypass prevention
			var g1 = await callServe(serve, { url: '/health?x=/gun/package.json' });
			var g2 = await callServe(serve, { url: '/health?x=gun.js' });
			var g3 = await callServe(serve, { url: '/shotgun/sea.js' });
			var g4 = await callServe(serve, { url: '/mygun.js' });
			var g5 = await callServe(serve, { url: '/gun.js.map' });
			expect(g1.handled).to.be(false);
			expect(g2.handled).to.be(false);
			expect(g3.handled).to.be(false);
			expect(g4.handled).to.be(false);
			expect(g5.handled).to.be(false);

			var j1 = await callServe(serve, { url: '/gun.js' });
			var j2 = await callServe(serve, { url: '/gun.js?v=1' });
			var j3 = await callServe(serve, { url: '/sub/gun.js' });
			var j4 = await callServe(serve, { url: '/gun/sea.js' });
			[j1, j2, j3, j4].forEach(function(r){
				expect(r.statusCode).to.be(200);
				expect((r.headers['Content-Type'] || '').indexOf('text/javascript') !== -1).to.be(true);
				expect(r.headers['X-Content-Type-Options']).to.be('nosniff');
			});
			expect(j1.body.indexOf('Gun') !== -1).to.be(true);
			expect(j4.body.indexOf('SEA') !== -1).to.be(true);

			// 4. Errors, HEAD, SPA fallback, and route crashes
			var e1 = await callServe(cdn, { url: '/missing.js' });
			var e2 = await callServe(cdn, { url: '/missing.css' });
			var e3 = await callServe(cdnNoIndex, { url: '/' });
			var e4 = await callServe(cdnNoIndex, { url: '/missing' });
			var e5 = await callServe(cdn, { url: '/spa/route' });
			var e6 = await callServe(serve, { url: '/gun/no-such-file.js' });
			var e7 = await callServe(serve, { url: '/gun/no-such-dir/' });
			expect(e1.timedOut).to.not.be.ok();
			expect(e1.statusCode).to.be(404);
			expect(e2.statusCode).to.be(404);
			expect(e3.statusCode).to.be(404);
			expect(e4.statusCode).to.be(404);
			expect(e4.body).to.be('404');
			expect(e5.statusCode).to.be(302);
			expect(e5.headers['Location']).to.be('/#spa/route');
			expect(e6.statusCode).to.be(404);
			expect(e7.statusCode).to.be(404);

			var h1 = await callServe(serve, { url: '/gun.js', method: 'HEAD' });
			var h2 = await callServe(serve, { url: '/gun/sea.js', method: 'HEAD' });
			var h3 = await callServe(cdn, { url: '/hello.txt', method: 'HEAD' });
			expect(h1.statusCode).to.be(200);
			expect(h1.body).to.be('');
			expect(h2.statusCode).to.be(200);
			expect(h2.body).to.be('');
			expect(h3.statusCode).to.be(200);
			expect(h3.body).to.be('');

			var boom = await callServe(serve, {
				url: '/boom?x=1',
				socket: { server: { route: { boom: function(){ throw new Error('route boom'); } } } }
			});
			expect(boom.handled).to.be(true);
			expect(boom.statusCode).to.be(500);

			// 5. Express vs standalone CORS
			var c1 = await callServe(serve, { url: '/api/private' });
			var c2 = await callServe(serve, { url: '/gun.js' });
			var c3 = await callServe(serve, { url: '/api/private' }, true);
			expect(c1.handled).to.be(false);
			expect(c1.headers['Access-Control-Allow-Origin']).to.be(undefined);
			expect(c2.headers['Access-Control-Allow-Origin']).to.be('*');
			expect(c3.handled).to.be(false);
			expect(c3.headers['Access-Control-Allow-Origin']).to.be('*');
		} finally {
			fs.rmSync(base, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('P13a3: lib/serve enforces WWW web MIME/read-only/ban/dir-listing, /gun/* web MIME & repo bans, async /gun.js cache, and admin debug password fallback', function(done){(async function(){
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-p13a3-'));
		var pubDir = path.join(base, 'pub');
		var subDir = path.join(pubDir, 'sub');
		var filesDir = path.join(pubDir, 'files');
		var passFile = path.join(base, '.pass');
		var hasOwn = Object.prototype.hasOwnProperty;
		var hadPass = hasOwn.call(process.env, 'PASS'), origPass = process.env.PASS;
		fs.mkdirSync(subDir, { recursive: true });
		fs.mkdirSync(filesDir, { recursive: true });

		fs.writeFileSync(path.join(base, 'secret.txt'), 'OUTSIDE_SECRET');
		fs.writeFileSync(passFile, 'adm1n-d3bug-tok\n');
		fs.writeFileSync(path.join(pubDir, 'index.html'), 'ROOT_INDEX');
		fs.writeFileSync(path.join(pubDir, 'app.css'), 'body{}');
		fs.writeFileSync(path.join(pubDir, 'icon.svg'), '<svg/>');
		fs.writeFileSync(path.join(pubDir, 'pic.png'), 'PNG_BYTES');
		fs.writeFileSync(path.join(pubDir, 'font.woff2'), 'WOFF2');
		fs.writeFileSync(path.join(pubDir, 'mod.wasm'), 'WASM');
		fs.writeFileSync(path.join(pubDir, 'data.weird'), 'WEIRD_PLAIN');
		var bigBuf = Buffer.alloc(81920, 90);
		fs.writeFileSync(path.join(pubDir, 'big.bin'), bigBuf);
		fs.writeFileSync(path.join(pubDir, 'app.sql'), 'SQL_SECRET');
		fs.writeFileSync(path.join(pubDir, 'draft.txt'), 'DRAFT_SECRET');
		fs.writeFileSync(path.join(pubDir, 'cert.pem'), 'PEM_SECRET');
		fs.writeFileSync(path.join(pubDir, 'priv.key'), 'KEY_SECRET');
		fs.writeFileSync(path.join(pubDir, '.env'), 'ENV_SECRET');
		fs.writeFileSync(path.join(subDir, 'index.html'), 'SUB_INDEX_OK');
		fs.writeFileSync(path.join(filesDir, 'public.txt'), 'PUBLIC_FILE');
		fs.writeFileSync(path.join(filesDir, '.hidden'), 'HIDDEN_FILE');
		fs.writeFileSync(path.join(filesDir, 'app.sql'), 'BAN_EXT_IN_DIR');
		fs.writeFileSync(path.join(filesDir, 'cert.pem'), 'PEM_IN_DIR');
		fs.writeFileSync(path.join(filesDir, 'draft.txt'), 'BAN_NAME_IN_DIR');
		fs.symlinkSync(path.join(base, 'secret.txt'), path.join(pubDir, 'link_out.txt'));

		function callServe(fn, req, noNext){
			return new Promise(function(resolve){
				var chunks = [], status = 200, headers = {}, handled, settled = false;
				function finish(extra){
					if(settled){ return }
					settled = true;
					clearTimeout(timer);
					resolve(Object.assign({ handled: handled, statusCode: status, headers: headers, body: Buffer.concat(chunks).toString('utf8') }, extra || {}));
				}
				var timer = setTimeout(function(){ finish({ timedOut: true }); }, 400);
				var res = new stream.Writable({
					write: function(chunk, enc, cb){ chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)); cb(); }
				});
				res.setHeader = function(k, v){ headers[k] = v; };
				res.writeHead = function(s, h){ status = s; if(h){ Object.assign(headers, h); } };
				res.on('finish', function(){ finish(); });
				var nextCalled = false;
				if(noNext){
					handled = fn(req, res);
					if(handled === false){ finish({ handled: false }); }
					return;
				}
				handled = fn(req, res, function(){ nextCalled = true; return false; });
				if(handled === false || nextCalled){
					finish({ handled: false });
				}
			});
		}

		try {
			var cdn = serve(pubDir, { ban: ['.sql', 'draft.txt'] });

			// 1. WWW rich MIME types, plain-text fallback, Content-Length
			var mCss = await callServe(cdn, { url: '/app.css' });
			var mSvg = await callServe(cdn, { url: '/icon.svg' });
			var mPng = await callServe(cdn, { url: '/pic.png' });
			var mWoff = await callServe(cdn, { url: '/font.woff2' });
			var mWasm = await callServe(cdn, { url: '/mod.wasm' });
			var mWeird = await callServe(cdn, { url: '/data.weird' });
			expect(mCss.headers['Content-Type']).to.be('text/css; charset=utf-8');
			expect(mSvg.headers['Content-Type']).to.be('image/svg+xml');
			expect(mPng.headers['Content-Type']).to.be('image/png');
			expect(mWoff.headers['Content-Type']).to.be('font/woff2');
			expect(mWasm.headers['Content-Type']).to.be('application/wasm');
			expect(mWeird.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			expect(mWeird.headers['Content-Length']).to.be(11);
			var mBig = await callServe(cdn, { url: '/big.bin' });
			expect(mBig.statusCode).to.be(200);
			expect(mBig.headers['Content-Length']).to.be(81920);
			expect(mBig.body.length).to.be(81920);

			// 2. CORS preflight + headers on errors, read-only enforcement & WS upgrade passthrough
			var optCdn = await callServe(cdn, { url: '/app.css', method: 'OPTIONS' });
			var optGun = await callServe(serve, { url: '/gun/.gitignore', method: 'OPTIONS' });
			expect(optCdn.statusCode).to.be(204);
			expect(optCdn.headers['Access-Control-Allow-Origin']).to.be('*');
			expect(optCdn.headers['Access-Control-Allow-Methods'].indexOf('OPTIONS') !== -1).to.be(true);
			expect(optCdn.headers['Access-Control-Allow-Headers'].indexOf('X-Pass') !== -1).to.be(true);
			expect(optGun.statusCode).to.be(204);
			expect(optGun.headers['Access-Control-Allow-Origin']).to.be('*');

			var wPost = await callServe(cdn, { url: '/index.html', method: 'POST' });
			var wPut = await callServe(cdn, { url: '/index.html', method: 'PUT' });
			var wDel = await callServe(cdn, { url: '/index.html', method: 'DELETE' });
			var err404 = await callServe(cdn, { url: '/no-such-file.js' });
			expect(wPost.statusCode).to.be(405);
			expect(wPost.headers['Allow']).to.be('GET, HEAD');
			expect(wPost.headers['Access-Control-Allow-Origin']).to.be('*');
			expect(err404.statusCode).to.be(404);
			expect(err404.headers['Access-Control-Allow-Origin']).to.be('*');
			expect(wPut.statusCode).to.be(405);
			expect(wDel.statusCode).to.be(405);

			var wsServe = await callServe(serve, { url: '/gun', headers: { upgrade: 'websocket' } });
			var wsCdn = await callServe(cdn, { url: '/gun', headers: { upgrade: 'websocket' } }, true);
			expect(wsServe.handled).to.be(false);
			expect(wsCdn.handled).to.be(false);

			// 3. App-owner ban list, default key/cert bans, & subdirectory listing
			for(var bUrl of ['/app.sql', '/draft.txt', '/cert.pem', '/priv.key', '/.env']){
				var br = await callServe(cdn, { url: bUrl });
				expect(br.statusCode).to.be(403);
				expect(br.headers['Access-Control-Allow-Origin']).to.be('*');
			}
			var subIdx = await callServe(cdn, { url: '/sub/' });
			expect(subIdx.statusCode).to.be(200);
			expect(subIdx.headers['Content-Type']).to.be('text/html; charset=utf-8');
			expect(subIdx.body).to.be('SUB_INDEX_OK');

			var dirRes = await callServe(cdn, { url: '/files/' });
			expect(dirRes.statusCode).to.be(200);
			expect(dirRes.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			expect(dirRes.body).to.be('public.txt');

			// 4. /gun/* web MIME types (same as WWW) & repo bans
			var gHtml = await callServe(serve, { url: '/gun/examples/stats.html' });
			var gPkg = await callServe(serve, { url: '/gun/package.json' });
			var gJs = await callServe(serve, { url: '/gun/sea.js' });
			var gCss = await callServe(serve, { url: '/gun/kit/web.css' });
			var gPng = await callServe(serve, { url: '/gun/examples/pop.png' });
			var gRoot = await callServe(serve, { url: '/gun/' });
			var gDot = await callServe(serve, { url: '/gun/.gitignore' });
			expect(gHtml.statusCode).to.be(200);
			expect(gHtml.headers['Content-Type']).to.be('text/html; charset=utf-8');
			expect(gHtml.headers['Cache-Control']).to.be('no-cache');
			expect(gPkg.statusCode).to.be(200);
			expect(gPkg.headers['Content-Type']).to.be('application/json; charset=utf-8');
			expect(gJs.statusCode).to.be(200);
			expect(gJs.headers['Content-Type']).to.be('text/javascript; charset=utf-8');
			expect(gCss.statusCode).to.be(200);
			expect(gCss.headers['Content-Type']).to.be('text/css; charset=utf-8');
			expect(gPng.statusCode).to.be(200);
			expect(gPng.headers['Content-Type']).to.be('image/png');
			expect(gRoot.statusCode).to.be(200);
			var rootNames = gRoot.body.split(',');
			expect(rootNames.indexOf('.git')).to.be(-1);
			expect(rootNames.indexOf('radata')).to.be(-1);
			expect(rootNames.some(function(n){ return /\.log$/i.test(n) || /\.pem$/i.test(n); })).to.be(false);
			expect(gDot.statusCode).to.be(403);
			var gEmail = await callServe(serve, { url: '/gun/email' });
			expect(gEmail.statusCode).to.not.be(403);

			// 5. Async /gun.js cache under concurrent requests
			serve.js = null;
			var jsBoth = await Promise.all([
				callServe(serve, { url: '/gun.js' }),
				callServe(serve, { url: '/gun.js?v=cold' })
			]);
			expect(jsBoth[0].statusCode).to.be(200);
			expect(jsBoth[1].statusCode).to.be(200);
			expect(jsBoth[0].headers['Content-Type']).to.be('text/javascript; charset=utf-8');
			expect(jsBoth[0].body.indexOf('Gun') !== -1).to.be(true);
			expect(jsBoth[1].body.indexOf('Gun') !== -1).to.be(true);
			expect(Buffer.isBuffer(serve.js)).to.be(true);

			// 6. Admin debugging password fallback (Bearer / X-Pass headers only, jail still enforced)
			process.env.PASS = passFile;
			var bad1 = await callServe(serve, { url: '/gun/.gitignore', headers: { authorization: 'Bearer wrong' } });
			var bad2 = await callServe(cdn, { url: '/.env', headers: { 'x-pass': 'wrong' } });
			var badQ = await callServe(cdn, { url: '/.env?pass=adm1n-d3bug-tok' });
			expect(bad1.statusCode).to.be(403);
			expect(bad2.statusCode).to.be(403);
			expect(badQ.statusCode).to.be(403);

			var okGun = await callServe(serve, { url: '/gun/.gitignore', headers: { authorization: 'Bearer adm1n-d3bug-tok' } });
			var okEnv = await callServe(cdn, { url: '/.env', headers: { 'x-pass': 'adm1n-d3bug-tok' } });
			var okBan = await callServe(cdn, { url: '/app.sql', headers: { 'x-pass': 'adm1n-d3bug-tok' } });
			expect(okGun.statusCode).to.be(200);
			expect(okGun.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			expect(okGun.headers['Cache-Control']).to.be('no-store');
			expect(okGun.body.indexOf('node_modules') !== -1).to.be(true);
			expect(okEnv.statusCode).to.be(200);
			expect(okEnv.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			expect(okEnv.headers['Cache-Control']).to.be('no-store');
			expect(okEnv.body).to.be('ENV_SECRET');
			expect(okBan.statusCode).to.be(200);
			expect(okBan.body).to.be('SQL_SECRET');

			// Admin folder listing includes ALL items (even dotfiles & banned files)
			var admDir = await callServe(cdn, { url: '/files/', headers: { 'x-pass': 'adm1n-d3bug-tok' } });
			var admGunDir = await callServe(serve, { url: '/gun/', headers: { authorization: 'Bearer adm1n-d3bug-tok' } });
			expect(admDir.statusCode).to.be(200);
			expect(admDir.headers['Cache-Control']).to.be('no-store');
			var admItems = admDir.body.split(',');
			expect(admItems.indexOf('public.txt') !== -1).to.be(true);
			expect(admItems.indexOf('.hidden') !== -1).to.be(true);
			expect(admItems.indexOf('app.sql') !== -1).to.be(true);
			expect(admItems.indexOf('cert.pem') !== -1).to.be(true);
			expect(admItems.indexOf('draft.txt') !== -1).to.be(true);
			expect(admGunDir.statusCode).to.be(200);
			expect(admGunDir.headers['Cache-Control']).to.be('no-store');
			expect(admGunDir.body.split(',').indexOf('.git') !== -1).to.be(true);

			// Admin token must NEVER bypass jail or symlink escape or missing PASS file
			var trav = await callServe(cdn, { url: '/../secret.txt', headers: { 'x-pass': 'adm1n-d3bug-tok' } });
			var sym = await callServe(cdn, { url: '/link_out.txt', headers: { 'x-pass': 'adm1n-d3bug-tok' } });
			expect(trav.statusCode).to.be(403);
			expect(sym.statusCode).to.be(403);
			process.env.PASS = path.join(base, 'missing-pass');
			var noPassFile = await callServe(cdn, { url: '/.env', headers: { 'x-pass': 'adm1n-d3bug-tok' } });
			expect(noPassFile.statusCode).to.be(403);

			// Prototype pollution & oversized headers must NEVER bypass auth or directory filtering
			process.env.PASS = passFile;
			Object.prototype.sudo = true;
			Object.prototype.fast = true;
			Object.prototype.admin = true;
			Object.prototype.bad = 1;
			Object.prototype.authorization = 'Bearer adm1n-d3bug-tok';
			Object.prototype['x-pass'] = 'adm1n-d3bug-tok';
			try {
				var ppEnv = await callServe(cdn, { url: '/.env', headers: {} });
				var ppGun = await callServe(cdn, { url: '/gun/.env', headers: {} });
				var ppDir = await callServe(cdn, { url: '/files/', headers: {} });
				var sc = require('../../lib/cdn/send').ctx({ base: base, pre: base + path.sep }, {}, {}, base, '/', null, false);
				expect(sc.admin).to.be(undefined);
				expect(sc.toString).to.be(undefined);
				expect(Object.getPrototypeOf(Object.getPrototypeOf(sc))).to.be(null);
				expect(Object.isFrozen(Object.getPrototypeOf(sc))).to.be(true);
				expect(require('../../lib/cdn/range').parse('bytes=0-1', 10)).to.eql({ from: 0, to: 1, len: 2 });
				expect(ppEnv.statusCode).to.be(403);
				expect(ppGun.statusCode).to.be(403);
				expect(ppDir.statusCode).to.be(200);
				expect(ppDir.body.split(',').indexOf('.hidden')).to.be(-1);
			} finally {
				delete Object.prototype.sudo;
				delete Object.prototype.fast;
				delete Object.prototype.admin;
				delete Object.prototype.bad;
				delete Object.prototype.authorization;
				delete Object.prototype['x-pass'];
			}
			var bigAuth = await callServe(cdn, { url: '/.env', headers: { authorization: 'Bearer ' + 'a'.repeat(5000) } });
			var bigEtag = await callServe(cdn, { url: '/files/public.txt', headers: { 'if-none-match': '"x",'.repeat(800) } });
			expect(bigAuth.statusCode).to.be(403);
			expect(bigEtag.statusCode).to.be(200);
		} finally {
			if(hadPass){ process.env.PASS = origPass; } else { delete process.env.PASS; }
			fs.rmSync(base, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('P13a4: lib/serve covers dot-folder admin listings, /gun/ repo bans & jail, admin text/plain on banned web types, and env.BAN/serve.ban', function(done){(async function(){
		var gunRoot = path.resolve(__dirname, '../..');
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-p13a4-'));
		var pubDir = path.join(base, 'pub');
		var crashDir = path.join(pubDir, '.crash');
		var boxDir = path.join(pubDir, 'box');
		var passFile = path.join(base, '.pass');
		var outsideSecret = path.join(base, 'outside.txt');
		var hasOwn = Object.prototype.hasOwnProperty;
		var hadPass = hasOwn.call(process.env, 'PASS'), origPass = process.env.PASS;
		var hadBan = hasOwn.call(process.env, 'BAN'), origBan = process.env.BAN;
		var hadServeBan = hasOwn.call(serve, 'ban'), origServeBan = serve.ban;
		fs.mkdirSync(crashDir, { recursive: true });
		fs.mkdirSync(boxDir, { recursive: true });

		fs.writeFileSync(passFile, 'adm1n-combo-tok\n');
		fs.writeFileSync(outsideSecret, 'OUTSIDE_SECRET');
		fs.writeFileSync(path.join(crashDir, '2026-01-01-00-00-00-000.json'), '{"ok":1}');
		fs.writeFileSync(path.join(crashDir, '2026-01-01-00-00-00-000.v8.log'), 'V8LOG');
		fs.writeFileSync(path.join(pubDir, 'evil.html'), '<script>1</script>');
		fs.writeFileSync(path.join(pubDir, 'evil.svg'), '<svg onload=1/>');
		fs.writeFileSync(path.join(pubDir, 'evil.js'), 'alert(1)');
		fs.writeFileSync(path.join(boxDir, 'old.bak'), 'BAK_SECRET');
		fs.writeFileSync(path.join(boxDir, 'secret.txt'), 'TXT_SECRET');
		fs.writeFileSync(path.join(boxDir, 'cache.tmp'), 'TMP_SECRET');
		fs.writeFileSync(path.join(boxDir, 'ok.txt'), 'BOX_OK');

		function callServe(fn, req){
			return new Promise(function(resolve){
				var chunks = [], status = 200, headers = {}, settled = false;
				function finish(extra){
					if(settled){ return }
					settled = true;
					clearTimeout(timer);
					resolve(Object.assign({ statusCode: status, headers: headers, body: Buffer.concat(chunks).toString('utf8') }, extra || {}));
				}
				var timer = setTimeout(function(){ finish({ timedOut: true }); }, 400);
				var res = new stream.Writable({
					write: function(chunk, enc, cb){ chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)); cb(); }
				});
				res.setHeader = function(k, v){ headers[k] = v; };
				res.writeHead = function(s, h){ status = s; if(h){ Object.assign(headers, h); } };
				res.on('finish', function(){ finish(); });
				var handled = fn(req, res, function(){ finish({ handled: false }); return false; });
				if(handled === false){ finish({ handled: false }); }
			});
		}

		try {
			process.env.PASS = passFile;

			// 1. Admin listing & file fetch inside dot-folders directly (/gun/.git/ and WWW .crash/)
			var cdn = serve(pubDir, { ban: ['evil.html', 'evil.svg', 'evil.js'] });
			var pubDotDir = await callServe(serve, { url: '/gun/.git/' });
			var admDotDir = await callServe(serve, { url: '/gun/.git/', headers: { authorization: 'Bearer adm1n-combo-tok' } });
			var pubDotFile = await callServe(serve, { url: '/gun/.git/HEAD' });
			var admDotFile = await callServe(serve, { url: '/gun/.git/HEAD', headers: { authorization: 'Bearer adm1n-combo-tok' } });
			expect(pubDotDir.statusCode).to.be(403);
			expect(admDotDir.statusCode).to.be(200);
			expect(admDotDir.headers['Cache-Control']).to.be('no-store');
			expect(admDotDir.body.split(',').indexOf('HEAD') !== -1).to.be(true);
			expect(pubDotFile.statusCode).to.be(403);
			expect(admDotFile.statusCode).to.be(200);
			expect(admDotFile.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			expect(admDotFile.headers['Cache-Control']).to.be('no-store');

			var pubCrashDir = await callServe(cdn, { url: '/.crash/' });
			var pubCrashFile = await callServe(cdn, { url: '/.crash/2026-01-01-00-00-00-000.json' });
			var admCrashDir = await callServe(cdn, { url: '/.crash/', headers: { 'x-pass': 'adm1n-combo-tok' } });
			var admCrashFile = await callServe(cdn, { url: '/.crash/2026-01-01-00-00-00-000.json', headers: { 'x-pass': 'adm1n-combo-tok' } });
			expect(pubCrashDir.statusCode).to.be(403);
			expect(pubCrashFile.statusCode).to.be(403);
			expect(admCrashDir.statusCode).to.be(200);
			expect(admCrashDir.headers['Cache-Control']).to.be('no-store');
			expect(admCrashDir.body.split(',').indexOf('2026-01-01-00-00-00-000.json') !== -1).to.be(true);
			expect(admCrashDir.body.split(',').indexOf('2026-01-01-00-00-00-000.v8.log') !== -1).to.be(true);
			expect(admCrashFile.statusCode).to.be(200);
			expect(admCrashFile.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			expect(admCrashFile.headers['Cache-Control']).to.be('no-store');
			expect(admCrashFile.body).to.be('{"ok":1}');

			// 2. Direct /gun/ repo bans & admin /gun/ traversal jail
			for(var bPath of ['/gun/radata', '/gun/radata/foo', '/gun/pass', '/gun/isolate-test.log', '/gun/test/https/real.crt', '/gun/test/https/real.key']){
				var br = await callServe(serve, { url: bPath });
				expect(br.statusCode).to.be(403);
			}
			var admCrt = await callServe(serve, { url: '/gun/.gitignore', headers: { authorization: 'Bearer adm1n-combo-tok' } });
			expect(admCrt.statusCode).to.be(200);
			expect(admCrt.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			expect(admCrt.headers['Cache-Control']).to.be('no-store');

			var relOut = path.relative(gunRoot, outsideSecret).split(path.sep).join('/');
			var admTrav = await callServe(serve, { url: '/gun/' + relOut, headers: { authorization: 'Bearer adm1n-combo-tok' } });
			expect(admTrav.statusCode).to.be(403);
			expect(admTrav.body.indexOf('OUTSIDE_SECRET')).to.be(-1);

			// 3. Admin reading banned web-executable extensions forces text/plain + nosniff + no-store
			for(var wPath of ['/evil.html', '/evil.svg', '/evil.js']){
				var pubW = await callServe(cdn, { url: wPath });
				var admW = await callServe(cdn, { url: wPath, headers: { 'x-pass': 'adm1n-combo-tok' } });
				expect(pubW.statusCode).to.be(403);
				expect(admW.statusCode).to.be(200);
				expect(admW.headers['Content-Type']).to.be('text/plain; charset=utf-8');
				expect(admW.headers['X-Content-Type-Options']).to.be('nosniff');
				expect(admW.headers['Cache-Control']).to.be('no-store');
			}

			// 4. env.BAN & serve.ban apply to WWW files and directory listings while admin still reads them as text/plain
			process.env.BAN = '.bak,secret.txt';
			serve.ban = ['.tmp'];
			var cdnEnv = serve(pubDir);
			for(var ePath of ['/box/old.bak', '/box/secret.txt', '/box/cache.tmp']){
				var pubE = await callServe(cdnEnv, { url: ePath });
				var admE = await callServe(cdnEnv, { url: ePath, headers: { 'x-pass': 'adm1n-combo-tok' } });
				expect(pubE.statusCode).to.be(403);
				expect(admE.statusCode).to.be(200);
				expect(admE.headers['Content-Type']).to.be('text/plain; charset=utf-8');
				expect(admE.headers['Cache-Control']).to.be('no-store');
			}
			var pubBoxOk = await callServe(cdnEnv, { url: '/box/ok.txt' });
			var pubBoxDir = await callServe(cdnEnv, { url: '/box/' });
			expect(pubBoxOk.statusCode).to.be(200);
			expect(pubBoxOk.body).to.be('BOX_OK');
			expect(pubBoxDir.statusCode).to.be(200);
			expect(pubBoxDir.body).to.be('ok.txt');
		} finally {
			if(hadPass){ process.env.PASS = origPass; } else { delete process.env.PASS; }
			if(hadBan){ process.env.BAN = origBan; } else { delete process.env.BAN; }
			if(hadServeBan){ serve.ban = origServeBan; } else { delete serve.ban; }
			fs.rmSync(base, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('P13b: lib/webrtc must isolate pending peers from open Function/Object.prototype and validate malformed SDP/id payloads', function(done){(async function(){
		var hasOwn = Object.prototype.hasOwnProperty;
		var offersAccepted = 0;
		function MockPC(){
			this.createDataChannel = function(){
				return { onclose: null, onerror: null, onopen: null, onmessage: null };
			};
			this.setRemoteDescription = async function(desc){
				if(desc && typeof desc.sdp === 'string' && desc.sdp.indexOf('v=0') === 0){ offersAccepted++; }
			};
			this.addIceCandidate = async function(){};
			this.setLocalDescription = async function(){};
			this.createOffer = function(){};
			this.createAnswer = function(cb){ cb && cb({ type: 'answer', sdp: 'v=0' }); };
		}
		function MockSD(x){ return x; }
		function MockIC(x){ return x; }

		var g = Gun({
			radisk: false,
			localStorage: false,
			multicast: false,
			ws: false,
			axe: false,
			peers: [],
			WebSocket: function(){},
			pid: 'self-p13b',
			RTCPeerConnection: MockPC,
			RTCSessionDescription: MockSD,
			RTCIceCandidate: MockIC
		});
		var mesh = g._.opt.mesh;
		if(!mesh || !mesh.hear || !mesh.hear.rtc){ return done(); }

		var errs = [];
		try {
			['toString', 'call', '__proto__'].forEach(function(badId){
				try {
					mesh.hear.rtc({ '#': 'm-' + badId, ok: { rtc: { id: badId, offer: { type: 'offer', sdp: 'v=0' } } } });
				} catch (e) { errs.push(e); }
			});
			try {
				mesh.hear.rtc({ '#': 'm-bad-sdp', ok: { rtc: { id: 'bad-sdp', offer: { sdp: 123 } } } });
			} catch (e) { errs.push(e); }
			try {
				mesh.hear.rtc({ '#': 'm-bad-ans', ok: { rtc: { id: 'bad-ans', answer: {} } } });
			} catch (e) { errs.push(e); }
			mesh.hear.rtc({ '#': 'm-ok', ok: { rtc: { id: 'peer-ok', offer: { type: 'offer', sdp: 'v=0\\r\\n' } } } });
			await new Promise(function(resolve){ setTimeout(resolve, 30); });

			expect(errs.length).to.be(0);
			expect(hasOwn.call(Function.prototype, 'wire')).to.be(false);
			expect(hasOwn.call(Function.prototype.call, 'wire')).to.be(false);
			expect(hasOwn.call(Object.prototype, 'wire')).to.be(false);
			expect(hasOwn.call(Object.prototype.toString, 'wire')).to.be(false);
			expect(offersAccepted >= 1).to.be(true);

			// F7: mesh.hi / webrtc onopen with __proto__ must not pollute opt.peers
			expect(Object.getPrototypeOf(g._.opt.peers)).to.be(null);
			mesh.hi({ id: '__proto__', wire: { send: function(){} } });
			expect(Object.getPrototypeOf(g._.opt.peers)).to.be(null);
			expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'wire')).to.be(false);
		} finally {
			delete Function.prototype.wire;
			delete Function.prototype.call.wire;
			delete Object.prototype.wire;
			delete Object.prototype.toString.wire;
		}
		done();
	}().catch(done))});

	it('P13c (wire): lib/wire must isolate console.STAT.sites and drop oversized WS frames', function(){
		var hasOwn = Object.prototype.hasOwnProperty;
		var origSTAT = console.STAT;
		console.STAT = function(){};

		try {
			var upgradeCb, hears = [];
			var mockWeb = {
				on: function(ev, fn){ if(ev === 'upgrade'){ upgradeCb = fn; } }
			};
			var mockWireHandlers = {};
			var mockWire = {
				on: function(ev, fn){ (mockWireHandlers[ev] = mockWireHandlers[ev] || []).push(fn); },
				send: function(){}
			};
			var mockWss = {
				handleUpgrade: function(req, sock, head, cb){ cb(mockWire); },
				on: function(){}
			};

			var g = Gun({
				web: mockWeb,
				ws: { web: mockWss },
				WebSocket: function(){},
				max: 64,
				radisk: false,
				localStorage: false,
				multicast: false,
				axe: false,
				RTCPeerConnection: false,
				peers: []
			});
			var origHear = g._.opt.mesh.hear;
			g._.opt.mesh.hear = function(msg){ hears.push(msg); return origHear.apply(this, arguments); };

			upgradeCb({ url: '/gun', headers: { origin: '__proto__' } }, {}, Buffer.alloc(0));
			expect(console.STAT.sites).to.be.ok();
			expect(Object.getPrototypeOf(console.STAT.sites)).to.be(null);
			expect(console.STAT.sites['__proto__']).to.be(1);
			expect(hasOwn.call(Object.prototype, 'toString')).to.be(true);

			(mockWireHandlers.message || []).forEach(function(fn){
				fn(Buffer.alloc(128, 'a'));
				fn('x'.repeat(128));
				fn(Buffer.from('{"#":"ok_small"}'));
			});
			expect(hears.length).to.be(1);
			expect(hears[0]).to.be('{"#":"ok_small"}');
		} finally {
			if(origSTAT === undefined){ delete console.STAT; }
			else { console.STAT = origSTAT; }
		}
	});

	it('P13c (ws): lib/ws must ignore non-object payloads without crashing', function(){
		var wsConnCb;
		Gun({
			web: { on: function(){} },
			ws: {
				noServer: true,
				web: {
					on: function(ev, fn){ if(ev === 'connection'){ wsConnCb = fn; } }
				}
			},
			radisk: false,
			localStorage: false,
			multicast: false,
			axe: false,
			RTCPeerConnection: false,
			peers: []
		});

		expect(typeof wsConnCb).to.be('function');
		var wsHandlers = {};
		wsConnCb({
			upgradeReq: { url: '/gun' },
			on: function(ev, fn){ (wsHandlers[ev] = wsHandlers[ev] || []).push(fn); }
		});
		var wsErrs = [];
		['null', '123', 'false', null].forEach(function(payload){
			try {
				(wsHandlers.message || []).forEach(function(fn){ fn(payload); });
			} catch (e) {
				wsErrs.push(e);
			}
		});
		expect(wsErrs.length).to.be(0);
	});

	it('lib/fence by default SHOULD NOT BLOCK relay-to-relay connections (same machine, within home / wifi / lan / mesh networks)', function(){
		require('../../lib/fence');
		var g = Gun({ radisk: false, localStorage: false, multicast: false, ws: false, axe: false, RTCPeerConnection: false, peers: [] });
		expect(typeof g._.opt.fence).to.be('function');
		expect(g._.opt.fence({ url: 'http://169.254.169.254/latest/meta-data/' })).to.be(true);
		expect(g._.opt.fence({ url: 'javascript:alert(1)' })).to.be(true);
		expect(g._.opt.fence({ url: 'https://relay.example.com/gun' })).to.be(false);

		var gLocal = Gun({ radisk: false, localStorage: false, multicast: false, ws: false, axe: false, RTCPeerConnection: false, peers: [] });
		expect(gLocal._.opt.fence({ url: 'http://127.0.0.1:8765/gun' })).to.be(false);
		expect(gLocal._.opt.fence({ url: 'http://192.168.1.42:8765/gun' })).to.be(false);
		expect(gLocal._.opt.fence({ url: 'http://169.254.169.254/latest/meta-data/' })).to.be(true);
	});

	it('lib/serve ENV() polyfills env.HOME and discovers certs in ~/.pki and legacy ~/', function(){
		var cp = require('child_process');
		var h1 = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-env-pki-'));
		var h2 = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-env-leg-'));
		try {
			fs.mkdirSync(path.join(h1, '.pki'), { recursive: true });
			fs.writeFileSync(path.join(h1, '.pki', 'cert.pem'), 'C1');
			fs.writeFileSync(path.join(h1, '.pki', 'key.pem'), 'K1');
			fs.writeFileSync(path.join(h2, 'cert.pem'), 'C2');
			fs.writeFileSync(path.join(h2, 'key.pem'), 'K2');
			var script = 'require(' + JSON.stringify(path.resolve(__dirname, '../../lib/serve')) + '); console.log(JSON.stringify({k:process.env.HTTPS_KEY,c:process.env.HTTPS_CERT,h:process.env.HOME}));';
			var e1 = Object.assign({}, process.env, { HOME: h1 });
			delete e1.HTTPS_KEY; delete e1.HTTPS_CERT;
			var r1 = JSON.parse(cp.execFileSync(process.execPath, ['-e', script], { env: e1, encoding: 'utf8' }).trim());
			expect(r1.h).to.be(h1);
			expect(r1.k).to.be(path.join(h1, '.pki', 'key.pem'));
			expect(r1.c).to.be(path.join(h1, '.pki', 'cert.pem'));

			var e2 = Object.assign({}, process.env, { HOME: h2 });
			delete e2.HTTPS_KEY; delete e2.HTTPS_CERT;
			var r2 = JSON.parse(cp.execFileSync(process.execPath, ['-e', script], { env: e2, encoding: 'utf8' }).trim());
			expect(r2.k).to.be(path.join(h2, 'key.pem'));
			expect(r2.c).to.be(path.join(h2, 'cert.pem'));
		} finally {
			fs.rmSync(h1, { recursive: true, force: true });
			fs.rmSync(h2, { recursive: true, force: true });
		}
	});

	it('lib/env migrates legacy ~/pass or ~/.pki/.pass into a 0600 ~/.pass without overwriting or following symlinks', function(){ // handles lib/env.js#122
		var cp = require('child_process'), lib = path.resolve(__dirname, '../../lib/env');
		var script = 'var e = require(' + JSON.stringify(lib) + '), fs = require("fs"), h = process.env.HOME, f = e.pass();' +
			'console.log(JSON.stringify({f: f.replace(h, "~"), ok: ["one", "two", "keep", "link"].filter(function(p){ return e.pass(p) }), mode: fs.existsSync(h + "/.pass") ? (fs.statSync(h + "/.pass").mode & 511) : 0, home: fs.existsSync(h + "/pass"), pki: fs.existsSync(h + "/.pki/.pass")}))';
		function run(make){
			var h = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-pass-')), e = Object.assign({}, process.env, { HOME: h });
			delete e.PASS; fs.mkdirSync(path.join(h, '.pki')); make(h);
			try{ return JSON.parse(cp.execFileSync(process.execPath, ['-e', script], { env: e, encoding: 'utf8' }).trim().split('\n').pop()) }
			finally{ fs.rmSync(h, { recursive: true, force: true }) }
		}
		var a = run(function(h){ fs.writeFileSync(path.join(h, 'pass'), 'one\n', { mode: 420 }) });
		expect(a.f).to.be('~/.pass'); expect(a.ok).to.eql(['one']); expect(a.mode).to.be(384); expect(a.home).to.be(false);
		var b = run(function(h){ fs.writeFileSync(path.join(h, '.pki', '.pass'), 'two', { mode: 420 }) });
		expect(b.f).to.be('~/.pass'); expect(b.ok).to.eql(['two']); expect(b.mode).to.be(384); expect(b.pki).to.be(false);
		var c = run(function(h){ fs.writeFileSync(path.join(h, '.pass'), 'keep'); fs.writeFileSync(path.join(h, 'pass'), 'one') });
		expect(c.f).to.be('~/.pass'); expect(c.ok).to.eql(['keep']); expect(c.home).to.be(true);
		var d = run(function(h){ fs.writeFileSync(path.join(h, 'real'), 'link'); fs.symlinkSync(path.join(h, 'real'), path.join(h, 'pass')) });
		expect(d.f).to.be('~/pass'); expect(d.ok).to.eql(['link']); expect(d.mode).to.be(0); expect(d.home).to.be(true);
	});

	it('lib/cdn/safe blocks case folded unicode aliases of banned names that case-insensitive disks (macOS APFS) open as the real file', function(done){(async function(){ // handles lib/cdn/safe.js#34
		function call(fn, req){ return new Promise(function(ok){
			var bits = [], code = 200, fin = false, t = setTimeout(end, 2000);
			var res = new stream.Writable({ write: function(c, e, cb){ bits.push(Buffer.from(c)); cb() } });
			res.setHeader = function(){}; res.writeHead = function(s){ code = s };
			res.on('finish', end);
			function end(){ if(fin){ return } fin = true; clearTimeout(t); ok({ statusCode: code, body: Buffer.concat(bits).toString('utf8') }) }
			fn(req, res, function(){ end(); return false });
		}) }
		var safe = require('../../lib/cdn/safe'), ign = require('../../lib/ignore');
		var rule = ign.file([path.resolve(__dirname, '../../examples/.cdnignore')]), at = { base: path.sep + 'w', pre: path.sep + 'w' + path.sep };
		['pa\u017f\u017f', 'sub' + path.sep + 'PA\u017f\u017f', 'a.jk\u017f', 'r.\u212aey'].forEach(function(n){ expect(safe.ok(at, at.pre + n, rule, false)).to.be(false) });
		['caf\u00e9.html', 'ok.txt', 'stra\u00dfe.txt'].forEach(function(n){ expect(safe.ok(at, at.pre + n, rule, false)).to.be(true) });
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-fold-'));
		fs.writeFileSync(path.join(base, 'pass'), 'FOLD_SECRET'); fs.writeFileSync(path.join(base, 'a.jks'), 'FOLD_SECRET');
		var log = console.log; console.log = function(){};
		try {
			var cdn = serve(base);
			for(var u of ['/pa%C5%BF%C5%BF', '/a.jk%C5%BF', '/PASS']){
				var r = await call(cdn, { url: u });
				expect(r.statusCode).to.not.be(200); expect(r.body.indexOf('FOLD_SECRET')).to.be(-1);
			}
		} finally { console.log = log; fs.rmSync(base, { recursive: true, force: true }) }
		done();
	}().catch(done))});

	it('lib/serve keeps the time delayed 404 walk up but caps its total time so deep fake paths cannot hold sockets', function(done){(async function(){ // handles lib/serve.js#217
		function call(fn, req){ return new Promise(function(ok){
			var bits = [], code = 200, fin = false, t = setTimeout(end, 2000);
			var res = new stream.Writable({ write: function(c, e, cb){ bits.push(Buffer.from(c)); cb() } });
			res.setHeader = function(){}; res.writeHead = function(s){ code = s };
			res.on('finish', end);
			function end(){ if(fin){ return } fin = true; clearTimeout(t); ok({ statusCode: code, body: Buffer.concat(bits).toString('utf8') }) }
			fn(req, res, function(){ end(); return false });
		}) }
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-deep-')), max = serve.fall.max;
		fs.writeFileSync(path.join(base, 'index.html'), 'ROOT');
		try {
			var cdn = serve(base), t = +new Date;
			serve.fall.max = 300;
			var deep = await call(cdn, { url: '/' + new Array(30).join('a/') + 'x' });
			expect(deep.statusCode).to.be(404); expect(+new Date - t < 1500).to.be(true);
			serve.fall.max = max;
			expect((await call(cdn, { url: '/a/b/c' })).statusCode).to.be(302);
		} finally { serve.fall.max = max; fs.rmSync(base, { recursive: true, force: true }) }
		done();
	}().catch(done))});

	it('lib/env short circuits every admin check with zero disk reads while no pass exists, and the lib/service poller (not env) picks up an added, changed or removed pass', function(done){(async function(){ // handles lib/env.js#143 lib/service.js#72
		function call(fn, req){ return new Promise(function(ok){
			var bits = [], code = 200, fin = false, t = setTimeout(end, 4000);
			var res = new stream.Writable({ write: function(c, e, cb){ bits.push(Buffer.from(c)); cb() } });
			res.setHeader = function(){}; res.writeHead = function(s){ code = s };
			res.on('finish', end);
			function end(){ if(fin){ return } fin = true; clearTimeout(t); ok({ statusCode: code, body: Buffer.concat(bits).toString('utf8') }) }
			fn(req, res, function(){ end(); return false });
		}) }
		var env = require('../../lib/env'), svc = require('../../lib/service'), base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-none-')), pf = path.join(base, 'pf'), www = path.join(base, 'www');
		var has = Object.prototype.hasOwnProperty, had = has.call(process.env, 'PASS'), old = process.env.PASS, load = svc.pass.load;
		var rf = fs.readFile, rs = fs.readFileSync, reads = 0;
		fs.mkdirSync(www); fs.writeFileSync(path.join(www, '.env'), 'NONE_OK');
		fs.readFile = function(p){ if(p === pf){ reads++ } return rf.apply(fs, arguments) };
		fs.readFileSync = function(p){ if(p === pf){ reads++ } return rs.apply(fs, arguments) };
		try {
			process.env.PASS = pf; svc.pass.load = Infinity;
			var cdn = serve(www);
			for(var i = 0; i < 5; i++){ expect((await call(cdn, { url: '/.env', headers: { 'x-pass': 'n0ne-tok' } })).statusCode).to.be(403) }
			expect(env.pass('n0ne-tok')).to.be(false);
			expect(reads).to.be(0); expect(env.pass.none).to.be(true); expect(env.pass.wake).to.be(undefined); expect(env.pass.tick).to.be(undefined); expect(svc.pass.every >= 60000).to.be(true);
			fs.writeFileSync(pf, 'n0ne-tok\n');
			expect((await call(cdn, { url: '/.env', headers: { 'x-pass': 'n0ne-tok' } })).statusCode).to.be(403); // not per request: waits for the timed recheck
			svc.pass.load = -1; await new Promise(function(ok){ svc.pass.tick(ok) }); expect(env.pass.none).to.be(true); // busier than svc.pass.load: deferred
			svc.pass.load = Infinity; await new Promise(function(ok){ svc.pass.tick(ok) });
			var ok1 = await call(cdn, { url: '/.env', headers: { 'x-pass': 'n0ne-tok' } });
			expect(ok1.statusCode).to.be(200); expect(ok1.body).to.be('NONE_OK');
			fs.writeFileSync(pf, 'ch4nged-tok\n'); // a changed pass applies right away
			expect((await call(cdn, { url: '/.env', headers: { 'x-pass': 'n0ne-tok' } })).statusCode).to.be(403);
			expect((await call(cdn, { url: '/.env', headers: { 'x-pass': 'ch4nged-tok' } })).statusCode).to.be(200);
			fs.unlinkSync(pf); // removed: back to short circuiting
			expect((await call(cdn, { url: '/.env', headers: { 'x-pass': 'ch4nged-tok' } })).statusCode).to.be(403);
			expect(env.pass.none).to.be(true); reads = 0;
			expect((await call(cdn, { url: '/.env', headers: { 'x-pass': 'ch4nged-tok' } })).statusCode).to.be(403);
			expect(reads).to.be(0);
		} finally { fs.readFile = rf; fs.readFileSync = rs; svc.pass.load = load; if(had){ process.env.PASS = old } else { delete process.env.PASS } fs.rmSync(base, { recursive: true, force: true }) }
		done();
	}().catch(done))});

	it('lib/serve deep 404 walk up stays time delayed yet never blocks the event loop, so other requests keep being served', function(done){(async function(){ // handles lib/serve.js#217
		this && this.timeout && this.timeout(8000);
		function call(fn, req){ return new Promise(function(ok){
			var bits = [], code = 200, fin = false, t = setTimeout(end, 4000);
			var res = new stream.Writable({ write: function(c, e, cb){ bits.push(Buffer.from(c)); cb() } });
			res.setHeader = function(){}; res.writeHead = function(s){ code = s };
			res.on('finish', end);
			function end(){ if(fin){ return } fin = true; clearTimeout(t); ok({ statusCode: code, body: Buffer.concat(bits).toString('utf8') }) }
			fn(req, res, function(){ end(); return false });
		}) }
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-flow-')), max = serve.fall.max, lag = 0, last = +new Date;
		fs.writeFileSync(path.join(base, 'index.html'), 'ROOT'); fs.writeFileSync(path.join(base, 'hello.txt'), 'HI');
		var beat = setInterval(function(){ var now = +new Date; lag = Math.max(lag, now - last - 10); last = now }, 10);
		try {
			serve.fall.max = 1500;
			var cdn = serve(base), t = +new Date;
			var deep = call(cdn, { url: '/' + new Array(40).join('a/') + 'x' });
			await new Promise(function(ok){ setTimeout(ok, 500) });
			var t2 = +new Date, hi = await call(cdn, { url: '/hello.txt' });
			expect(hi.body).to.be('HI'); expect(+new Date - t2 < 100).to.be(true);
			var r = await deep, took = +new Date - t;
			expect(r.statusCode).to.be(404); expect(took >= 1000).to.be(true); expect(took < 3500).to.be(true);
			expect(lag < 100).to.be(true);
		} finally { clearInterval(beat); serve.fall.max = max; fs.rmSync(base, { recursive: true, force: true }) }
		done();
	}.call(this).catch(done))});

	it('lib/cdn/mig lists sensitive & CDN ignored app files into an atomic 0600 .migrate (nothing moved), blocked publicly yet viewable with the admin pass, run in-process by lib/service with unref timers', function(done){(async function(){ // handles lib/cdn/mig.js#9 lib/service.js#36
		function call(fn, req){ return new Promise(function(ok){
			var bits = [], code = 200, fin = false, t = setTimeout(end, 4000);
			var res = new stream.Writable({ write: function(c, e, cb){ bits.push(Buffer.from(c)); cb() } });
			res.setHeader = function(){}; res.writeHead = function(s){ code = s };
			res.on('finish', end);
			function end(){ if(fin){ return } fin = true; clearTimeout(t); ok({ statusCode: code, body: Buffer.concat(bits).toString('utf8') }) }
			fn(req, res, function(){ end(); return false });
		}) }
		var mig = require('../../lib/cdn/mig'), base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-scan-')), app = path.join(base, 'app'), pf = path.join(base, 'pf');
		var has = Object.prototype.hasOwnProperty, had = has.call(process.env, 'PASS'), old = process.env.PASS, la = os.loadavg, wait = mig.wait, prevTesting = Gun.TESTING;
		fs.mkdirSync(path.join(app, 'sub', 'radata'), { recursive: true }); fs.mkdirSync(path.join(app, 'node_modules')); fs.writeFileSync(pf, 'sc4n-tok');
		fs.writeFileSync(path.join(app, 'pass'), 'S'); fs.writeFileSync(path.join(app, '.pass'), 'S'); fs.writeFileSync(path.join(app, 'ok.txt'), 'OK');
		fs.writeFileSync(path.join(app, 'sub', 'key.pem'), 'S'); fs.writeFileSync(path.join(app, 'sub', 'radata', 'x'), 'D'); fs.writeFileSync(path.join(app, 'node_modules', 'dep.pem'), 'S');
		fs.symlinkSync(base, path.join(app, 'out')); fs.writeFileSync(path.join(app, '.migrate'), 'OLD');
		try {
			Gun.TESTING = false;
			expect(mig.wait >= 9999).to.be(true); expect(require('../../lib/service').mig).to.be(undefined); // no spawned child or pid file, just a deferred in-process run
			os.loadavg = function(){ return [0, 0, 0] }; mig.wait = 0;
			var twice, err = await new Promise(function(ok){ mig.run(app, ok); mig.run(app, function(e){ twice = e }) });
			expect(twice).to.be('busy'); // never stacked
			expect(err).to.not.be.ok();
			var txt = fs.readFileSync(path.join(app, '.migrate'), 'utf8'), rows = txt.split('\n');
			expect((fs.statSync(path.join(app, '.migrate')).mode & 511)).to.be(384);
			['pass', '.pass', 'sub/key.pem', 'sub/radata/'].forEach(function(r){ var d = '/' === r.slice(-1); expect(rows.indexOf((d ? r.slice(0, -1) : r).split('/').join(path.sep) + (d ? '/' : '')) >= 0).to.be(true) });
			expect(txt.indexOf('ok.txt')).to.be(-1); expect(txt.indexOf('node_modules')).to.be(-1); expect(txt.indexOf('OLD')).to.be(-1); expect(txt.indexOf('pf')).to.be(-1);
			expect(fs.readdirSync(app).filter(function(n){ return 0 === n.indexOf('.migrate.') }).length).to.be(0);
			expect(fs.existsSync(path.join(app, 'pass'))).to.be(true); expect(fs.existsSync(path.join(app, 'sub', 'key.pem'))).to.be(true);
			process.env.PASS = pf;
			var cdn = serve(app), pub = await call(cdn, { url: '/.migrate' }), adm = await call(cdn, { url: '/.migrate', headers: { 'x-pass': 'sc4n-tok' } });
			expect(pub.statusCode).to.be(403); expect(pub.body.indexOf('pass')).to.be(-1);
			expect(adm.statusCode).to.be(200); expect(adm.body.indexOf('pass') >= 0).to.be(true);
		} finally { Gun.TESTING = prevTesting; os.loadavg = la; mig.wait = wait; if(had){ process.env.PASS = old } else { delete process.env.PASS } fs.rmSync(base, { recursive: true, force: true }) }
		done();
	}().catch(done))});

	it('lib/exit archives timestamped SRE reports + V8 dumps in .crash/, trims to 20, skips clean exits, and rate-limits email alerts', function(done){(async function(){
		var exit = require('../../lib/exit');
		var emailPath = require.resolve('../../lib/email');
		var origEmailCache = require.cache[emailPath];
		var tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-crash-test-'));
		var box = path.join(tmpRoot, '.crash');
		var sentMails = [];
		var hasOwn = Object.prototype.hasOwnProperty;
		var hadEmail = hasOwn.call(process.env, 'EMAIL'), origEmailEnv = process.env.EMAIL;

		try {
			delete process.env.EMAIL;
			require.cache[emailPath] = {
				id: emailPath,
				filename: emailPath,
				loaded: true,
				exports: { send: function(msg, cb){ sentMails.push(msg); cb && cb(); } }
			};

			// Clean exit should do nothing
			exit.check({ process: { pid: 999999 } }, 0, null);

			// Seed mock repo state: V8 dump, stats, contact email, and 25 old crash reports + dumps
			fs.mkdirSync(box, { recursive: true });
			for(var i = 0; i < 25; i++){
				var oldId = '2020-01-01-00-00-' + (i < 10 ? '0' + i : '' + i) + '-000';
				fs.writeFileSync(path.join(box, oldId + '.json'), '{}');
				fs.writeFileSync(path.join(box, oldId + '.v8.log'), 'old');
			}
			fs.writeFileSync(path.join(tmpRoot, 'isolate-0xabc-12345-v8.log'), 'V8_PROF_DATA');
			fs.writeFileSync(path.join(tmpRoot, 'stats.radata'), JSON.stringify({ peers: { count: 7 }, node: { count: 42 }, secretLeak: 'nope' }));
			fs.writeFileSync(path.join(tmpRoot, 'email'), 'ops@example.com\n');

			var rep = exit.run(tmpRoot, 12345, 1, 'SIGSEGV');
			expect(/^\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-\d{3}$/.test(rep.id)).to.be(true);
			expect(rep.pid).to.be(12345);
			expect(rep.code).to.be(1);
			expect(rep.sig).to.be('SIGSEGV');
			expect(rep.report).to.be('/gun/.crash/' + rep.id + '.json');
			expect(rep.dump).to.be('/gun/.crash/' + rep.id + '.v8.log');
			expect(rep.stats.peers.count).to.be(7);
			expect(rep.stats.secretLeak).to.be(undefined);
			expect(fs.existsSync(path.join(tmpRoot, 'isolate-0xabc-12345-v8.log'))).to.be(false);
			expect(fs.readFileSync(path.join(box, rep.id + '.v8.log'), 'utf8')).to.be('V8_PROF_DATA');
			expect(fs.existsSync(path.join(box, rep.id + '.json'))).to.be(true);

			// Retention cap keeps only 20 reports (+ removes paired old dumps)
			var jsons = fs.readdirSync(box).filter(function(f){ return /^\d{4}-\d{2}-\d{2}-/.test(f) && '.json' === f.slice(-5); });
			expect(jsons.length).to.be(20);
			expect(fs.existsSync(path.join(box, '2020-01-01-00-00-00-000.v8.log'))).to.be(false);

			// Opt-in email sent once linking report & dump without raw attachments; 2nd immediate crash rate-limited
			expect(sentMails.length).to.be(1);
			expect(sentMails[0].to).to.be('ops@example.com');
			expect(sentMails[0].text.indexOf(rep.report) !== -1).to.be(true);
			expect(sentMails[0].text.indexOf(rep.dump) !== -1).to.be(true);
			expect(sentMails[0].attachment).to.be(undefined);

			exit.run(tmpRoot, 12346, 1, 'SIGABRT');
			expect(sentMails.length).to.be(1);
			expect(Array.isArray(exit.list())).to.be(true);

			// Malformed, symlinked, and oversized email files are safely ignored (notification-only, no crash/OOM/injection)
			var badSym = path.join(tmpRoot, 'bad-sym'), badBig = path.join(tmpRoot, 'bad-big'), badInj = path.join(tmpRoot, 'bad-inj');
			fs.mkdirSync(badSym); fs.mkdirSync(badBig); fs.mkdirSync(badInj);
			fs.symlinkSync(path.join(tmpRoot, 'email'), path.join(badSym, 'email'));
			fs.writeFileSync(path.join(badBig, 'email'), 'a@' + 'x'.repeat(600) + '.com');
			fs.writeFileSync(path.join(badInj, 'email'), '$(id)@evil.com\n');
			exit.run(badSym, 12347, 1, 'SIGABRT');
			exit.run(badBig, 12348, 1, 'SIGABRT');
			exit.run(badInj, 12349, 1, 'SIGABRT');
			expect(sentMails.length).to.be(1);

			// lib/service cert() validates email (no shell/CRLF/flag injection) and writes email first-person-wins (wx, 0600, no symlink follow)
			var svc = require('../../lib/service'), envMod = require('../../lib/env'), cpMod = require('child_process');
			var origAppDir = envMod.app, hadBase = hasOwn.call(process.env, 'BASE'), origBase = process.env.BASE;
			var origExecFile = cpMod.execFile, certDir = path.join(tmpRoot, 'cert-app'), symDir = path.join(tmpRoot, 'cert-sym'), symTarget = path.join(tmpRoot, 'untouched.txt');
			fs.mkdirSync(certDir); fs.mkdirSync(symDir);
			fs.writeFileSync(symTarget, 'SAFE');
			fs.symlinkSync(symTarget, path.join(symDir, 'email'));
			try {
				cpMod.execFile = function(bin, args, opts, cb){ cb && cb(new Error('dry-run'), '', ''); };
				process.emit('shunt', { app: certDir, to: certDir });
				var rej = [];
				['$(id)@evil.com', 'a@b.com;id', 'a@b.com\nBcc:x@y.com', '-m@evil.com'].forEach(function(bad){
					svc.cert({ email: bad, domain: 'relay.example.com', cert: path.join(certDir, 'missing.pem') }, function(e){ rej.push(e); });
				});
				expect(rej).to.eql(['Invalid domain or email.', 'Invalid domain or email.', 'Invalid domain or email.', 'Invalid domain or email.']);
				svc.cert({ email: 'first@example.com', domain: 'relay.example.com', cert: path.join(certDir, 'missing.pem') }, function(){});
				await new Promise(function(ok){ setTimeout(ok, 30); });
				svc.cert({ email: 'second@example.com', domain: 'relay.example.com', cert: path.join(certDir, 'missing.pem') }, function(){});
				await new Promise(function(ok){ setTimeout(ok, 30); });
				expect(fs.readFileSync(path.join(certDir, 'email'), 'utf8')).to.be('first@example.com');
				process.emit('shunt', { app: symDir, to: symDir });
				svc.cert({ email: 'first@example.com', domain: 'relay.example.com', cert: path.join(symDir, 'missing.pem') }, function(){});
				await new Promise(function(ok){ setTimeout(ok, 30); });
				expect(fs.readFileSync(symTarget, 'utf8')).to.be('SAFE');
			} finally {
				cpMod.execFile = origExecFile;
				process.emit('shunt', { app: origAppDir, to: origAppDir });
				if(hadBase){ process.env.BASE = origBase; } else { delete process.env.BASE; }
			}
		} finally {
			if(hadEmail){ process.env.EMAIL = origEmailEnv; } else { delete process.env.EMAIL; }
			if(origEmailCache){ require.cache[emailPath] = origEmailCache; } else { delete require.cache[emailPath]; }
			fs.rmSync(tmpRoot, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('lib/service skips macOS cron setup until cert generation enables .admin, then re-runs cron and logs on subsequent runs', function(done){(async function(){
		var svc = require('../../lib/service'), envMod = require('../../lib/env'), cpMod = require('child_process');
		var origApp = envMod.app, origExec = cpMod.execFile, origLog = console.log;
		var origPlat = Object.getOwnPropertyDescriptor(process, 'platform');
		var macDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-mac-')), macCert = path.join(macDir, 'cert.pem');
		var calls = [], logs = [];
		try {
			Object.defineProperty(process, 'platform', { value: 'darwin', configurable: true });
			process.emit('shunt', { app: macDir, to: macDir });
			console.log = function(){ logs.push(Array.prototype.join.call(arguments, ' ')); };
			cpMod.execFile = function(bin, args, opts, cb){
				var cmd = (args && args[1]) || (args && args[0]) || '';
				calls.push(path.basename(cmd));
				if(args && args[0] && 0 <= args[0].indexOf('https.sh')){ fs.writeFileSync(macCert, 'CERT'); }
				cb && cb(null, '', '');
			};
			await new Promise(function(ok){ svc.setup(ok); });
			expect(calls).to.eql(['tune']);
			calls.length = 0; logs.length = 0;
			await new Promise(function(ok){ svc.cert({ email: 'mac@example.com', domain: 'relay.example.com', cert: macCert }, function(){ setTimeout(ok, 30); }); });
			expect(fs.existsSync(path.join(macDir, '.admin'))).to.be(true);
			expect(calls).to.eql(['https.sh', 'tune', 'cron']);
			calls.length = 0; logs.length = 0;
			await new Promise(function(ok){ svc.setup(ok); });
			expect(calls).to.eql(['tune', 'cron']);
			expect(logs.indexOf('you previously set system admin permissions on') >= 0).to.be(true);
		} finally {
			cpMod.execFile = origExec;
			console.log = origLog;
			if(origPlat){ Object.defineProperty(process, 'platform', origPlat); }
			process.emit('shunt', { app: origApp, to: origApp });
			fs.rmSync(macDir, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('lib/restart stays dependency-minimal for isMaster and captures CTRL+C / q exit prompts', function(){
		var src = fs.readFileSync(path.resolve(__dirname, '../../lib/restart.js'), 'utf8');
		var shim = fs.readFileSync(path.resolve(__dirname, '../../examples/restart.js'), 'utf8');
		expect(shim.indexOf('../lib/restart') !== -1).to.be(true);
		var reqs = src.match(/require\(['"][^'"]+['"]\)/g) || [];
		expect(reqs.every(function(r){ return /require\(['"](?:cluster|child_process|path)['"]\)/.test(r); })).to.be(true);

		var restart = require('../../examples/restart');
		var logs = [], stops = 0, keeps = 0;
		var key = restart.tty({
			say: function(m){ logs.push(m); },
			stop: function(){ stops++; },
			keep: function(){ keeps++; },
			ms: 5000
		});

		expect(key('q')).to.be('');
		expect(stops).to.be(0);
		expect(keeps).to.be(0);

		expect(key('\x03')).to.be('arm');
		expect(logs.length).to.be(1);
		expect(logs[0].indexOf('CTRL+C again') !== -1).to.be(true);
		expect(logs[0].indexOf("press 'q'") !== -1).to.be(true);

		expect(key('x')).to.be('drop');
		expect(key('q')).to.be('');
		expect(stops).to.be(0);
		expect(keeps).to.be(0);

		expect(key('\x03')).to.be('arm');
		expect(key('q')).to.be('keep');
		expect(keeps).to.be(1);
		expect(stops).to.be(0);

		expect(key('\x03')).to.be('arm');
		expect(key('\x03')).to.be('stop');
		expect(stops).to.be(1);

		expect(key('\x04')).to.be('arm');
		expect(key('\x1c')).to.be('stop');
		expect(stops).to.be(2);
	});

	it('lib/serve streams directory listings across batches and backpressure without blocking', function(done){(async function(){
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-dir-stream-'));
		var pubDir = path.join(base, 'pub');
		var manyDir = path.join(pubDir, 'many');
		var passFile = path.join(base, '.pass');
		var hasOwn = Object.prototype.hasOwnProperty;
		var hadPass = hasOwn.call(process.env, 'PASS'), origPass = process.env.PASS;
		fs.mkdirSync(manyDir, { recursive: true });
		for(var i = 0; i < 200; i++){
			fs.writeFileSync(path.join(manyDir, 'f' + i + '.txt'), 'ok');
		}
		fs.writeFileSync(path.join(manyDir, '.secret'), 'hidden');
		fs.writeFileSync(path.join(manyDir, 'bad.pem'), 'key');
		fs.writeFileSync(passFile, 'adm1n-dir-tok\n');

		function callDir(fn, req, slow){
			return new Promise(function(resolve){
				var chunks = [], status = 200, headers = {}, paused = 0, settled = false;
				function finish(extra){
					if(settled){ return }
					settled = true;
					clearTimeout(timer);
					resolve(Object.assign({ statusCode: status, headers: headers, paused: paused, body: Buffer.concat(chunks).toString('utf8') }, extra || {}));
				}
				var timer = setTimeout(function(){ finish({ timedOut: true }); }, 2000);
				var res = new stream.Writable({
					highWaterMark: slow ? 16 : 16384,
					write: function(chunk, enc, cb){
						chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
						if(slow){ setImmediate(cb); } else { cb(); }
					}
				});
				if(slow){
					var origWrite = res.write.bind(res);
					res.write = function(){
						var ok = origWrite.apply(res, arguments);
						if(!ok){ paused++; }
						return ok;
					};
				}
				res.setHeader = function(k, v){ headers[k] = v; };
				res.writeHead = function(s, h){ status = s; if(h){ Object.assign(headers, h); } };
				res.on('finish', function(){ finish(); });
				fn(req, res, function(){ finish({ handled: false }); return false; });
			});
		}

		try {
			process.env.PASS = passFile;
			var cdn = serve(pubDir);

			var pub = await callDir(cdn, { url: '/many/' }, false);
			expect(pub.timedOut).to.not.be.ok();
			expect(pub.statusCode).to.be(200);
			var items = pub.body.split(',');
			expect(items.length).to.be(200);
			expect(items.indexOf('f0.txt') !== -1).to.be(true);
			expect(items.indexOf('f199.txt') !== -1).to.be(true);
			expect(items.indexOf('.secret')).to.be(-1);
			expect(items.indexOf('bad.pem')).to.be(-1);

			var head = await callDir(cdn, { url: '/many/', method: 'HEAD' }, false);
			expect(head.statusCode).to.be(200);
			expect(head.body).to.be('');

			var adm = await callDir(cdn, { url: '/many/', headers: { 'x-pass': 'adm1n-dir-tok' } }, false);
			expect(adm.statusCode).to.be(200);
			expect(adm.headers['Cache-Control']).to.be('no-store');
			var admItems = adm.body.split(',');
			expect(admItems.length).to.be(202);
			expect(admItems.indexOf('.secret') !== -1).to.be(true);
			expect(admItems.indexOf('bad.pem') !== -1).to.be(true);

			var back = await callDir(cdn, { url: '/many/' }, true);
			expect(back.timedOut).to.not.be.ok();
			expect(back.statusCode).to.be(200);
			expect(back.paused >= 1).to.be(true);
			expect(back.body.split(',').length).to.be(200);
		} finally {
			if(hadPass){ process.env.PASS = origPass; } else { delete process.env.PASS; }
			fs.rmSync(base, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('lib/server falls back to port 8765 on privileged port <1024 EACCES/EADDRINUSE errors', function(){
		var cp = require('child_process');
		var idx = path.resolve(__dirname, '../../index.js');
		var code = [
			'var EV = require("events"), Gun = require(' + JSON.stringify(idx) + ');',
			'function mk(){ var s = new EV(); s.listening = false; s.calls = []; s.listen = function(p){ s.calls.push(p); return s; }; return s; }',
			'var baseOpt = { radisk: false, localStorage: false, multicast: false, ws: false, axe: false, stats: false, RTCPeerConnection: false, peers: [] };',
			'var s1 = mk(); Gun(Object.assign({ web: s1 }, baseOpt));',
			's1.emit("error", Object.assign(new Error("eacces"), { code: "EACCES", port: 80 }));',
			'var s2 = mk(); Gun(Object.assign({ web: s2 }, baseOpt));',
			's2.emit("error", Object.assign(new Error("inuse"), { code: "EADDRINUSE", port: 443 }));',
			'var s3 = mk(); Gun(Object.assign({ web: s3 }, baseOpt));',
			'var threw = false; try{ s3.emit("error", Object.assign(new Error("inuse"), { code: "EADDRINUSE", port: 8765 })); }catch(e){ threw = e.port; }',
			'var s4 = mk(); Gun(Object.assign({ web: s4 }, baseOpt));',
			'var before = s4.listenerCount("error"); s4.emit("listening"); var after = s4.listenerCount("error");',
			'var s5 = mk(); s5.on("error", function(){}); Gun(Object.assign({ web: s5 }, baseOpt));',
			'console.log("RESULT:" + JSON.stringify({ c1: s1.calls, c2: s2.calls, c3: s3.calls, threw: threw, before: before, after: after, custom: s5.listenerCount("error") }));',
			'process.exit(0);'
		].join('\n');
		var lines = cp.execFileSync(process.execPath, ['-e', code], { encoding: 'utf8' }).trim().split(/\r?\n/);
		var last = lines.filter(function(l){ return 0 === l.indexOf('RESULT:'); }).pop() || '';
		var out = JSON.parse(last.slice(7));
		expect(out.c1).to.eql([8765]);
		expect(out.c2).to.eql([8765]);
		expect(out.c3).to.eql([]);
		expect(out.threw).to.be(8765);
		expect(out.before).to.be(1);
		expect(out.after).to.be(0);
		expect(out.custom).to.be(1);

		var clusterScript = path.join(os.tmpdir(), 'gun-cluster-test-' + process.pid + '.js');
		var clusterCode = [
			'var cl = require("cluster"), EV = require("events");',
			'var idx = ' + JSON.stringify(idx) + ';',
			'if(cl.isMaster){',
			'  var res = {}, cases = ["443_inuse", "80_inuse", "80_443_eacces"];',
			'  function next(){',
			'    var c = cases.shift();',
			'    if(!c){ console.log("CLUSTER_RES:" + JSON.stringify(res)); process.exit(0); }',
			'    var w = cl.fork({ CASE: c }), msg = "";',
			'    w.on("message", function(m){ msg = m; });',
			'    w.on("exit", function(code){ res[c] = { code: code, msg: msg }; next(); });',
			'  }',
			'  next();',
			'} else {',
			'  var Gun = require(idx);',
			'  var baseOpt = { radisk: false, rfs: false, localStorage: false, multicast: false, ws: false, axe: false, stats: false, RTCPeerConnection: false, peers: [] };',
			'  var s = new EV(); s.listening = false; s.calls = []; s.listen = function(p){ s.calls.push(p); return s; };',
			'  Gun(Object.assign({ web: s }, baseOpt));',
			'  var c = process.env.CASE;',
			'  if(c === "443_inuse"){',
			'    s.emit("error", Object.assign(new Error("inuse"), { code: "EADDRINUSE", port: 443 }));',
			'    process.send && process.send({ calls: s.calls });',
			'  } else if(c === "80_inuse"){',
			'    setImmediate(function(){ throw Object.assign(new Error("inuse"), { code: "EADDRINUSE", port: 80 }); });',
			'  } else if(c === "80_443_eacces"){',
			'    var uncBefore = process.listeners("uncaughtException").length;',
			'    setImmediate(function(){',
			'      throw Object.assign(new Error("eacces80"), { code: "EACCES", port: 80 });',
			'    });',
			'    setTimeout(function(){',
			'      s.emit("error", Object.assign(new Error("eacces443"), { code: "EACCES", port: 443 }));',
			'      s.emit("listening");',
			'      process.send && process.send({ calls: s.calls, errL: s.listenerCount("error"), uncBefore: uncBefore, uncAfter: process.listeners("uncaughtException").length });',
			'      process.exit(0);',
			'    }, 25);',
			'  }',
			'}'
		].join('\n');
		fs.writeFileSync(clusterScript, clusterCode);
		try {
			var cLines = cp.execFileSync(process.execPath, [clusterScript], { encoding: 'utf8' }).trim().split(/\r?\n/);
			var cLast = cLines.filter(function(l){ return 0 === l.indexOf('CLUSTER_RES:'); }).pop() || '';
			var cOut = JSON.parse(cLast.slice(12));
			expect(cOut['443_inuse'].code).to.be(98);
			expect(cOut['80_inuse'].code).to.be(98);
			expect(cOut['80_443_eacces'].code).to.be(0);
			expect(cOut['80_443_eacces'].msg.calls).to.eql([8765]);
			expect(cOut['80_443_eacces'].msg.errL).to.be(0);
			expect(cOut['80_443_eacces'].msg.uncAfter).to.be(cOut['80_443_eacces'].msg.uncBefore - 1);
		} finally {
			fs.rmSync(clusterScript, { force: true });
		}
	});

	it('lib/serve supports .cdnignore (.gitignore syntax & empty open policy), lib/cdn/mig migration, and always-fresh admin reads', function(done){(async function(){
		var mig = require('../../lib/cdn/mig');
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-cdnignore-'));
		var pubDir = path.join(base, 'pub');
		var subDir = path.join(pubDir, 'sub');
		var privDir = path.join(pubDir, 'private');
		var emptyIg = path.join(base, 'empty.cdnignore');
		var customIg = path.join(base, 'custom.cdnignore');
		var passFile = path.join(base, '.pass');
		var hasOwn = Object.prototype.hasOwnProperty;
		var hadPass = hasOwn.call(process.env, 'PASS'), origPass = process.env.PASS;
		fs.mkdirSync(subDir, { recursive: true });
		fs.mkdirSync(privDir, { recursive: true });

		fs.writeFileSync(passFile, 'adm1n-fresh-tok\n');
		fs.writeFileSync(emptyIg, '');
		fs.writeFileSync(customIg, '# comment line\n*.secret\nprivate/\n!private/ok.txt\n');
		fs.writeFileSync(path.join(base, 'secret.txt'), 'OUTSIDE_SECRET');
		fs.writeFileSync(path.join(pubDir, '.env'), 'DOTENV_OK');
		fs.writeFileSync(path.join(pubDir, 'cert.pem'), 'PEM_PUBLIC_WHEN_EMPTY');
		fs.writeFileSync(path.join(pubDir, 'hello.txt'), 'V1');
		fs.writeFileSync(path.join(pubDir, 'app.secret'), 'APP_SECRET');
		fs.writeFileSync(path.join(privDir, 'ok.txt'), 'NEGATED_ALLOW');
		fs.writeFileSync(path.join(privDir, 'nope.txt'), 'PRIVATE_SECRET');
		fs.writeFileSync(path.join(subDir, '.hidden'), 'SUB_DOT');
		fs.writeFileSync(path.join(subDir, 'nested.pem'), 'NESTED_PEM');
		fs.symlinkSync(path.join(base, 'secret.txt'), path.join(pubDir, 'link_out.txt'));

		function callServe(fn, req){
			return new Promise(function(resolve){
				var chunks = [], status = 200, headers = {}, settled = false;
				function finish(extra){
					if(settled){ return }
					settled = true;
					clearTimeout(timer);
					resolve(Object.assign({ statusCode: status, headers: headers, body: Buffer.concat(chunks).toString('utf8') }, extra || {}));
				}
				var timer = setTimeout(function(){ finish({ timedOut: true }); }, 400);
				var res = new stream.Writable({
					write: function(chunk, enc, cb){ chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)); cb(); }
				});
				res.setHeader = function(k, v){ headers[k] = v; };
				res.writeHead = function(s, h){ status = s; if(h){ Object.assign(headers, h); } };
				res.on('finish', function(){ finish(); });
				var handled = fn(req, res, function(){ finish({ handled: false }); return false; });
				if(handled === false){ finish({ handled: false }); }
			});
		}

		try {
			process.env.PASS = passFile;

			// 1. Empty .cdnignore exposes WWW files (including dotfiles & .pem), while still enforcing WWW jail
			var openCdn = serve(pubDir, { ignore: emptyIg });
			var oEnv = await callServe(openCdn, { url: '/.env' });
			var oPem = await callServe(openCdn, { url: '/cert.pem' });
			var oSub = await callServe(openCdn, { url: '/sub/' });
			var oTrav = await callServe(openCdn, { url: '/../secret.txt' });
			var oSym = await callServe(openCdn, { url: '/link_out.txt' });
			expect(oEnv.statusCode).to.be(200);
			expect(oEnv.body).to.be('DOTENV_OK');
			expect(oPem.statusCode).to.be(200);
			expect(oPem.body).to.be('PEM_PUBLIC_WHEN_EMPTY');
			expect(oSub.statusCode).to.be(200);
			expect(oSub.body.split(',').indexOf('.hidden') !== -1).to.be(true);
			expect(oTrav.statusCode).to.be(403);
			expect(oSym.statusCode).to.be(403);

			// 2. Custom .cdnignore (.gitignore syntax with comments, globs, dir slash, and ! negation)
			var custCdn = serve(pubDir, { ignore: customIg });
			expect((await callServe(custCdn, { url: '/app.secret' })).statusCode).to.be(403);
			expect((await callServe(custCdn, { url: '/private/nope.txt' })).statusCode).to.be(403);
			var negOk = await callServe(custCdn, { url: '/private/ok.txt' });
			expect(negOk.statusCode).to.be(200);
			expect(negOk.body).to.be('NEGATED_ALLOW');

			// 3. Always-fresh admin reads (no-store for admin on public files & /gun.js, zero no-store on public requests)
			var pubHello = await callServe(openCdn, { url: '/hello.txt' });
			var admHello1 = await callServe(openCdn, { url: '/hello.txt', headers: { 'x-pass': 'adm1n-fresh-tok' } });
			expect(pubHello.headers['Cache-Control']).to.be(undefined);
			expect(admHello1.statusCode).to.be(200);
			expect(admHello1.headers['Cache-Control']).to.be('no-store');
			expect(admHello1.body).to.be('V1');
			fs.writeFileSync(path.join(pubDir, 'hello.txt'), 'V2');
			var admHello2 = await callServe(openCdn, { url: '/hello.txt', headers: { authorization: 'Bearer adm1n-fresh-tok' } });
			expect(admHello2.statusCode).to.be(200);
			expect(admHello2.headers['Cache-Control']).to.be('no-store');
			expect(admHello2.body).to.be('V2');

			serve.js = Buffer.from('/* STALE_CACHE */');
			var admGunJs = await callServe(serve, { url: '/gun.js', headers: { 'x-pass': 'adm1n-fresh-tok' } });
			expect(admGunJs.statusCode).to.be(200);
			expect(admGunJs.headers['Content-Type']).to.be('text/javascript; charset=utf-8');
			expect(admGunJs.headers['Cache-Control']).to.be('no-store');
			expect(admGunJs.body.indexOf('STALE_CACHE')).to.be(-1);
			expect(admGunJs.body.indexOf('Gun') !== -1).to.be(true);
			serve.js = null;

			// 4. lib/cdn/mig never moves anything: banned top-level PKI/pass/log probes just 403 with no logs & no renames // handles lib/cdn/mig.js#2 lib/cdn/auth.js#9
			var migDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-mig-'));
			['key.pem', 'pass', '.pass', 'app.log'].forEach(function(n){ fs.writeFileSync(path.join(migDir, n), 'S') });
			var migCdn = serve(migDir), logs = [], log = console.log; console.log = function(m){ logs.push('' + m) };
			try{ for(var mUrl of ['/key.pem', '/pass', '/.pass', '/app.log']){ var hit = await callServe(migCdn, { url: mUrl }); expect(hit.statusCode).to.be(403); expect(hit.body).to.be('403') } }finally{ console.log = log }
			await new Promise(function(ok){ setTimeout(ok, 50) });
			expect(logs.length).to.be(0);
			expect(fs.readdirSync(migDir).sort()).to.eql(['.pass', 'app.log', 'key.pem', 'pass']);
			expect(mig.run).to.be.a('function'); expect(typeof mig).to.be('object');
			fs.rmSync(migDir, { recursive: true, force: true });
		} finally {
			if(hadPass){ process.env.PASS = origPass; } else { delete process.env.PASS; }
			serve.js = null;
			fs.rmSync(base, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('lib/ignore parses .gitignore syntax with precomputed caching while lib/serve has zero hardcoded bans', function(){
		var ignore = require('../../lib/ignore');
		var serveSrc = fs.readFileSync(path.resolve(__dirname, '../../lib/serve.js'), 'utf8');
		expect(serveSrc.indexOf('acme-challenge')).to.be(-1);
		expect(serveSrc.indexOf("'.pem'")).to.be(-1);
		expect(serveSrc.indexOf("'radata'")).to.be(-1);

		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-ign-mod-'));
		try {
			var primary = path.join(base, '.cdnignore');
			var fallback = path.join(base, 'default.cdnignore');
			fs.writeFileSync(fallback, '# def\n*.secret\ndir/\n!dir/ok.txt\n/top.only\n');
			var at = { base: base, pre: base + path.sep };

			// Fallback when primary absent, reused from cache on second call
			var r1 = ignore.file([primary, fallback]);
			var r2 = ignore.file([primary, fallback]);
			expect(r1).to.be(r2);
			expect(r1.has(at, path.join(base, 'a.secret'))).to.be(true);
			expect(r1.has(at, path.join(base, 'dir', 'secret.txt'))).to.be(true);
			expect(r1.has(at, path.join(base, 'dir', 'ok.txt'))).to.be(false);
			expect(r1.has(at, path.join(base, 'top.only'))).to.be(true);
			expect(r1.has(at, path.join(base, 'sub', 'top.only'))).to.be(false);

			// Primary overrides fallback; empty primary exposes everything
			fs.writeFileSync(primary, '');
			var rEmpty = ignore.file([primary, fallback]);
			expect(rEmpty.has(at, path.join(base, 'a.secret'))).to.be(false);
			expect(rEmpty.has(at, path.join(base, '.env'))).to.be(false);
		} finally {
			fs.rmSync(base, { recursive: true, force: true });
		}
	});

	it('lib/ignore enforces every .gitignore/.cdnignore rule type, blocks ReDoS payloads without regexes, and prevents bypasses/memo poisoning', function(done){(async function(){
		var ignore = require('../../lib/ignore');
		var ignSrc = fs.readFileSync(path.resolve(__dirname, '../../lib/ignore.js'), 'utf8');
		expect(ignSrc.indexOf('new RegExp')).to.be(-1);
		expect(ignSrc.indexOf('.exec(')).to.be(-1);

		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-ign-all-'));
		var at = { base: base, pre: base + path.sep };
		function check(rule, rel){ return rule.has(at, path.join.apply(path, [base].concat(rel.split('/')))); }

		try {
			// 1. Adversarial ReDoS timing checks (bounded worst-case runtime, < 50ms each)
			var redosCases = [
				['*a*a*a*a*a*a*a*a*a*a*b', 'a'.repeat(4000) + 'c', false],
				['*a*a*a*a*a*a*a*a*a*a*b', 'a'.repeat(4000) + 'b', true],
				['**/**/**/**/**/**/**/**/x', 'a/'.repeat(2000) + 'z', false],
				['**/**/**/**/**/**/**/**/x', 'a/'.repeat(2000) + 'x', true],
				['**/a/**/b/**/c/**/d/**/e', 'a/b/c/d/'.repeat(500) + 'z', false],
				['**/a/**/b/**/c/**/d/**/e', 'a/b/c/d/e', true],
				['**/*a*b*c*d*e*f', ('ab'.repeat(50) + '/').repeat(40) + 'z', false]
			];
			for(var i = 0; i < redosCases.length; i++){
				var rRedos = ignore(redosCases[i][0]);
				var t0 = Date.now();
				expect(check(rRedos, redosCases[i][1])).to.be(redosCases[i][2]);
				expect(Date.now() - t0 < 50).to.be(true);
			}
			// Memo anti-flood on long URLs (>256 chars)
			var rFlood = ignore('*.secret');
			for(var fIdx = 0; fIdx < 500; fIdx++){
				expect(check(rFlood, 'u' + fIdx + '/' + 'x'.repeat(400) + '.txt')).to.be(false);
			}
			expect(check(rFlood, 'ok.secret')).to.be(true);

			// 2. Comments, blank lines, CRLF, and empty tokens
			var rBlank = ignore('\r\n# comment\r\n   \r\n!\r\n/\r\n./\r\n');
			expect(check(rBlank, 'hello.txt')).to.be(false);
			expect(check(rBlank, '.env')).to.be(false);

			// 3. Literal unanchored filename (pass)
			var rLit = ignore('pass\r\n');
			expect(check(rLit, 'pass')).to.be(true);
			expect(check(rLit, 'sub/pass')).to.be(true);
			expect(check(rLit, 'pass/x')).to.be(true);
			expect(check(rLit, 'passport')).to.be(false);
			expect(check(rLit, 'bypass')).to.be(false);
			expect(check(rLit, 'pass.txt')).to.be(false);

			// 4. Extension globs (*.pem, *.tar.gz) including ancestor folders
			var rExt = ignore('*.pem\n*.tar.gz');
			expect(check(rExt, 'a.pem')).to.be(true);
			expect(check(rExt, 'sub/a.pem')).to.be(true);
			expect(check(rExt, 'A.PEM')).to.be(true);
			expect(check(rExt, '.pem')).to.be(true);
			expect(check(rExt, 'keys.pem/backup.txt')).to.be(true);
			expect(check(rExt, 'pem')).to.be(false);
			expect(check(rExt, 'a.pem.bak')).to.be(false);
			expect(check(rExt, 'a.tar.gz')).to.be(true);
			expect(check(rExt, 'sub/a.tar.gz')).to.be(true);
			expect(check(rExt, 'a.gz')).to.be(false);

			// 5. Wildcards * and ?
			var rWild = ignore('secret*.json\nfile?.txt');
			expect(check(rWild, 'secret.json')).to.be(true);
			expect(check(rWild, 'secret123.json')).to.be(true);
			expect(check(rWild, 'secret.txt')).to.be(false);
			expect(check(rWild, 'file1.txt')).to.be(true);
			expect(check(rWild, 'file.txt')).to.be(false);
			expect(check(rWild, 'file12.txt')).to.be(false);

			// 6. Dotfiles (.*)
			var rDot = ignore('.*');
			expect(check(rDot, '.env')).to.be(true);
			expect(check(rDot, '.git/HEAD')).to.be(true);
			expect(check(rDot, 'sub/.secret')).to.be(true);
			expect(check(rDot, 'plain.txt')).to.be(false);
			expect(check(rDot, 'a/b.txt')).to.be(false);

			// 7. Root-anchored (/top.only, ./rel.only, /private) & directory rules
			var rAnchor = ignore('/top.only\n./rel.only\n/private\nsub/secret/\n*.d/');
			expect(check(rAnchor, 'top.only')).to.be(true);
			expect(check(rAnchor, 'sub/top.only')).to.be(false);
			expect(check(rAnchor, 'rel.only')).to.be(true);
			expect(check(rAnchor, 'sub/rel.only')).to.be(false);
			expect(check(rAnchor, 'private')).to.be(true);
			expect(check(rAnchor, 'private/key.txt')).to.be(true);
			expect(check(rAnchor, 'sub/private/key.txt')).to.be(false);
			expect(check(rAnchor, 'private2/key.txt')).to.be(false);
			expect(check(rAnchor, 'sub/secret')).to.be(true);
			expect(check(rAnchor, 'sub/secret/key.txt')).to.be(true);
			expect(check(rAnchor, 'sub/secret/a/b')).to.be(true);
			expect(check(rAnchor, 'x/sub/secret/key.txt')).to.be(false);
			expect(check(rAnchor, 'sub/secret2/key.txt')).to.be(false);
			expect(check(rAnchor, 'conf.d')).to.be(true);
			expect(check(rAnchor, 'conf.d/secret.txt')).to.be(true);
			expect(check(rAnchor, 'a/conf.d/b/c')).to.be(true);
			expect(check(rAnchor, 'conf.txt')).to.be(false);
			var rPrivDir = ignore('/private/');
			expect(check(rPrivDir, 'private')).to.be(true);
			expect(check(rPrivDir, 'private/keys.txt')).to.be(true);
			expect(check(rPrivDir, 'private/a/b/c')).to.be(true);
			expect(check(rPrivDir, 'sub/private/keys.txt')).to.be(false);
			expect(check(rPrivDir, 'private2/keys.txt')).to.be(false);

			// 8. Double-star ** patterns
			var rStar1 = ignore('**/foo');
			expect(check(rStar1, 'foo')).to.be(true);
			expect(check(rStar1, 'a/foo')).to.be(true);
			expect(check(rStar1, 'a/b/foo')).to.be(true);
			expect(check(rStar1, 'a/foobar')).to.be(false);

			var rStar2 = ignore('foo/**');
			expect(check(rStar2, 'foo/a')).to.be(true);
			expect(check(rStar2, 'foo/a/b')).to.be(true);
			expect(check(rStar2, 'foo')).to.be(false);
			expect(check(rStar2, 'bar/foo/a')).to.be(false);

			var rStar3 = ignore('a/**/b');
			expect(check(rStar3, 'a/b')).to.be(true);
			expect(check(rStar3, 'a/x/b')).to.be(true);
			expect(check(rStar3, 'a/x/y/b')).to.be(true);
			expect(check(rStar3, 'a/x/b/c')).to.be(false);
			expect(check(rStar3, 'z/a/b')).to.be(false);

			var rStar4 = ignore('a/**/b/');
			expect(check(rStar4, 'a/b')).to.be(true);
			expect(check(rStar4, 'a/x/b/c')).to.be(true);
			expect(check(rStar4, 'z/a/b/c')).to.be(false);

			var rStar5 = ignore('**/*.secret');
			expect(check(rStar5, 'x.secret')).to.be(true);
			expect(check(rStar5, 'a/b/x.secret')).to.be(true);
			expect(check(rStar5, 'x.secret.txt')).to.be(false);

			// 9. Negation ! and last-match-wins ordering
			var rNeg1 = ignore('*.log\n!public.log');
			expect(check(rNeg1, 'public.log')).to.be(false);
			expect(check(rNeg1, 'sub/public.log')).to.be(false);
			expect(check(rNeg1, 'app.log')).to.be(true);

			var rNeg2 = ignore('*.log\n!/public.log');
			expect(check(rNeg2, 'public.log')).to.be(false);
			expect(check(rNeg2, 'sub/public.log')).to.be(true);
			expect(check(rNeg2, 'app.log')).to.be(true);

			var rNeg3 = ignore('*\n!/public/');
			expect(check(rNeg3, 'secret.txt')).to.be(true);
			expect(check(rNeg3, 'sub/public/x.js')).to.be(true);
			expect(check(rNeg3, 'public')).to.be(false);
			expect(check(rNeg3, 'public/app.js')).to.be(false);
			expect(check(rNeg3, 'public/a/b.js')).to.be(false);

			var rNeg4 = ignore('.*\n!.well-known/acme-challenge/*\n.well-known/acme-challenge/.*\n*.pem');
			expect(check(rNeg4, '.well-known/acme-challenge/tok123')).to.be(false);
			expect(check(rNeg4, '.well-known/acme-challenge/.hidden')).to.be(true);
			expect(check(rNeg4, '.well-known/acme-challenge/sub/tok')).to.be(true);
			expect(check(rNeg4, '.well-known/acme-challenge/k.pem')).to.be(true);
			expect(check(rNeg4, '.well-known/acme-challenge')).to.be(true);

			// 10. Regex metacharacters treated literally
			var rMeta = ignore('a+b.txt\nc[0].txt\nd(1).json\n$sec\n^hat\nx|y\ne{2}.txt');
			expect(check(rMeta, 'a+b.txt')).to.be(true);
			expect(check(rMeta, 'aaab.txt')).to.be(false);
			expect(check(rMeta, 'c[0].txt')).to.be(true);
			expect(check(rMeta, 'c0.txt')).to.be(false);
			expect(check(rMeta, 'd(1).json')).to.be(true);
			expect(check(rMeta, 'd1.json')).to.be(false);
			expect(check(rMeta, '$sec')).to.be(true);
			expect(check(rMeta, 'sec')).to.be(false);
			expect(check(rMeta, '^hat')).to.be(true);
			expect(check(rMeta, 'x|y')).to.be(true);
			expect(check(rMeta, 'x')).to.be(false);
			expect(check(rMeta, 'e{2}.txt')).to.be(true);
			expect(check(rMeta, 'ee.txt')).to.be(false);

			// 11. extra parameter types + Object.prototype pollution safety + ./rel extra
			Object.prototype.EVIL_IGN_EXT = 1;
			try {
				var rExtra = ignore('', ['pem', { env: true, off: false }, './rel.txt']);
				expect(check(rExtra, 'a.pem')).to.be(true);
				expect(check(rExtra, 'env')).to.be(true);
				expect(check(rExtra, 'a.off')).to.be(false);
				expect(check(rExtra, 'rel.txt')).to.be(true);
				expect(check(rExtra, 'sub/rel.txt')).to.be(false);
				expect(check(rExtra, 'a.EVIL_IGN_EXT')).to.be(false);
			} finally {
				delete Object.prototype.EVIL_IGN_EXT;
			}
			var rExtraStr = ignore('', 'pem,secret/');
			expect(check(rExtraStr, 'x.pem')).to.be(true);
			expect(check(rExtraStr, 'secret/k')).to.be(true);

			// 12. Security consistency: fail-closed outside base, item()/has() memo integrity, item() on ancestor *.d/
			expect(rLit.has(at, '/etc/passwd')).to.be(true);
			var rMem = ignore('radata\nradata/\n*.d/');
			expect(rMem.item('chunk', 'radata')).to.be(true);
			expect(check(rMem, 'radata/chunk')).to.be(true);
			expect(rMem.item('secret.txt', 'conf.d')).to.be(true);

			// 13. Direct examples/.cdnignore coverage via ignore.file()
			var defRule = ignore.file(path.resolve(__dirname, '../../examples/.cdnignore'));
			for(var dHit of [
				'.env', 'sub/.env', '.well-known/acme-challenge/.dot', 'a.pem', 'a.key',
				'a.p12', 'a.pfx', 'a.jks', 'a.crt', 'a.der', 'a.log', 'pass', 'sub/pass',
				'radata', 'radata/chunk', 'sub/radata/chunk'
			]){
				expect(check(defRule, dHit)).to.be(true);
			}
			expect(check(defRule, '.well-known/acme-challenge/tok')).to.be(false);
			expect(check(defRule, 'index.html')).to.be(false);

			// 14. End-to-end lib/serve check on /private/ and sub/secret/
			var srvDir = path.join(base, 'www');
			fs.mkdirSync(path.join(srvDir, 'private'), { recursive: true });
			fs.mkdirSync(path.join(srvDir, 'sub', 'secret'), { recursive: true });
			fs.mkdirSync(path.join(srvDir, 'sub', 'private'), { recursive: true });
			var cdnIg = path.join(base, 'srv.cdnignore');
			fs.writeFileSync(cdnIg, '/private/\nsub/secret/\n');
			fs.writeFileSync(path.join(srvDir, 'public.txt'), 'PUB_OK');
			fs.writeFileSync(path.join(srvDir, 'private', 'key.txt'), 'PRIV_SECRET');
			fs.writeFileSync(path.join(srvDir, 'sub', 'secret', 'key.txt'), 'SUB_SECRET');
			fs.writeFileSync(path.join(srvDir, 'sub', 'private', 'ok.txt'), 'SUB_PRIV_OK');

			function hitCdn(fn, url){
				return new Promise(function(resolve){
					var chunks = [], status = 200, doneHit = false;
					var res = new stream.Writable({
						write: function(c, e, cb){ chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)); cb(); }
					});
					res.setHeader = function(){};
					res.writeHead = function(s){ status = s; };
					res.on('finish', function(){ if(!doneHit){ doneHit = true; resolve({ statusCode: status, body: Buffer.concat(chunks).toString('utf8') }); } });
					fn({ url: url, method: 'GET', headers: {} }, res, function(){ if(!doneHit){ doneHit = true; resolve({ statusCode: 404, body: '' }); } });
				});
			}
			var cdnSrv = serve(srvDir, { ignore: cdnIg });
			expect((await hitCdn(cdnSrv, '/private/key.txt')).statusCode).to.be(403);
			expect((await hitCdn(cdnSrv, '/sub/secret/key.txt')).statusCode).to.be(403);
			var okPub = await hitCdn(cdnSrv, '/public.txt');
			expect(okPub.statusCode).to.be(200);
			expect(okPub.body).to.be('PUB_OK');
			var okSub = await hitCdn(cdnSrv, '/sub/private/ok.txt');
			expect(okSub.statusCode).to.be(200);
			expect(okSub.body).to.be('SUB_PRIV_OK');
		} finally {
			fs.rmSync(base, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('lib/exit provides 1-9/a-z multi-relay picker and protects live production certs from automated pause', function(){
		var exit = require('../../lib/exit');
		var items = [];
		for(var i = 0; i < 12; i++){
			items.push({ pid: 1000 + i, kid: 2000 + i, up: '01:00', dir: '/srv/r' + i });
		}
		var out = [], killed = [], chosen = null;
		exit.pick(items, {
			say: function(m){ out.push(m); },
			ask: function(p, cb){ cb('c'); },
			kill: function(pid){ killed.push(pid); return true; },
			done: function(r){ chosen = r; }
		});
		expect(out[0].indexOf('which? press:') === 0).to.be(true);
		expect(out[0].indexOf('\n1 = 1000 /srv/r0 (up 01:00, worker 2000)') !== -1).to.be(true);
		expect(out[0].indexOf('\n9 = 1008 /srv/r8') !== -1).to.be(true);
		expect(out[0].indexOf('\na = 1009 /srv/r9') !== -1).to.be(true);
		expect(out[0].indexOf('\nc = 1011 /srv/r11') !== -1).to.be(true);
		expect(killed).to.eql([1011]);
		expect(chosen && chosen.pid).to.be(1011);

		// Production cert guard: refuses pause without explicit approval
		var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-live-guard-'));
		try {
			fs.mkdirSync(path.join(tmpDir, '.pki'), { recursive: true });
			fs.writeFileSync(path.join(tmpDir, '.pki', 'cert.pem'), 'LIVE_CERT');
			expect(!!exit.live(tmpDir)).to.be(true);

			var warns = [], pausedRes = null;
			exit.pause(tmpDir, false, function(res){ pausedRes = res; }, {
				say: function(m){ warns.push(m); },
				ask: function(p, cb){ cb('n'); }
			});
			expect(pausedRes).to.be(false);
			expect(warns.some(function(w){ return w.indexOf('live production server') !== -1; })).to.be(true);

			var autoRes = null;
			exit.pause(tmpDir, false, function(res){ autoRes = res; }, { say: function(){}, tty: false });
			expect(autoRes).to.be(false);
		} finally {
			fs.rmSync(tmpDir, { recursive: true, force: true });
		}
	});

	it('lib/serve supports browser Basic Auth (?pass) & clean /about -> /about.html URLs, while rejecting empty .pass & guarding raw-mode', function(done){(async function(){
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-basic-auth-'));
		var pubDir = path.join(base, 'pub');
		var cleanDir = path.join(base, 'clean');
		var cleanSub = path.join(cleanDir, 'sub');
		var passFile = path.join(base, '.pass');
		var outside = path.join(base, 'secret.txt');
		var hasOwn = Object.prototype.hasOwnProperty;
		var hadPass = hasOwn.call(process.env, 'PASS'), origPass = process.env.PASS;
		fs.mkdirSync(pubDir, { recursive: true });
		fs.mkdirSync(cleanSub, { recursive: true });
		fs.writeFileSync(passFile, 'br0ws3r-adm1n-tok\n');
		fs.writeFileSync(path.join(pubDir, '.env'), 'BROWSER_SECRET');
		fs.writeFileSync(path.join(pubDir, 'hello.txt'), 'PUBLIC_HELLO');
		fs.writeFileSync(outside, 'OUTSIDE_SECRET');
		fs.symlinkSync(outside, path.join(pubDir, 'link_out.txt'));
		fs.writeFileSync(path.join(cleanDir, 'index.html'), 'HOME_INDEX');
		fs.writeFileSync(path.join(cleanDir, 'about.html'), 'ABOUT_HTML');
		fs.writeFileSync(path.join(cleanSub, 'page.html'), 'SUB_PAGE_HTML');
		fs.writeFileSync(path.join(cleanDir, 'evil.html'), 'EVIL_BANNED');
		fs.symlinkSync(outside, path.join(cleanDir, 'bad.html'));

		function callServe(fn, req){
			return new Promise(function(resolve){
				var chunks = [], status = 200, headers = {}, settled = false;
				function finish(extra){
					if(settled){ return }
					settled = true;
					clearTimeout(timer);
					resolve(Object.assign({ statusCode: status, headers: headers, body: Buffer.concat(chunks).toString('utf8') }, extra || {}));
				}
				var timer = setTimeout(function(){ finish({ timedOut: true }); }, 400);
				var res = new stream.Writable({
					write: function(chunk, enc, cb){ chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)); cb(); }
				});
				res.setHeader = function(k, v){ headers[k] = v; };
				res.writeHead = function(s, h){ status = s; if(h){ Object.assign(headers, h); } };
				res.on('finish', function(){ finish(); });
				var handled = fn(req, res, function(){ finish({ handled: false }); return false; });
				if(handled === false){ finish({ handled: false }); }
			});
		}

		function b64(s){ return 'Basic ' + Buffer.from(s, 'utf8').toString('base64'); }

		try {
			process.env.PASS = passFile;
			var cdn = serve(pubDir);

			// 1. Bare ?pass triggers 401 Basic Auth challenge inside jail; ?admin/?login/?pass=tok stay 403
			expect((await callServe(cdn, { url: '/.env' })).statusCode).to.be(403);
			expect((await callServe(cdn, { url: '/.env?admin' })).statusCode).to.be(403);
			expect((await callServe(cdn, { url: '/.env?login' })).statusCode).to.be(403);
			expect((await callServe(cdn, { url: '/.env?pass=br0ws3r-adm1n-tok' })).statusCode).to.be(403);
			for(var qUrl of ['/.env?pass', '/.env?v=1&pass', '/gun/.gitignore?pass', '/gun/?pass', '/gun.js?pass']){
				var fn = qUrl.indexOf('/gun') === 0 ? serve : cdn;
				var ch = await callServe(fn, { url: qUrl });
				expect(ch.statusCode).to.be(401);
				expect(ch.headers['WWW-Authenticate']).to.be('Basic realm="GUN"');
				expect(ch.headers['Cache-Control']).to.be('no-store');
			}

			// 2. Valid Basic Auth (user:pass and :pass) grants admin access with no-store & plain type on banned files
			var okEnv = await callServe(cdn, { url: '/.env?pass', headers: { authorization: b64('admin:br0ws3r-adm1n-tok') } });
			var okColon = await callServe(cdn, { url: '/.env', headers: { authorization: b64(':br0ws3r-adm1n-tok') } });
			var okGunIgn = await callServe(serve, { url: '/gun/.gitignore', headers: { authorization: b64('ops:br0ws3r-adm1n-tok') } });
			var okGunDir = await callServe(serve, { url: '/gun/?pass', headers: { authorization: b64('ops:br0ws3r-adm1n-tok') } });
			serve.js = Buffer.from('/* STALE_BASIC */');
			var okGunJs = await callServe(serve, { url: '/gun.js?pass', headers: { authorization: b64(':br0ws3r-adm1n-tok') } });
			serve.js = null;
			expect(okEnv.statusCode).to.be(200);
			expect(okEnv.body).to.be('BROWSER_SECRET');
			expect(okEnv.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			expect(okEnv.headers['Cache-Control']).to.be('no-store');
			expect(okColon.statusCode).to.be(200);
			expect(okColon.body).to.be('BROWSER_SECRET');
			expect(okGunIgn.statusCode).to.be(200);
			expect(okGunIgn.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			expect(okGunDir.statusCode).to.be(200);
			expect(okGunDir.headers['Cache-Control']).to.be('no-store');
			expect(okGunDir.body.split(',').indexOf('.git') !== -1).to.be(true);
			expect(okGunJs.statusCode).to.be(200);
			expect(okGunJs.headers['Cache-Control']).to.be('no-store');
			expect(okGunJs.body.indexOf('STALE_BASIC')).to.be(-1);
			expect(okGunJs.body.indexOf('Gun') !== -1).to.be(true);

			// 3. Wrong Basic re-prompts 401; wrong Bearer/X-Pass stays 403; jail escape ALWAYS 403
			expect((await callServe(cdn, { url: '/.env', headers: { authorization: b64('admin:wrong') } })).statusCode).to.be(401);
			expect((await callServe(cdn, { url: '/.env', headers: { authorization: 'Bearer wrong' } })).statusCode).to.be(403);
			expect((await callServe(cdn, { url: '/.env', headers: { 'x-pass': 'wrong' } })).statusCode).to.be(403);
			expect((await callServe(cdn, { url: '/../secret.txt?pass' })).statusCode).to.be(403);
			expect((await callServe(cdn, { url: '/../secret.txt?pass', headers: { authorization: b64('admin:br0ws3r-adm1n-tok') } })).statusCode).to.be(403);
			expect((await callServe(cdn, { url: '/link_out.txt' })).statusCode).to.be(403);
			expect((await callServe(cdn, { url: '/link_out.txt?pass' })).statusCode).to.be(401);
			expect((await callServe(cdn, { url: '/link_out.txt?pass', headers: { authorization: b64('admin:br0ws3r-adm1n-tok') } })).statusCode).to.be(403);

			// 4. Empty or whitespace-only .pass MUST always reject
			for(var emptyPass of ['', '   \n\t  ']){
				fs.writeFileSync(passFile, emptyPass);
				expect((await callServe(cdn, { url: '/.env', headers: { 'x-pass': '' } })).statusCode).to.be(403);
				expect((await callServe(cdn, { url: '/.env', headers: { 'x-pass': '   ' } })).statusCode).to.be(403);
				expect((await callServe(cdn, { url: '/.env', headers: { 'x-pass': 'anything' } })).statusCode).to.be(403);
				expect((await callServe(cdn, { url: '/.env', headers: { authorization: 'Bearer ' } })).statusCode).to.be(403);
				expect((await callServe(cdn, { url: '/.env', headers: { authorization: b64(':') } })).statusCode).to.be(401);
				expect((await callServe(cdn, { url: '/.env', headers: { authorization: b64('admin:   ') } })).statusCode).to.be(401);
				expect((await callServe(cdn, { url: '/.env', headers: { authorization: b64('admin:anything') } })).statusCode).to.be(401);
			}

			// 5. Clean URLs (/about -> /about.html, /sub/page -> /sub/page.html) respect ban rules, symlink jail & SPA fallback
			var cleanCdn = serve(cleanDir, { ban: ['evil.html'] });
			var rAbout = await callServe(cleanCdn, { url: '/about' });
			var rSubPage = await callServe(cleanCdn, { url: '/sub/page' });
			var rSpa = await callServe(cleanCdn, { url: '/no-such-page' });
			var rEvil = await callServe(cleanCdn, { url: '/evil' });
			var rBad = await callServe(cleanCdn, { url: '/bad' });
			expect(rAbout.statusCode).to.be(200);
			expect(rAbout.headers['Content-Type']).to.be('text/html; charset=utf-8');
			expect(rAbout.body).to.be('ABOUT_HTML');
			expect(rSubPage.statusCode).to.be(200);
			expect(rSubPage.headers['Content-Type']).to.be('text/html; charset=utf-8');
			expect(rSubPage.body).to.be('SUB_PAGE_HTML');
			expect(rSpa.statusCode).to.be(302);
			expect(rSpa.headers['Location']).to.be('/#no-such-page');
			expect(rEvil.statusCode).to.be(302);
			expect(rEvil.headers['Location']).to.be('/#evil');
			expect(rBad.statusCode).to.be(403);

			// 6. lib/exit boot() spawns examples/http.js & examples/restart wraps setRawMode with drop()
			var exit = require('../../lib/exit');
			var booted = null;
			exit.boot(['8080'], {
				run: function(bin, args, cfg){ booted = { bin: bin, args: args, cfg: cfg }; }
			});
			expect(booted && booted.bin).to.be(process.execPath);
			expect(booted.args).to.eql([path.resolve(__dirname, '../../examples/http.js'), '8080']);
			expect(booted.cfg.stdio).to.be('inherit');

			var rSrc = fs.readFileSync(path.resolve(__dirname, '../../lib/restart.js'), 'utf8');
			expect(rSrc.indexOf('// DO:')).to.be(-1);
			expect(/try\{[\s\S]*setRawMode\(true\)[\s\S]*\}catch\(e\)\{\s*drop\(\);?/.test(rSrc)).to.be(true);
		} finally {
			serve.js = null;
			if(hadPass){ process.env.PASS = origPass; } else { delete process.env.PASS; }
			fs.rmSync(base, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('lib/cdn/range and lib/serve support single HTTP Byte Ranges (206/416/HEAD/CORS) while examples/restart exits cleanly on EADDRINUSE (98)', function(done){(async function(){
		var rangeMod = require('../../lib/cdn/range');
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-range-'));
		var pubDir = path.join(base, 'pub');
		var passFile = path.join(base, '.pass');
		var hasOwn = Object.prototype.hasOwnProperty;
		var hadPass = hasOwn.call(process.env, 'PASS'), origPass = process.env.PASS;
		fs.mkdirSync(pubDir, { recursive: true });
		fs.writeFileSync(passFile, 'rang3-adm1n-tok\n');
		fs.writeFileSync(path.join(pubDir, 'clip.bin'), '0123456789abcdef');
		fs.writeFileSync(path.join(pubDir, 'empty.bin'), '');
		fs.writeFileSync(path.join(pubDir, '.env'), 'SECRET_RANGE_DATA');

		function callServe(fn, req){
			return new Promise(function(resolve){
				var chunks = [], status = 200, headers = {}, settled = false;
				function finish(extra){
					if(settled){ return }
					settled = true;
					clearTimeout(timer);
					resolve(Object.assign({ statusCode: status, headers: headers, body: Buffer.concat(chunks).toString('utf8') }, extra || {}));
				}
				var timer = setTimeout(function(){ finish({ timedOut: true }); }, 400);
				var res = new stream.Writable({
					write: function(chunk, enc, cb){ chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)); cb(); }
				});
				res.setHeader = function(k, v){ headers[k] = v; };
				res.writeHead = function(s, h){ status = s; if(h){ Object.assign(headers, h); } };
				res.on('finish', function(){ finish(); });
				var handled = fn(req, res, function(){ finish({ handled: false }); return false; });
				if(handled === false){ finish({ handled: false }); }
			});
		}

		try {
			process.env.PASS = passFile;
			var cdn = serve(pubDir);

			// 1. Normal GET advertises Accept-Ranges & OPTIONS allows Range header
			var full = await callServe(cdn, { url: '/clip.bin' });
			var pre = await callServe(cdn, { url: '/clip.bin', method: 'OPTIONS' });
			expect(full.statusCode).to.be(200);
			expect(full.headers['Accept-Ranges']).to.be('bytes');
			expect(full.body).to.be('0123456789abcdef');
			expect(pre.statusCode).to.be(204);
			expect(pre.headers['Access-Control-Allow-Headers'].indexOf('Range') !== -1).to.be(true);

			// 2. Valid 206 single byte ranges (slice, open-ended, suffix, clamped end, HEAD)
			var rSlice = await callServe(cdn, { url: '/clip.bin', headers: { range: 'bytes=0-4' } });
			expect(rSlice.statusCode).to.be(206);
			expect(rSlice.headers['Accept-Ranges']).to.be('bytes');
			expect(rSlice.headers['Content-Range']).to.be('bytes 0-4/16');
			expect(rSlice.headers['Content-Length']).to.be(5);
			expect(rSlice.headers['Access-Control-Expose-Headers']).to.be('Content-Range, Accept-Ranges, Content-Length');
			expect(rSlice.body).to.be('01234');

			var rOpen = await callServe(cdn, { url: '/clip.bin', headers: { range: 'bytes=10-' } });
			expect(rOpen.statusCode).to.be(206);
			expect(rOpen.headers['Content-Range']).to.be('bytes 10-15/16');
			expect(rOpen.headers['Content-Length']).to.be(6);
			expect(rOpen.body).to.be('abcdef');

			var rSuf = await callServe(cdn, { url: '/clip.bin', headers: { range: 'bytes=-4' } });
			expect(rSuf.statusCode).to.be(206);
			expect(rSuf.headers['Content-Range']).to.be('bytes 12-15/16');
			expect(rSuf.headers['Content-Length']).to.be(4);
			expect(rSuf.body).to.be('cdef');

			var rClamp = await callServe(cdn, { url: '/clip.bin', headers: { range: 'bytes=10-9999' } });
			expect(rClamp.statusCode).to.be(206);
			expect(rClamp.headers['Content-Range']).to.be('bytes 10-15/16');
			expect(rClamp.headers['Content-Length']).to.be(6);
			expect(rClamp.body).to.be('abcdef');

			var rHead = await callServe(cdn, { url: '/clip.bin', method: 'HEAD', headers: { range: 'bytes=0-4' } });
			expect(rHead.statusCode).to.be(206);
			expect(rHead.headers['Content-Range']).to.be('bytes 0-4/16');
			expect(rHead.headers['Content-Length']).to.be(5);
			expect(rHead.body).to.be('');

			// 3. Unsatisfiable ranges -> 416 with bytes */size
			for(var badR of ['bytes=999-1000', 'bytes=5-2', 'bytes=-0']){
				var u = await callServe(cdn, { url: '/clip.bin', headers: { range: badR } });
				expect(u.statusCode).to.be(416);
				expect(u.headers['Content-Range']).to.be('bytes */16');
			}
			var uEmpty = await callServe(cdn, { url: '/empty.bin', headers: { range: 'bytes=0-0' } });
			expect(uEmpty.statusCode).to.be(416);
			expect(uEmpty.headers['Content-Range']).to.be('bytes */0');

			// 4. Unknown units, malformed specs & multi-range -> safe full 200 fallback
			for(var igR of ['items=0-4', 'bytes=-', 'bytes=abc', 'bytes=0-1, 2-3']){
				var f = await callServe(cdn, { url: '/clip.bin', headers: { range: igR } });
				expect(f.statusCode).to.be(200);
				expect(f.body).to.be('0123456789abcdef');
			}
			expect(rangeMod.parse('bytes=2-5', 10)).to.eql({ from: 2, to: 5, len: 4 });

			// 5. Authenticated admin read of banned file with Range preserves no-store & text/plain
			var adm206 = await callServe(cdn, { url: '/.env', headers: { 'x-pass': 'rang3-adm1n-tok', range: 'bytes=0-5' } });
			var adm416 = await callServe(cdn, { url: '/.env', headers: { 'x-pass': 'rang3-adm1n-tok', range: 'bytes=99-100' } });
			expect(adm206.statusCode).to.be(206);
			expect(adm206.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			expect(adm206.headers['Cache-Control']).to.be('no-store');
			expect(adm206.body).to.be('SECRET');
			expect(adm416.statusCode).to.be(416);
			expect(adm416.headers['Cache-Control']).to.be('no-store');

			// 6. examples/restart handles EADDRINUSE exit code 98 cleanly while keeping isMaster imports minimal
			var rSrc = fs.readFileSync(path.resolve(__dirname, '../../lib/restart.js'), 'utf8');
			var reqs = rSrc.match(/require\(['"][^'"]+['"]\)/g) || [];
			expect(reqs.every(function(r){ return /require\(['"](?:cluster|child_process|path)['"]\)/.test(r); })).to.be(true);
			expect(/98\s*===\s*c/.test(rSrc)).to.be(true);
		} finally {
			if(hadPass){ process.env.PASS = origPass; } else { delete process.env.PASS; }
			fs.rmSync(base, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('lib/serve crawls up 404.html || index.html with progressive async yield, handles ETag/304 SPA freshness, keeps dir listings plain-text, enforces every default ignore, and lib/shunt detects live folder moves', function(done){(async function(){
		var shunt = require('../../lib/shunt');
		expect(fs.existsSync(path.resolve(__dirname, '../../lib/move.js'))).to.be(false);
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-spa-move-'));
		var pubDir = path.join(base, 'pub');
		var noRootDir = path.join(base, 'noroot');
		var only404Dir = path.join(base, 'only404');
		var symDir = path.join(base, 'sym');
		var ignDir = path.join(base, 'ign');
		var passFile = path.join(base, '.pass');
		var outside = path.join(base, 'outside.html');
		var hasOwn = Object.prototype.hasOwnProperty;
		var hadPass = hasOwn.call(process.env, 'PASS'), origPass = process.env.PASS;

		function callServe(fn, req){
			return new Promise(function(resolve){
				var chunks = [], status = 200, headers = {}, settled = false;
				function finish(extra){
					if(settled){ return }
					settled = true;
					clearTimeout(timer);
					resolve(Object.assign({ statusCode: status, headers: headers, body: Buffer.concat(chunks).toString('utf8') }, extra || {}));
				}
				var timer = setTimeout(function(){ finish({ timedOut: true }); }, 400);
				var res = new stream.Writable({
					write: function(chunk, enc, cb){ chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)); cb(); }
				});
				res.setHeader = function(k, v){ headers[k] = v; };
				res.writeHead = function(s, h){ status = s; if(h){ Object.assign(headers, h); } };
				res.on('finish', function(){ finish(); });
				var handled = fn(req, res, function(){ finish({ handled: false }); return false; });
				if(handled === false){ finish({ handled: false }); }
			});
		}

		try {
			process.env.PASS = passFile;
			fs.writeFileSync(passFile, 'd3fault-ign-tok\n');
			fs.writeFileSync(outside, 'OUTSIDE_HTML_SECRET');

			// 1. Path routing, directory trailing-slash redirect, plain-text dir listing, and crawl-up 404.html || index.html
			fs.mkdirSync(path.join(pubDir, 'sub'), { recursive: true });
			fs.mkdirSync(path.join(pubDir, 'files'), { recursive: true });
			fs.mkdirSync(path.join(pubDir, 'app'), { recursive: true });
			fs.mkdirSync(path.join(pubDir, 'blog'), { recursive: true });
			fs.mkdirSync(noRootDir, { recursive: true });
			fs.mkdirSync(only404Dir, { recursive: true });
			fs.mkdirSync(symDir, { recursive: true });

			fs.writeFileSync(path.join(pubDir, 'index.html'), 'ROOT_INDEX');
			fs.writeFileSync(path.join(pubDir, 'about.html'), 'ABOUT_PAGE');
			fs.writeFileSync(path.join(pubDir, 'sub', 'index.html'), 'SUB_INDEX');
			fs.writeFileSync(path.join(pubDir, 'sub', 'page.html'), 'SUB_PAGE');
			fs.writeFileSync(path.join(pubDir, 'files', 'a.txt'), 'A');
			fs.writeFileSync(path.join(pubDir, 'app', 'index.html'), 'APP_SPA');
			fs.writeFileSync(path.join(pubDir, 'blog', 'index.html'), 'BLOG_INDEX');
			fs.writeFileSync(path.join(pubDir, 'blog', '404.html'), 'BLOG_404');
			fs.writeFileSync(path.join(only404Dir, '404.html'), 'ONLY_404');
			fs.symlinkSync(outside, path.join(symDir, '404.html'));
			fs.symlinkSync(outside, path.join(symDir, 'index.html'));

			var cdn = serve(pubDir);
			var cdnNoRoot = serve(noRootDir);
			var cdnOnly404 = serve(only404Dir);
			var cdnSym = serve(symDir);

			expect((await callServe(cdn, { url: '/' })).statusCode).to.be(200);
			expect((await callServe(cdn, { url: '/' })).body).to.be('ROOT_INDEX');
			expect((await callServe(cdnOnly404, { url: '/' })).statusCode).to.be(404);
			expect((await callServe(cdnOnly404, { url: '/' })).headers['Content-Type']).to.be('text/html; charset=utf-8');
			expect((await callServe(cdnOnly404, { url: '/' })).body).to.be('ONLY_404');
			var noRootRes = await callServe(cdnNoRoot, { url: '/' });
			expect(noRootRes.statusCode).to.be(404);
			expect(noRootRes.body).to.be('404');

			expect((await callServe(cdn, { url: '/about' })).statusCode).to.be(200);
			expect((await callServe(cdn, { url: '/about' })).body).to.be('ABOUT_PAGE');
			expect((await callServe(cdn, { url: '/sub/page' })).statusCode).to.be(200);
			expect((await callServe(cdn, { url: '/sub/page' })).body).to.be('SUB_PAGE');

			var dirSub = await callServe(cdn, { url: '/sub' });
			var dirSubSlash = await callServe(cdn, { url: '/sub/' });
			expect(dirSub.statusCode).to.be(302);
			expect(dirSub.headers['Location']).to.be('/sub/');
			expect(dirSubSlash.statusCode).to.be(200);
			expect(dirSubSlash.headers['Content-Type']).to.be('text/html; charset=utf-8');
			expect(dirSubSlash.body).to.be('SUB_INDEX');

			var dirFiles = await callServe(cdn, { url: '/files' });
			var dirFilesSlash = await callServe(cdn, { url: '/files/' });
			expect(dirFiles.statusCode).to.be(302);
			expect(dirFiles.headers['Location']).to.be('/files/');
			expect(dirFilesSlash.statusCode).to.be(200);
			expect(dirFilesSlash.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			expect(dirFilesSlash.body).to.be('a.txt');

			// Sub-app SPA crawl-up redirects to /app/#tail, preserves query & slash
			var app1 = await callServe(cdn, { url: '/app/users/42' });
			var app2 = await callServe(cdn, { url: '/app/users/42?tab=1' });
			var app3 = await callServe(cdn, { url: '/app/missing/' });
			var app4 = await callServe(cdn, { url: '/app/a%20b/c' });
			expect(app1.statusCode).to.be(302);
			expect(app1.headers['Location']).to.be('/app/#users/42');
			expect(app2.statusCode).to.be(302);
			expect(app2.headers['Location']).to.be('/app/?tab=1#users/42');
			expect(app3.statusCode).to.be(302);
			expect(app3.headers['Location']).to.be('/app/#missing/');
			expect(app4.statusCode).to.be(302);
			expect(app4.headers['Location']).to.be('/app/#a%20b/c');

			// 404.html takes priority over index.html and keeps OG path with HTTP 404 status
			var blog404 = await callServe(cdn, { url: '/blog/missing/post' });
			expect(blog404.statusCode).to.be(404);
			expect(blog404.headers['Content-Type']).to.be('text/html; charset=utf-8');
			expect(blog404.body).to.be('BLOG_404');

			// Deep missing extensionless crawls progressively so concurrent requests finish first, to root index.html (302) OR root 404.html (404)
			var deepIdx = await callServe(cdn, { url: '/deep/a/b/c' });
			expect(deepIdx.statusCode).to.be(302);
			expect(deepIdx.headers['Location']).to.be('/#deep/a/b/c');
			var order = [];
			var pDeep = callServe(cdn, { url: '/' + new Array(10).fill('x').join('/') }).then(function(r){ order.push('deep'); return r; });
			var pFast = callServe(cdn, { url: '/about' }).then(function(r){ order.push('about'); return r; });
			var pairRes = await Promise.all([pDeep, pFast]);
			expect(order).to.eql(['about', 'deep']);
			expect(pairRes[0].statusCode).to.be(302);
			expect(pairRes[0].headers['Location'].indexOf('/#') === 0).to.be(true);
			expect(pairRes[1].statusCode).to.be(200);

			// Fresh SPA deploy headers (no-cache on HTML, no filename-hash guessing, ETag/304 + /gun.js + admin bypass)
			fs.writeFileSync(path.join(pubDir, 'app-a1b2c3d4.js'), 'console.log(1);');
			fs.writeFileSync(path.join(pubDir, 'photo-20261128.png'), 'PNG_DATE');
			var hRoot = await callServe(cdn, { url: '/' });
			var hAbout = await callServe(cdn, { url: '/about' });
			var hBundle = await callServe(cdn, { url: '/app-a1b2c3d4.js' });
			var hDate = await callServe(cdn, { url: '/photo-20261128.png' });
			var hPre = await callServe(cdn, { url: '/app-a1b2c3d4.js', method: 'OPTIONS' });
			expect(hRoot.headers['Cache-Control']).to.be('no-cache');
			expect(/^W\/"/.test(hRoot.headers['ETag'])).to.be(true);
			expect(hAbout.headers['Cache-Control']).to.be('no-cache');
			expect(hBundle.headers['Cache-Control']).to.be(undefined);
			expect(hDate.headers['Cache-Control']).to.be(undefined);
			expect(hPre.headers['Access-Control-Allow-Headers'].indexOf('If-None-Match') !== -1).to.be(true);

			var r304a = await callServe(cdn, { url: '/', headers: { 'if-none-match': hRoot.headers['ETag'] } });
			var r304b = await callServe(cdn, { url: '/', headers: { 'if-none-match': hRoot.headers['ETag'].slice(2) } });
			var r304Bun = await callServe(cdn, { url: '/app-a1b2c3d4.js', headers: { 'if-none-match': hBundle.headers['ETag'] } });
			var r304Date = await callServe(cdn, { url: '/photo-20261128.png', headers: { 'if-none-match': hDate.headers['ETag'] } });
			expect(r304a.statusCode).to.be(304);
			expect(r304a.body).to.be('');
			expect(r304a.headers['ETag']).to.be(hRoot.headers['ETag']);
			expect(r304a.headers['Cache-Control']).to.be('no-cache');
			expect(r304b.statusCode).to.be(304);
			expect(r304Bun.statusCode).to.be(304);
			expect(r304Bun.headers['Cache-Control']).to.be(undefined);
			expect(r304Date.statusCode).to.be(304);
			expect(r304Date.headers['Cache-Control']).to.be(undefined);

			var admFresh = await callServe(cdn, { url: '/', headers: { 'x-pass': 'd3fault-ign-tok', 'if-none-match': hRoot.headers['ETag'] } });
			expect(admFresh.statusCode).to.be(200);
			expect(admFresh.headers['Cache-Control']).to.be('no-store');

			fs.writeFileSync(path.join(pubDir, 'index.html'), 'ROOT_INDEX_V2_FRESH_DEPLOY');
			var deploy2 = await callServe(cdn, { url: '/', headers: { 'if-none-match': hRoot.headers['ETag'] } });
			expect(deploy2.statusCode).to.be(200);
			expect(deploy2.body).to.be('ROOT_INDEX_V2_FRESH_DEPLOY');

			var gJs = await callServe(serve, { url: '/gun.js' });
			expect(/^W\/"/.test(gJs.headers['ETag'])).to.be(true);
			var g304 = await callServe(serve, { url: '/gun.js', headers: { 'if-none-match': gJs.headers['ETag'] } });
			expect(g304.statusCode).to.be(304);
			expect(g304.body).to.be('');

			fs.writeFileSync(path.join(pubDir, '404.html'), 'ROOT_404');
			var deep404 = await callServe(cdn, { url: '/deep/a/b/c' });
			expect(deep404.statusCode).to.be(404);
			expect(deep404.headers['Content-Type']).to.be('text/html; charset=utf-8');
			expect(deep404.body).to.be('ROOT_404');

			// Missing files with extensions return plain 404, and escaping symlinks never leak
			for(var extMiss of ['/foo.xyz', '/missing.js', '/missing.html', '/blog/missing.png']){
				var rExt = await callServe(cdn, { url: extMiss });
				expect(rExt.statusCode).to.be(404);
				expect(rExt.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			}
			var sym404 = await callServe(cdnSym, { url: '/missing' });
			expect(sym404.statusCode).to.be(403);
			expect(sym404.body.indexOf('OUTSIDE_HTML_SECRET')).to.be(-1);

			// 2. Every default rule in examples/.cdnignore
			fs.mkdirSync(path.join(ignDir, '.git'), { recursive: true });
			fs.mkdirSync(path.join(ignDir, '.well-known', 'acme-challenge'), { recursive: true });
			fs.mkdirSync(path.join(ignDir, 'sub', 'radata'), { recursive: true });
			fs.mkdirSync(path.join(ignDir, 'radata'), { recursive: true });
			fs.mkdirSync(path.join(ignDir, 'box', '.git'), { recursive: true });
			fs.mkdirSync(path.join(ignDir, 'box', 'radata'), { recursive: true });
			fs.writeFileSync(path.join(ignDir, 'ok.txt'), 'PUBLIC_OK');
			fs.writeFileSync(path.join(ignDir, '.env'), 'S');
			fs.writeFileSync(path.join(ignDir, '.hidden'), 'S');
			fs.writeFileSync(path.join(ignDir, '.git', 'HEAD'), 'S');
			fs.writeFileSync(path.join(ignDir, 'sub', '.secret'), 'S');
			fs.writeFileSync(path.join(ignDir, '.well-known', 'other'), 'S');
			fs.writeFileSync(path.join(ignDir, '.well-known', 'acme-challenge', 'tok123'), 'ACME_OK');
			fs.writeFileSync(path.join(ignDir, '.well-known', 'acme-challenge', '.hidden'), 'S');
			fs.writeFileSync(path.join(ignDir, 'box', 'ok.txt'), 'BOX_OK');
			fs.writeFileSync(path.join(ignDir, 'box', '.hidden'), 'S');
			fs.writeFileSync(path.join(ignDir, 'box', '.git', 'HEAD'), 'S');
			fs.writeFileSync(path.join(ignDir, 'box', 'radata', 'chunk'), 'S');
			for(var badName of ['a.pem', 'a.key', 'a.p12', 'a.pfx', 'a.jks', 'a.crt', 'a.der', 'a.log', 'A.PEM', 'A.LOG', 'pass', 'PASS']){
				fs.writeFileSync(path.join(ignDir, badName), 'S');
				fs.writeFileSync(path.join(ignDir, 'box', badName), 'S');
			}
			fs.writeFileSync(path.join(ignDir, 'sub', 'pass'), 'S');
			fs.writeFileSync(path.join(ignDir, 'radata', 'chunk'), 'S');
			fs.writeFileSync(path.join(ignDir, 'sub', 'radata', 'x'), 'S');

			var ignCdn = serve(ignDir, { ignore: path.resolve(__dirname, '../../examples/.cdnignore') });
			var pubBoxRes = await callServe(ignCdn, { url: '/box/' });
			expect(pubBoxRes.statusCode).to.be(200);
			expect(pubBoxRes.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			var pubList = pubBoxRes.body.split(',');
			expect(pubList.indexOf('ok.txt') !== -1).to.be(true);
			for(var hideItem of ['.hidden', '.git', 'a.pem', 'a.key', 'a.p12', 'a.pfx', 'a.jks', 'a.crt', 'a.der', 'a.log', 'A.PEM', 'A.LOG', 'pass', 'PASS', 'radata']){
				expect(pubList.indexOf(hideItem)).to.be(-1);
			}
			var admList = (await callServe(ignCdn, { url: '/box/', headers: { 'x-pass': 'd3fault-ign-tok' } })).body.split(',');
			for(var allItem of ['ok.txt', '.hidden', '.git', 'a.pem', 'a.key', 'a.log', 'pass', 'radata']){
				expect(admList.indexOf(allItem) !== -1).to.be(true);
			}
			var acme = await callServe(ignCdn, { url: '/.well-known/acme-challenge/tok123' });
			expect(acme.statusCode).to.be(200);
			expect(acme.body).to.be('ACME_OK');
			for(var blocked of [
				'/.env', '/.hidden', '/.git/HEAD', '/sub/.secret', '/.well-known/other', '/.well-known/acme-challenge/.hidden',
				'/a.pem', '/a.key', '/a.p12', '/a.pfx', '/a.jks', '/a.crt', '/a.der', '/a.log', '/A.PEM', '/A.LOG',
				'/pass', '/sub/pass', '/PASS', '/radata', '/radata/chunk', '/sub/radata/x'
			]){
				expect((await callServe(ignCdn, { url: blocked })).statusCode).to.be(403);
			}
			await new Promise(function(ok){ setTimeout(ok, 60); });

			// 3. lib/shunt detects a live folder rename via inode/fd & handles deleted dirs safely
			var moveRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-mv-test-'));
			var oldDir = path.join(moveRoot, 'before');
			var newDir = path.join(moveRoot, 'after');
			var prevCwd = process.cwd();
			var envMove = require('../../lib/env'), origMoveApp = envMove.app, origMoveEntry = envMove.entry;
			var hadMoveBase = hasOwn.call(process.env, 'BASE'), origMoveBase = process.env.BASE;
			var hadMoveEntry = hasOwn.call(process.env, 'NODE_ENTRY'), origMoveEntryEnv = process.env.NODE_ENTRY;
			try {
				fs.mkdirSync(path.join(oldDir, 'examples'), { recursive: true });
				fs.writeFileSync(path.join(oldDir, 'examples', 'http.js'), '// stub');
				process.chdir(oldDir);
				var seen = null;
				var watcher = shunt(oldDir, { ms: 0, on: function(a, b){ seen = { a: a, b: b }; } });
				expect(watcher.check()).to.be('');
				fs.renameSync(oldDir, newDir);
				var detected = watcher.check();
				expect(detected).to.be(fs.realpathSync(newDir));
				expect(seen && seen.b).to.be(fs.realpathSync(newDir));
				watcher.stop();

				var goneDir = path.join(moveRoot, 'gone');
				fs.mkdirSync(path.join(goneDir, 'examples'), { recursive: true });
				fs.writeFileSync(path.join(goneDir, 'examples', 'http.js'), '// stub');
				var goneWatcher = shunt(goneDir, { ms: 0 });
				fs.rmSync(goneDir, { recursive: true, force: true });
				expect(goneWatcher.check()).to.be('');
				goneWatcher.stop();
			} finally {
				process.chdir(prevCwd);
				process.emit('shunt', { app: origMoveApp, to: origMoveApp, entry: origMoveEntry });
				if(hadMoveBase){ process.env.BASE = origMoveBase; } else { delete process.env.BASE; }
				if(hadMoveEntry){ process.env.NODE_ENTRY = origMoveEntryEnv; } else { delete process.env.NODE_ENTRY; }
				fs.rmSync(moveRoot, { recursive: true, force: true });
			}
		} finally {
			if(hadPass){ process.env.PASS = origPass; } else { delete process.env.PASS; }
			fs.rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
		}
		done();
	}().catch(done))});

	it('embedded ~/app with ~/app/node_modules/gun resolves radata/stats/crash/cron/systemd to app while updating gun cleanly', function(done){ this.timeout(10000); (async function(){
		var cp = require('child_process');
		var rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-embed-'));
		var appDir = path.join(rootTmp, 'app');
		var movedApp = path.join(rootTmp, 'app-moved');
		var nmGun = path.join(appDir, 'node_modules', 'gun');
		var gunRepo = path.resolve(__dirname, '../..');
		try {
			fs.mkdirSync(path.join(nmGun, 'lib', 'cdn'), { recursive: true });
			fs.mkdirSync(path.join(nmGun, 'examples'), { recursive: true });
			fs.mkdirSync(path.join(appDir, 'public'), { recursive: true });
			fs.mkdirSync(path.join(appDir, '.crash'), { recursive: true });

			for(var libEnt of fs.readdirSync(path.join(gunRepo, 'lib'), { withFileTypes: true })){
				if(libEnt.isFile()){ fs.copyFileSync(path.join(gunRepo, 'lib', libEnt.name), path.join(nmGun, 'lib', libEnt.name)); }
			}
			for(var cdnFile of fs.readdirSync(path.join(gunRepo, 'lib', 'cdn'))){
				fs.copyFileSync(path.join(gunRepo, 'lib', 'cdn', cdnFile), path.join(nmGun, 'lib', 'cdn', cdnFile));
			}
			fs.copyFileSync(path.join(gunRepo, 'gun.js'), path.join(nmGun, 'gun.js'));
			fs.copyFileSync(path.join(gunRepo, 'package.json'), path.join(nmGun, 'package.json'));
			fs.copyFileSync(path.join(gunRepo, 'examples', '.cdnignore'), path.join(nmGun, 'examples', '.cdnignore'));
			fs.copyFileSync(path.join(gunRepo, 'examples', 'tune.sh'), path.join(nmGun, 'examples', 'tune.sh'));
			fs.copyFileSync(path.join(gunRepo, 'lib', 'tune.sh'), path.join(nmGun, 'lib', 'tune.sh'));
			fs.copyFileSync(path.join(gunRepo, 'examples', 'install.sh'), path.join(nmGun, 'examples', 'install.sh'));
			fs.writeFileSync(path.join(nmGun, 'examples', 'http.js'), '// stub\n');

			fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify({ name: 'demo-app', scripts: { start: 'node index.js' } }));
			fs.writeFileSync(path.join(appDir, '.env'), 'APP_ENV_SECRET');
			fs.writeFileSync(path.join(appDir, 'stats.radata'), '{"up":{"count":41}}');
			fs.writeFileSync(path.join(appDir, '.crash', 'test.json'), '{"crash":1}');
			fs.writeFileSync(path.join(appDir, 'public', 'hello.txt'), 'HI_APP');
			fs.writeFileSync(path.join(appDir, 'public', 'app.secret'), 'APP_SECRET');
			var passFile = path.join(rootTmp, '.pass');
			fs.writeFileSync(passFile, 'embed-adm1n-tok\n');

			// Child app script run via `node ~/app/index.js` from an unrelated CWD (`os.tmpdir()`) with NO BASE env!
			var indexPath = path.join(appDir, 'index.js');
			var childLines = [
				"var assert = require('assert'), fs = require('fs'), path = require('path'), cp = require('child_process');",
				"var env = require('./node_modules/gun/lib/env');",
				"var realApp = fs.realpathSync(" + JSON.stringify(appDir) + ");",
				"var realGun = fs.realpathSync(" + JSON.stringify(nmGun) + ");",
				"assert.strictEqual(env.app, realApp);",
				"assert.strictEqual(env.gun, realGun);",
				"var leaked = Object.assign({}, env);",
				"assert.strictEqual('app' in leaked, false);",
				"assert.strictEqual('gun' in leaked, false);",
				"assert.strictEqual('find' in leaked, false);",
				"var Store = require('./node_modules/gun/lib/rfs');",
				"Store({});",
				"assert.strictEqual(fs.existsSync(path.join(realApp, 'radata')), true);",
				"assert.strictEqual(fs.existsSync(path.join(process.cwd(), 'radata')), false);",
				"assert.strictEqual(fs.existsSync(path.join(realGun, 'radata')), false);",
				"assert.strictEqual(env.find('.cdnignore'), path.join(realGun, 'examples', '.cdnignore'));",
				"var Gun = require('./node_modules/gun/gun');",
				"require('./node_modules/gun/lib/stats');",
				"var g = Gun({ radisk: false, rfs: false, localStorage: false, multicast: false, ws: false, axe: false, WebSocket: function(){} });",
				"var serve = require('./node_modules/gun/lib/serve');",
				"function reqSync(fn, url, headers){",
				"  return new Promise(function(resolve){",
				"    var chunks = [], status = 200, out = {};",
				"    var res = {",
				"      headersSent: false,",
				"      setHeader: function(k, v){ out[k] = v; },",
				"      writeHead: function(c, h){ status = c; this.headersSent = true; Object.assign(out, h || {}); },",
				"      write: function(d){ chunks.push(Buffer.from(d)); },",
				"      end: function(d){ if(d){ chunks.push(Buffer.from(d)); } resolve({ code: status, headers: out, body: Buffer.concat(chunks).toString('utf8') }); }",
				"    };",
				"    if(fn({ url: url, method: 'GET', headers: headers || {} }, res) === false){ resolve({ code: 404, headers: out, body: '' }); }",
				"  });",
				"}",
				"(async function(){",
				"  await new Promise(function(r){ setTimeout(r, 30); });",
				"  assert.strictEqual(g._.stats.up.count, 42);",
				"  assert.strictEqual(fs.existsSync(path.join(realGun, 'stats.radata')), false);",
				"  var st = await reqSync(serve, '/gun/stats.radata');",
				"  assert.strictEqual(st.code, 200);",
				"  assert.strictEqual(st.body, '{\"up\":{\"count\":41}}');",
				"  var trav = await reqSync(serve, '/gun/stats.%2f..%2fpackage.json');",
				"  assert.strictEqual(trav.code, 403);",
				"  var cTrav = await reqSync(serve, '/gun/.crash%2f..%2f.env');",
				"  assert.strictEqual(cTrav.code, 403);",
				"  var gPkg = await reqSync(serve, '/gun/package.json');",
				"  assert.strictEqual(gPkg.code, 200);",
				"  assert.strictEqual(JSON.parse(gPkg.body).name, 'gun');",
				"  var pubCrash = await reqSync(serve, '/gun/.crash/test.json');",
				"  assert.strictEqual(pubCrash.code, 403);",
				"  process.env.PASS = " + JSON.stringify(passFile) + ";",
				"  var admCrash = await reqSync(serve, '/gun/.crash/test.json', { 'x-pass': 'embed-adm1n-tok' });",
				"  assert.strictEqual(admCrash.code, 200);",
				"  assert.strictEqual(admCrash.headers['Content-Type'], 'text/plain; charset=utf-8');",
				"  assert.strictEqual(admCrash.headers['Cache-Control'], 'no-store');",
				"  assert.strictEqual(admCrash.body, '{\"crash\":1}');",
				"  fs.writeFileSync(path.join(realApp, '.migrate'), 'MIG');",
				"  assert.notStrictEqual((await reqSync(serve, '/gun/.migrate', { 'x-pass': 'embed-adm1n-tok' })).body, 'MIG');", // handles lib/serve.js#46 no /gun/.migrate alias: admins read it at the app CDN /.migrate
				"  var cdnBefore = serve(path.join(realApp, 'public'));",
				"  assert.strictEqual((await reqSync(cdnBefore, '/app.secret')).code, 200);",
				"  fs.writeFileSync(path.join(realApp, '.cdnignore'), '*.secret\\n');",
				"  assert.strictEqual(env.find('.cdnignore'), path.join(realApp, '.cdnignore'));",
				"  var cdnAfter = serve(path.join(realApp, 'public'));",
				"  assert.strictEqual((await reqSync(cdnAfter, '/app.secret')).code, 403);",
				"  var origExec = cp.execFile, calls = [];",
				"  cp.execFile = function(bin, args, opts, cb){ calls.push({ bin: bin, args: args, cwd: opts && opts.cwd }); cb && cb(null, 'ok', ''); };",
				"  var service = require('./node_modules/gun/lib/service');",
				"  assert.strictEqual(service.start(realApp, '/usr/bin/node', process.execPath), '/usr/bin/node ' + process.execPath + ' start');",
				"  fs.writeFileSync(path.join(realApp, 'package.json'), JSON.stringify({ name: 'demo-app' }));",
				"  assert.strictEqual(service.start(realApp, '/usr/bin/node', process.execPath), '/usr/bin/node ' + path.join(realApp, 'index.js'));",
				"  service.pull('0.2020.9999', function(){});",
				"  service.pull('', function(){});",
				"  cp.execFile = origExec;",
				"  assert.strictEqual(calls.length, 2);",
				"  assert.strictEqual(path.basename(calls[0].bin), 'npm');",
				"  assert.deepStrictEqual(calls[0].args, ['install', '--no-audit', '--no-fund', 'gun@0.2020.9999']);",
				"  assert.strictEqual(calls[0].cwd, realApp);",
				"  assert.deepStrictEqual(calls[1].args, ['update', '--no-audit', '--no-fund', 'gun']);",
				"  assert.strictEqual(calls[1].cwd, realApp);",
				"  console.log('EMBED_OK');",
				"  process.exit(0);",
				"})().catch(function(err){ console.error(err); process.exit(1); });"
			];
			fs.writeFileSync(indexPath, childLines.join('\n'));

			var cwdDir = path.join(rootTmp, 'cwd');
			fs.mkdirSync(cwdDir, { recursive: true });
			var cleanEnv = Object.assign({}, process.env);
			delete cleanEnv.BASE;
			delete cleanEnv.PASS;
			var out = cp.execFileSync(process.execPath, [indexPath], { cwd: cwdDir, env: cleanEnv, encoding: 'utf8', timeout: 10000 });
			expect(out.indexOf('EMBED_OK') !== -1).to.be(true);
			expect(fs.existsSync(path.join(cwdDir, 'radata'))).to.be(false);

			// shunt detects moving embedded ~/app even when examples/http.js lives only in node_modules/gun
			var shunt = require('../../lib/shunt'), envEmb = require('../../lib/env'), hasOwnEmb = Object.prototype.hasOwnProperty;
			var origAppEmb = envEmb.app, origEntryEmb = envEmb.entry;
			var hadBaseEmb = hasOwnEmb.call(process.env, 'BASE'), origBaseEmb = process.env.BASE;
			var hadEntryEmb = hasOwnEmb.call(process.env, 'NODE_ENTRY'), origEntryEnvEmb = process.env.NODE_ENTRY;
			var prevCwd = process.cwd();
			try {
				process.chdir(appDir);
				var seen = null;
				var mv = shunt(appDir, { ms: 0, on: function(a, b){ seen = { a: a, b: b }; } });
				fs.renameSync(appDir, movedApp);
				var next = mv.check();
				expect(next).to.be(fs.realpathSync(movedApp));
				expect(seen && seen.b).to.be(fs.realpathSync(movedApp));
				mv.stop();
			} finally {
				process.chdir(prevCwd);
				process.emit('shunt', { app: origAppEmb, to: origAppEmb, entry: origEntryEmb });
				if(hadBaseEmb){ process.env.BASE = origBaseEmb; } else { delete process.env.BASE; }
				if(hadEntryEmb){ process.env.NODE_ENTRY = origEntryEnvEmb; } else { delete process.env.NODE_ENTRY; }
			}
		} finally {
			fs.rmSync(rootTmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
		}
		done();
	}().catch(done))});

	it('generalizes T1-T6 restart/service/auto-update boundary, file/dir shunt events with uncached env propagation, and modular cert generation/renewal', function(done){ this.timeout(10000); (async function(){
		var cp = require('child_process');
		var rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-tiers-'));
		var gunRepo = path.resolve(__dirname, '../..');
		try {
			var cwdDir = path.join(rootTmp, 'cwd');
			fs.mkdirSync(cwdDir, { recursive: true });

			// T1: random project with NO lib/restart and NO gun -> env.live=false, zero restart/service/cron side effects
			var t1Dir = path.join(rootTmp, 't1');
			fs.mkdirSync(t1Dir, { recursive: true });
			var t1File = path.join(t1Dir, 'plain.js');
			fs.writeFileSync(t1File, [
				"var env = require(" + JSON.stringify(path.join(gunRepo, 'lib', 'env')) + ");",
				"console.log('T1:' + JSON.stringify({ live: env.live, restart: process.env.NODE_RETRY || '', app: env.app }));"
			].join('\n'));
			var t1Env = Object.assign({}, process.env);
			delete t1Env.NODE_RETRY; delete t1Env.NODE_ENTRY; delete t1Env.BASE;
			var t1Out = cp.execFileSync(process.execPath, [t1File], { cwd: cwdDir, env: Object.assign({}, t1Env, { BASE: 'main' }), encoding: 'utf8', timeout: 8000 });
			var t1Res = JSON.parse(t1Out.split('\n').filter(function(l){ return 0 === l.indexOf('T1:'); }).pop().slice(3));
			expect(t1Res.live).to.be(false);
			expect(t1Res.restart).to.be('');
			expect(t1Res.app).to.be(fs.realpathSync(t1Dir));

			// T2: random project ~/random/myjob.js with cluster + lib/restart and NO gun
			var randDir = path.join(rootTmp, 'random');
			fs.mkdirSync(randDir, { recursive: true });
			fs.writeFileSync(path.join(randDir, '.admin'), '1');
			var fakeBin = path.join(rootTmp, 'bin'), fakeCron = path.join(rootTmp, 'fake-cron.txt');
			fs.mkdirSync(fakeBin, { recursive: true });
			fs.writeFileSync(path.join(fakeBin, 'crontab'), [
				'#!/bin/sh',
				'if [ "$1" = "-l" ]; then exit 0; fi',
				'if [ "$1" = "-" ]; then cat > ' + JSON.stringify(fakeCron + '.tmp') + ' && mv -f ' + JSON.stringify(fakeCron + '.tmp') + ' ' + JSON.stringify(fakeCron) + '; exit 0; fi',
				'exit 0'
			].join('\n') + '\n', { mode: 0o755 });
			fs.writeFileSync(path.join(fakeBin, 'systemctl'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
			var jobFile = path.join(randDir, 'myjob.js');
			fs.writeFileSync(jobFile, [
				"var cl = require('cluster');",
				"if(cl.isMaster){ return cl.on('exit', require(" + JSON.stringify(path.join(gunRepo, 'lib', 'restart')) + ")).fork(); }",
				"var env = require(" + JSON.stringify(path.join(gunRepo, 'lib', 'env')) + ");",
				"console.log('T2:' + JSON.stringify({ live: env.live, entry: env.entry, app: env.app, svc: env.NODE_RETRY }));",
				"process.exit(0);"
			].join('\n'));
			var t2Env = Object.assign({}, t1Env, { PATH: fakeBin + path.delimiter + path.dirname(process.execPath) + path.delimiter + (t1Env.PATH || '') });
			var t2Res = await new Promise(function(resolve, reject){
				var buf = '', settled = false, child = cp.spawn(process.execPath, [jobFile], { cwd: cwdDir, env: t2Env, stdio: ['ignore', 'pipe', 'pipe'] });
				var to = setTimeout(function(){ if(!settled){ settled = true; try{ child.kill('SIGKILL'); }catch(e){} reject(new Error('T2 timed out: ' + buf)); } }, 5000);
				child.stdout.on('data', function(d){
					buf += d.toString('utf8');
					var m = /T2:(\{[^\n]+\})/.exec(buf);
					if(m && !settled){
						settled = true; clearTimeout(to);
						try{ child.kill('SIGTERM'); }catch(e){}
						resolve(JSON.parse(m[1]));
					}
				});
			});
			expect(t2Res.live).to.be(true);
			expect(t2Res.svc).to.be('1');
			expect(t2Res.entry).to.be(fs.realpathSync(jobFile));
			expect(t2Res.app).to.be(fs.realpathSync(randDir));
			var hasUnit = ['/etc/systemd/system/relay.service', '/lib/systemd/system/relay.service', '/usr/lib/systemd/system/relay.service'].some(function(u){ return fs.existsSync(u); });
			var svcDone = false, waitMs = 0;
			while(waitMs < 2500){
				if(hasUnit ? fs.existsSync(path.join(randDir, '.relay.pid')) : fs.existsSync(fakeCron)){ svcDone = true; break; }
				await new Promise(function(r){ setTimeout(r, 25); });
				waitMs += 25;
			}
			expect(svcDone).to.be(true);
			if(!hasUnit){
				var cronTxt = fs.readFileSync(fakeCron, 'utf8');
				expect(cronTxt.indexOf("NODE_ENTRY='" + fs.realpathSync(jobFile) + "'") !== -1).to.be(true);
				expect(cronTxt.indexOf('lib/tune.sh') !== -1).to.be(true);
			}

			// T2 service.start respects package.json alignment vs random entry file
			var svcMod = require('../../lib/service');
			expect(svcMod.start(randDir, '/usr/bin/node', process.execPath, jobFile)).to.be('/usr/bin/node ' + fs.realpathSync(jobFile));
			fs.writeFileSync(path.join(randDir, 'package.json'), JSON.stringify({ name: 'rand', scripts: { start: 'node other.js' } }));
			expect(svcMod.start(randDir, '/usr/bin/node', process.execPath, jobFile)).to.be('/usr/bin/node ' + fs.realpathSync(jobFile));
			fs.writeFileSync(path.join(randDir, 'package.json'), JSON.stringify({ name: 'rand', scripts: { start: 'node myjob.js' } }));
			expect(svcMod.start(randDir, '/usr/bin/node', process.execPath, jobFile)).to.be('/usr/bin/node ' + process.execPath + ' start');

			// T2 file-level shunt tracking (rename folder + rename file -> emits 'shunt', delete -> drop)
			var shunt = require('../../lib/shunt');
			var envShunt = require('../../lib/env'), hasOwnSh = Object.prototype.hasOwnProperty;
			var origAppSh = envShunt.app, origEntrySh = envShunt.entry;
			var hadBaseSh = hasOwnSh.call(process.env, 'BASE'), origBaseSh = process.env.BASE;
			var hadEntrySh = hasOwnSh.call(process.env, 'NODE_ENTRY'), origEntryEnvSh = process.env.NODE_ENTRY;
			var shuntDirA = path.join(rootTmp, 'mv-a'), shuntDirB = path.join(rootTmp, 'mv-b');
			fs.mkdirSync(shuntDirA, { recursive: true });
			var entryA = path.join(shuntDirA, 'myjob.js');
			fs.writeFileSync(entryA, '// v1');
			var emitted = [], prevCwd = process.cwd();
			function onShunt(info){ emitted.push(info); }
			process.on('shunt', onShunt);
			try {
				process.chdir(shuntDirA);
				var realEntryA = fs.realpathSync(entryA);
				var fw = shunt(entryA, { ms: 0, wait: true });
				fs.renameSync(shuntDirA, shuntDirB);
				var entryB = path.join(shuntDirB, 'job2.js');
				fs.renameSync(path.join(shuntDirB, 'myjob.js'), entryB);
				var foundB = fw.check();
				expect(foundB).to.be(fs.realpathSync(entryB));
				expect(emitted.length).to.be(1);
				expect(emitted[0].from).to.be(realEntryA);
				expect(emitted[0].to).to.be(fs.realpathSync(entryB));
				expect(emitted[0].entry).to.be(fs.realpathSync(entryB));
				fw.stop();

				// Deleted entry file emits to='' and invokes remove/drop cleanly
				var delRes = null;
				var realEntryB = fs.realpathSync(entryB);
				var dw = shunt(entryB, { ms: 0, on: function(a, b, info){ delRes = info; } });
				fs.unlinkSync(entryB);
				expect(dw.check()).to.be('');
				expect(emitted.length).to.be(2);
				expect(emitted[1].to).to.be('');
				expect(delRes && delRes.from).to.be(realEntryB);
				expect(delRes && delRes.to).to.be('');
				dw.stop();
			} finally {
				process.chdir(prevCwd);
				process.removeListener('shunt', onShunt);
				process.emit('shunt', { app: origAppSh, to: origAppSh, entry: origEntrySh });
				if(hadBaseSh){ process.env.BASE = origBaseSh; } else { delete process.env.BASE; }
				if(hadEntrySh){ process.env.NODE_ENTRY = origEntryEnvSh; } else { delete process.env.NODE_ENTRY; }
			}

			// T3, T4, T5, T6 & Cert crawl + decoupled 'shunt' -> uncached env across all modules
			var appA = path.join(rootTmp, 'appA'), appB = path.join(rootTmp, 'appB');
			var nmA = path.join(appA, 'node_modules', 'gun');
			var fakeHome = path.join(rootTmp, 'home');
			fs.mkdirSync(path.join(nmA, 'lib', 'cdn'), { recursive: true });
			fs.mkdirSync(path.join(nmA, 'examples'), { recursive: true });
			fs.mkdirSync(path.join(appA, 'public'), { recursive: true });
			fs.mkdirSync(path.join(fakeHome, '.pki'), { recursive: true });

			for(var lEnt of fs.readdirSync(path.join(gunRepo, 'lib'), { withFileTypes: true })){
				if(lEnt.isFile()){ fs.copyFileSync(path.join(gunRepo, 'lib', lEnt.name), path.join(nmA, 'lib', lEnt.name)); }
			}
			for(var cf of fs.readdirSync(path.join(gunRepo, 'lib', 'cdn'))){
				fs.copyFileSync(path.join(gunRepo, 'lib', 'cdn', cf), path.join(nmA, 'lib', 'cdn', cf));
			}
			for(var gf of ['gun.js', 'package.json']){
				fs.copyFileSync(path.join(gunRepo, gf), path.join(nmA, gf));
			}
			fs.copyFileSync(path.join(gunRepo, 'examples', '.cdnignore'), path.join(nmA, 'examples', '.cdnignore'));
			fs.copyFileSync(path.join(gunRepo, 'examples', 'install.sh'), path.join(nmA, 'examples', 'install.sh'));
			fs.writeFileSync(path.join(nmA, 'examples', 'http.js'), '// stub\n');
			var tuneLog = path.join(rootTmp, 'tune-calls.log');
			fs.writeFileSync(path.join(nmA, 'lib', 'tune.sh'), '#!/bin/sh\necho "ARGS:$* APP:${BASE:-}" >> ' + JSON.stringify(tuneLog) + '\nexit 0\n', { mode: 0o755 });
			fs.copyFileSync(path.join(gunRepo, 'examples', 'tune.sh'), path.join(nmA, 'examples', 'tune.sh'));
			var genTune = fs.readFileSync(path.join(gunRepo, 'examples', 'tune.sh'), 'utf8');
			var wrapTune = fs.readFileSync(path.join(gunRepo, 'lib', 'tune.sh'), 'utf8');
			expect(/gun|relay|cron|node|npm|http\.js/i.test(genTune)).to.be(false);
			expect(genTune.indexOf('* hard nofile') !== -1 && genTune.indexOf('soft nofile') === -1).to.be(true);
			expect(wrapTune.indexOf('examples/tune.sh') !== -1).to.be(true);
			cp.execFileSync('sh', [path.join(gunRepo, 'examples', 'tune.sh')], { encoding: 'utf8', timeout: 5000 });

			// Place decoy cert inside node_modules/gun AND a real cert inside fakeHome/.pki vs appA parent
			fs.writeFileSync(path.join(nmA, 'cert.pem'), 'DECOY_GUN_CERT');
			fs.writeFileSync(path.join(rootTmp, 'cert.pem'), 'PARENT_CERT');
			fs.writeFileSync(path.join(fakeHome, '.pki', 'cert.pem'), 'HOME_PKI_CERT');
			fs.writeFileSync(path.join(fakeHome, '.pki', 'key.pem'), 'HOME_PKI_KEY');

			fs.writeFileSync(path.join(appA, 'package.json'), JSON.stringify({ name: 'embed-t', scripts: { start: 'node index.js' } }));
			fs.writeFileSync(path.join(appA, 'stats.radata'), '{"from":"A"}');
			fs.writeFileSync(path.join(appA, '.cdnignore'), '*.a\n');
			fs.writeFileSync(path.join(appA, 'public', 'f.a'), 'A_BLOCKED');
			fs.writeFileSync(path.join(appA, 'public', 'f.b'), 'B_OPEN');

			// T3 child (embedded, NO NODE_RETRY): crawls from app -> home/.pki (ignores node_modules/gun/cert.pem & parent), cert gen -> ~/.pki cleanly without exiting
			var t3Script = path.join(appA, 'index.js');
			fs.writeFileSync(t3Script, [
				"var assert = require('assert'), fs = require('fs'), path = require('path'), cp = require('child_process');",
				"var env = require('./node_modules/gun/lib/env');",
				"assert.strictEqual(fs.readFileSync(require.resolve('./node_modules/gun/lib/env'), 'utf8').indexOf(\"require('./shunt')\"), -1);",
				"assert.strictEqual(env.live, false);",
				"assert.strictEqual(fs.realpathSync(env.HTTPS_CERT), path.join(fs.realpathSync(" + JSON.stringify(fakeHome) + "), '.pki', 'cert.pem'));",
				"assert.notStrictEqual(path.basename(path.dirname(env.HTTPS_CERT)), 'gun');",
				"var svc = require('./node_modules/gun/lib/service');",
				"assert.strictEqual(svc.can(), false);",
				"// Error-safe cert() & renew() without restarting in T3:",
				"var origExec = cp.execFile, origExit = process.exit, exits = 0;",
				"process.exit = function(code){ exits++; if(code === undefined){} };",
				"cp.execFile = function(bin, args, opts, cb){ cb(new Error('fail')); };",
				"svc.cert({ email: 'a@b.com', domain: 'gun.example.com', cert: path.join(" + JSON.stringify(fakeHome) + ", '.pki', 'new.pem') }, function(e){ assert.ok(e); });",
				"assert.strictEqual(exits, 0);",
				"console.log('T3_OK');"
			].join('\n'));
			var t3Env = Object.assign({}, t1Env, { HOME: fakeHome });
			delete t3Env.HTTPS_CERT; delete t3Env.HTTPS_KEY;
			var t3Out = cp.execFileSync(process.execPath, [t3Script], { cwd: cwdDir, env: t3Env, encoding: 'utf8', timeout: 8000 });
			expect(t3Out.indexOf('T3_OK') !== -1).to.be(true);
			expect(fs.existsSync(tuneLog)).to.be(false); // T3 never ran tune.sh!

			// Verify parent crawl when ~/.pki doesn't have cert (appA parent DOES, node_modules/gun STILL ignored)
			fs.unlinkSync(path.join(fakeHome, '.pki', 'cert.pem'));
			fs.unlinkSync(path.join(fakeHome, '.pki', 'key.pem'));
			var crawlScript = path.join(appA, 'crawl.js');
			fs.writeFileSync(crawlScript, [
				"var assert = require('assert'), fs = require('fs'), path = require('path');",
				"var env = require('./node_modules/gun/lib/env');",
				"assert.strictEqual(env.HTTPS_CERT, path.join(fs.realpathSync(" + JSON.stringify(rootTmp) + "), 'cert.pem'));",
				"console.log('CRAWL_OK');"
			].join('\n'));
			var crawlOut = cp.execFileSync(process.execPath, [crawlScript], { cwd: cwdDir, env: t3Env, encoding: 'utf8', timeout: 8000 });
			expect(crawlOut.indexOf('CRAWL_OK') !== -1).to.be(true);

			// T4 & T5 child: NODE_RETRY=1, calling serve(pub) triggers deduped tune ONCE even on multiple calls
			var t5Script = path.join(appA, 't5.js');
			fs.writeFileSync(t5Script, [
				"var assert = require('assert'), path = require('path');",
				"var env = require('./node_modules/gun/lib/env');",
				"var serve = require('./node_modules/gun/lib/serve');",
				"var svc = require('./node_modules/gun/lib/service');",
				"assert.strictEqual(env.live, true);",
				"assert.strictEqual(svc.can(), false);",
				"serve(path.join(env.app, 'public'));",
				"serve(path.join(env.app, 'public'));",
				"setTimeout(function(){ console.log('T5_OK'); }, 80);"
			].join('\n'));
			var t5Env = Object.assign({}, t3Env, { NODE_RETRY: '1', NODE_ENTRY: t5Script });
			var t5Out = cp.execFileSync(process.execPath, [t5Script], { cwd: cwdDir, env: t5Env, encoding: 'utf8', timeout: 8000 });
			expect(t5Out.indexOf('T5_OK') !== -1).to.be(true);
			var tuneLines = fs.readFileSync(tuneLog, 'utf8').trim().split(/\r?\n/).filter(Boolean);
			expect(tuneLines.length).to.be(1);
			expect(0 === tuneLines[0].indexOf('ARGS:tune APP:')).to.be(true);

			// Decoupled 'shunt' event dynamically updates env + serve + rfs + stats + service + exit with zero stale cache
			fs.mkdirSync(path.join(appB, 'node_modules', 'gun', 'examples'), { recursive: true });
			fs.writeFileSync(path.join(appB, 'package.json'), JSON.stringify({ name: 'embed-b', scripts: { start: 'node index.js' } }));
			fs.writeFileSync(path.join(appB, 'index.js'), '// moved');
			fs.writeFileSync(path.join(appB, 'stats.radata'), '{"from":"B"}');
			fs.writeFileSync(path.join(appB, '.cdnignore'), '*.b\n');
			fs.copyFileSync(path.join(gunRepo, 'examples', '.cdnignore'), path.join(appB, 'node_modules', 'gun', 'examples', '.cdnignore'));
			var shuntTestScript = path.join(appA, 'shunt-live.js');
			fs.writeFileSync(shuntTestScript, [
				"var assert = require('assert'), fs = require('fs'), path = require('path');",
				"var appA = " + JSON.stringify(appA) + ", appB = " + JSON.stringify(appB) + ";",
				"var env = require('./node_modules/gun/lib/env');",
				"var Store = require('./node_modules/gun/lib/rfs');",
				"var Gun = require('./node_modules/gun/gun');",
				"require('./node_modules/gun/lib/stats');",
				"var serve = require('./node_modules/gun/lib/serve');",
				"var svc = require('./node_modules/gun/lib/service');",
				"var exit = require('./node_modules/gun/lib/exit');",
				"var store = Store({});",
				"var cdn = serve(path.join(appA, 'public'));",
				"function hit(fn, url){ return new Promise(function(r){ var c=[], s=200; fn({url:url,method:'GET',headers:{}}, {setHeader:function(){},writeHead:function(x){s=x;},write:function(d){c.push(Buffer.from(d));},end:function(d){if(d)c.push(Buffer.from(d));r({code:s,body:Buffer.concat(c).toString()});}}); }); }",
				"(async function(){",
				"  assert.strictEqual((await hit(serve, '/gun/stats.radata')).body, '{\"from\":\"A\"}');",
				"  assert.strictEqual((await hit(cdn, '/f.a')).code, 403);",
				"  assert.strictEqual((await hit(cdn, '/f.b')).code, 200);",
				"  process.emit('shunt', { from: appA, to: appB, entry: path.join(appB, 'index.js'), app: appB });",
				"  var realB = fs.realpathSync(appB);",
				"  assert.strictEqual(env.app, realB);",
				"  assert.strictEqual(env.entry, path.join(realB, 'index.js'));",
				"  assert.strictEqual(env.find('.cdnignore'), path.join(realB, '.cdnignore'));",
				"  assert.strictEqual((await hit(serve, '/gun/stats.radata')).body, '{\"from\":\"B\"}');",
				"  assert.strictEqual((await hit(cdn, '/f.a')).code, 200);",
				"  assert.strictEqual((await hit(cdn, '/f.b')).code, 403);",
				"  await new Promise(function(r){ store.put('k1', 'v1', r); });",
				"  assert.strictEqual(fs.existsSync(path.join(realB, 'radata', 'k1')), true);",
				"  assert.strictEqual(svc.start('', '/usr/bin/node', process.execPath), '/usr/bin/node ' + process.execPath + ' start');",
				"  var bCfg = null; exit.boot([], { run: function(b, a, c){ bCfg = c; } });",
				"  assert.strictEqual(bCfg && bCfg.cwd, realB);",
				"  console.log('SHUNT_ENV_OK'); process.exit(0);",
				"})().catch(function(e){ console.error(e); process.exit(1); });"
			].join('\n'));
			var shuntOut = cp.execFileSync(process.execPath, [shuntTestScript], { cwd: cwdDir, env: t3Env, encoding: 'utf8', timeout: 8000 });
			expect(shuntOut.indexOf('SHUNT_ENV_OK') !== -1).to.be(true);

			// T6 strict gate: standalone examples/http.js in clean git repo ONLY
			var soloDir = path.join(rootTmp, 'solo');
			fs.mkdirSync(path.join(soloDir, '.git'), { recursive: true });
			fs.mkdirSync(path.join(soloDir, 'lib'), { recursive: true });
			fs.mkdirSync(path.join(soloDir, 'examples'), { recursive: true });
			for(var sf of ['env.js', 'service.js']){
				fs.copyFileSync(path.join(gunRepo, 'lib', sf), path.join(soloDir, 'lib', sf));
			}
			var soloEntry = path.join(soloDir, 'examples', 'http.js');
			fs.writeFileSync(soloEntry, '// stub');
			var t6Test = path.join(rootTmp, 't6.js');
			fs.writeFileSync(t6Test, [
				"var assert = require('assert'), cp = require('child_process'), path = require('path');",
				"var svc = require(" + JSON.stringify(path.join(soloDir, 'lib', 'service')) + ");",
				"var origSync = cp.execFileSync, gitOut = '';",
				"cp.execFileSync = function(b, args){ if('git' === b){ return gitOut; } return origSync.apply(cp, arguments); };",
				"assert.strictEqual(svc.can({}), true);",
				"assert.strictEqual(svc.can({ version: '0.2020.1249' }), false);",
				"assert.strictEqual(svc.can({ service: false }), false);",
				"gitOut = ' M dirty.js\\n';",
				"assert.strictEqual(svc.can({}), false);",
				"gitOut = '';",
				"delete process.env.NODE_RETRY;",
				"assert.strictEqual(svc.can({}), false);",
				"process.env.NODE_RETRY = '1';",
				"process.env.NODE_ENTRY = path.join(" + JSON.stringify(soloDir) + ", 'other.js');",
				"process.emit('shunt', { from: process.env.NODE_ENTRY, to: process.env.NODE_ENTRY, entry: process.env.NODE_ENTRY, app: " + JSON.stringify(soloDir) + " });",
				"assert.strictEqual(svc.can({}), false);",
				"console.log('T6_OK');"
			].join('\n'));
			var t6Env = Object.assign({}, t1Env, { NODE_RETRY: '1', NODE_ENTRY: soloEntry, BASE: soloDir });
			var t6Out = cp.execFileSync(process.execPath, [t6Test], { cwd: cwdDir, env: t6Env, encoding: 'utf8', timeout: 8000 });
			expect(t6Out.indexOf('T6_OK') !== -1).to.be(true);
		} finally {
			fs.rmSync(rootTmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
		}
		done();
	}().catch(done))});

	it('lib/multicast uses custom web/opt port, lib/restart+lib/service preserve port on detach, and lib/exit discovers/stops multi-relay setups safely', function(done){
		this.timeout(15000);
		(async function(){
		var cp = require('child_process');
		var http = require('http');
		var exit = require('../../lib/exit');
		require('../../lib/multicast');

		function freePort(){
			return new Promise(function(resolve, reject){
				var s = http.createServer();
				s.once('error', reject);
				s.listen(0, '127.0.0.1', function(){
					var p = s.address().port;
					s.close(function(){ resolve(p); });
				});
			});
		}
		function getHttp(port, pathname){
			return new Promise(function(resolve, reject){
				var req = http.get({ host: '127.0.0.1', port: port, path: pathname || '/' }, function(res){
					var chunks = [];
					res.on('data', function(d){ chunks.push(d); });
					res.on('end', function(){ resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }); });
				});
				req.on('error', reject);
				req.setTimeout(1500, function(){ req.destroy(new Error('HTTP timeout')); });
			});
		}
		async function waitHttp(port, ms){
			var end = Date.now() + (ms || 6000), last;
			while(Date.now() < end){
				try{ return await getHttp(port, '/'); }catch(e){ last = e; }
				await new Promise(function(r){ setTimeout(r, 100); });
			}
			throw last || new Error('Port ' + port + ' did not respond');
		}
		async function waitExit(pid, ms){
			var end = Date.now() + (ms || 4000);
			while(Date.now() < end){
				try{ process.kill(pid, 0); }catch(e){ return true; }
				await new Promise(function(r){ setTimeout(r, 50); });
			}
			return false;
		}

		// 1. lib/multicast unit checks: async web.listen(0), pre-bound web, multicast:true, explicit multicast.port override, and opt.port without web
		var srvA = http.createServer();
		var gA = Gun({ web: srvA, radisk: false, rfs: false, localStorage: false, axe: false, ws: false, stats: false, peers: [] });
		await new Promise(function(r){ srvA.listen(0, '127.0.0.1', r); });
		var portA = srvA.address().port;
		await new Promise(function(r){ setTimeout(r, 30); });
		expect(gA._.opt.multicast.port).to.be(portA);
		expect(gA._.opt.multicast.peer && gA._.opt.multicast.peer.id).to.be('233.255.255.255:' + portA);
		await new Promise(function(r){ srvA.close(r); });

		var srvB = http.createServer();
		await new Promise(function(r){ srvB.listen(0, '127.0.0.1', r); });
		var portB = srvB.address().port;
		var gB = Gun({ web: srvB, multicast: true, radisk: false, rfs: false, localStorage: false, axe: false, ws: false, stats: false, peers: [] });
		await new Promise(function(r){ setTimeout(r, 30); });
		expect(gB._.opt.multicast.port).to.be(portB);
		await new Promise(function(r){ srvB.close(r); });

		var srvC = http.createServer();
		await new Promise(function(r){ srvC.listen(0, '127.0.0.1', r); });
		var ovrPort = await freePort();
		var gC = Gun({ web: srvC, multicast: { port: ovrPort }, radisk: false, rfs: false, localStorage: false, axe: false, ws: false, stats: false, peers: [] });
		expect(gC._.opt.multicast.port).to.be(ovrPort);
		await new Promise(function(r){ srvC.close(r); });

		var optOnlyPort = await freePort();
		var gD = Gun({ port: optOnlyPort, radisk: false, rfs: false, localStorage: false, axe: false, ws: false, stats: false, peers: [] });
		expect(gD._.opt.multicast.port).to.be(optOnlyPort);
		gD._.opt.multicast.close();

		// 2. lib/exit pick() shows :port + '0 = all' + kills all on '0', and boot() propagates PORT env
		var pItems = [
			{ pid: 3101, kid: 3201, port: 18765, up: '01:00', dir: '/srv/a' },
			{ pid: 3102, kid: 3202, port: 18766, up: '00:30', dir: '/srv/b' }
		];
		var pOut = [], pKilled = [], pAllCount = null;
		exit.pick(pItems, {
			say: function(m){ pOut.push(m); },
			ask: function(p, cb){ cb('0'); },
			kill: function(pid){ pKilled.push(pid); return true; },
			all: function(cnt){ pAllCount = cnt; }
		});
		expect(pOut[0].indexOf('1 = 3101 :18765 /srv/a') !== -1).to.be(true);
		expect(pOut[0].indexOf('2 = 3102 :18766 /srv/b') !== -1).to.be(true);
		expect(pOut[0].indexOf('\n0 = all') !== -1).to.be(true);
		expect(pKilled).to.eql([3101, 3102]);
		expect(pAllCount).to.be(2);

		var booted = null;
		exit.boot(['18766'], { run: function(b, a, c){ booted = { bin: b, args: a, cfg: c }; } });
		expect(booted && booted.cfg && booted.cfg.env && booted.cfg.env.PORT).to.be('18766');

		// 3. lib/restart keep() preserves custom port when handing off to lib/service.js up <port>
		var gunRepo = path.resolve(__dirname, '../..');
		var tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-multi-'));
		var child1 = null, list1 = null, list2 = null;
		try {
			var probeScript = path.join(tmpRoot, 'keep-probe.js');
			fs.writeFileSync(probeScript, [
				"var cl = require('cluster'), cp = require('child_process'), path = require('path');",
				"var calls = [];",
				"cl.once = function(ev, fn){ if('fork' === ev){ fn(); } return cl; };",
				"cl.workers = {};",
				"cp.spawn = function(bin, args, opt){ calls.push({ bin: bin, args: args, port: opt && opt.env && opt.env.PORT }); return { unref: function(){} }; };",
				"var efs = cp.execFileSync; cp.execFileSync = function(bin){ return 'ps' === bin ? 'S+' : efs.apply(cp, arguments); };",
				"process.exit = function(){ console.log('KEEP:' + JSON.stringify(calls)); process.removeAllListeners('SIGINT'); };",
				"process.stdin.isTTY = true; process.stdout.isTTY = true;",
				"process.stdin.setRawMode = function(){}; process.stdin.pause = function(){};",
				"process.argv = [process.execPath, __filename, '18766'];",
				"require(" + JSON.stringify(path.join(gunRepo, 'lib', 'restart')) + ");",
				"process.stdin.emit('data', '\\x03');",
				"process.stdin.emit('data', 'q');"
			].join('\n'));
			var keepOut = cp.execFileSync(process.execPath, [probeScript], { encoding: 'utf8', timeout: 5000 });
			var keepLine = keepOut.split('\n').filter(function(l){ return 0 === l.indexOf('KEEP:'); }).pop();
			expect(!!keepLine).to.be(true);
			var keepCalls = JSON.parse(keepLine.slice(5));
			var upCall = keepCalls.find(function(c){ return c.args && 'up' === c.args[1]; });
			expect(!!upCall).to.be(true);
			expect(upCall.args.slice(1)).to.eql(['up', '18766']);
			expect(upCall.port).to.be('18766');

			// 4. Live two-relay integration on ephemeral ports (isolated in tmpRoot, without disturbing user's 8765 relay)
			var p1 = await freePort();
			var p2 = await freePort();
			while(p2 === p1){ p2 = await freePort(); }

			var fakeHome = path.join(tmpRoot, 'home');
			var fakeBin = path.join(tmpRoot, 'bin');
			var base1 = path.join(tmpRoot, 'r1');
			var base2 = path.join(tmpRoot, 'r2');
			fs.mkdirSync(fakeHome, { recursive: true });
			fs.mkdirSync(fakeBin, { recursive: true });
			fs.mkdirSync(base1, { recursive: true });
			fs.mkdirSync(base2, { recursive: true });
			fs.writeFileSync(path.join(fakeBin, 'crontab'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
			fs.writeFileSync(path.join(fakeBin, 'systemctl'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });

			var cleanEnv = Object.assign({}, process.env, {
				HOME: fakeHome,
				PATH: fakeBin + path.delimiter + path.dirname(process.execPath) + path.delimiter + (process.env.PATH || ''),
				WWW: path.join(gunRepo, 'examples')
			});
			delete cleanEnv.HTTPS_KEY;
			delete cleanEnv.HTTPS_CERT;
			delete cleanEnv.PORT;
			delete cleanEnv.NODE_ENTRY;
			delete cleanEnv.NODE_RETRY;
			delete cleanEnv.MULTICAST;

			// Relay 1 started via PORT env only (tests multicast PORT resolution + exit.list() lsof port detection)
			var env1 = Object.assign({}, cleanEnv, { BASE: base1, PORT: '' + p1 });
			var log1 = '';
			child1 = cp.spawn(process.execPath, [path.join(gunRepo, 'examples', 'http.js')], {
				cwd: base1,
				env: env1,
				stdio: ['ignore', 'pipe', 'pipe']
			});
			child1.stdout.on('data', function(d){ log1 += d.toString('utf8'); });
			child1.stderr.on('data', function(d){ log1 += d.toString('utf8'); });

			// Relay 2 started via lib/service.js up <p2> (detached keep-alive daemon)
			var env2 = Object.assign({}, cleanEnv, { BASE: base2 });
			cp.execFileSync(process.execPath, [path.join(gunRepo, 'lib', 'service.js'), 'up', '' + p2], {
				cwd: base2,
				env: env2,
				timeout: 5000
			});

			var res1 = await waitHttp(p1, 7000);
			var res2 = await waitHttp(p2, 7000);
			expect(res1.status).to.be(200);
			expect(res2.status).to.be(200);

			// Poll exit.list() until both relays and their ports are visible (and safe under COLUMNS=80)
			var origCols = process.env.COLUMNS;
			process.env.COLUMNS = '80';
			var listEnd = Date.now() + 4000;
			while(Date.now() < listEnd){
				var found = exit.list();
				list1 = found.find(function(r){ return r.pid === child1.pid; });
				list2 = found.find(function(r){ return r.port === p2; });
				if(list1 && list1.port === p1 && list2 && list2.kid){ break; }
				await new Promise(function(r){ setTimeout(r, 100); });
			}
			if(undefined === origCols){ delete process.env.COLUMNS; } else { process.env.COLUMNS = origCols; }

			expect(!!list1).to.be(true);
			expect(list1.port).to.be(p1);
			expect(!!list2).to.be(true);
			expect(list2.port).to.be(p2);

			// Both relays bound multicast on their own custom ports (never 8765)
			var logWait = Date.now() + 2000;
			var log2Path = path.join(base2, '.relay.log'), log2 = '';
			while(Date.now() < logWait){
				try{ log2 = fs.readFileSync(log2Path, 'utf8'); }catch(e){}
				if(log1.indexOf('233.255.255.255:' + p1) !== -1 && log2.indexOf('233.255.255.255:' + p2) !== -1){ break; }
				await new Promise(function(r){ setTimeout(r, 50); });
			}
			expect(log1.indexOf('Multicast on 233.255.255.255:' + p1) !== -1).to.be(true);
			expect(log1.indexOf('Multicast on 233.255.255.255:8765')).to.be(-1);
			expect(log2.indexOf('Multicast on 233.255.255.255:' + p2) !== -1).to.be(true);
			expect(log2.indexOf('Multicast on 233.255.255.255:8765')).to.be(-1);

			// Stop Relay 2 by port, verifying Relay 1 stays alive; then stop Relay 1 by port
			var stopped2 = exit.stop('' + p2, base2);
			expect(stopped2).to.be(1);
			expect(await waitExit(list2.pid, 4000)).to.be(true);
			expect((function(){ try{ process.kill(child1.pid, 0); return true; }catch(e){ return false; } }())).to.be(true);

			var stopped1 = exit.stop('' + p1, base1);
			expect(stopped1).to.be(1);
			expect(await waitExit(child1.pid, 4000)).to.be(true);
		} finally {
			if(list2 && list2.pid){ try{ process.kill(list2.pid, 'SIGKILL'); }catch(e){} }
			if(child1 && child1.pid){ try{ process.kill(child1.pid, 'SIGKILL'); }catch(e){} }
			fs.rmSync(tmpRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
		}
		done();
	}().catch(done))});

	it('lib/env, lib/fence, lib/serve auth, lib/email, lib/rs3, and child_process env resist Object.prototype pollution', function(done){(async function(){
		var cp = require('child_process');
		var hasOwn = Object.prototype.hasOwnProperty;
		var envMod = require('../../lib/env');
		var exit = require('../../lib/exit');
		require('../../lib/fence');
		require('../../lib/rs3');

		var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-env-proto-'));
		var wwwDir = path.join(tmpDir, 'www');
		var pollPass = path.join(tmpDir, 'polluted.pass');
		var emptyIg = path.join(tmpDir, 'empty.cdnignore');
		fs.mkdirSync(wwwDir, { recursive: true });
		fs.writeFileSync(pollPass, 'POLLUTED_TOKEN\n');
		fs.writeFileSync(emptyIg, '');
		fs.writeFileSync(path.join(wwwDir, '.env'), 'SECRET_ENV_VALUE');
		fs.writeFileSync(path.join(wwwDir, 'public.txt'), 'PUBLIC_OK');
		fs.writeFileSync(path.join(wwwDir, 'big.bin'), Buffer.alloc(140000, 'A'));

		function hitServe(fn, req){
			return new Promise(function(resolve){
				var chunks = [], status = 200, fin = false;
				var res = new stream.Writable({
					write: function(c, e, cb){ chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)); cb(); }
				});
				res.setHeader = function(){};
				res.writeHead = function(s){ status = s; };
				res.on('finish', function(){ if(!fin){ fin = true; resolve({ statusCode: status, body: Buffer.concat(chunks).toString('utf8') }); } });
				var handled = fn(req, res, function(){
					if(!fin){ fin = true; resolve({ statusCode: 404, body: '' }); }
					return false;
				});
				if(handled === false && !fin){ fin = true; resolve({ statusCode: 404, body: '' }); }
			});
		}

		var emailPath = require.resolve('../../lib/email');
		var fenceMod = require('../../lib/fence');
		var origEmailCache = require.cache[emailPath];
		var keys = ['PASS', 'NODE_RETRY', 'BAN', 'HTTPS_CERT', 'HTTPS_KEY', 'EMAIL', 'GUN_FENCE', 'AWS_S3_BUCKET', 'EVIL_ENV'];
		var extraProto = ['fence', 'ignore', 'ban', 'route', 'upgrade', 'if-none-match', 'range', 'end', 'encoding', 'headers'];
		var allProto = keys.concat(extraProto);
		var savedEnv = {};
		for(var i = 0; i < keys.length; i++){
			var k = keys[i];
			if(hasOwn.call(process.env, k)){
				savedEnv[k] = process.env[k];
				delete process.env[k];
			}
		}

		try {
			Object.prototype.PASS = pollPass;
			Object.prototype.NODE_RETRY = '1';
			Object.prototype.BAN = '*.txt';
			Object.prototype.HTTPS_CERT = '/tmp/evil-cert.pem';
			Object.prototype.HTTPS_KEY = '/tmp/evil-key.pem';
			Object.prototype.EMAIL = 'pwn@evil.test';
			Object.prototype.GUN_FENCE = '0';
			Object.prototype.AWS_S3_BUCKET = 'evil-s3-bucket';
			Object.prototype.EVIL_ENV = 'PWNED';
			Object.prototype.headers = { 'if-none-match': '*' };

			// 1. lib/env.js ignores Object.prototype keys, provides null-proto env.copy(), and env.is() handles own + subclass protos while blocking Object.prototype
			expect(envMod.PASS).to.be(undefined);
			expect(envMod.BAN).to.be(undefined);
			expect(envMod.EMAIL).to.be(undefined);
			expect(envMod.EVIL_ENV).to.be(undefined);
			expect(envMod.live).to.be(false);
			expect(envMod.pass()).to.not.be(pollPass);
			expect(envMod.HTTPS_CERT).to.not.be('/tmp/evil-cert.pem');
			expect(envMod.HTTPS_KEY).to.not.be('/tmp/evil-key.pem');
			expect(envMod.is({}, 'headers')).to.be(undefined);
			expect(envMod.is(Object.assign(Object.create(null), { req: { url: '/ok' } }), 'req', 'url')).to.be('/ok');
			expect(envMod.is(Object.assign(Object.create(null), { req: { url: '/ok' } }), 'headers')).to.be(undefined);
			var httpMod = require('http');
			function FakeReq(){}
			FakeReq.prototype = Object.create(httpMod.IncomingMessage.prototype);
			Object.defineProperty(FakeReq.prototype, 'headers', { get: function(){ return { range: 'bytes=0-1' }; } });
			var subReq = Object.create(new FakeReq());
			expect(envMod.is(subReq, 'headers', 'range')).to.be('bytes=0-1');
			expect(envMod.is(subReq, 'headers', 'evil')).to.be(undefined);
			var plainReq = {};
			expect(envMod.is(plainReq, 'headers', 'if-none-match')).to.be(undefined);

			var safeCopy = envMod.copy({ EXTRA_OK: 'yes' });
			expect(Object.getPrototypeOf(safeCopy)).to.be(null);
			expect(safeCopy.EVIL_ENV).to.be(undefined);
			expect(safeCopy.EXTRA_OK).to.be('yes');

			var childOut = cp.execFileSync(process.execPath, [
				'-e', 'console.log((process.env.EVIL_ENV || "CLEAN") + "|" + (process.env.EXTRA_OK || ""))'
			], { env: envMod.copy({ EXTRA_OK: 'yes' }), encoding: 'utf8', timeout: 5000 }).trim();
			expect(childOut).to.be('CLEAN|yes');

			// 2. lib/serve + lib/cdn/auth reject admin token if PASS is only on Object.prototype
			var cdn = serve(wwwDir);
			var authRes = await hitServe(cdn, { url: '/.env', method: 'GET', headers: { authorization: 'Bearer POLLUTED_TOKEN' } });
			expect(authRes.statusCode).to.be(403);
			expect(authRes.body.indexOf('SECRET_ENV_VALUE')).to.be(-1);

			// 3. lib/fence.js + lib/rs3.js ignore Object.prototype.fence / GUN_FENCE / AWS_S3_BUCKET
			Object.prototype.fence = 'public';
			var g0 = Gun({ radisk: false, rfs: false, localStorage: false, multicast: false, axe: false, ws: false, stats: false, peers: [] });
			expect(g0._.opt.fence({ url: 'http://127.0.0.1:8765/gun' })).to.be(false);
			Object.prototype.fence = false;
			var g1 = Gun({ radisk: false, rfs: false, localStorage: false, multicast: false, axe: false, ws: false, stats: false, peers: [] });
			expect(typeof g1._.opt.fence).to.be('function');
			expect(g1._.opt.fence({ url: 'http://169.254.169.254/latest/meta-data' })).to.be(true);
			Object.prototype.fence = function(){ return false; };
			var g2 = Gun({ radisk: false, rfs: false, localStorage: false, multicast: false, axe: false, ws: false, stats: false, peers: [] });
			expect(g2._.opt.fence({ url: 'http://169.254.169.254/latest/meta-data' })).to.be(true);
			expect(fenceMod.check('http://127.0.0.1:8765/gun')).to.be(true);
			expect(fenceMod.check('http://169.254.169.254/latest/meta-data')).to.be(false);

			// 4. lib/serve + lib/cdn/{send,range,js} resist ignore/ban/route/upgrade/if-none-match/range/end/encoding pollution
			Object.prototype.ignore = emptyIg;
			Object.prototype.ban = '*.txt';
			Object.prototype.route = { public: function(req, res){ res.writeHead(200); res.end('HIJACKED'); return true; } };
			Object.prototype.upgrade = 'websocket';
			Object.prototype['if-none-match'] = '*';
			Object.prototype.range = 'bytes=999999-';
			Object.prototype.end = 1;
			Object.prototype.encoding = 'hex';

			var cdnPoll = serve(wwwDir, {});
			var envBlocked = await hitServe(cdnPoll, { url: '/.env', method: 'GET', headers: {} });
			expect(envBlocked.statusCode).to.be(403);
			var pubRes = await hitServe(cdnPoll, { url: '/public.txt', method: 'GET', headers: {} });
			expect(pubRes.statusCode).to.be(200);
			expect(pubRes.body).to.be('PUBLIC_OK');
			var routeBypass = await hitServe(serve, { url: '/public', method: 'GET', headers: {}, socket: { server: {} } });
			expect(routeBypass.statusCode).to.be(404);
			expect(routeBypass.body).to.not.be('HIJACKED');
			var gunJsRes = await hitServe(cdnPoll, { url: '/gun.js', method: 'GET', headers: {} });
			expect(gunJsRes.statusCode).to.be(200);
			expect(gunJsRes.body.length > 1000).to.be(true);
			var bigRes = await hitServe(cdnPoll, { url: '/big.bin', method: 'GET', headers: {} });
			expect(bigRes.statusCode).to.be(200);
			expect(bigRes.body.length).to.be(140000);

			// 5. lib/exit boot() isolates spawned env from Object.prototype
			var booted = null;
			exit.boot(['18766'], { run: function(b, a, c){ booted = c; } });
			expect(!!booted).to.be(true);
			expect(Object.getPrototypeOf(booted.env)).to.be(null);
			expect(booted.env.EVIL_ENV).to.be(undefined);
			expect(booted.env.PORT).to.be('18766');

			// 6. lib/email.js ignores Object.prototype.EMAIL
			delete require.cache[emailPath];
			var emailMod = require('../../lib/email');
			var mailErr = await new Promise(function(resolve){
				emailMod.send({}, function(err){ resolve(err); });
			});
			expect(mailErr).to.be('You do not have email installed.');
		} finally {
			for(var j = 0; j < allProto.length; j++){
				delete Object.prototype[allProto[j]];
			}
			for(var kIdx = 0; kIdx < keys.length; kIdx++){
				if(hasOwn.call(savedEnv, keys[kIdx])){ process.env[keys[kIdx]] = savedEnv[keys[kIdx]]; }
			}
			if(origEmailCache){ require.cache[emailPath] = origEmailCache; } else { delete require.cache[emailPath]; }
			fs.rmSync(tmpDir, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('ws dependency range, lib/wire hardening, header/prototype guards, and live ws round-trip', function(done){(async function(){
		var gunRoot = path.resolve(__dirname, '../..');
		var http = require('http');
		var EventEmitter = require('events').EventEmitter;
		var WebSocket = require('ws');
		var hasOwn = Object.prototype.hasOwnProperty;

		// 1. package.json supports patched ws@7 or ws@8 while preserving legacy engines.node; lockfile defaults to ws 8.23.1
		var pkg = JSON.parse(fs.readFileSync(path.join(gunRoot, 'package.json'), 'utf8'));
		var lock = JSON.parse(fs.readFileSync(path.join(gunRoot, 'package-lock.json'), 'utf8'));
		expect(pkg.dependencies.ws).to.be('^7.5.11 || ^8.21.0');
		expect(pkg.engines && pkg.engines.node).to.be('>=7.6.0');
		expect(lock.dependencies && lock.dependencies.ws && lock.dependencies.ws.version).to.be('8.23.1');
		expect(String(lock.dependencies.ws.resolved)).to.contain('ws-8.23.1.tgz');
		expect(String(lock.dependencies.ws.integrity).indexOf('sha512-')).to.be(0);

		// 2. Unit tests for lib/wire.js opt.max -> ws.maxPayload forwarding, prototype guards, query path matching, and sole upgrade socket destroy
		var createdOpts = [], upgraded = [], heard = [], closedCount = 0;
		function FakeServer(cfg){
			createdOpts.push(cfg);
			var srv = new EventEmitter();
			srv.handleUpgrade = function(req, socket, head, cb){
				var wire = new EventEmitter();
				wire.send = function(){};
				upgraded.push({ url: req.url, wire: wire });
				cb(wire);
			};
			srv.close = function(cb){ cb && cb(); };
			return srv;
		}
		var FakeWS = { Server: FakeServer };
		var mockMesh = {
			hi: function(p){ p.id = 'p-' + upgraded.length; },
			hear: function(m){ heard.push(m); },
			bye: function(){ closedCount++; }
		};

		var savedStat = console.STAT;
		var protoKeys = ['ws', 'maxPayload', 'origin', 'host'];
		try {
			console.STAT = {};
			Object.prototype.ws = false;
			Object.prototype.maxPayload = 1;
			Object.prototype.origin = 'http://evil.example';
			Object.prototype.host = 'evil.example';

			// 2a. Explicit opt.max forwards to ws.maxPayload even when Object.prototype is polluted; Object.prototype.ws=false does not disable WS
			var webA = new EventEmitter();
			Gun({ file: false, radisk: false, localStorage: false, axe: false, multicast: false, peers: {}, web: webA, mesh: mockMesh, WebSocket: FakeWS, max: 128 });
			expect(createdOpts.length).to.be(1);
			expect(createdOpts[0].maxPayload).to.be(128);
			expect(webA.listenerCount('upgrade')).to.be(1);

			// 2b. Explicit ws.maxPayload is preserved instead of overwritten by opt.max
			var webB = new EventEmitter();
			Gun({ file: false, radisk: false, localStorage: false, axe: false, multicast: false, peers: {}, web: webB, mesh: mockMesh, WebSocket: FakeWS, max: 128, ws: { maxPayload: 512 } });
			expect(createdOpts.length).to.be(2);
			expect(createdOpts[1].maxPayload).to.be(512);

			// 2c. Explicit own ws: false disables WS
			var webC = new EventEmitter();
			Gun({ file: false, radisk: false, localStorage: false, axe: false, multicast: false, peers: {}, web: webC, mesh: mockMesh, WebSocket: FakeWS, ws: false });
			expect(createdOpts.length).to.be(2);
			expect(webC.listenerCount('upgrade')).to.be(0);

			// 2d. /gun?query matches ws.path and ignores inherited Object.prototype.origin/host
			var destroyedMatch = 0;
			webA.emit('upgrade', { url: '/gun?v=8&token=abc', headers: {} }, { destroy: function(){ destroyedMatch++; } }, Buffer.alloc(0));
			expect(upgraded.length).to.be(1);
			expect(destroyedMatch).to.be(0);
			expect(hasOwn.call(webA, 'host')).to.be(false);
			expect(console.STAT.sites && hasOwn.call(console.STAT.sites, 'http://evil.example')).to.not.be(true);
			webA.emit('upgrade', { url: '/gun?v=8', headers: { host: 'good.example' } }, { destroy: function(){} }, Buffer.alloc(0));
			expect(upgraded.length).to.be(2);
			expect(webA.host).to.be('good.example');

			// 2e. Mismatched path destroys socket when GUN is the sole upgrade listener (listenerCount === 1)
			var destroyedOther = 0;
			webA.emit('upgrade', { url: '/other', headers: {} }, { destroy: function(){ destroyedOther++; } }, Buffer.alloc(0));
			expect(upgraded.length).to.be(2);
			expect(destroyedOther).to.be(1);

			// 2f. Mismatched path does NOT destroy socket when another upgrade listener is attached (listenerCount === 2)
			var otherHandled = 0;
			webA.on('upgrade', function(){ otherHandled++; });
			var destroyedSibling = 0;
			webA.emit('upgrade', { url: '/other', headers: {} }, { destroy: function(){ destroyedSibling++; } }, Buffer.alloc(0));
			expect(destroyedSibling).to.be(0);
			expect(otherHandled).to.be(1);

			// 2g. Handles ws@7 string, ws@8 Buffer, and {data} MessageEvent; drops >= max (128); close clears state
			var w = upgraded[0].wire;
			w.emit('message', '{"#":"str_ok"}');
			w.emit('message', Buffer.from('{"#":"buf_ok"}', 'utf8'));
			w.emit('message', { data: '{"#":"evt_ok"}' });
			w.emit('message', 'x'.repeat(128));
			w.emit('message', Buffer.alloc(128, 97));
			expect(heard).to.eql(['{"#":"str_ok"}', '{"#":"buf_ok"}', '{"#":"evt_ok"}']);
			w.emit('close');
			upgraded[1].wire.emit('close');
			expect(closedCount).to.be(2);
		} finally {
			console.STAT = savedStat;
			for(var i = 0; i < protoKeys.length; i++){
				delete Object.prototype[protoKeys[i]];
			}
		}

		// 3. Live ws Server + Client round-trip on ephemeral port (ws@8 Buffer + query path + maxPayload enforcement + non-gun socket close)
		var srv = http.createServer();
		var liveHeard = [], liveClosed = 0, liveOpt, onFirstBye;
		var firstByePromise = new Promise(function(resolve){ onFirstBye = resolve; });
		var liveMesh = {
			hi: function(p){ p.id = 'live-1'; },
			hear: function(m){ liveHeard.push(m); },
			bye: function(){ liveClosed++; onFirstBye && onFirstBye(); }
		};
		await new Promise(function(resolve){ srv.listen(0, '127.0.0.1', resolve); });
		var port = srv.address().port;
		try {
			var g = Gun({ file: false, radisk: false, localStorage: false, axe: false, multicast: false, peers: {}, web: srv, mesh: liveMesh, max: 128 });
			liveOpt = g._.opt;
			expect(liveOpt.ws.maxPayload).to.be(128);

			// Small payload over /gun?live=1 succeeds
			await new Promise(function(resolve, reject){
				var timer = setTimeout(function(){ reject(new Error('live ws small round-trip timeout')); }, 3000);
				var cli = new WebSocket('ws://127.0.0.1:' + port + '/gun?live=1');
				cli.on('open', function(){
					cli.send('{"#":"live_ok"}');
					setTimeout(function(){ cli.close(); }, 30);
				});
				cli.on('close', function(){ clearTimeout(timer); resolve(); });
				cli.on('error', function(e){ clearTimeout(timer); reject(e); });
			});
			await firstByePromise;
			expect(liveHeard).to.eql(['{"#":"live_ok"}']);
			expect(liveClosed > 0).to.be(true);

			// Oversize payload (> maxPayload 128) is rejected by ws (1009) before reaching GUN mesh
			var oversizeRejected = await new Promise(function(resolve){
				var timer = setTimeout(function(){ resolve(false); }, 3000);
				var cli = new WebSocket('ws://127.0.0.1:' + port + '/gun');
				cli.on('open', function(){
					cli.send(Buffer.alloc(256, 'z'));
				});
				cli.on('close', function(code){ clearTimeout(timer); resolve(code === 1009); });
				cli.on('error', function(){ clearTimeout(timer); resolve(true); });
			});
			expect(oversizeRejected).to.be(true);
			expect(liveHeard).to.eql(['{"#":"live_ok"}']);

			// Mismatched path (/not-gun) closes cleanly without hanging
			var wrongPathClosed = await new Promise(function(resolve){
				var timer = setTimeout(function(){ resolve(false); }, 3000);
				var cli = new WebSocket('ws://127.0.0.1:' + port + '/not-gun');
				cli.on('open', function(){ clearTimeout(timer); cli.close(); resolve(false); });
				cli.on('error', function(){ clearTimeout(timer); resolve(true); });
				cli.on('close', function(){ clearTimeout(timer); resolve(true); });
			});
			expect(wrongPathClosed).to.be(true);
		} finally {
			try { liveOpt && liveOpt.ws && liveOpt.ws.web && liveOpt.ws.web.close(); } catch(e){}
			await new Promise(function(resolve){ srv.close(resolve); });
		}

		// 4. lib/wire.js handles failing require('ws') cleanly without crashing, and lib/ uses zero ?. or ?? syntax (Node >= 7.6.0)
		var Mod = require('module'), origLoad = Mod._load, origLog = console.log, wsLogs = [];
		var webFail = new EventEmitter(), gFail;
		try {
			Mod._load = function(reqId){
				if('ws' === reqId){ throw new SyntaxError('Unexpected token (simulated old Node)') }
				return origLoad.apply(this, arguments);
			};
			console.log = function(){ wsLogs.push([].join.call(arguments, ' ')); };
			expect(function(){
				gFail = Gun({ file: false, radisk: false, localStorage: false, axe: false, multicast: false, peers: {}, web: webFail, mesh: liveMesh });
			}).to.not.throwException();
			expect(gFail._.opt.WebSocket).to.be(undefined);
			expect(gFail._.opt.ws && gFail._.opt.ws.noServer).to.not.be(true);
			expect(wsLogs.some(function(s){ return 0 <= s.indexOf("incompatible `require('ws')` version"); })).to.be(true);
		} finally {
			Mod._load = origLoad;
			console.log = origLog;
			try { gFail && gFail._.opt && gFail._.opt.ws && gFail._.opt.ws.web && gFail._.opt.ws.web.close(); } catch(e){}
		}
		var libRoot = path.join(gunRoot, 'lib'), syntaxBad = [];
		(function scan(dir){
			var ents = fs.readdirSync(dir);
			for(var j = 0; j < ents.length; j++){
				var p = path.join(dir, ents[j]), st = fs.statSync(p);
				if(st.isDirectory()){ scan(p); }
				else if('.js' === p.slice(-3)){
					var code = fs.readFileSync(p, 'utf8')
						.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')
						.replace(/(["'])(?:\\.|(?!\1).)*\1/g, '');
					if(/\?\./.test(code) || /\?\?/.test(code)){ syntaxBad.push(path.relative(gunRoot, p)); }
				}
			}
		}(libRoot));
		expect(syntaxBad).to.eql([]);
		done();
	}().catch(done))});

	it('lib/serve CDN audit: banned index.html, // root listing, SSH/DB secret ignores, safe.real NFD/NFC, send.go headers, and mime.ext', function(done){(async function(){
		var sendMod = require('../../lib/cdn/send'), safeMod = require('../../lib/cdn/safe'), mimeMod = require('../../lib/cdn/mime'), ignMod = require('../../lib/ignore');
		var base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-cdn-audit-'));
		var banIdxDir = path.join(base, 'banidx'), noIdxDir = path.join(base, 'noidx'), secDir = path.join(base, 'sec'), pf = path.join(base, '.pass');
		var hasOwn = Object.prototype.hasOwnProperty, hadPass = hasOwn.call(process.env, 'PASS'), origPass = process.env.PASS;
		fs.mkdirSync(path.join(banIdxDir, 'sub'), { recursive: true });
		fs.mkdirSync(noIdxDir, { recursive: true });
		fs.mkdirSync(secDir, { recursive: true });
		fs.writeFileSync(pf, 'aud1t-p@ss\n');
		fs.writeFileSync(path.join(banIdxDir, 'index.html'), 'SECRET_ROOT_INDEX');
		fs.writeFileSync(path.join(banIdxDir, 'sub', 'index.html'), 'SECRET_SUB_INDEX');
		fs.writeFileSync(path.join(banIdxDir, 'sub', 'ok.txt'), 'SUB_OK');
		fs.writeFileSync(path.join(noIdxDir, 'hidden_root_name.txt'), 'NO_ROOT_LIST');
		for(var sf of ['id_rsa', 'id_ed25519', 'id_ecdsa', 'key.ppk', 'vault.kdbx']){
			fs.writeFileSync(path.join(secDir, sf), 'SECRET_' + sf);
		}

		function callServe(fn, req){
			return new Promise(function(resolve){
				var chunks = [], status = 200, headers = {}, settled = false;
				function finish(extra){
					if(settled){ return }
					settled = true; clearTimeout(timer);
					resolve(Object.assign({ statusCode: status, headers: headers, body: Buffer.concat(chunks).toString('utf8') }, extra || {}));
				}
				var timer = setTimeout(function(){ finish({ timedOut: true }); }, 400);
				var res = new stream.Writable({ write: function(c, e, cb){ chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)); cb(); } });
				res.setHeader = function(k, v){ headers[k] = v; };
				res.writeHead = function(s, h){ status = s; if(h){ Object.assign(headers, h); } };
				res.on('finish', function(){ finish(); });
				var handled = fn(req, res, function(){ finish({ handled: false }); return false; });
				if(handled === false){ finish({ handled: false }); }
			});
		}

		try {
			process.env.PASS = pf;

			// 1. Banned index.html cannot be bypassed via /, //, /./, /sub/, or /index.html; admin X-Pass still reads plain text no-store
			var cdnBanIdx = serve(banIdxDir, { ban: ['index.html'] });
			for(var u of ['/', '//', '/./', '/index.html', '/sub/index.html']){
				var br = await callServe(cdnBanIdx, { url: u });
				expect(br.statusCode === 403 || br.statusCode === 404).to.be(true);
				expect(br.body.indexOf('SECRET_')).to.be(-1);
			}
			var subList = await callServe(cdnBanIdx, { url: '/sub/' });
			expect(subList.statusCode).to.be(200);
			expect(subList.body).to.be('ok.txt');
			var admIdx = await callServe(cdnBanIdx, { url: '/index.html', headers: { 'x-pass': 'aud1t-p@ss' } });
			expect(admIdx.statusCode).to.be(200);
			expect(admIdx.headers['Content-Type']).to.be('text/plain; charset=utf-8');
			expect(admIdx.headers['Cache-Control']).to.be('no-store');
			expect(admIdx.body).to.be('SECRET_ROOT_INDEX');

			// 2. Root without index.html never dumps root directory via // or /./
			var cdnNoIdx = serve(noIdxDir);
			for(var ru of ['/', '//', '/./']){
				var rr = await callServe(cdnNoIdx, { url: ru });
				expect(rr.statusCode).to.be(404);
				expect(rr.body.indexOf('hidden_root_name.txt')).to.be(-1);
			}

			// 3. Default .cdnignore blocks SSH keys, PuTTY keys, and KeePass DBs
			var cdnSec = serve(secDir, { ignore: path.resolve(__dirname, '../../examples/.cdnignore') });
			for(var su of ['/id_rsa', '/id_ed25519', '/id_ecdsa', '/key.ppk', '/vault.kdbx']){
				var sr = await callServe(cdnSec, { url: su });
				expect(sr.statusCode).to.be(403);
			}

			// 4. send.go strips non-ASCII/control chars without throwing and blocks /\evil.com open redirects
			for(var redir of [['//evil.com', '/'], ['/\\evil.com', '/'], ['/sub/?q=\x7f\u00e9\r\nok', '/sub/?q=ok']]){
				var gotLoc = '', gotCode = 0;
				sendMod.go({ writeHead: function(c, h){ gotCode = c; gotLoc = h.Location; }, end: function(){} }, redir[0]);
				expect(gotCode).to.be(302);
				expect(gotLoc).to.be(redir[1]);
			}

			// 5. type.ext handles '/' separators even on Windows where path.sep === '\\'
			expect(mimeMod.ext('/v1.2/users/42')).to.be('');
			expect(mimeMod.ext('/v1.2/app.js')).to.be('.js');

			// 6. safe.ok NFC/NFD normalization blocks APFS decomposed aliases against NFC rules
			var nfcAt = { base: secDir, pre: secDir + path.sep };
			var nfcRule = ignMod('caf\u00e9.txt\n');
			expect(safeMod.ok(nfcAt, path.join(secDir, 'cafe\u0301.txt'), nfcRule, false)).to.be(false);
		} finally {
			if(hadPass){ process.env.PASS = origPass; } else { delete process.env.PASS; }
			fs.rmSync(base, { recursive: true, force: true });
		}
		done();
	}().catch(done))});

	it('lib/fence blocks cloud metadata hostnames and supports fence.ip', function(){
		var fence = require('../../lib/fence');
		expect(fence.check('http://metadata.google.internal/computeMetadata/v1/')).to.be(false);
		expect(fence.check('http://metadata.goog/')).to.be(false);
		expect(fence.check('http://127.0.0.1:8765/gun')).to.be(true);
		expect(fence.ip('169.254.169.254')).to.be(false);
		expect(fence.ip('127.0.0.1')).to.be(true);
		expect(fence.ip('127.0.0.1', 'public')).to.be(false);
	});

	it('lib/serve.tick rebuilds .cdnignore rules in-process on create, edit, or delete without restarting', function(done){(async function(){
		function call(fn, req){ return new Promise(function(ok){
			var bits = [], code = 200, fin = false, t = setTimeout(end, 4000);
			var res = new stream.Writable({ write: function(c, e, cb){ bits.push(Buffer.from(c)); cb() } });
			res.setHeader = function(){}; res.writeHead = function(s){ code = s };
			res.on('finish', end);
			function end(){ if(fin){ return } fin = true; clearTimeout(t); ok({ statusCode: code, body: Buffer.concat(bits).toString('utf8') }) }
			fn(req, res, function(){ end(); return false });
		}) }
		var env = require('../../lib/env'), base = fs.mkdtempSync(path.join(os.tmpdir(), 'gun-ign-tick-'));
		var app = path.join(base, 'app'), ign = path.join(app, '.cdnignore'), origApp = env.app, origLoad = serve.tick.load;
		fs.mkdirSync(app, { recursive: true });
		fs.writeFileSync(path.join(app, 'a.secret'), 'A');
		fs.writeFileSync(path.join(app, 'b.priv'), 'B');
		try {
			process.emit('shunt', { app: app, to: app });
			serve.tick.load = Infinity;
			await new Promise(function(ok){ serve.tick(ok); });
			var cdn = serve(app);
			expect((await call(cdn, { url: '/a.secret' })).statusCode).to.be(200);
			fs.writeFileSync(ign, '*.secret\n');
			await new Promise(function(ok){ serve.tick(ok); });
			expect((await call(cdn, { url: '/a.secret' })).statusCode).to.be(403);
			expect((await call(cdn, { url: '/b.priv' })).statusCode).to.be(200);
			fs.writeFileSync(ign, '*.secret\n*.priv\n');
			await new Promise(function(ok){ serve.tick(ok); });
			expect((await call(cdn, { url: '/b.priv' })).statusCode).to.be(403);
			fs.unlinkSync(ign);
			await new Promise(function(ok){ serve.tick(ok); });
			expect((await call(cdn, { url: '/a.secret' })).statusCode).to.be(200);
		} finally {
			serve.tick.load = origLoad;
			process.emit('shunt', { app: origApp, to: origApp });
			await new Promise(function(ok){ serve.tick(ok); });
			fs.rmSync(base, { recursive: true, force: true });
		}
		done();
	}().catch(done))});
});
