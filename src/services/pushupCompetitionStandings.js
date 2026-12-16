'use strict';
function verified(a) {
  return Boolean(a.id && a.providerId && a.submissionId && a.verifiedBy && a.userId &&
    a.status === 'verified' && Date.parse(a.verifiedAt) >= Date.parse(a.submittedAt) &&
    Number.isInteger(a.officialCount) && a.officialCount >= 0 && a.officialCount <= 10000);
}
function consented(a) {
  const c = a.publication;
  return Boolean(c?.scope === 'push_up/paid-community/v1' && c.granted === true &&
    c.alias === a.alias && /^Lion [A-F0-9]{10}$/.test(a.alias) && Date.parse(c.at) >= Date.parse(a.verifiedAt));
}
function compare(a,b) {
  return b.officialCount - a.officialCount || Date.parse(a.submittedAt) - Date.parse(b.submittedAt) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
function rank(rows, account) {
  const best = new Map();
  for (const a of rows) {
    if (!verified(a) || !consented(a)) continue;
    const member = account(a.userId);
    if (!member?.paid || member.assess(a) !== 'qualified') continue;
    if (!best.has(a.userId) || compare(a,best.get(a.userId)) < 0) best.set(a.userId,a);
  }
  return [...best.values()].sort(compare);
}
function standings(ranked,offset,limit) {
  return ranked.slice(offset,offset+limit).map((a,i) => ({
    rank:offset+i+1,displayName:a.alias,officialCount:a.officialCount,date:a.submittedAt.slice(0,10)
  }));
}
function personal(row,member,ranked) {
  const status = member?.assess(row) || 'unconfirmed';
  const canPublish = Boolean(verified(row) && member?.paid && status === 'qualified' && /^Lion [A-F0-9]{10}$/.test(row.alias));
  const position = canPublish ? ranked.findIndex(a => a.id === row.id) + 1 : 0;
  return {id:row.id,submittedAt:row.submittedAt,claimedCount:row.claimedCount,
    officialCount:verified(row) ? row.officialCount : null, eligibility:status,
    deadline:row.eligibility?.deadline, published:consented(row), canPublish,
    alias:canPublish ? row.alias : undefined, rewardConsideration:position > 0,
    ...(position ? {rank:position} : {})};
}
module.exports = {rank,standings,personal};
