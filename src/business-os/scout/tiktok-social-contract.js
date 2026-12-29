"use strict";
// Pure, server-side TikTok Social MCP contract. No network, persistence, routes,
// tokens at rest, or execution authority are introduced by this module.
const crypto = require("node:crypto");
const RESOURCE = "https://business-api.tiktok.com/open_mcp/tt-ads-mcp-organic-social";
const AUTHORITY = RESOURCE + "/oauth";
const RESOURCE_METADATA = "https://business-api.tiktok.com/.well-known/oauth-protected-resource/open_mcp/tt-ads-mcp-organic-social/";
const AUTH_METADATA = AUTHORITY + "/.well-known/openid-configuration/";
const READ_TOOLS = Object.freeze([
  "account_user_get", "account_user_post_list_get",
  "account_user_benchmark_get", "discovery_search",
  "discovery_search_recommend_get", "account_user_hashtag_suggestion_get",
  "discovery_cml_list_get"
]);
const fail = () => { throw new Error("invalid_tiktok_social_contract"); };
const nonempty = v => typeof v === "string" && v.length > 0 && v.length <= 4096;
function checkResourceMetadata(metadata) {
  if (metadata?.resource !== RESOURCE ||
      !Array.isArray(metadata.authorization_servers) ||
      !metadata.authorization_servers.includes(AUTHORITY)) fail();
  return AUTH_METADATA;
}
function endpoint(value, suffix) {
  if (value !== AUTHORITY + "/tiktok/" + suffix &&
      value !== AUTHORITY + "/tiktok/" + suffix + "/") fail();
  return value;
}
function checkAuthorizationMetadata(metadata) {
  if (!metadata || metadata.issuer !== AUTHORITY) fail();
  return Object.freeze({
    authorization: endpoint(metadata.authorization_endpoint, "authorize"),
    registration: endpoint(metadata.registration_endpoint, "register"),
    token: endpoint(metadata.token_endpoint, "token"),
    revocation: endpoint(metadata.revocation_endpoint, "revoke")
  });
}
function callback(value) {
  if (!nonempty(value)) fail();
  let url;
  try { url = new URL(value); } catch { fail(); }
  if (url.protocol !== "https:" || url.username || url.password ||
      url.search || url.hash || url.href !== value) fail();
  return value;
}
function registrationBody(redirectUri) {
  return {client_name:"Milele Fit SMART Scout",
    redirect_uris:[callback(redirectUri)],token_endpoint_auth_method:"none",
    grant_types:["authorization_code","refresh_token"],response_types:["code"]};
}
function createPkce() {
  const verifier = crypto.randomBytes(32).toString("base64url");
  return {verifier, challenge:crypto.createHash("sha256").update(verifier).digest("base64url"),
    state:crypto.randomBytes(32).toString("base64url")};
}
function authorizationUrl(metadata, {clientId, redirectUri, challenge, state}={}) {
  if (!nonempty(clientId) || !/^[A-Za-z0-9_-]{43}$/.test(challenge || "") ||
      !/^[A-Za-z0-9_-]{43}$/.test(state || "")) fail();
  const url = new URL(checkAuthorizationMetadata(metadata).authorization);
  url.search = new URLSearchParams({response_type:"code",resource:RESOURCE,
    client_id:clientId,redirect_uri:callback(redirectUri),code_challenge:challenge,
    code_challenge_method:"S256",state}).toString();
  return url.href;
}
function exchangeBody({clientId, redirectUri, verifier, code}={}) {
  if (!nonempty(clientId) || !nonempty(code) ||
      !/^[A-Za-z0-9_-]{43}$/.test(verifier || "")) fail();
  return new URLSearchParams({grant_type:"authorization_code",code,
    code_verifier:verifier,redirect_uri:callback(redirectUri),client_id:clientId});
}
function refreshBody({clientId, refreshToken}={}) {
  if (!nonempty(clientId) || !nonempty(refreshToken)) fail();
  return new URLSearchParams({grant_type:"refresh_token",refresh_token:refreshToken,client_id:clientId});
}
function revokeBody({clientId, token, tokenType}={}) {
  if (!nonempty(clientId) || !nonempty(token) || !["access_token","refresh_token"].includes(tokenType)) fail();
  return new URLSearchParams({client_id:clientId,token,token_type_hint:tokenType});
}
// Discovery cannot expand the local allowlist. Never treat provider annotations
// alone as authorization. Caller still needs account/assignment scope, schema
// validation and bounded transport before invoking any tool.
function approvedToolNames(tools) {
  if (!Array.isArray(tools)) fail();
  return READ_TOOLS.filter(name => tools.some(t => t?.name === name && t?.annotations?.readOnlyHint === true &&
    t.inputSchema?.type === "object"));
}
module.exports = Object.freeze({RESOURCE,AUTHORITY,RESOURCE_METADATA,AUTH_METADATA,
  READ_TOOLS,checkResourceMetadata,checkAuthorizationMetadata,registrationBody,
  createPkce,authorizationUrl,exchangeBody,refreshBody,revokeBody,approvedToolNames});
