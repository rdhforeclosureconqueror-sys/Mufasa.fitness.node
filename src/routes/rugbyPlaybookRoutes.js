'use strict';
const book=require('../../public/rugby-playbook-data');
function installRugbyPlaybookRoutes({app,requireAuth}){
 app.get('/api/rugby/playbook',requireAuth,(_req,res)=>res.set({'Cache-Control':'private, no-store'}).json({version:book.version,philosophy:book.philosophy,plays:book.plays,defenses:book.defenses,sources:book.sources}));
 // Explicit tombstones prevent cached clients from receiving removed tactical content.
 for(const path of ['/api/quins/ravens/play','/api/quins/ravens/status'])app.get(path,(_req,res)=>res.set({'Cache-Control':'no-store'}).status(410).json({error:'PLAYBOOK_RETIRED',replacement:'/api/rugby/playbook'}));
}
module.exports={installRugbyPlaybookRoutes};
