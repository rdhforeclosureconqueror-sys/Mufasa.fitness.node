(() => {
  "use strict";
  const origin = () => window.MaatApiClient?.origin?.() || window.MAAT_BACKEND_ORIGIN || "https://mufasa-fitness-node.onrender.com";
  const request = async (path, options = {}) => {
    await window.AuthStateRuntime?.whenReady?.();
    const token = window.AuthStateRuntime?.getAuthToken?.();
    if (!token) throw Error("Sign in required");
    const response = await fetch(origin() + path, { method: options.method || "GET", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, cache: "no-store", credentials: "omit" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(payload?.error?.message || "Community presence is unavailable.");
    return payload.data || payload;
  };
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const palette = theme => ({ kente: "linear-gradient(145deg,#1c6048,#0d3028,#8a382b)", indigo: "linear-gradient(145deg,#273b76,#142351,#9e4d36)", sunset: "linear-gradient(145deg,#8e392e,#5d221d,#173d35)", earth: "linear-gradient(145deg,#65432d,#3f281d,#244b40)", royal: "linear-gradient(145deg,#542a68,#331b4b,#124842)" }[theme] || "linear-gradient(145deg,#1c6048,#0d3028)");
  const avatarStage = theme => ({emerald:"radial-gradient(circle at 50% 24%,#1b6651,#061914 72%)",midnight:"radial-gradient(circle at 50% 24%,#243452,#070c18 72%)",indigo:"radial-gradient(circle at 50% 24%,#483d83,#12102b 72%)",sunset:"radial-gradient(circle at 50% 24%,#914c36,#25120e 72%)",royal:"radial-gradient(circle at 50% 24%,#683f78,#1d1029 72%)"}[theme]||"radial-gradient(circle at 50% 24%,#1b6651,#061914 72%)");
  const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=String(text);return e;};
  const safeBackground=card=>typeof card.backgroundImage==="string"&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(card.backgroundImage)&&card.backgroundImage.length<=600000?'url("'+card.backgroundImage+'")':palette(card.colorTheme);
  async function mountAvatar(card, dialog) {
    const target = dialog.querySelector("#memberAvatarSpace"), status = dialog.querySelector("#memberAvatarStatus");
    if (!target || !card.avatarModelUrl || !window.MileleCommunityAvatar?.create) { if (status) status.textContent = "No shared avatar yet."; return; }
    try {
      await window.AuthStateRuntime?.whenReady?.();
      const token = window.AuthStateRuntime?.getAuthToken?.();
      if (!token) throw Error("Sign in required");
      const viewer = window.MileleCommunityAvatar.create({ container: target, token, backend: origin(), preferredClip: card.animationClip || "", transparentBackground: true, reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true, onStatus: code => { if (!status) return; const ready = ["playing", "static-avatar", "reduced-motion"].includes(code); status.hidden = ready; status.textContent = ready ? "" : "Avatar unavailable"; } });
      dialog.addEventListener("close", () => viewer.dispose(), { once: true });
      await viewer.start(card.avatarModelUrl);
    } catch (_) { if (status) status.textContent = "Avatar unavailable right now."; }
  }
  function openCard(card) {
    let dialog = document.getElementById("memberIdDialog");
    if (!dialog) { dialog = document.createElement("dialog"); dialog.id = "memberIdDialog"; document.body.append(dialog); }
    const background=safeBackground(card),close=node("button","btn secondary","Close");close.type="button";close.id="closeMemberId";const section=node("section","member-id-view"),avatar=node("div","member-avatar"),status=node("span","","Loading avatar…");avatar.id="memberAvatarSpace";avatar.setAttribute("aria-label",String(card.displayName??"")+"'s avatar");status.id="memberAvatarStatus";avatar.append(status);section.append(node("p","eyebrow","COMMUNITY MEMBER"),avatar,node("h2","",card.displayName),node("p","",card.bioShort||"Here for the wellness journey."),node("p","muted",(card.interests||[]).join(" · ")),node("p","muted",(card.goals||[]).join(" · ")));const highlights=card.assessmentHighlights||[];if(highlights.length){const group=node("div","member-highlights");group.append(node("p","eyebrow","LOVE & LOYALTY · TOP CARDS"));for(const value of highlights){const item=node("span","member-highlight",typeof value==="string"?value:value.label);item.dataset.highlightSource=typeof value==="string"?"":String(value.source??"");group.append(item);}section.append(group);}dialog.replaceChildren(close,node("p","eyebrow","MILELE FIT · COMMUNITY ID"),section);
    dialog.querySelector(".member-id-view").style.backgroundImage = `linear-gradient(180deg,rgba(3,19,14,.20),rgba(3,19,14,.70)),${background}`;
    dialog.querySelector("#memberAvatarSpace").style.background = avatarStage(card.avatarAreaTheme);
    dialog.querySelector("#closeMemberId").addEventListener("click", () => dialog.close());
    dialog.showModal();
    mountAvatar(card, dialog);
  }
  function render(members) {
    const target = document.getElementById("onlineMembers"); if (!target) return;
    if (!members.length) { target.replaceChildren(node("p","muted","No shared Community IDs are active right now. When members arrive, their names will light up here.")); return; }
    target.replaceChildren(...members.map(member=>{const button=node("button","member-online"),dot=node("span","online-dot"),label=node("span","member-online-label");button.type="button";button.style.backgroundImage="linear-gradient(160deg,rgba(5,20,15,.18),rgba(5,20,15,.85)),"+safeBackground(member);dot.setAttribute("aria-hidden","true");label.append(node("strong","",member.displayName),node("small","",(member.interests||["Community"])[0]));button.append(dot,label,node("span","member-online-open","View ID"));button.addEventListener("click",async()=>{try{openCard((await request("/api/community/members/"+encodeURIComponent(member.userId)+"/card")).card);}catch(error){alert(error.message);}});return button;}));
  }
  async function refresh() {
    try { await request("/api/me/community/presence", { method: "POST" }); const data = await request("/api/me/community/presence"); render(data.members || []); }
    catch (error) { const target = document.getElementById("onlineMembers"); if (target) target.replaceChildren(node("p","muted",error.message)); }
  }
  async function applyPersonalHubLook() {
    try {
      const data = await request("/api/me/community-card"), card = data.card;
      if (card?.useHubBackground !== true) return;
      const base = safeBackground(card);
      document.body.classList.add("personal-hub-look");
      document.body.style.backgroundImage = `linear-gradient(rgba(6,19,13,.74),rgba(6,19,13,.82)),${base}`;
    } catch (_) {}
  }
  window.addEventListener("pagehide", () => clearInterval(window.__communityPresenceTimer), { once: true });
  window.addEventListener("DOMContentLoaded", () => { applyPersonalHubLook(); refresh(); window.__communityPresenceTimer = setInterval(refresh, 45_000); });
})();
