"use strict";
(() => {
  const token = localStorage.getItem("mufasa_auth_token") || sessionStorage.getItem("mufasa_auth_token") || localStorage.getItem("authToken");
  const headers = { authorization: `Bearer ${token || ""}` };
  const status = document.getElementById("status"), clients = document.getElementById("clients"), detail = document.getElementById("detail");
  let selected = null;
  async function api(url, options = {}) { const response = await fetch(url, { ...options, headers: { ...headers, ...(options.body ? { "content-type": "application/json" } : {}) } }); const value = await response.json(); if (!response.ok) throw new Error(value.error?.message || "Request failed"); return value.data; }
  function text(parent, tag, value) { const node = document.createElement(tag); node.textContent = value == null ? "—" : String(value); parent.appendChild(node); return node; }
  async function load() { status.textContent = "Loading assigned clients…"; clients.replaceChildren(); try { const query = new URLSearchParams(new FormData(document.getElementById("filters"))); const data = await api(`/api/trainer/clients?${query}`); status.textContent = data.clients.length ? `${data.clients.length} assigned client(s)` : "No assigned clients match these filters."; for (const client of data.clients) { const button = document.createElement("button"); button.className = "client"; text(button,"strong",client.displayName); text(button,"span",`${client.intakeStatus} intake · ${client.healthReviewStatus} health review · ${client.programStatus}`); if(client.gettingStartedTotalCount) text(button,"span",`Getting started: ${client.gettingStartedCompletedCount}/${client.gettingStartedTotalCount} · Next: ${client.gettingStartedNextAction || "complete"}${client.readyForTrainerProgramming ? " · READY FOR TRAINER PROGRAMMING" : ""}`); button.addEventListener("click", () => open(client.userId)); clients.appendChild(button); } } catch (error) { status.textContent = `${error.message}. Retry with Apply.`; } }
  async function open(id) {
    selected = id;
    const review = document.getElementById("push-up-review-link");
    review.hidden = true;
    try {
      const data = await api(`/api/trainer/clients/${encodeURIComponent(id)}`);
      if (selected !== id) return;
      detail.hidden = false;
      document.getElementById("client-name").textContent = data.summary.displayName;
      review.href = "/push-up-mastery-coach.html?" + new URLSearchParams({ athlete: id });
      review.hidden = false;
      document.getElementById("overview").textContent = JSON.stringify({ gettingStarted:data.gettingStarted, journey:data.journey, health:data.health, transformation:data.transformation, training:data.training, nutrition:data.nutrition, assessments:data.assessments }, null, 2);
      await loadNotes();
    } catch (error) { if (selected === id) status.textContent = error.message; }
  }
  async function loadNotes() { const data = await api(`/api/trainer/clients/${encodeURIComponent(selected)}/notes`), target=document.getElementById("notes"); target.replaceChildren(); for(const note of data.notes) text(target,"p",`${note.body}\n${new Date(note.createdAt).toLocaleString()}`); }
  document.getElementById("filters").addEventListener("submit", (event) => { event.preventDefault(); load(); });
  document.getElementById("program").addEventListener("submit", async (event) => { event.preventDefault(); const body=Object.fromEntries(new FormData(event.target)); try { await api(`/api/trainer/clients/${encodeURIComponent(selected)}/program`,{method:"PUT",body:JSON.stringify(body)}); status.textContent="Program saved."; await open(selected); } catch(error){status.textContent=error.message;} });
  document.getElementById("note").addEventListener("submit", async (event) => { event.preventDefault(); const body=Object.fromEntries(new FormData(event.target)); try { await api(`/api/trainer/clients/${encodeURIComponent(selected)}/notes`,{method:"POST",body:JSON.stringify(body)}); event.target.reset(); await loadNotes(); } catch(error){status.textContent=error.message;} });
  load();
})();
