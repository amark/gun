;(function(){
	var env = require('./env'), email, user = env.EMAIL, fail = {err: "You do not have email installed.", send: function(opt, cb){ cb && cb("You do not have email installed.") } };
	if(!user){ return module.exports = fail }
	try{ email = require('emailjs') }catch(e){};
	if(!email){ return module.exports = fail }
	return module.exports = email.server.connect({
	  user: user,
	  password: env.EMAIL_KEY,
	  host: env.EMAIL_HOST || "smtp.gmail.com",
	  ssl: env.EMAIL_SSL || true
	});
}());