;(function(){
var isW = ('undefined' !== typeof window);
var Gun = isW ? window.Gun : require('../gun');
var mix = (isW && window.RadMix) ? window.RadMix : require('./rfsmix');
var env = !isW ? (function(){ try{ return require('./env'); }catch(e){} }()) : null, u, AWS;

var has = Object.prototype.hasOwnProperty;
Gun.on('create', function(root){
	this.to.next(root);
	var opt = root.opt;
	var eb = env && has.call(env, 'AWS_S3_BUCKET') && env.AWS_S3_BUCKET;
	if(false === opt.s3 || (!opt.s3 && !eb)){ return }
	//opt.batch = opt.batch || (1000 * 10);
	//opt.until = opt.until || (1000 * 3); // ignoring these now, cause perf > cost
	//opt.chunk = opt.chunk || (1024 * 1024 * 10); // 10MB // when cost only cents

	var opts = opt.s3 || (opt.s3 = {});
	if(!opts.s3 && !isW){
		try{AWS = require('aws-sdk');
		}catch(e){
			console.log("Please `npm install aws-sdk` or add it to your package.json !");
			AWS_SDK_NOT_INSTALLED;
		}
		env = env || {};
		opts.bucket = opts.bucket || env.AWS_S3_BUCKET;
		opts.region = opts.region || env.AWS_REGION || "us-east-1";
		if(u === opts.prefix && u !== env.AWS_S3_PREFIX){ opts.prefix = env.AWS_S3_PREFIX; }
		opts.accessKeyId = opts.key = opts.key || opts.accessKeyId || env.AWS_ACCESS_KEY_ID;
		opts.secretAccessKey = opts.secret = opts.secret || opts.secretAccessKey || env.AWS_SECRET_ACCESS_KEY;

		// opts.fakes3 should be the domain name of the S3-compatible service
		if(opts.fakes3 = opts.fakes3 || env.fakes3){
			opts.endpoint = opts.fakes3;
			opts.sslEnabled = false;
			opts.bucket = opts.bucket.replace('.','p');
		}

		opts.config = new AWS.Config(opts);
		opts.s3 = opts.s3 || new AWS.S3(opts.config);
	}
	if(!opts.s3){ return }

	opt.store = Object.keys(opts.s3).length === 0 ? opt.store : Store(opt);
});

function Store(opt){
	opt = opt || {};
	opt.file = String(opt.file || 'radata');
	var opts = opt.s3 || (opt.s3 = {}), s3 = opts.s3;
	// safe: anchored leading/trailing slash trim, O(n)
	var pre = (u !== opts.prefix ? String(opts.prefix) : opt.file).replace(/^\/+|\/+$/g, '');
	if(pre){ pre += '/'; }
	var c = {g: Object.create(null), l: Object.create(null)};
	var noop = function(){};
	var gate = mix.gate(function(file, del, val, done){
		if(del){
			if('function' !== typeof s3.deleteObject){ return done(u, 1); }
			s3.deleteObject({Bucket: opts.bucket, Key: pre + file}, done);
			return;
		}
		s3.putObject({Bucket: opts.bucket, Key: pre + file, Body: val}, function(err){
			done(err, 's3');
		});
	});
	
	var store = function Store(){};
	var stores = Store.stores || (Store.stores = Object.create(null));
	if(stores[opt.file]){
		console.log("Warning: reusing same S3 store and options as 1st.");
		return stores[opt.file];
	}
	stores[opt.file] = store;

	store.put = function(file, data, cb){
		cb = cb || noop;
		if(!mix.safe(file)){ return cb('Invalid file name!') }
		delete c.g[file];
		delete c.l[1];
		gate(file, false, data, cb);
	};
	store.del = function(file, cb){
		cb = cb || noop;
		if(!mix.safe(file)){ return cb('Invalid file name!') }
		delete c.g[file];
		delete c.l[1];
		gate(file, true, u, cb);
	};
	store.get = function(file, cb){ var tmp;
		cb = cb || noop;
		if(!mix.safe(file)){ return cb('Invalid file name!') }
		if(u !== (tmp = gate.hit(file))){ cb(u, gate.del === tmp ? u : tmp); return }
		if(tmp = c.g[file]){ tmp.push(cb); return }
		var cbs = c.g[file] = [cb];
		var params = {Bucket: opts.bucket, Key: pre + (file||'')};
		//console.log("RS3 GET ---->", file);
		s3.getObject(params, function got(err, ack){
			if(err && 'NoSuchKey' === err.code){ err = u }
			//console.log("RS3 GOT <----", err, file, cbs.length, ((ack||{}).Body||'').length);//.toString().slice(0,20));
			delete c.g[file];//Gun.obj.del(c.g, file);
			var data, data = (ack||'').Body;
			//console.log(1, process.memoryUsage().heapUsed);
			var i = 0, cba; while(cba = cbs[i++]){ cba && cba(err, data) }//Gun.obj.map(cbs, cbe);
		});
	};
	store.list = function(cb, match, params, cbs){
		if(!cbs){
			if(c.l[1]){ return c.l[1].push(cb) }
			cbs = c.l[1] = [cb];
		}
		params = params || (pre ? {Bucket: opts.bucket, Prefix: pre} : {Bucket: opts.bucket});
		//console.log("RS3 LIST --->");
		s3.listObjectsV2(params, function(err, data){
			//console.log("RS3 LIST <---", err, data, cbs.length);
			if(err){
				if(c.l[1] === cbs){ delete c.l[1] }
				(Gun.log || console.log)(err, err.stack);
				var ei = 0, ecb;
				while(ecb = cbs[ei++]){
					if(!ecb.end){ ecb.end = true; ecb(u, err); }
				}
				return;
			}
			var IT = !!(data && data.IsTruncated && data.NextContinuationToken && data.NextContinuationToken !== params.ContinuationToken);
			var contents = (data && Array.isArray(data.Contents)) ? data.Contents : [];
			var active = 0;
			var cbe = function(cb){
				if(!cb || cb.end){ return }
				for(var j = 0; j < contents.length; j++){
					var item = contents[j], k = item && 'string' === typeof item.Key ? item.Key : '';
					if(pre){
						if(0 !== k.indexOf(pre)){ continue }
						k = k.slice(pre.length);
					}
					if(k && cb(k)){
						cb.end = true;
						return;
					}
				}
				if(IT){ active++; return }
				// Stream interface requires a final call to know when to be done.
				cb.end = true; cb();
			};
			var i = 0, cba;
			while(cba = cbs[i++]){ cbe(cba) }
			if(!IT || !active){
				if(c.l[1] === cbs){ delete c.l[1] }
				return;
			}
			params.ContinuationToken = data.NextContinuationToken;
			store.list(cb, match, params, cbs);
		});
	};
	//store.list(function(){ return true });
	if(false !== opt.rfs){ store = mix((opt.store && opt.store.get && opt.store.put) ? opt.store : opt, store); }
	return (stores[opt.file] = store);
}

if(isW){ window.RS3 = Store; }
else { try{ module.exports = Store; }catch(e){} }
}());
