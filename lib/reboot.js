;(function(){
	console.log("Deprecation warning: lib/reboot deprecated in favor of relay.service");
	var cp = require('child_process'), fs = require('fs'), path = require('path');
	var dir = __dirname, cronFile = path.join(dir, 'reboot.cron'), tmp = '';

	try{ tmp = cp.execFileSync('crontab', ['-l'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString(); }
	catch(e){ tmp = (e && ((e.stderr && e.stderr.toString()) || e.toString())) || ''; }
	if(0 > tmp.toLowerCase().indexOf('no')){ return }

	try{
		fs.writeFileSync(cronFile, '@reboot ' + process.execPath + ' ' + path.resolve(dir, '../examples/http.js') + '\n');
		tmp = cp.execFileSync('crontab', [cronFile]).toString();
		console.log(tmp);
	}catch(e){ console.log(e); }
}());
