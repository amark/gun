;(function(){

    var User = require('./user'), SEA = User.SEA, Gun = User.GUN, get = require('./shim').get, noop = function(){}, u;
    // now that we have created a user, we want to authenticate them!
    User.prototype.auth = function(...args){ // TODO: this PR with arguments need to be cleaned up / refactored.
      var pair = (get(args[0], 'pub') || get(args[0], 'epub')) ? args[0] : (get(args[1], 'pub') || get(args[1], 'epub')) ? args[1] : null;
      var alias = !pair && typeof args[0] === 'string' ? args[0] : null;
      var pass = (alias || (pair && !(get(pair, 'priv') && get(pair, 'epriv')))) && typeof args[1] === 'string' ? args[1] : null;
      var cb = args.filter(arg => typeof arg === 'function')[0] || null; // cb now can stand anywhere, after alias/pass or pair
      var opt = args && args.length > 1 && typeof args[args.length-1] === 'object' ? args[args.length-1] : {}; // opt is always the last parameter which typeof === 'object' and stands after cb
      opt = (opt && 'object' === typeof opt) ? opt : {};
      var retries = 9;
      if(typeof opt.retries === 'number' && isFinite(opt.retries)){
        retries = Math.max(0, Math.floor(opt.retries));
      }

      var gun = this, cat = (gun._), root = gun.back(-1);
      
      if(cat.ing){
        (cb || noop)({err: Gun.log("User is already being created or authenticated!"), wait: true});
        return gun;
      }
      cat.ing = true;
      
      var act = {};
      act.a = function(data){
        if(!data){ return act.b() }
        if(!get(data, 'pub')){
          var tmp = [], old = [];
          Object.keys(data).forEach(function(k){
            if('_'==k){ return }
            var lk = data[k], p = SEA.opt.pub(lk && lk['#']);
            (p && SEA.opt.old && SEA.opt.old(p)? old : tmp).push(lk);
          });
          return act.b(tmp.concat(old));
        }
        if(act.name){ return act.f(data) }
        act.c(get(act.data = data, 'auth'));
      }
      act.b = function(list){
        var get = (act.list = (act.list||[]).concat(list||[])).shift();
        if(u === get){
          if(act.name){ return act.err('Your user account is not published for dApps to access, please consider syncing it online, or allowing local access by adding your device as a peer.') }
          if(alias && retries--){
            root.get('~@'+alias).once(act.a);
            return;
          }
          return act.err('Wrong user or password.') 
        }
        root.get(get).once(act.a);
      }
      act.c = function(auth){
        if(u === auth){ return act.b() }
        if('string' == typeof auth){ return act.c(obj_ify(auth)) } // in case of legacy
        var actSalt = get(act.auth = auth, 's');
        SEA.work(pass, actSalt, act.d, act.enc); // the proof of work is evidence that we've spent some time/effort trying to log in, this slows brute force.
      }
      act.d = function(proof){
        SEA.decrypt(get(act.auth, 'ek'), proof, act.e, act.enc);
      }
      act.e = function(half){
        if(u === half){
          if(!act.enc){ // try old format
            act.enc = {encode: 'utf8'};
            return act.c(act.auth);
          } act.enc = null; // end backwards
          return act.b();
        }
        act.half = half;
        act.f(act.data);
      }
      act.f = function(pair){
        var half = act.half || {}, data = act.data || {};
        var p = {pub: get(pair, 'pub') || get(data, 'pub'), epub: get(pair, 'epub') || get(data, 'epub'), priv: get(pair, 'priv') || get(half, 'priv'), epriv: get(pair, 'epriv') || get(half, 'epriv')};
        var kpub = get(pair, 'kpub') || get(data, 'kpub'), kpriv = get(pair, 'kpriv') || get(half, 'kpriv');
        if(kpub){ p.kpub = kpub; }
        if(kpriv){ p.kpriv = kpriv; }
        var p256 = get(pair, 'p256') || get(half, 'p256');
        if(p256 && p256.length){ p.p256 = p256; }
        act.g(act.lol = p);
      }
      act.g = function(pair){
        if(!pair || !get(pair, 'pub') || !get(pair, 'epub')){ return act.b() }
        act.pair = pair;
        var user = (root._).user, at = (user._);
        var tmp = at.tag;
        var upt = at.opt;
        at = user._ = root.get('~'+pair.pub)._;
        at.opt = upt;
        // add our credentials in-memory only to our root user instance
        user.is = {pub: pair.pub, epub: pair.epub, alias: alias || pair.pub};
        if(get(pair, 'kpub')){ user.is.kpub = get(pair, 'kpub'); }
        at.sea = act.pair;
        cat.ing = false;
        if(!pass && SEA.opt.old && SEA.opt.old(pair.pub)){
          Gun.log("Warning: P-256 account authenticated without password; cannot auto-migrate to P-384/.rot.");
        }
        try{if(pass && u == get(obj_ify(get(cat.root.graph['~'+pair.pub], 'auth')), ':')){ opt.shuffle = opt.change = pass; } }catch(e){} // migrate UTF8 & Shuffle!
        if(pass && alias && !get(opt, 'change') && SEA.opt.old && SEA.opt.old(pair.pub) && SEA.opt.auto){
          return SEA.opt.auto(gun, root, alias, pass, pair, act.data, opt, cb || noop);
        }
        get(opt, 'change')? act.z() : (cb || noop)(at);
        if(!get(opt, 'change') && pair.p256 && pair.p256.length && SEA.opt.move){
          pair.p256.forEach(function(op){ SEA.opt.move(root, op, pair) });
        }
        if(SEA.window && ((gun.back('user')._).opt||opt).remember){
          // TODO: this needs to be modular.
          try{var sS = {};
          sS = SEA.window.sessionStorage; // TODO: FIX BUG putting on `.is`!
          sS.recall = true;
          sS.pair = JSON.stringify(pair); // auth using pair is more reliable than alias/pass
          }catch(e){}
        }
        try{
          if(root._.tag.auth){ // auth handle might not be registered yet
          (root._).on('auth', at) // TODO: Deprecate this, emit on user instead! Update docs when you do.
          } else { setTimeout(function(){ (root._).on('auth', at) },1) } // if not, hackily add a timeout.
          //at.on('auth', at) // Arrgh, this doesn't work without event "merge" code, but "merge" code causes stack overflow and crashes after logging in & trying to write data.
        }catch(e){
          Gun.log("Your 'auth' callback crashed with:", e);
        }
      }
      act.h = function(data){
        var auth = get(data, 'auth');
        if(!data || !auth || !pass){ return act.b() }
        alias = get(data, 'alias') || ("~" + pair.pub);
        pair = null;
        act.data = data;
        act.c(auth);
      }
      act.z = function(){
        // password update so encrypt private key using new pwd + salt
        act.salt = String.random(64); // pseudo-random
        SEA.work(get(opt, 'change'), act.salt, act.y);
      }
      act.y = function(proof){
        var ek = {priv: act.pair.priv, epriv: act.pair.epriv};
        if(get(act.pair, 'kpriv')){ ek.kpriv = get(act.pair, 'kpriv'); }
        if(get(act.pair, 'p256')){ ek.p256 = get(act.pair, 'p256'); }
        SEA.encrypt(ek, proof, act.x, {raw:1});
      }
      act.x = function(auth){
        act.w(JSON.stringify({ek: auth, s: act.salt}));
      }
      act.w = function(auth){
        if(get(opt, 'shuffle') && act.data){ // delete in future!
          console.log('migrate core account from UTF8 & shuffle');
          var tmp = Object.create(null); Object.keys(act.data).forEach(function(k){ tmp[k] = act.data[k] });
          delete tmp._;
          tmp.auth = auth;
          root.get('~'+act.pair.pub).put(tmp);
        } // end delete
        root.get('~'+act.pair.pub).get('auth').put(auth, cb || noop);
      }
      act.err = function(e){
        var ack = {err: Gun.log(e || 'User cannot be found!')};
        cat.ing = false;
        (cb || noop)(ack);
      }
      act.plugin = function(name){
        if(!(act.name = name)){ return act.err() }
        var tmp = [name];
        if('~' !== name[0]){
          tmp[1] = '~'+name;
          tmp[2] = '~@'+name;
        }
        act.b(tmp);
      }
      if(pair){
        if(get(pair, 'priv') && get(pair, 'epriv'))
          act.g(pair);
        else
          root.get('~'+pair.pub).once(act.h);
      } else
      if(alias){
        root.get('~@'+alias).once(act.a);
      } else
      if(!alias && !pass){
        SEA.name(act.plugin);
      }
      return gun;
    }
    function obj_ify(o){
      if('string' != typeof o){ return o }
      try{o = JSON.parse(o);
      }catch(e){o={}};
      return o;
    }
  
}());