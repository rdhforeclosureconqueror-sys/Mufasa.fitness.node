"use strict";
const {createProductPortfolioEvidenceReader,MATRIX}=require("../command/product-portfolio-evidence");
// Research taxonomy, not a second product catalog or release authority.
const DOMAINS=Object.freeze({
 nutrition:{aliases:["nutrition lab","nutrition"],features:["nutrition"],documents:[],topics:["holistic nutrition","whole foods","diet","calorie tracking","sports nutrition"]},
 rugby:{aliases:["rugby hq","rugby"],features:[],documents:["RUGBY_IQ"],topics:["rugby conditioning","rugby iq","rugby assessments","rugby rehabilitation","rugby tackle progression"]},
 fitness:{aliases:["milele fit","milele fit fitness","fitness"],features:["workout","exercise-hub","program"],documents:["FITNESS","PUSH_UP_CHALLENGE"],topics:["fitness training","fitness challenges","calisthenics","weight management","pushup challenge"]}
});
function createProductResearchPlanner({readPortfolio=createProductPortfolioEvidenceReader()}={}){
 return function plan(product){
  if(typeof product!=="string"||product.length>100)throw Error("product_unknown");
  const key=Object.keys(DOMAINS).find(k=>DOMAINS[k].aliases.includes(product.trim().toLowerCase()));
  if(!key)throw Error("product_unknown");
  const spec=DOMAINS[key],portfolio=readPortfolio();
  const sources=Array.isArray(portfolio?.sources)?portfolio.sources:[];
  const matrix=sources.find(s=>s.source===MATRIX&&s.status==="READ");
  const capabilities=(Array.isArray(matrix?.features)?matrix.features:[]).filter(f=>spec.features.includes(f.featureId)).map(f=>({featureId:f.featureId,name:f.name,recordedLaunchStatus:f.launchStatus,source:MATRIX,sha256:matrix.sha256}));
  const historicalSources=sources.filter(s=>spec.documents.includes(s.domain)&&["READ","PARTIAL"].includes(s.status)).map(s=>({source:s.source,domain:s.domain,status:s.status,sha256:s.sha256}));
  return {product:key,capabilities,historicalSources,portfolioStatus:portfolio?.status||"UNAVAILABLE",currentReadiness:"UNKNOWN",queries:spec.topics.map(topic=>({keyword:topic.replace(/ /g,""),legacyKeyword:topic,basis:"PRODUCT_DOMAIN_RESEARCH_HYPOTHESIS"})),trendStatus:"UNKNOWN",executionAuthorized:false,analystAdvanceAuthorized:false,limitations:["Research topics are hypotheses, not verified product capabilities.","Historical records do not establish current release readiness.","No provider acquisition or trend measurement performed."]};
 };
}
module.exports={createProductResearchPlanner};
