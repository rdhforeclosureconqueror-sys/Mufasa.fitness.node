"use strict";
const fs = require("node:fs");
const path = require("node:path");
const unique = values => [...new Set(values)].sort();

// Incremental source inventory: legacy literal server declarations plus the
// explicitly reviewed mounted modules and public shell below. Not an Express
// runtime stack audit; other route installers require separate reconciliation.
const literalRoutes = source => [...source.matchAll(/app\.(get|post|put|patch|delete)\(\s*["'`]([^"'`]+)["'`]/g)]
  .map(match => `${match[1].toUpperCase()} ${match[2]}`);
function requireEvidence(condition, message) {
  if (!condition) throw new Error(`Route inventory source drift: ${message}`);
}
function movementRoutes(source) {
  const constant = name => {
    const matches = [...source.matchAll(new RegExp(`\\bconst ${name}\\s*=\\s*["']([^"']+)["']`, "g"))];
    requireEvidence(matches.length === 1, `MI ${name} constant`);
    return matches[0][1];
  };
  const ui = constant("ui"), api = constant("api");
  requireEvidence(/app\.use\(\s*api\s*,\s*router\s*\)/.test(source), "MI API mount");
  const registrations = [...source.matchAll(/\b(app|router)\.(get|post|put|patch|delete)\s*\(/g)];
  const routes = [];
  for (const match of registrations) {
    const rest = source.slice(match.index + match[0].length);
    const arg = match[1] === "app"
      ? rest.match(/^\s*ui\s*(?:\+\s*["']([^"']+)["']\s*)?,/)
      : rest.match(/^\s*["']([^"']+)["']\s*,/);
    requireEvidence(arg, `unrecognized MI ${match[1]}.${match[2]} registration`);
    routes.push(`${match[2].toUpperCase()} ${match[1] === "app" ? ui : api}${arg[1] || ""}`);
  }
  return routes;
}
// The Council installer uses a constant prefix instead of literal route paths.
// Parse only this reviewed prefix and fail closed on unsupported expressions.
function councilRoutes(source) {
  const declarations=[...source.matchAll(/\bconst councilPath\s*=\s*["']([^"']+)["']/g)];
  const registrations=[...source.matchAll(/\bapp\.(get|post|put|patch|delete)\s*\(\s*councilPath\b/g)];
  if(!declarations.length&&!registrations.length)return [];
  requireEvidence(declarations.length===1,"Council path constant");
  return registrations.map(match=>{
    const rest=source.slice(match.index+match[0].length);
    const arg=rest.match(/^\s*(?:\+\s*["']([^"']+)["']\s*)?,/);
    requireEvidence(arg,"unrecognized Council route expression");
    return `${match[1].toUpperCase()} ${declarations[0][1]}${arg[1]||""}`;
  });
}
function collectInventory(root) {
  const read = file => fs.readFileSync(path.join(root,file),"utf8");
  const server = read("server.js"), world = read("world-bridge-server.js");
  const modules = [
    [server, /\binstallAdminWorkspaceRoutes\s*\(\s*\{/, "src/routes/adminWorkspaceRoutes.js"],
    [server, /\binstallCommunityCardRoutes\s*\(\s*\{/, "src/routes/communityCardRoutes.js"],
    [world, /\binstallRugbyProfileRoutes\s*\(\s*\{/, "src/routes/rugbyProfileRoutes.js"]
  ];
  const routes = [...literalRoutes(server),...councilRoutes(server)];
  for (const [host, install, file] of modules) {
    requireEvidence(install.test(host), `installer ${file}`);
    routes.push(...literalRoutes(read(file)));
  }
  requireEvidence(/\binstallMovementIntelligence\s*\(\s*\{/.test(server), "MI installer");
  routes.push(...movementRoutes(read("src/motion-intelligence/routes.js")));
  requireEvidence(/app\.use\(\s*express\.static\(\s*PUBLIC_DIR\b/.test(server), "public shell static mount");
  requireEvidence(fs.statSync(path.join(root,"public/community-entrance.html")).isFile(), "community entrance shell");
  routes.push("GET /community-entrance.html");
  return unique(routes);
}
function auditInventory(runtime, contract) {
  const declared = contract.map(item => `${item.method} ${item.path}`);
  const runtimeSet = new Set(runtime), contractSet = new Set(declared), seen = new Set();
  const duplicates = [];
  for (const key of declared) { if (seen.has(key)) duplicates.push(key); seen.add(key); }
  const incomplete = contract.filter(item => !item.publicOutput ||
    (item.authentication === "required" && !item.ownership && !item.requiredPermissions?.length) ||
    (item.method !== "GET" && item.authentication === "public" && !item.publicWrite) ||
    (item.authentication === "owner-motion-lab-session" && (!item.ownership || !item.featureFlag ||
      (item.method !== "GET" && !item.publicWrite))))
    .map(item => `${item.method} ${item.path}`);
  return {missing: unique(runtime.filter(key => !contractSet.has(key))),
    stale: unique(declared.filter(key => !runtimeSet.has(key))), duplicates: unique(duplicates), incomplete: unique(incomplete)};
}
module.exports = {collectInventory, auditInventory, movementRoutes, councilRoutes};
