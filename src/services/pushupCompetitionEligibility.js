'use strict';
const fs = require('node:fs');
const {randomUUID} = require('node:crypto');
const {resolvePlanIdFromStripePrice} = require('../billing/membershipPlans');

const policy = 'push_up/60s/v2';
const dallas = new Intl.DateTimeFormat('en-US', {
  timeZone:'America/Chicago', year:'numeric', month:'2-digit', day:'2-digit'
});

// Access is [start,end). Find the first instant after the last Dallas date
// with trial access. This also handles 23 and 25 hour days and midnight expiry.
function conversionCutoff(end) {
  if (!Number.isSafeInteger(end) || end <= 0 || end > 8640000000000000 - 26*3600000) return null;
  let last = end - 1, next = last + 26 * 3600000;
  const date = dallas.format(last);
  while (next - last > 1) {
    const middle = last + Math.floor((next-last)/2);
    if (dallas.format(middle) === date) last = middle;
    else next = middle;
  }
  return next;
}
const id = value => typeof value === 'string' ? value : value?.id;
const seconds = value => Number.isSafeInteger(value) && value > 0 ? value * 1000 : null;

// Only call with a signature-verified Stripe event or a server-retrieved invoice.
function payment(invoice, membership, env, now) {
  const customer = id(invoice?.customer);
  const subscription = id(invoice?.subscription || invoice?.parent?.subscription_details?.subscription);
  const paidAt = seconds(invoice?.status_transitions?.paid_at);
  if (!invoice?.id || invoice.status !== 'paid' || invoice.paid_out_of_band ||
      invoice.collection_method !== 'charge_automatically' || !(invoice.amount_paid > 0) ||
      !paidAt || paidAt > now || !customer || !subscription ||
      customer !== membership.stripeCustomerId || subscription !== membership.stripeSubscriptionId ||
      (env.NODE_ENV !== 'test' && invoice.livemode !== true)) return;
  for (const line of invoice.lines?.data || []) {
    const price = id(line.price || line.pricing?.price_details?.price);
    const start = seconds(line.period?.start), end = seconds(line.period?.end);
    if (!(line.amount > 0) || line.proration || line.parent?.subscription_item_details?.proration ||
        !resolvePlanIdFromStripePrice(price, env) || !start || !end || start >= end || paidAt >= end) continue;
    return {invoice:invoice.id, customer, subscription, price, start, end, paidAt};
  }
}

// Separate from profile data and public membership projections. Single-writer DATA_DIR.
function createPaymentLedger(file, env) {
  function read() {
    try { return JSON.parse(fs.readFileSync(file,'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  }
  function record(userId, invoice, membership) {
    const proof = payment(invoice, membership, env, Date.now());
    if (!userId || !proof) return;
    append({...proof, userId}, p => p.invoice === proof.invoice);
  }
  // A delayed invoice must never reopen a permanently deleted subscription.
  function revoke(userId, subscription) {
    if (!userId || !subscription?.id || !subscription.customer) return;
    append({userId,subscription:subscription.id,revoked:true},
      p => p.revoked && p.userId === userId && p.subscription === subscription.id);
  }
  function append(entry, duplicate) {
    const entries = read();
    if (entries.some(duplicate)) return;
    entries.push(entry);
    const tmp = file + '.' + randomUUID();
    try {
      fs.writeFileSync(tmp, JSON.stringify(entries), {flag:'wx', mode:0o600});
      fs.renameSync(tmp,file);
    } finally { fs.rmSync(tmp,{force:true}); }
  }
  return {read,record,revoke};
}

function eligibility(user, membership, ledger, now = Date.now()) {
  const records = ledger.filter(p => p.userId === user.userId);
  const revoked = records.some(p => p.revoked && p.subscription === membership.stripeSubscriptionId);
  const payments = records.filter(p => !p.revoked && p.invoice && p.subscription && p.customer &&
    p.price && Number.isSafeInteger(p.paidAt) && p.paidAt > 0 && p.paidAt <= now &&
    Number.isSafeInteger(p.start) && Number.isSafeInteger(p.end) && p.start < p.end).sort((a,b) => a.paidAt-b.paidAt);
  const current = !revoked && membership.status === 'active' && membership.plan !== 'courtesy_trial' &&
    (!membership.currentPeriodEnd || membership.currentPeriodEnd > now) &&
    payments.find(p => p.customer === membership.stripeCustomerId && p.subscription === membership.stripeSubscriptionId &&
      p.paidAt <= now && p.start <= now && now < p.end);
  const trials = [
    ['access',Date.parse(user.trialAccess?.acceptedAt),Date.parse(user.trialAccess?.expiresAt)],
    ['courtesy',user.courtesyTrial?.acceptedAt,user.courtesyTrial?.endsAt],
    ['stripe',membership.trialStart,membership.trialEnd]
  ];
  const trial = trials.find(([,start,end]) => Number.isSafeInteger(start) && start > 0 &&
    Number.isSafeInteger(end) && start <= now && now < end);
  const snapshot = {policy, submittedAt:new Date(now).toISOString(), classification:'free', outcome:'private'};
  if (current) Object.assign(snapshot,{classification:'paid',outcome:'qualified',invoice:current.invoice,paidAt:current.paidAt});
  else if (trial) Object.assign(snapshot,{classification:'trial',outcome:'conditional',
    trialId:trial[0]+'-'+trial[1],start:trial[1],trialEnd:trial[2],deadline:conversionCutoff(trial[2])});
  else if (membership.status === 'active') snapshot.classification = 'unconfirmed';

  function assess(row) {
    const s = row.eligibility, at = Date.parse(row.submittedAt);
    if (s?.policy !== policy || s.submittedAt !== row.submittedAt || !Number.isFinite(at) || at > now) return 'historical';
    let proof;
    if (s.classification === 'paid') {
      proof = payments.find(p => p.invoice === s.invoice && p.paidAt === s.paidAt &&
        p.paidAt <= at && p.start <= at && at < p.end);
    } else if (s.classification === 'trial' && Number.isSafeInteger(s.start) &&
        Number.isSafeInteger(s.trialEnd) && s.start > 0 && s.trialId && s.start <= at && at < s.trialEnd &&
        Number.isSafeInteger(s.deadline) && s.deadline === conversionCutoff(s.trialEnd)) {
      proof = payments.find(p => p.paidAt >= s.start && p.paidAt < s.deadline);
      if (!proof) return now < s.deadline ? 'conditional' : 'expired';
    } else return s.classification === 'free' ? 'free' : 'unconfirmed';
    if (!proof) return 'unconfirmed';
    // Proof belongs to this account. New subscriptions restore qualifying
    // attempts without changing the historical trial window or consent.
    return current ? 'qualified' : 'inactive';
  }
  return {snapshot, paid:Boolean(current), assess};
}
module.exports = {createPaymentLedger, eligibility, payment, conversionCutoff};
