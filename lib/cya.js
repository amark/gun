var Gun = (typeof window !== "undefined")? window.Gun : require('../gun');
console.log("Deprecation warning: lib/cya (formerly lib/bye) is deprecated.");

Gun.on('create', function(root){
	this.to.next(root);
	var mesh = root.opt.mesh;
	if(!mesh){ return }
	mesh.hear['cya'] = function(msg, peer){
		if(!msg || !Object.plain(msg.cya)){ return }
		peer.cya = msg.cya;
	}
	root.on('bye', function(peer){
		this.to.next(peer);
		if(!peer.cya){ return }
		root.on('in', { put: peer.cya });
		peer.cya = null;
	});
});

Gun.chain.cya = function(){
	var gun = this, cya = gun.chain(), root = gun.back(-1);
	cya.put = function(data){
		gun.back(function(at){
			if(!at.get){ return }
			var tmp = data;
			(data = {})[at.get] = tmp;
		});
		root.on('out', {cya: data});
		return gun;
	};
	return cya;
};
