console.log("sea.js already post quantum");
try{ var S = ('undefined' !== typeof window && (window.SEA || (window.Gun && window.Gun.SEA))) || require('../sea'); if(S && S.pq){ module.exports = S.pq } }catch(e){}
