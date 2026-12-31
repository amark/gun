;(function(){
require('./env');
require('./yson');
var GUN = require('../gun'), u;
GUN.serve = require('./serve');
GUN.on('opt', function(root){
	if(u === root.opt.super){ root.opt.super = true }
	if(u === root.opt.faith){ root.opt.faith = true } // HNPERF: This should probably be off, but we're testing performance improvements, please audit.
	root.opt.log = root.opt.log || GUN.log;
	this.to.next(root);
});
//require('../nts');
require('./store');
require('./rfs');
require('./rs3');
require('./wire');
require('./resync');
require('./fence');
require('./service');

try{ require('../sea') }catch(e){}
try{ require('../axe') }catch(e){}
//require('./file');
//require('./evict');
require('./multicast');
require('./stats');
module.exports = GUN;
}());