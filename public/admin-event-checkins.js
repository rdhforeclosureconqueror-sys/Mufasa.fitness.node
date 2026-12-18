"use strict";
const status=document.getElementById("status"),rows=document.getElementById("rows");
async function load(){
 try{
  const readiness=await window.AuthNavigation.requireUser({returnTo:location.pathname+location.search});
  if(!readiness?.ok){status.textContent="Sign in required: "+(readiness?.reason||"no verified session");return;}
  const auth=window.AuthStateRuntime?.getCanonicalAuthState?.();
  const roles=auth?.user?.roles||(auth?.user?.role?[auth.user.role]:[]);
  if(!window.AuthStateRuntime?.getAuthToken?.()){status.textContent="Authentication token missing after login. Reopen from your dashboard.";return;}
  const result=await window.MaatApiClient.request("/api/admin/event-checkins");
  if(!result.ok){const reason=(typeof result.payload?.error==="string"?result.payload.error:result.payload?.error?.message)||result.error?.message||result.error?.code||"Access denied or unavailable";throw Error(reason==="missing_token"?"No authentication token reached the backend.":reason+" (browser roles: "+(roles.join(", ")||"unknown")+")")}
  const data=result.payload?.data||[];
  status.textContent=data.length+" event check-in(s)";
  rows.replaceChildren(...data.map(x=>{
   const row=document.createElement("tr");
   const cell=value=>{const td=document.createElement("td");td.textContent=String(value??"");row.append(td);return td;};
   cell(x.event);
   const guest=cell(x.name),email=document.createElement("p");
   email.textContent=String(x.email??"");guest.append(email);
   cell(new Date(x.createdAt).toLocaleString());
   cell(x.before);cell(x.after?.response||"—");
   cell(x.after?"Complete":"Awaiting reflection");
   return row;
  }));
 }catch(e){status.textContent=e.message;rows.replaceChildren()}
}
load();
