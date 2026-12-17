'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {createPaymentLedger,eligibility,payment,conversionCutoff} = require('../src/services/pushupCompetitionEligibility');
const {rank,standings,personal} = require('../src/services/pushupCompetitionStandings');
const env = {STRIPE_PRICE_ID:'price_one', NODE_ENV:'test'};
const member = {status:'active',stripeCustomerId:'cus_a',stripeSubscriptionId:'sub_a'};
const start = Date.UTC(2026,0,1), day = 86400000, deadline = start + 7*day, now = deadline + day;
const trial = {userId:'a',trialAccess:{acceptedAt:new Date(start).toISOString(),expiresAt:new Date(deadline).toISOString()}};
const free = {userId:'a'};
function invoice(at) {
  return {id:'in_a',status:'paid',collection_method:'charge_automatically',customer:'cus_a',subscription:'sub_a',
    status_transitions:{paid_at:at/1000}, amount_paid:1000,lines:{data:[
      {amount:1000,price:{id:'price_one'},period:{start:at/1000,end:(at+30*day)/1000}}]}};
}
function attempt(user,membership,ledger,when) {
  const {snapshot} = eligibility(user,membership,ledger,when);
  return {eligibility:snapshot,submittedAt:snapshot.submittedAt};
}
const run = attempt(trial,{},[],start+day);
const midnight = Date.UTC(2026,0,8,6);
test('Dallas cutoff honors the final access day, local DST and exact midnight expiration',()=>{
  assert.equal(run.eligibility.trialEnd,deadline);
  assert.equal(run.eligibility.deadline,midnight);
  for(const [expiration,cutoff] of [
    ['2026-12-09T20:00:00Z','2026-12-10T06:00:00Z'],
    ['2026-12-10T06:00:00Z','2026-12-10T06:00:00Z'],
    ['2026-03-08T06:15:00Z','2026-03-09T05:00:00Z'],
    ['2026-11-01T05:15:00Z','2026-11-02T06:00:00Z'],
    ['2026-07-10T04:59:59Z','2026-07-10T05:00:00Z']
  ]) assert.equal(conversionCutoff(Date.parse(expiration)),Date.parse(cutoff));
  assert.equal(attempt(trial,{},[],deadline).eligibility.classification,'free');
  assert.equal(eligibility(trial,{},[],midnight-1).assess(run),'conditional');
  assert.equal(eligibility(trial,{},[],midnight).assess(run),'expired');
});
for (const [name,at,outcome] of [['early',start+2*day,'qualified'],['final day',deadline-1000,'qualified'],
  ['at trial end',deadline,'qualified'],['after access ends',deadline+1000,'qualified'],
  ['last second',midnight-1000,'qualified'],['midnight',midnight,'expired'],['late',midnight+1000,'expired']]) {
  test(name+' conversion survives duplicate notification and restart',t=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'payments-'));
    t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
    const open=()=>createPaymentLedger(path.join(dir,'proof.json'),env);
    for(let i=0;i<2;i++) open().record('a',invoice(at),member);
    const ledger=open().read();
    assert.equal(ledger.length,1);
    const active=eligibility(trial,member,ledger,now);
    assert.equal(active.assess(run),outcome);
    assert.equal(active.assess(attempt(free,{},[],start)),'free');
    assert.equal(active.assess({}),'historical');
    assert.equal(active.assess(attempt(trial,member,ledger,now)),'qualified');
    assert.equal(eligibility(trial,{},[],deadline).assess(run),'conditional');
  });
}
test('billing requires positive confirmed payment, trusted price, customer, subscription, active period and live mode',()=>{
  const good=invoice(deadline);
  for (const patch of [{status:'open'},{amount_paid:0},{paid_out_of_band:true},{status_transitions:{}},
    {customer:'wrong'},{subscription:'wrong'},{lines:{data:[]}}]) assert.equal(payment({...good,...patch},member,env,now),undefined);
  assert.equal(payment(good,member,{...env,NODE_ENV:'production'},now),undefined);
  assert.equal(payment(good,member,{...env,STRIPE_PRICE_ID:'price_other'},now),undefined);
  const ledger=[{...payment(good,member,env,now),userId:'a'}];
  for(const patch of [{status:'trialing'},{status:'past_due'},{status:'canceled'},{currentPeriodEnd:now},{plan:'courtesy_trial'}])
    assert.equal(eligibility(trial,{...member,...patch,hasAccess:true},ledger,now).paid,false);
  assert.equal(eligibility(free,member,[],now).paid,false);
  assert.equal(eligibility(free,member,ledger,now+31*day).paid,false);
});
test('verified best per athlete across full population, stable ties, zero, pagination, privacy and withdrawal',()=>{
  const alias='Lion 0123456789';
  const base={...run,id:'a',userId:'a',providerId:'secret',submissionId:'private',verifiedBy:'admin',
    verifiedAt:new Date(now).toISOString(),status:'verified',claimedCount:999,officialCount:0,alias,
    publication:{scope:'push_up/paid-community/v1',granted:true,at:new Date(now).toISOString(),alias}};
  const member={paid:true,assess:()=> 'qualified'};
  const account=id=>id==='missing'?null:member;
  const rows=Array.from({length:125},(_,i)=>({...base,userId:'user'+i,id:String(i).padStart(3,'0'),officialCount:1}));
  rows.unshift({...base,id:'best',officialCount:5,userId:'user0'},base);
  rows.push({...base,id:'late',submittedAt:new Date(now).toISOString(),userId:'user1',officialCount:5});
  for (const invalid of [{status:'unverified'},{officialCount:null},{officialCount:-1},{officialCount:1.1},
    {officialCount:10001},{userId:'missing'},{verifiedBy:null},{publication:null},{alias:'name@example.com'}])
    rows.push({...base,userId:'bad',officialCount:100,...invalid});
  const ranked=rank(rows.reverse(),account);
  assert.equal(ranked.length,126);
  assert.deepEqual(ranked.slice(0,3).map(r=>r.id),['best','late','002']);
  assert.deepEqual(standings(ranked,125,1),[{rank:126,officialCount:0,displayName:alias,date:'2026-01-02'}]);
  assert.equal(personal(base,member,ranked).rewardConsideration,true);
  assert.equal(personal(base,{paid:false,assess:()=> 'inactive'},ranked).rank,undefined);
  assert.equal(rank(rows,()=>({...member,paid:false})).length,0);
  assert.equal(rank(rows,()=>({...member,assess:()=> 'expired'})).length,0);
  base.publication={...base.publication,granted:false};
  assert.equal(rank(rows,account).length,125);
});
test('tier checkout requires deliberate opt-in during a no-card trial and preserves access until payment',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'checkout-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const calls=[];
  const stripeClient={createCustomer:async()=>({id:'cus_one'}),createCheckoutSession:async input=>{
    calls.push(input); return {client_secret:'fixture'};
  }};
  const bridge=require('../src/billing/membershipTierBridge').createMembershipTierBridge({dataDir:dir,env,stripeClient});
  bridge.acceptCourtesyTrial('a');
  const request={userId:'a',priceId:'price_one',secretKey:'fixture',returnUrl:'https://example.test'};
  await assert.rejects(bridge.membershipService.createCheckoutSession(request),{code:'TRIAL_STILL_ACTIVE'});
  for(let i=0;i<2;i++){
    await bridge.membershipService.createCheckoutSession({...request,activateNow:true});
    assert.equal(bridge.effectiveTier('a').source,'courtesy_trial');
    assert.equal(calls[i].trialPeriodDays,0);
  }
  assert.equal(calls[0].idempotencyKey,calls[1].idempotencyKey);
  assert.equal(bridge.membershipService.getMembership('a').status,'trialing');
});
test('a delayed payment cannot restore a deleted subscription',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'deleted-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const ledger=createPaymentLedger(path.join(dir,'proof.json'),env);
  ledger.revoke('a',{id:'sub_a',customer:'cus_a'});
  ledger.record('a',invoice(deadline),member);
  assert.equal(eligibility(trial,member,ledger.read(),now).paid,false);
});
test('a new subscription restores paid and timely trial runs but never free or expired trial runs',()=>{
  const first={...payment(invoice(deadline),member,env,now),userId:'a'};
  const paidRun=attempt(free,member,[first],now);
  const later=now+90*day;
  const rejoined={...member,stripeCustomerId:'cus_new',stripeSubscriptionId:'sub_new'};
  const next={...first,invoice:'in_new',customer:'cus_new',subscription:'sub_new',paidAt:later,start:later,end:later+day};
  const revoked={userId:'a',subscription:'sub_a',revoked:true};
  const before=eligibility(free,member,[first,revoked],later);
  const after=eligibility(free,rejoined,[first,revoked,next],later);
  for(const row of [run,paidRun]){
    assert.equal(before.assess(row),'inactive');
    assert.equal(after.assess(row),'qualified');
  }
  assert.equal(after.assess(attempt(free,{},[],now)),'free');
  const expired=eligibility(free,rejoined,[{...first,paidAt:midnight},revoked,next],later);
  assert.equal(expired.assess(run),'expired');
  assert.equal(eligibility(free,rejoined,[next],later).assess(paidRun),'unconfirmed');
});
