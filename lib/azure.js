;(function(){
var isW = ('undefined' !== typeof window);
var Gun = isW ? window.Gun : require('../gun');
var mix = (isW && window.RadMix) ? window.RadMix : require('./rfsmix');
var env = !isW ? (function(){ try{ return require('./env'); }catch(e){} }()) : null, u, AZ;

var has = Object.prototype.hasOwnProperty;
var acctRe = /^[a-z0-9]{3,24}$/;
function pick(o, keys){
	if(!o){ return }
	for(var i = 0; i < keys.length; i++){
		var k = keys[i];
		if(has.call(o, k) && o[k]){ return o[k]; }
	}
}
function envAny(keys){ return env ? pick(env, keys) : u; }

var ENV_CONTAINER = ['AZURE_BLOB_CONTAINER_NAME', 'AZURE_BLOB_CONTAINER', 'AZURE_STORAGE_CONTAINER_NAME'];
var ENV_CONN = ['AZURE_STORAGE_CONNECTION_STRING', 'AZURE_BLOB_CONNECTION_STRING'];
var ENV_ACCT = ['AZURE_BLOB_ACCOUNT_NAME', 'AZURE_STORAGE_ACCOUNT_NAME'];
var ENV_KEY = ['AZURE_BLOB_ACCOUNT_KEY', 'AZURE_STORAGE_ACCOUNT_KEY'];
var ENV_PREFIX = ['AZURE_BLOB_PREFIX', 'AZURE_STORAGE_PREFIX'];

Gun.on('create', function(root){
	this.to.next(root);
	var opt = root.opt || {};
	if(false === opt.azure || false === opt.azureBlob){ return }
	var on = opt.azureBlob || opt.azure || envAny(ENV_CONTAINER) || envAny(ENV_CONN);
	if(!on){ return }
	var store = Store(opt);
	if(store){ opt.store = store; }
});

function makeClient(opts, opt){
	if(has.call(opts, 'containerClient') && opts.containerClient){ return opts.containerClient; }
	if(isW){ return }
	if(!AZ){
		try{ AZ = require('@azure/storage-blob'); }
		catch(e){
			console.log("Please `npm install @azure/storage-blob` or add it to your package.json !");
			return;
		}
	}
	var BlobServiceClient = AZ.BlobServiceClient;
	var StorageSharedKeyCredential = AZ.StorageSharedKeyCredential;
	var conn = pick(opts, ['connectionString']) || envAny(ENV_CONN);
	var acct = pick(opts, ['accountName']) || pick(opt, ['accountName']) || envAny(ENV_ACCT);
	var key = pick(opts, ['accountKey']) || pick(opt, ['accountKey']) || envAny(ENV_KEY);
	var aurl = pick(opts, ['accountUrl']);
	var cred = pick(opts, ['credential']);
	var svc;
	if(conn){
		svc = BlobServiceClient.fromConnectionString(conn);
	} else if(acct && key){
		if(!acctRe.test(String(acct))){
			console.error("Invalid Azure accountName:", acct);
			return;
		}
		var url = aurl || ('https://' + acct + '.blob.core.windows.net');
		svc = new BlobServiceClient(url, new StorageSharedKeyCredential(acct, key));
	} else if(aurl){
		svc = new BlobServiceClient(aurl, cred);
	}
	return svc ? svc.getContainerClient(opts.containerName) : u;
}

function Store(opt){
	opt = opt || {};
	opt.file = String(opt.file || 'radata');
	var opts = (has.call(opt, 'azureBlob') && opt.azureBlob) || (has.call(opt, 'azure') && opt.azure) || {};
	if('object' !== typeof opts){ opts = {}; }
	opt.azureBlob = opts;

	opts.containerName = String(pick(opts, ['containerName']) || pick(opt, ['containerName']) || envAny(ENV_CONTAINER) || opt.file || 'radata');
	var rawPre = has.call(opts, 'prefix') ? opts.prefix : (has.call(opt, 'prefix') ? opt.prefix : envAny(ENV_PREFIX));
	// safe: anchored leading/trailing slash trim, O(n)
	var pre = (u !== rawPre ? String(rawPre) : '').replace(/^\/+|\/+$/g, '');
	if(pre){ pre += '/'; }

	var stores = Store.stores || (Store.stores = Object.create(null));
	var storeKey = opts.containerName + '|' + pre + '|' + opt.file;
	if(stores[storeKey] && !opt.newStore){
		return stores[storeKey];
	}

	var client = makeClient(opts, opt);
	if(!client){ return }

	var c = {g: Object.create(null), l: Object.create(null)};
	var noop = function(){};
	var ready = null;

	function ensure(){
		if(!ready){
			ready = ('function' === typeof client.createIfNotExists)
				? client.createIfNotExists().then(function(){ return true; }, function(err){
					console.error("Azure container error:", (err && err.message) || err);
					ready = null; // allow retry on transient failure
					return false;
				})
				: Promise.resolve(true);
		}
		return ready;
	}

	var gate = mix.gate(function(file, del, val, done){
		ensure().then(function(ok){
			if(!ok){ return done(new Error('Azure container unavailable')); }
			var blob = client.getBlockBlobClient(pre + file);
			if(del){
				var rm = ('function' === typeof blob.deleteIfExists) ? blob.deleteIfExists()
					: ('function' === typeof blob.delete) ? blob.delete()
					: Promise.resolve();
				return rm.then(function(){ done(u, 1); }, function(err){ done(err); });
			}
			var buf = Buffer.isBuffer(val) ? val : Buffer.from('string' === typeof val ? val : JSON.stringify(val));
			return blob.uploadData(buf).then(function(){ done(u, 'azure'); }, function(err){ done(err); });
		}).catch(function(err){ done(err); });
	});

	var store = function Store(){};
	store.containerClient = client;
	store.opt = opt;

	store.put = function(file, data, cb){
		cb = cb || noop;
		if(!mix.safe(file)){ return cb('Invalid file name!'); }
		data = (u === data || null === data) ? '' : data;
		delete c.g[file];
		delete c.l[1];
		gate(file, false, data, cb);
	};

	store.del = function(file, cb){
		cb = cb || noop;
		if(!mix.safe(file)){ return cb('Invalid file name!'); }
		delete c.g[file];
		delete c.l[1];
		gate(file, true, u, cb);
	};

	store.get = function(file, cb){
		cb = cb || noop;
		if(!mix.safe(file)){ return cb('Invalid file name!'); }
		var tmp;
		if(u !== (tmp = gate.hit(file))){ cb(u, gate.del === tmp ? u : tmp); return }
		if(tmp = c.g[file]){ tmp.push(cb); return }
		var cbs = c.g[file] = [cb];
		ensure().then(function(ok){
			if(!ok){ throw new Error('Azure container unavailable'); }
			var blob = client.getBlockBlobClient(pre + file);
			return blob.downloadToBuffer();
		}).then(function(buf){
			delete c.g[file];
			var data = buf.toString('utf8');
			for(var i = 0; i < cbs.length; i++){ cbs[i] && cbs[i](u, data); }
		}, function(err){
			delete c.g[file];
			var miss = err && (404 === err.statusCode || 'BlobNotFound' === err.code || (err.details && 'BlobNotFound' === err.details.errorCode));
			for(var i = 0; i < cbs.length; i++){
				cbs[i] && cbs[i](miss ? u : err, u);
			}
		});
	};

	store.list = function(cb, match){
		if(!cb){ return }
		if(c.l[1]){ c.l[1].push(cb); return }
		var cbs = c.l[1] = [cb];
		var optList = pre ? {prefix: pre} : {};
		function fail(err){
			if(c.l[1] === cbs){ delete c.l[1]; }
			(Gun.log || console.log)(err && err.message || err);
			for(var e = 0; e < cbs.length; e++){
				var ecb = cbs[e];
				if(ecb && !ecb.end){ ecb.end = true; ecb(u, err); }
			}
		}
		function finish(){
			if(c.l[1] === cbs){ delete c.l[1]; }
			for(var j = 0; j < cbs.length; j++){
				var end = cbs[j];
				if(end && !end.end){ end.end = true; end(); }
			}
		}
		ensure().then(function(ok){
			if(!ok){ return fail(new Error('Azure container unavailable')); }
			var raw = client.listBlobsFlat(optList);
			var sym = ('function' === typeof Symbol && Symbol.asyncIterator) ? Symbol.asyncIterator : null;
			var it = (sym && raw && 'function' === typeof raw[sym]) ? raw[sym]() : raw;
			if(!it || 'function' !== typeof it.next){ return finish(); }
			function step(){
				it.next().then(function(res){
					if(!res || res.done){ return finish(); }
					var blob = res.value;
					var k = (blob && 'string' === typeof blob.name) ? blob.name : '';
					if(pre){
						if(0 !== k.indexOf(pre)){ return step(); }
						k = k.slice(pre.length);
					}
					if(k && mix.safe(k)){
						for(var i = 0; i < cbs.length; i++){
							var f = cbs[i];
							if(f && !f.end && f(k)){ f.end = true; }
						}
					}
					step();
				}, fail);
			}
			step();
		}, fail);
	};

	if(false !== opt.rfs){ store = mix((opt.store && opt.store.get && opt.store.put) ? opt.store : opt, store); }
	return (stores[storeKey] = store);
}

if(isW){ window.RAZ = Store; }
else { try{ module.exports = Store; }catch(e){} }
}());
