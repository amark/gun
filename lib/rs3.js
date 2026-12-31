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

		opts.s3 = makeS3(opts);
	}
	if(!opts.s3){ return }

	opt.store = Object.keys(opts.s3).length === 0 ? opt.store : Store(opt);
});

function wrapV3(S3, opts){
	var cfg = { region: (has.call(opts, 'region') && opts.region) || 'us-east-1' };
	if(has.call(opts, 'accessKeyId') && opts.accessKeyId && has.call(opts, 'secretAccessKey') && opts.secretAccessKey){
		cfg.credentials = { accessKeyId: opts.accessKeyId, secretAccessKey: opts.secretAccessKey };
	}
	if(has.call(opts, 'endpoint') && opts.endpoint){
		var ep = String(opts.endpoint);
		if(!/^https?:\/\//i.test(ep)){
			if(/:\/\//.test(ep) || /^(?:javascript|data|file):/i.test(ep)){ throw new Error('Invalid S3 endpoint scheme'); }
			ep = (false === opts.sslEnabled ? 'http://' : 'https://') + ep;
		}
		cfg.endpoint = ep;
		if((has.call(opts, 'forcePathStyle') && opts.forcePathStyle) || (has.call(opts, 's3ForcePathStyle') && opts.s3ForcePathStyle)){ cfg.forcePathStyle = true; }
	}
	var client = new S3.S3Client(cfg);
	function readBody(body, cb){
		if(!body){ return cb(u, u); }
		if(Buffer.isBuffer(body) || 'string' === typeof body){ return cb(u, body); }
		if('function' === typeof body.transformToByteArray){
			return body.transformToByteArray().then(function(arr){ cb(u, Buffer.from(arr)); }, function(err){ cb(err); });
		}
		if('function' === typeof body.on){
			var chunks = [];
			body.on('data', function(c){ chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)); });
			body.on('end', function(){ cb(u, Buffer.concat(chunks)); });
			body.on('error', function(err){ cb(err); });
			return;
		}
		cb(u, body);
	}
	return {
		client: client,
		getObject: function(params, cb){
			client.send(new S3.GetObjectCommand(params)).then(function(res){
				readBody(res && res.Body, function(err, buf){
					if(err){ return cb(err); }
					cb(u, { Body: buf });
				});
			}, function(err){ cb(err); });
		},
		putObject: function(params, cb){
			client.send(new S3.PutObjectCommand(params)).then(function(res){ cb(u, res); }, function(err){ cb(err); });
		},
		deleteObject: function(params, cb){
			client.send(new S3.DeleteObjectCommand(params)).then(function(res){ cb(u, res); }, function(err){ cb(err); });
		},
		listObjectsV2: function(params, cb){
			client.send(new S3.ListObjectsV2Command(params)).then(function(res){ cb(u, res); }, function(err){ cb(err); });
		}
	};
}

function makeS3(opts){
	// Prefer latest official @aws-sdk/client-s3 (v3); fall back to deprecated aws-sdk (v2) for ancient Node.js.
	var S3v3, v3Err;
	try{
		S3v3 = require('@aws-sdk/client-s3');
	}catch(e){
		v3Err = e;
	}
	if(S3v3 && S3v3.S3Client){
		try{ return wrapV3(S3v3, opts); }
		catch(e){ v3Err = e; }
	}
	try{
		AWS = AWS || require('aws-sdk');
		opts.config = new AWS.Config(opts);
		return new AWS.S3(opts.config);
	}catch(e){
		console.log("Please `npm install @aws-sdk/client-s3`, if that does not work then upgrade NodeJS or use `npm install aws-sdk` fallback.");
		if(v3Err && 'MODULE_NOT_FOUND' !== v3Err.code){
			console.log("(@aws-sdk/client-s3 load error: " + (v3Err.message || v3Err) + ")");
		}
		return u;
	}
}
Store.wrapV3 = wrapV3;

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
