'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createApp} = require('../server');
const {createWorldBridge} = require('../src/world/worldBridge');

test('arena upload requires a live, bound Lion’s Den recording session', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-submit-'));
  const env = {NODE_ENV:'test',AUTH_TOKEN_SECRET:'arena-upload-test-secret-32-characters',
    ENABLE_PUSHUP_VIDEO_EMAIL:'true',AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:'owner'};
  const previousEmails = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = 'owner@example.test';
  t.after(() => {if (previousEmails === undefined) delete process.env.ADMIN_EMAILS; else process.env.ADMIN_EMAILS = previousEmails;});
  const previous = process.env.AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS;
  process.env.AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS = 'owner';
  t.after(() => {if (previous === undefined) delete process.env.AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS; else process.env.AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS = previous;});
  const app = createApp({dataDir:dir,env});
  const bridge = createWorldBridge({secureCookie:false});
  app.locals.pocketPTWorldBridge = bridge;
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => {server.closeAllConnections();server.close();fs.rmSync(dir,{recursive:true,force:true});});
  const url = 'http://127.0.0.1:' + server.address().port + '/api/game/pushup-video-submissions';
  async function request({userId='owner', internal=true, room='lions_den', wrongId=false, cookie=true, expired=false, email} = {}) {
    const exchanged = bridge.exchangeTicket(bridge.createTicket({userId,email,jti:'active-token',expiresAt:Date.now()+(expired?-1:600000)},room,internal).ticket);
    return fetch(url,{method:'POST',headers:{'Content-Type':'application/json',
      'x-arena-session':wrongId?'other':exchanged.session.sessionId,
      ...(cookie?{Cookie:bridge.constants.ARENA_COOKIE+'='+exchanged.credential}:{})},body:'{}'});
  }
  for (const args of [{expired:true},{cookie:false},{wrongId:true},{internal:false},{room:'community'}]) {
    assert.equal((await request(args)).status,403);
  }
  assert.equal((await request({userId:'email-owner',email:'owner@example.test'})).status,400);
  const authorized = await request();
  assert.equal(authorized.status,400);
  assert.equal((await authorized.json()).error.code,'VALIDATION_ERROR');
});

