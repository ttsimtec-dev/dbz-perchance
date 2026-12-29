// =====================================================================
//  shared/code/session.js  ·  session v1.2.0 (2026-12-26)
//  Story state per thread, with no work for the player:
//  - customData.story = { stage 1-4, known }: set by /start (scene or "etap X wie tak"), then kept up
//    to date by a quiet check every few AI replies (never goes down on its own)
//  - the current stage and secret go into the thread's reminder, so the AI follows them
//  - /stan shows it; /etap N and /wie tak|nie correct it
//  - /zapisz: state + a short story summary as a ready "/wczytaj ..." line to copy
//  - /wczytaj <line>: in a new thread, restores outfit, place, tan, stage and secret and lets the AI
//    continue from the summary
//  v1.1.0 (test 11: Chi-Chi ignored /wie and /wczytaj; thread customData and the thread reminder were
//  not always saved): every change of stage or secret is also written into the conversation as a
//  note only the AI sees ("Story state from now on: …"), which the model follows and which is always
//  saved; the state is read back from those notes when customData is empty; /wczytaj opens like
//  /start (the AI writes the first scene of the continuation from the summary).
//  v1.2.0 (Mrs. Brief tests 3-5, Android 18 test 5: the model sometimes copies an earlier reply almost word
//  for word, and once it starts it keeps doing it): anti-repeat – every new AI reply is compared with the
//  last 8 (overlap of 4-word chunks; normal replies 0-0.3, copies 0.6-1.0); above 0.45 it is rewritten once
//  with a "write something new and move the scene forward" instruction. The new text is kept only if it is
//  itself not a copy.
//  v1.3.0 (chat test 23, Videl after /wczytaj etap=4 tajemnica=tak: "lovers? who do you think you're
//    talking to"): the thread's saved reminder still said "stage 1, Ron does not know" – changes to
//    oc.thread.character / customData were not saved, so the model got the old state at the end of
//    every prompt. Now the reminder carries no state at all (only the character's own reminder),
//    and the binding STORY STATE note (stage, who knows, form) is a message that moves to the end
//    of the chat after every reply of hers – messages are always saved.
//    The note also says which form she is in and how she acts in it (form.altNote / baseNote).
//  v1.2.2 (engine v1.10.0, two forms): the reminder and /stan say which form the character is in
//    (e.g. "She is now Lilith, in her demon form"), so the text keeps track of it.
//  v1.2.1: only replies with at least 15 four-word chunks are checked (a short line like "Yes." could share
//  all its few chunks with an earlier reply and be rewritten for nothing).
//  Needs `oc`, `CFG` (CFG.story = { secret, stages: [4 descriptions] }) and globalThis.dbzEngine
//  (image-engine.js v1.9.0+, loaded first).
// =====================================================================
{
  const SESSION_VERSION = "1.3.0";
  const E = globalThis.dbzEngine;
  const S = (typeof CFG !== "undefined" && CFG.story) || null;
  const CHECK_EVERY = 3;                       // AI replies between quiet checks

  const data = () => oc.thread.customData || {};
  const save = patch => { oc.thread.customData = { ...data(), ...patch }; };
  const textOf = r => typeof r === "string" ? r : (r && (r.text || r.generatedText)) || "";
  const fromMessages = key => {
    const m = [...oc.thread.messages].reverse().find(m => m.customData && m.customData[key] !== undefined);
    return m ? m.customData[key] : undefined;
  };
  const getStory = () => ({ stage: 1, known: false, ...(data().story || fromMessages("story") || {}) });
  const lastPlace = () => data().lastPlace || fromMessages("place") || fromMessages("lastPlace") || "";
  const sys = content => oc.thread.messages.push({ author: "system", hiddenFrom: ["ai"], content, customData: { engine: true } });
  const removeMessage = m => {
    const i = oc.thread.messages.lastIndexOf(m);
    if (i >= 0) oc.thread.messages.splice(i, 1);
  };
  const secretName = () => (S && S.secret) || "the secret";

  // v1.3.0: the reminder holds no state (it was saved stale); the state lives in the moving note
  function updateReminder() {
    const base = oc.character.reminderMessage || "";
    const cur = oc.thread.character || {};
    if (cur.reminderMessage !== base) oc.thread.character = { ...cur, reminderMessage: base };
  }
  // v1.1.1 (test 12: the model kept "she hadn't told him yet"): the note says how it came about and
  // that it is binding, with the character's own wording (CFG.story.knownNote / unknownNote)
  function formText() {
    const f = E && E.formOf && CFG.chars[CFG.main] && CFG.chars[CFG.main].form;
    if (!f) return "";
    // optional per-form behaviour from the config (CFG.chars[main].form.altNote / baseNote)
    return E.formOf(CFG.main) === f.alt ? ` She is now ${f.label || "in her other form"}, in her ${f.alt} form.${f.altNote ? " " + f.altNote : ""}`
                                        : ` She is in her ${f.base} form.${f.baseNote ? " " + f.baseNote : ""}`;
  }
  function stateNote(s) {
    if (!S) return "";
    return `STORY STATE (binding, it overrides the opening, earlier messages and any lorebook line about who knows): romance stage ${s.stage} – ${S.stages[s.stage - 1]}. ` +
      (s.known ? `Ron already knows ${secretName()}. ${S.knownNote || `${CFG.main} knows that he knows and no longer hides it from him.`}`
               : `Ron does not know ${secretName()}. ${S.unknownNote || `${CFG.main} still hides it from him.`}`) + formText();
  }
  // v1.3.0: one state note that always sits near the end of the chat: moved just before her latest
  // reply after every reply (not after it, so "regenerate" still works on her reply)
  function refreshNote(before) {
    if (!S) return;
    const msgs = oc.thread.messages;
    const story = getStory();
    for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].customData && msgs[i].customData.stateNote) msgs.splice(i, 1);
    const note = { author: "system", hiddenFrom: ["user"], expectsReply: false,
      content: `[${stateNote(story)}]`, customData: { engine: true, stateNote: true, story } };
    const at = before ? msgs.lastIndexOf(before) : -1;
    if (at >= 0) msgs.splice(at, 0, note); else msgs.push(note);
  }
  // quiet = no note in the chat (e.g. the start note already says it)
  function setStory(patch, quiet = false) {
    const before = getStory();
    const story = { ...before, ...patch };
    save({ story });
    updateReminder();
    // the story is kept in a message too (customData is not always saved)
    if (!quiet && (story.stage !== before.stage || story.known !== before.known)) refreshNote();
    else if (!quiet) refreshNote();
  }

  // ---- story so far, for the quiet check and the summary ----
  function storyText(max = 10) {
    return oc.thread.messages
      .filter(m => (m.author === "ai" || m.author === "user") && !String(m.content || "").trim().startsWith("/")
                   && !(m.customData && (m.customData.engine || m.customData.pic)))
      .slice(-max)
      .map(m => `${m.author === "ai" ? CFG.main : "Ron"}: ${String(m.content).replace(/<[^>]*>/g, " ").slice(0, 1500)}`)
      .join("\n\n");
  }

  let busy = false;
  async function check() {
    if (!S || busy) return;
    const text = storyText(8);
    if (!text) return;
    busy = true;
    try {
      const s = getStory();
      const r = await oc.generateText({
        instruction: `Read this roleplay between ${CFG.main} and Ron.\n---\n${text}\n---\nRomance stages:\n${S.stages.map((d, i) => `${i + 1}. ${d}`).join("\n")}\nCurrent stage: ${s.stage}. Ron knows ${secretName()}: ${s.known ? "yes" : "no"}.\nAnswer in exactly two lines:\nSTAGE: <1-4, the stage the story has clearly reached now; never lower than the current one>\nKNOWS: <yes or no; yes only if Ron has clearly seen, felt or been told ${secretName()}>`,
        startWith: "STAGE:",
      });
      let t = textOf(r);
      if (!/STAGE\s*:/i.test(t)) t = "STAGE:" + t;
      const st = t.match(/STAGE\s*:\s*([1-4])/i), kn = t.match(/KNOWS\s*:\s*(yes|no)/i);
      const next = {};
      if (st && +st[1] > s.stage) next.stage = Math.min(+st[1], s.stage + 1);   // one step at a time
      if (kn && kn[1].toLowerCase() === "yes" && !s.known) next.known = true;
      if (Object.keys(next).length) setStory(next);
    } catch (e) { try { console.warn("[session] check", e); } catch (_) {} }
    finally { busy = false; }
  }

  // ---- /stan ----
  function stateText() {
    const s = getStory(), st = E ? E.getState() : {}, cd = data();
    const tan = E && E.tanOn(CFG.main);
    return `📍 **Stan** · etap **${s.stage}**${S ? ` (${S.stages[s.stage - 1].split(":")[0]})` : ""} · tajemnica: **${s.known ? "Ron wie" : "Ron nie wie"}**` +
      ` · strój: ${E ? E.keys.map(k => `${k}=${st[k]}`).join(", ") : "?"}${lastPlace() ? ` · miejsce: ${lastPlace()}` : ""}${tan ? " · opalenizna" : ""}${E && E.formOf && E.formOf(CFG.main) ? ` · forma: **${E.formOf(CFG.main)}**` : ""}` +
      `\nZmiana: \`/etap N\`, \`/wie tak\` / \`/wie nie\` · zapis: \`/zapisz\``;
  }

  // ---- /zapisz ----
  async function cmdSave() {
    const text = storyText(30);
    if (!text) { sys("Nie ma jeszcze czego zapisać."); return; }
    sys("💾 Zapisuję… (podsumowanie pisze AI, chwilę to trwa)");
    await check();
    let summary = "";
    try {
      const r = await oc.generateText({
        instruction: `Read this roleplay between ${CFG.main} and Ron.\n---\n${text}\n---\nSummarize the story so far in English in at most 120 words, third person, past tense: what happened between them, how they feel about each other now, where they are and what was happening at the very end. Plain prose, no lists, no names other than characters in the story.`,
      });
      summary = textOf(r).replace(/\s+/g, " ").replace(/;/g, ",").trim();
    } catch (e) { summary = ""; }
    const s = getStory(), st = E ? E.getState() : {}, cd = data();
    const parts = [`etap=${s.stage}`, `tajemnica=${s.known ? "tak" : "nie"}`];
    if (E) for (const k of E.keys) parts.push(`strój ${k}=${st[k]}`);
    if (lastPlace()) parts.push(`miejsce=${lastPlace()}`);
    if (E && E.tanOn(CFG.main)) parts.push("opalenizna=tak");
    parts.push(`streszczenie=${summary || "(brak)"}`);
    const line = `/wczytaj ${parts.join("; ")}`;
    // remove the "saving…" note
    const i = oc.thread.messages.findLastIndex(m => m.author === "system" && String(m.content).startsWith("💾 Zapisuję"));
    if (i >= 0) oc.thread.messages.splice(i, 1);
    sys(`💾 **Zapis** · skopiuj całą linię poniżej i wklej ją jako pierwszą wiadomość w nowym wątku z ${CFG.main}:\n\n\`\`\`\n${line}\n\`\`\``);
  }

  // ---- /wczytaj ----
  function cmdLoad(args) {
    const raw = String(args || "").trim();
    if (!raw) { sys("Wklej po `/wczytaj` całą linię z `/zapisz`."); return; }
    const sumAt = raw.search(/streszczenie\s*=/i);
    const head = sumAt >= 0 ? raw.slice(0, sumAt) : raw;
    const summary = sumAt >= 0 ? raw.slice(sumAt).replace(/^streszczenie\s*=\s*/i, "").trim() : "";
    const get = re => { const m = head.match(re); return m ? m[1].trim() : null; };
    const stage = parseInt(get(/etap\s*=\s*([1-4])/i), 10);
    const known = (get(/tajemnica\s*=\s*(tak|nie)/i) || "nie").toLowerCase() === "tak";
    const states = {};
    if (E) for (const k of E.keys) {
      const v = get(new RegExp(`str[óo]j\\s+${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*=\\s*([a-z:_-]+)`, "i"));
      if (v) states[k] = v.toLowerCase();
    }
    const place = (get(/miejsce\s*=\s*([a-z_]+)/i) || "").toLowerCase();
    const tan = /opalenizna\s*=\s*tak/i.test(head);
    if (E) E.setState(states);
    const patch = {};
    if (place && E && E.places[place]) patch.lastPlace = place;
    if (tan) patch.tan = { ...(data().tan || {}), [CFG.main]: true };
    save(patch);
    const story = { stage: Number.isInteger(stage) ? stage : 1, known };
    setStory(story, true);
    const st = E ? E.getState() : {};
    const wearing = E ? E.stateLabel(CFG.main, st[CFG.main]) : "";
    const where = place && E && E.places[place] ? E.places[place].desc : "";
    sys(`📂 **Wczytano** (chcesz zupełnie nową scenę z tą pamięcią? wpisz teraz \`/start N\`) · etap ${getStory().stage} · tajemnica: ${known ? "Ron wie" : "Ron nie wie"}${wearing ? ` · strój: ${st[CFG.main]}` : ""}${where ? ` · miejsce: ${place}` : ""}`);
    // same shape as /start, which the model follows well
    oc.thread.messages.push({ author: "system", hiddenFrom: ["user"], expectsReply: true,
      customData: { engine: true, loaded: true, story, summary, state: st, ...(place ? { place } : {}) },
      content: `Write the opening scene of this story as ${CFG.main}'s first message. It is a direct continuation of what already happened between ${CFG.main} and Ron: ${summary || "(no summary)"} ${CFG.main} remembers all of it. ${stateNote(story)}${where ? ` The scene starts at ${where}` : " The scene starts"}${wearing ? `, ${CFG.main} wearing ${wearing}` : ""}, right where the story left off.` });
  }

  // ---- v1.2.0: anti-repeat ----
  const REPEAT_LIMIT = 0.45;
  const words = t => String(t || "").replace(/<[^>]*>/g, " ").toLowerCase().replace(/[*"“”.,!?…—–:;()\[\]-]/g, " ").split(/\s+/).filter(Boolean);
  const chunks = t => { const w = words(t), out = new Set(); for (let i = 0; i + 4 <= w.length; i++) out.add(w.slice(i, i + 4).join(" ")); return out; };
  const overlap = (a, b) => { if (!a.size || !b.size) return 0; let c = 0; for (const x of a) if (b.has(x)) c++; return c / Math.min(a.size, b.size); };
  const worstOverlap = (text, msgs) => { const a = chunks(text); return msgs.reduce((mx, m) => Math.max(mx, overlap(a, chunks(m.content))), 0); };
  let fixing = false;
  async function antiRepeat(message) {
    if (fixing || !message || !message.content) return;
    const all = oc.thread.messages;
    const at = all.lastIndexOf(message);
    const before = all.slice(0, at >= 0 ? at : all.length);
    const prevAi = before.filter(m => m.author === "ai" && !(m.customData && (m.customData.engine || m.customData.pic))).slice(-8);
    if (!prevAi.length || chunks(message.content).size < 15 || worstOverlap(message.content, prevAi) < REPEAT_LIMIT) return;
    fixing = true;
    try {
      const context = before
        .filter(m => (m.author === "ai" || m.author === "user") && !String(m.content || "").trim().startsWith("/")
                     && !(m.customData && (m.customData.engine || m.customData.pic)))
        .slice(-10)
        .map(m => `${m.author === "ai" ? CFG.main : "Ron"}: ${String(m.content).replace(/<[^>]*>/g, " ").slice(0, 1200)}`)
        .join("\n\n");
      const role = String(oc.character.roleInstruction || "").slice(0, 4000);
      const remind = String((oc.thread.character && oc.thread.character.reminderMessage) || oc.character.reminderMessage || "");
      const r = await oc.generateText({
        instruction: `${role}\n\n${remind}\n\nThe roleplay so far:\n---\n${context}\n---\nThis draft of ${CFG.main}'s next reply repeats her earlier replies almost word for word, which is forbidden:\n"""${String(message.content).slice(0, 1200)}"""\nWrite ${CFG.main}'s next reply to Ron's last message again. It must be completely new: a different opening, different sentences and a different thought, no question or offer she already made, and it moves the scene forward with a new action of hers. Same format: narration in *asterisks* in third person, dialogue in quotes, one short thought in ***triple asterisks***, two or three paragraphs. Write only the reply.`,
      });
      const t = textOf(r).trim();
      if (t && t.length > 80 && worstOverlap(t, [...prevAi, message]) < REPEAT_LIMIT) message.content = t;
    } catch (e) { try { console.warn("[session] anti-repeat", e); } catch (_) {} }
    finally { fixing = false; }
  }

  // ---- events ----
  let aiReplies = 0;
  oc.thread.on("MessageAdded", async function ({ message }) {
    if (!message) return;
    if (message.author === "ai") {
      await antiRepeat(message);
      if (S) {
        updateReminder();
        refreshNote(message);
        if (++aiReplies % CHECK_EVERY === 0) check();
      }
      return;
    }
    if (message.author !== "user") return;
    const m = String(message.content || "").trim().match(/^\/(stan|zapisz|save|wczytaj|load|etap|wie)\b\s*([\s\S]*)$/i);
    if (!m) return;
    const cmd = m[1].toLowerCase(), args = m[2] || "";
    removeMessage(message);
    if (cmd === "stan") sys(stateText());
    else if (cmd === "zapisz" || cmd === "save") await cmdSave();
    else if (cmd === "wczytaj" || cmd === "load") cmdLoad(args);
    else if (cmd === "etap") {
      const n = parseInt(args, 10);
      if (n >= 1 && n <= 4) { setStory({ stage: n }); sys(stateText()); } else sys("Podaj etap 1–4, np. `/etap 3`.");
    }
    else if (cmd === "wie") {
      const v = String(args).trim().toLowerCase();
      if (v === "tak" || v === "nie") { setStory({ known: v === "tak" }); sys(stateText()); } else sys("Napisz `/wie tak` albo `/wie nie`.");
    }
  });

  updateReminder();
  globalThis.dbzSession = { update: updateReminder, getStory };
  globalThis.dbzModules = Object.assign(globalThis.dbzModules || {}, { session: SESSION_VERSION });
}
