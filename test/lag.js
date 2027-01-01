;(function(){
	var step = 20, was = +new Date, peak = 0, tick;
	function beat(){
		var now = +new Date, gap = now - was - step;
		was = now;
		peak = (gap > peak) ? gap : (peak * 0.9);
	}
	if('function' === typeof setInterval){
		tick = setInterval(beat, step);
		if(tick && tick.unref){ tick.unref(); }
	}

	function lag(){
		if(!tick){ return 0; }
		var live = (+new Date) - was - step;
		var cur = (live > peak) ? live : peak;
		return (cur > 0) ? Math.ceil(cur) : 0;
	}
	lag.ms = function(ms, max){
		var pad = lag();
		if(pad <= 15){ return ms; }
		var cap = max || Math.max(ms * 6, 1000);
		var out = ms + pad * 2;
		return (out < cap) ? out : cap;
	};
	lag.wait = function(ms, max){
		return new Promise(function(ok){ setTimeout(ok, lag.ms(ms, max)); });
	};
	if('undefined' !== typeof module && module.exports){ module.exports = lag; }
	else if('undefined' !== typeof window){ window.lag = lag; }
	else if('undefined' !== typeof self){ self.lag = lag; }
}());
