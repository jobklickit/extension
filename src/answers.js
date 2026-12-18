// Serialized by scripting.executeScript. Only invoked on an explicit review click.
function reviewApplication(origin) {
  if (location.origin !== origin || location.protocol !== "https:") return [];
  const allowed = /motivation|warum (?:möchten|willst|bewerb|interessier)|why (?:do you|would you|are you)|berufserfahrung|erfahrung mit|experience (?:with|in)|kenntnisse|skills|eintrittstermin|eintrittsdatum|start date|kündigungsfrist|notice period|verfügbar ab/i;
  const blocked = /password|passwort|secret|pin\b|token|otp|login|account|konto|iban|bank|credit|karte|salary|gehalt|verdienst|vergütung|steuer|tax|identity|passport|ausweis|versicher|name|adresse|address|phone|telefon|mail|geburt|birth|gender|geschlecht|orientierung|religio|ethni|race\b|nationalit|citizen|disabil|behinder|health|gesundheit|medical|krank|diagnos|visa|veteran|politic|familienstand|marital|criminal|straf/i;
  const results = [];
  for (const field of document.querySelectorAll("textarea, input")) {
    if (!["textarea", "text", "date"].includes(field.type) || field.disabled || field.readOnly ||
        field.closest("[hidden],[inert],[aria-hidden=true]") || !field.getClientRects().length ||
        getComputedStyle(field).visibility !== "visible" || getComputedStyle(field).opacity === "0") continue;
    if (field.autocomplete && !["off", "on"].includes(field.autocomplete)) continue;
    const label = field.labels?.[0]?.textContent || field.getAttribute("aria-label") || "";
    const question = label.replace(/\s+/g, " ").trim();
    if (!question || question.length > 240 || !allowed.test(question)) continue;
    const context = field.closest("fieldset")?.querySelector("legend")?.textContent || "";
    if (blocked.test([question, context, field.getAttribute("aria-label"), field.name, field.id, field.placeholder].join(" "))) continue;
    const answer = field.value.trim();
    if (!answer || answer.length > 3000 || /@|(?:\d[ -]?){10}|https?:\/\//i.test(answer)) continue;
    results.push({ question, answer });
    if (results.length === 20) break;
  }
  return results;
}

function approvedAnswers(rows) {
  return rows.filter(row => row.check.checked && row.editor.value.trim())
    .map(row => ({ question: row.question, answer: row.editor.value.trim().slice(0, 3000) }));
}

if (typeof module !== "undefined") module.exports = { reviewApplication, approvedAnswers };
else (() => {
  const api = globalThis.browser ?? chrome;
  const $ = id => document.getElementById(id);
  const local = api.storage.local;
  const session = api.storage.session;
  const key = "applicationReview";
  const historyKey = "approvedApplications";
  const status = $("answer-status");
  const history = $("answer-history");
  const review = $("answer-review");
  const active = async () => (await api.tabs.query({ active: true, currentWindow: true }))[0];
  const saved = async () => (await local.get(historyKey))[historyKey] || [];
  const current = async () => (await session?.get(key))?.[key];
  let rows = [];
  let reviewed;
  const element = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  function action(button, handler) {
    button.addEventListener("click", async () => {
      button.disabled = true;
      status.textContent = "";
      try { await handler(); }
      catch { status.textContent = "Aktion fehlgeschlagen. Bitte prüfe die Seite und versuche es erneut."; }
      finally { button.disabled = false; }
    });
  }
  function clearPreview() {
    rows = [];
    reviewed = undefined;
    review.replaceChildren();
    $("answer-save").hidden = true;
  }
  async function refresh() {
    clearPreview();
    const state = await current();
    const running = state && state.until > Date.now();
    $("answer-start").hidden = !!running || !session;
    $("answer-check").hidden = $("answer-cancel").hidden = !running;
    $("answer-session").textContent = running ? "Aktiv auf " + state.host + ". Vor dem Absenden Antworten prüfen." :
      session ? "Erst beim Prüfen werden passende sichtbare Felder der aktuellen Seite gelesen." : "Sitzungsspeicher nicht verfügbar.";
    history.replaceChildren();
    for (const item of await saved()) {
      const details = element("details", "");
      details.append(element("summary", item.host + " · " + new Date(item.time).toLocaleString("de-DE")));
      for (const pair of item.pairs) {
        const label = element("label", pair.question);
        const area = element("textarea", "");
        area.readOnly = true;
        area.value = pair.answer;
        area.addEventListener("focus", () => area.select());
        label.append(area);
        details.append(label);
      }
      const remove = element("button", "Eintrag löschen");
      remove.type = "button";
      remove.className = "btn";
      action(remove, async () => {
        await local.set({ [historyKey]: (await saved()).filter(entry => entry.id !== item.id) });
        await refresh();
      });
      details.append(remove);
      history.append(details);
    }
  }
  action($("answer-start"), async () => {
    const tab = await active();
    if (!tab?.url?.startsWith("https:") || tab.incognito) {
      status.textContent = "Bitte öffne ein Bewerbungsformular in einem normalen HTTPS-Tab.";
      return;
    }
    const { host, origin } = new URL(tab.url);
    await session.set({ [key]: { tabId:tab.id, origin, host, id:crypto.randomUUID(), until:Date.now()+3600000 } });
    await refresh();
  });
  action($("answer-cancel"), async () => { await session.remove(key); await refresh(); });
  action($("answer-check"), async () => {
    clearPreview();
    const tab = await active();
    const state = await current();
    if (!state || state.until <= Date.now() || state.tabId !== tab?.id || !tab.url || new URL(tab.url).origin !== state.origin) {
      await refresh();
      status.textContent = "Bitte öffne den ursprünglichen Tab oder starte eine neue Sitzung.";
      return;
    }
    const [frame] = await api.scripting.executeScript({target:{tabId:tab.id}, func:reviewApplication, args:[state.origin]});
    if ((await current())?.id !== state.id) return;
    reviewed = state;
    for (const { question, answer } of frame.result || []) {
      const label = element("label", "");
      const check = element("input", "");
      check.type = "checkbox";
      label.append(check, document.createTextNode(" " + question));
      const editor = element("textarea", "");
      editor.setAttribute("aria-label", question);
      editor.maxLength = 3000;
      editor.value = answer;
      rows.push({question, check, editor});
      review.append(label, editor);
    }
    $("answer-save").hidden = !rows.length;
    status.textContent = rows.length ? "Bitte prüfe deine Antworten und wähle einzeln aus, was gespeichert werden soll." : "Keine geeigneten Antworten gefunden.";
  });
  action($("answer-save"), async () => {
    const pairs = approvedAnswers(rows);
    if (!pairs.length) { status.textContent = "Bitte mindestens eine Antwort auswählen."; return; }
    const state = await current();
    if (!state || state.id !== reviewed?.id || state.until <= Date.now()) {
      await refresh();
      status.textContent = "Sitzung beendet. Bitte neu starten.";
      return;
    }
    const entries = await saved();
    if (entries.length >= 30) { status.textContent = "Speicher voll. Bitte zuerst einen alten Eintrag löschen."; return; }
    await local.set({[historyKey]: [{ id:state.id, host:state.host, time:Date.now(), pairs }, ...entries]});
    await session.remove(key);
    await refresh();
    status.textContent = "Auswahl lokal gespeichert.";
  });
  refresh().catch(() => { status.textContent = "Lokaler Speicher nicht verfügbar."; });
})();
