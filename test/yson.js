var assert = require('assert');
var yson = require('../lib/yson');

describe('YSON parseAsync', function(){
	function check(list, test){
		return function(done){
			var todo = [];
			list.forEach(function(text){
				[undefined, 1, 3].forEach(function(M){ todo.push([text, M]) }); // also across slice yields.
			});
			(function next(){
				var job = todo.shift();
				if(!job){ return done() }
				yson.parseAsync(job[0], function(err, data){
					try{ test(job[0], err, data) }catch(e){ return done(e) }
					next();
				}, null, job[1]);
			}());
		}
	}

	it('rejects a missing comma, colon or value', check([
		'["a" "b"]', '["a""b"]', '["a"{}]', '[{}{}]', '[[][]]', '[1"b"]', '[1{}]', '[1[2]]',
		'{"a"}', '{"a" "b":1}', '{"a":1 "b"}', '{"a":1 "b":2}', '{"a":"b" "c"}', '{"a":"b" "c":1}',
		'{"a":{}{}}', '{"a":{} "b":1}', '{"a":[1] "b":2}', '{"a"{}}', '{"a"[]}', '{{}}', '{"a":1:2}', '{"a"::1}',
		'{"#":"x" "put":{"y":1}}'
	], function(text, err){
		assert.throws(function(){ JSON.parse(text) });
		assert(err instanceof SyntaxError, 'should reject ' + text);
	}));

	it('rejects text around the JSON', check([
		'}{}', ']{}', '][]', '{},', '[],', 'x{}', '1[]', '"a"{}', '"a"[]', '{}}', '[]]'
	], function(text, err){
		assert.throws(function(){ JSON.parse(text) });
		assert(err instanceof SyntaxError, 'should reject ' + text);
	}));

	it('still parses valid JSON', check([
		'{}', '[]', ' { } ', ' [ ] ', '[[],[]]', '[{},{}]', '[ "a" , "b" ]', '[1 , "b" , {} , [ ] , null]',
		'{"a" : 1 , "b" : "c"}', '{ "a" : { "b" : [ 1 , { } ] } , "c" : [ ] }', '{"":"","a":{"":[""]}}',
		'\n{\n\t"a": [\n\t\t1,\n\t\t"b"\n\t]\n}\n', '"a"', '1', 'null', '["{","}","[","]",",",":","\\""]'
	], function(text, err, data){
		assert(!err, 'should parse ' + text);
		assert.deepStrictEqual(data, JSON.parse(text));
	}));
});