for (const tier of ['member','trial','non-member']) test('registered ' + tier + ' submits only own evidence through the arena', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'competition-access-'));
  const env = {...process.env, NODE_ENV:'test', ENABLE_PUSHUP_VIDEO_EMAIL:'true',
    RESEND_API_KEY:'fixture', EVENT_EMAIL_FROM:'fixture@example.test'};
  const settings = {MEMBERSHIP_GATE_TEST_ENFORCED:'true',STRIPE_SECRET_KEY:'sk_test_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture',LOGIN_SEED_EMAIL:'reviewer@example.test',PILOT_LOGIN_PASSWORD:'fixture-only-password',AUTHZ_BOOTSTRAP_SUPER_ADMIN_USER_IDS:'pilot_admin'};
  for (const [key,value] of Object.entries(settings)) {
    const previous = process.env[key];
    t.after(() => {if (previous === undefined) delete process.env[key]; else process.env[key] = previous;});
    env[key] = process.env[key] = value;
  }
  const checkout=[];
  const stripeClient={createCustomer:async()=>({id:'cus_fixture'}),createCheckoutSession:async input=>{
    checkout.push(input); return {client_secret:'checkout_test'};
  }};
  const app = require('../world-bridge-server').createWorldBridgeApp({dataDir:dir, env, stripeClient, worldBridgeSecureCookie:false});
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve => server.once('listening',resolve));
  t.after(() => {server.closeAllConnections(); server.close(); fs.rmSync(dir,{recursive:true,force:true});});
  const base = 'http://127.0.0.1:' + server.address().port;
  const http = global.fetch, deliveries = [];
  t.mock.method(global,'fetch',async (url,options) => {
    assert.equal(url,'https://api.resend.com/emails');
    deliveries.push(JSON.parse(options.body));
    return {ok:true,json:async()=>({id:'private-receipt'})};
  });
  const call = (route,headers={},body,method=body?'POST':'GET') => http(base+'/api/'+route,{
    method,headers:{...headers,'content-type':'application/json'},body:JSON.stringify(body)
  });
  const register = async name => (await call('auth/register',{},{
    name,email:name+'@example.test',password:'valid-password-123',entryContext:'push_up_challenge'
  })).json();
  const {token,user} = await register('Amani');
  assert.ok(token);
  const auth = {authorization:'Bearer '+token};
  if (tier === 'member') {
    const users = require('../src/repositories/userStore').createUserStore({userDir:path.join(dir,'users')});
    users.updateUser(user.id, row => ({...row,membership:{status:'active',plan:'member'}}));
    assert.equal(require('../src/services/membershipService').createMembershipService({userStore:users}).getMembership(user.id).hasAccess,true);
  }
  if (tier === 'trial') assert.equal((await call('me/trial-access/accept',auth,{accepted:true})).status,200);
  assert.equal((await call('me/challenge-participants/push_up',auth,{fitnessLevel:'beginner'},'PUT')).status,200);
  assert.equal((await call('game/sessions',{},{})).status,401);
  const launch = async () => {
    const {data} = await (await call('game/sessions',auth,{roomId:'lions_den'})).json();
    const ticket = new URLSearchParams(new URL(data.launchUrl).hash.slice(1)).get('ticket');
    const exchange = await call('game/session-exchange',{},{ticket});
    const headers = {cookie:exchange.headers.get('set-cookie').split(';')[0],'x-arena-session':data.session.id};
    const bootstrap = await (await call('game/bootstrap',headers)).json();
    return {headers,enabled:bootstrap.data.internalPushupVideo};
  };
  const {headers,enabled} = await launch();
  assert.equal(enabled,true);
  const route = 'game/pushup-video-submissions';
  const body = {submissionId:'submission-fixture-01',claimedCount:22,consent:true,mime:'video/webm',videoBase64:'GkXfow=='};
  assert.equal((await call(route,{},body)).status,403);
  const other = await register('Other');
  assert.ok(other.token);
  assert.equal((await call(route,{...headers,authorization:'Bearer '+other.token},body)).status,403);
  const internal = 'challenges/pushup/video-';
  for (const suffix of ['attempts','review','test-access']) assert.equal((await call(internal+suffix,auth)).status,403);
  assert.equal((await call(internal+'submissions',auth,body)).status,403);
  assert.equal((await call(route,headers,{...body,userId:other.user.id})).status,403);
  assert.equal((await call(route,headers,{...body,consent:false})).status,400);
  const response = await call(route,headers,body);
  assert.equal(response.status,202);
  const {data} = await response.json();
  assert.equal(data.status,'unverified');
  assert.ok(data.attemptId);
  assert.equal(deliveries.length,1);
  assert.ok(deliveries[0].text.includes('Member ID: '+user.id));
  assert.equal((await call(internal+'attempts/'+data.attemptId+'/verify',auth,{officialCount:22})).status,403);
  const reviewer = await (await call('auth/login',{},{email:settings.LOGIN_SEED_EMAIL,password:settings.PILOT_LOGIN_PASSWORD})).json();
  assert.ok(reviewer.token,JSON.stringify(reviewer.error));
  const admin = {authorization:'Bearer '+reviewer.token};
  const board=internal+'leaderboard', mine='me/challenges/pushup/video-attempts';
  const consent=mine+'/'+data.attemptId+'/public-consent';
  const stranger={authorization:'Bearer '+other.token};
  for(const path of [board,mine]) assert.equal((await call(path)).status,401);
  assert.equal((await call(consent,{},{grant:true},'PUT')).status,401);
  assert.equal((await call(consent,stranger,{grant:true},'PUT')).status,404);
  assert.equal((await call(consent,auth,{grant:true,officialCount:500},'PUT')).status,400);
  assert.equal((await call(consent,auth,{grant:true},'PUT')).status,403);
  const results=async headers=>(await (await call(mine,headers)).json()).data.attempts;
  assert.deepEqual(await results(stranger),[]);
  assert.equal((await results(auth))[0].officialCount,null);
  assert.equal((await call(board,admin)).status,200);
  const denied=await call(board,auth);
  assert.equal(denied.status,403);
  assert.match(denied.headers.get('cache-control'),/no-store/);
  assert.doesNotMatch(await denied.text(),/standings|officialCount/);
  const verify = count => call(internal+'attempts/'+data.attemptId+'/verify',admin,{officialCount:count});
  assert.equal((await verify(20)).status,200);
  assert.equal((await verify(20)).status,200);
  const [result]=await results(auth);
  assert.equal(result.officialCount,20);
  assert.equal(result.published,false);
  assert.equal(result.rank,undefined);
  assert.equal(result.rewardConsideration,false);
  if(tier==='trial') {
    assert.equal(result.eligibility,'conditional');
    env.STRIPE_PRICE_ID='price_fixture';
    const tierRoute='billing/tier-checkout-session';
    assert.equal((await call(tierRoute,auth,{planId:'performance'})).status,409);
    for (const recurringAuthorization of [undefined,false,true,'once']) {
      assert.equal((await call(tierRoute,auth,{planId:'performance',activateNow:true,recurringAuthorization})).status,422);
    }
    assert.equal(checkout.length,0);
    const optIn=await call(tierRoute,auth,{planId:'performance',activateNow:true,recurringAuthorization:'monthly_until_canceled'});
    assert.equal(optIn.status,201,JSON.stringify((await optIn.json()).error));
    assert.equal(checkout.length,1);
    assert.equal(checkout[0].trialPeriodDays,0);
    assert.equal((await call(board,auth)).status,403);
    const users=require('../src/repositories/userStore').createUserStore({userDir:path.join(dir,'users')});
    const initialTrial=users.loadUser(user.id).trialAccess;
    const account={status:'active',stripeCustomerId:'cus_fixture',stripeSubscriptionId:'sub_fixture'};
    const deliver=async event=>{
      const ts=Math.floor(Date.now()/1000);
      const signature=require('node:crypto').createHmac('sha256',settings.STRIPE_WEBHOOK_SECRET)
        .update(ts+'.'+JSON.stringify(event)).digest('hex');
      const response=await call('billing/webhook',{'stripe-signature':'t='+ts+',v1='+signature},event);
      assert.equal(response.status,200);
    };
    await deliver({id:'evt_failed',type:'invoice.payment_failed',data:{object:{
      customer:'cus_fixture',subscription:'sub_fixture',id:'in_failed',status:'open'}}});
    assert.equal(users.loadUser(user.id).membership.status,'past_due');
    assert.deepEqual(users.loadUser(user.id).trialAccess,initialTrial);
    assert.equal((await call('yoga/history',auth)).status,200);
    assert.equal((await call(board,auth)).status,403);
    assert.equal((await results(auth))[0].eligibility,'conditional');
    const paidAt=Math.ceil(Date.now()/1000);
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,paidAt*1000-Date.now()+1)));
    const invoice={id:'in_paid',customer:'cus_fixture',subscription:'sub_fixture',
      collection_method:'charge_automatically',status:'paid',amount_paid:999,status_transitions:{paid_at:paidAt},
      lines:{data:[{price:{id:'price_fixture'},amount:999,period:{start:paidAt,end:paidAt+3000}}]}};
    const event={id:'evt_fixture',type:'invoice.paid',data:{object:invoice}};
    await deliver(event);
    await deliver(event);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'pushup-payment-proof.json'))).length,1);
    const leaders=async()=> (await (await call(board,auth)).json()).data.standings;
    assert.deepEqual(await leaders(),[]);
    for(const grant of [true,true,false,true]){
      assert.equal((await call(consent,auth,{grant},'PUT')).status,200);
      const rows=await leaders();
      assert.equal(rows.length,Number(grant));
      if(grant) assert.deepEqual(Object.keys(rows[0]),['rank','displayName','officialCount','date']);
      assert.equal((await results(auth))[0].rewardConsideration,grant);
    }
    users.updateUser(user.id,row=>({...row,membership:{...account,status:'past_due'}}));
    assert.equal((await call(board,auth)).status,403);
    assert.equal((await results(auth))[0].rank,undefined);
    await deliver({id:'evt_rejoin',type:'invoice.paid',data:{object:{
      ...invoice,id:'in_rejoin',subscription:'sub_returning'}}});
    assert.equal((await leaders())[0].officialCount,20);
    assert.equal((await results(auth))[0].rewardConsideration,true);
    assert.equal((await call(consent,auth,{grant:false},'PUT')).status,200);
    assert.deepEqual(await leaders(),[]);
  }
  assert.equal((await verify(21)).status,409);
  assert.equal((await call(route,headers,body)).status,429);
  await call('auth/logout',auth,{});
  assert.equal((await call(mine,auth)).status,401);
  const again = await (await call('auth/login',{},{email:'Amani@example.test',password:'valid-password-123'})).json();
  assert.equal((await results({authorization:'Bearer '+again.token}))[0].officialCount,20);
  assert.equal((await call(route,headers,body)).status,403);
  env.ENABLE_PUSHUP_VIDEO_EMAIL='false';
  assert.equal((await call(route,headers,body)).status,404);
  assert.equal(app.locals.canRecordPushupVideo({auth:{userId:user.id,providerVerified:true,jti:'live',expiresAt:Date.now()+60000}}),false);
});
