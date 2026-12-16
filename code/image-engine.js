// =====================================================================
//  shared/code/image-engine.js  ·  image engine v1.2.1 (2026-12-16)
//  Source: Bulma character code, template v2r (v27, 14.12.2026), extended:
//  - optional discovery-gated secret (CFG.secret, state.hidden, /sekret, classifier SECRET line)
//  - openings optional (dbz-perchance-studio uses shortcut buttons instead)
//  - raised-arms rule optional
//  v1.1.0: richer classifier (SCENE up to 40 words, LIGHT up to 25, new FRAME and AVOID lines),
//  framing tag + optional per-state `upper` variant for close-up / upper body (e.g. nude in water),
//  AVOID goes to the negative prompt; classifier lines are cleaned to short tags (no copied
//  sentences); "<...>" placeholders left in /pic are ignored.
//  v1.1.1: classifier sees an English description of each outfit state (`desc`), so it can pick
//  e.g. the apron outfit; dangling "looking at ," after name removal becomes "looking at viewer"
//  (solo) or "looking at each other" (two people); only states marked `sticky: true` resist a
//  switch back to "dressed" (before: every state except dressed/partial/nude).
//  v1.1.2: the classifier is told who is in the picture; in a solo picture interaction tags
//  (facing each other, eye contact, touching shoulder...) are removed, because they drew a
//  second person (test 4).
//  v1.1.3: /ping shows three versions: character (from build.py), images.js config, engine.
//  v1.1.4: outfit tokens accept any alias and a dash or a space: Chi-Chi-partial, chichi-partial,
//  chichi partial (with a space only known state names count, so "chichi kissing" stays a note).
//  v1.2.0 (M3b, chat controls): CFG.scenes + /sceny (numbered list) and /start N (/start = random):
//  sets the scene's outfit states, then asks the AI for the opening with a hidden system message
//  (expectsReply), so every start is written anew. /komendy lists all commands; /stany lists the
//  outfits with ready /pic commands.
//  v1.2.1 (test 7): "close-up" no longer always means "face": a close-up of the lower body keeps
//  the full outfit tags and gets "lower body focus"; only a face/upper-body close-up uses the
//  `upper` variant.
//  v1.3.0 (M3c): the engine is public (dbz-perchance/code/), so it holds no explicit words:
//  extra lower-body words come from CFG.lowerWords (private character config). The engine can be
//  loaded from jsDelivr by build.py's loader (it only needs `oc` and `CFG` in scope).
//  v1.3.1: /ping also lists other shared modules (globalThis.dbzModules, e.g. chat-style).
//  v1.4.0 (M4, wardrobe): optional `outfits` per character. Each outfit has a dressed version and
//  optional `partial` / `topless` versions, a default hair variant (`hair`, `hairExtra`) and is
//  expanded into flat states "id", "id:partial", "id:topless" (other `states` like nude/towel
//  stay). /pic tokens: "chichi yukata", "chichi yukata topless", "chichi topless" (current outfit).
//  The classifier picks outfit + version. Hair: /pic token > outfit hair > hair of the last outfit
//  (nude, towel) > hair.default. Optional `tan` (tan lines): "/pic tan" on, "/pic tan off" off,
//  stays in the thread. negRules may use `ver: [...]` and `outfits: [...]`. Name tag weight 1 by default.
//  Reason: /pic pictures were flatter and lost the scene
//  compared with hand-written prompts (test 2, 2026-12-16).
//  build.py puts characters/<id>/images.js (the CFG) in front of this file.
//  Commands: /pic, /img, /stany, /styl, /sekret, /otwarcie, /ping
// =====================================================================

const ENGINE_VERSION = "1.4.0";
const ENG = (() => {
  const keys = Object.keys(CFG.chars);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const warn = (...a) => { try { console.warn("[CFG]", ...a); } catch (e) {} };

  // ---- wardrobe: outfits -> flat states "id", "id:partial", "id:topless" ----
  const VERSIONS = ["dressed", "partial", "topless"];
  const VERSION_DESC = { partial: "half off, lower body exposed, breasts still covered", topless: "breasts out, the rest still on" };
  for (const k of keys) {
    const c = CFG.chars[k];
    if (!c.outfits) continue;
    const states = {};
    for (const [id, o] of Object.entries(c.outfits)) {
      const base = { hair: o.hair, hairExtra: o.hairExtra, outfit: id, sticky: o.sticky };
      states[id] = { ...base, label: o.label, desc: o.desc, tags: o.tags, upper: o.upper, skin: o.skin, ver: "dressed" };
      for (const v of ["partial", "topless"]) if (o[v])
        states[`${id}:${v}`] = { ...base, label: `${o.label} – ${v}`, desc: `${o.desc}, ${VERSION_DESC[v]}`,
                                 tags: o[v].tags, upper: o[v].upper, skin: true, ver: v };
    }
    for (const [s, v] of Object.entries(c.states || {})) states[s] = { ...v, ver: v.ver || s };
    c.states = states;
    if (!states[c.defaultState]) c.defaultState = Object.keys(c.outfits)[0];
  }
  const stDefOf = (k, s) => CFG.chars[k].states[s] || {};
  const verOf = (k, s) => stDefOf(k, s).ver || s;
  const outfitOf = (k, s) => stDefOf(k, s).outfit;
  const withVersion = (k, outfit, v) => {
    const s = v === "dressed" ? outfit : `${outfit}:${v}`;
    return CFG.chars[k].states[s] ? s : null;
  };

  // ---- self-check of the config ----
  function checkConfig() {
    const out = [];
    if (!CFG.styles[CFG.defaultStyle]) out.push(`defaultStyle "${CFG.defaultStyle}" nie istnieje`);
    if (!CFG.chars[CFG.main]) out.push(`main "${CFG.main}" nie istnieje w chars`);
    for (const k of keys) {
      const c = CFG.chars[k];
      if (!c.states[c.defaultState]) out.push(`${k}: defaultState "${c.defaultState}" nie istnieje`);
      if (c.hair && !c.hair.variants[c.hair.default]) out.push(`${k}: hair.default "${c.hair.default}" nie istnieje`);
      for (const s of Object.keys(c.nameWeights || {})) if (!c.states[s]) out.push(`${k}: nameWeights "${s}" nie istnieje`);
      for (const [id, o] of Object.entries(c.outfits || {}))
        if (o.hair && !(c.hair && c.hair.variants[o.hair])) out.push(`${k}: outfits.${id}.hair "${o.hair}" nie istnieje`);
    }
    CFG.negRules.forEach((r, i) => {
      const c = CFG.chars[r.who];
      if (!c) { out.push(`negRules[${i}]: nieznana postać "${r.who}"`); return; }
      for (const s of [...(r.states || []), ...(r.notStates || [])])
        if (!c.states[s]) out.push(`negRules[${i}]: nieznany stan "${s}" dla ${r.who}`);
      if (r.hair && !(c.hair && c.hair.variants[r.hair])) out.push(`negRules[${i}]: nieznana fryzura "${r.hair}"`);
      for (const o of r.outfits || []) if (!(c.outfits || {})[o]) out.push(`negRules[${i}]: nieznany strój "${o}" dla ${r.who}`);
    });
    (CFG.scenes || []).forEach((o, i) => {
      for (const [k, s] of Object.entries(o.state || {})) {
        if (!CFG.chars[k]) out.push(`scenes[${i}]: nieznana postać "${k}"`);
        else if (!CFG.chars[k].states[s]) out.push(`scenes[${i}]: nieznany stan "${s}" dla ${k}`);
      }
    });
    (CFG.openings || []).forEach((o, i) => {
      for (const [k, s] of Object.entries(o.state || {})) {
        if (!CFG.chars[k]) out.push(`openings[${i}]: nieznana postać "${k}"`);
        else if (!CFG.chars[k].states[s]) out.push(`openings[${i}]: nieznany stan "${s}" dla ${k}`);
      }
    });
    out.forEach(w => warn(w));
    return out;
  }

  // ---- regexes generated from CFG ----
  const allStates = [...new Set(keys.flatMap(k => Object.keys(CFG.chars[k].states)))];
  const aliasList = keys.flatMap(k => [k, ...(CFG.chars[k].aliases || [])]).sort((a, b) => b.length - a.length);
  const keyOfAlias = a => keys.find(k => [k, ...(CFG.chars[k].aliases || [])].some(x => x.toLowerCase() === String(a).toLowerCase()));
  const tokenRe = new RegExp(`\\b(${aliasList.map(esc).join("|")})(-|\\s+)([a-z]+)(?:(?:-|:|\\s+)(partial|topless|dressed)\\b)?\\b`, "gi");
  const nameRe = Object.fromEntries(keys.map(k => [k,
    new RegExp(`\\b(${CFG.chars[k].aliases.map(esc).join("|")})\\b`, "i")]));
  const hairNames = [...new Set(keys.flatMap(k => CFG.chars[k].hair ? Object.keys(CFG.chars[k].hair.variants) : []))];
  const hairRe = hairNames.length ? new RegExp(`\\b(${hairNames.map(esc).join("|")})\\b`, "gi") : null;

  const styleRe = new RegExp(`\\b(${Object.keys(CFG.styles).map(esc).join("|")})\\b`, "i");
  const clothingRe = /\b(completely |fully )?(nude|naked|undressed|unclothed|topless|bottomless|shirtless|clothed|dressed|clothes|clothing|outfit|dress|skirt|lingerie|bra|panties|underwear|stockings|towel|bathrobe|robe|shirt|t-shirt|vest|scarf|apron|wearing nothing|no clothes)\b/gi;
  function threadStyle() {
    const s = (oc.thread.customData || {}).style;
    return CFG.styles[s] ? s : CFG.defaultStyle;
  }
  const keyOf = name => keys.find(k => k.toLowerCase() === String(name).toLowerCase());
  const isSpecial = s => !["dressed", "partial", "nude"].includes(s);

  // ---- thread state ----
  // customData is replaced as a whole object so that Perchance saves it with the thread.
  function saveData(patch) {
    oc.thread.customData = { ...(oc.thread.customData || {}), ...patch };
  }
  function getState() {
    const cd = oc.thread.customData || {};
    let st = cd.cstate;
    if (!st) {                                   // fallback: last /pic message or opening
      const m = [...oc.thread.messages].reverse().find(m => m.customData && m.customData.state);
      st = m ? m.customData.state : {};
    }
    const res = {};
    for (const k of keys) res[k] = CFG.chars[k].states[st[k]] ? st[k] : CFG.chars[k].defaultState;
    return res;
  }
  function setState(obj) {
    const st = getState();
    const last = { ...((oc.thread.customData || {}).lastOutfit || {}) };
    for (const [k, s] of Object.entries(obj)) if (CFG.chars[k] && CFG.chars[k].states[s]) st[k] = s;
    for (const k of keys) if (outfitOf(k, st[k])) last[k] = outfitOf(k, st[k]);
    saveData({ cstate: { ...st }, lastOutfit: last });
  }
  // outfit shown now, or the last one worn (for nude / towel)
  function currentOutfit(k, s) {
    const c = CFG.chars[k];
    if (!c.outfits) return null;
    return outfitOf(k, s) || ((oc.thread.customData || {}).lastOutfit || {})[k] || outfitOf(k, c.defaultState);
  }
  const tanOn = k => !!(((oc.thread.customData || {}).tan || {})[k]);

  // ---- discovery-gated secret (optional CFG.secret) ----
  // CFG.secret = { who: "Chi-Chi", label: "...", classifierHint: "..." }
  // States may define `hidden: { tags, neg }` used while the secret is not known.
  function secretKnown() {
    if (!CFG.secret) return true;
    return !!(oc.thread.customData || {}).secretKnown;
  }
  function setSecret(v) { saveData({ secretKnown: !!v }); }

  // ---- help ----
  // short name for commands: first alias made only of letters (Chichi -> chichi), else the key
  const shortName = k => ((CFG.chars[k].aliases || []).find(a => /^[a-z]+$/i.test(a)) || k).toLowerCase();
  function helpText() {   // /stany: outfits with ready commands
    const st = getState();
    const blocks = keys.map(k => {
      const c = CFG.chars[k];
      if (c.outfits) return wardrobeHelp(k, st);
      const rows = Object.entries(c.states).map(([s, v]) => `- \`/pic ${shortName(k)} ${s}\` – ${v.label}${st[k] === s ? " **(teraz)**" : ""}`);
      const hair = c.hair ? `\nFryzura: ${Object.keys(c.hair.variants).map(h => `\`${h}\``).join(", ")} (dopisz w /pic, np. \`/pic ${shortName(k)} nude ${Object.keys(c.hair.variants).find(h => h !== c.hair.default) || c.hair.default}\`)` : "";
      return `**${k}**\n${rows.join("\n")}${hair}`;
    });
    const sec = CFG.secret ? `\n\nTajemnica (${CFG.secret.who}): ${secretKnown() ? "**odkryta**" : "ukryta"} – \`/sekret on\` / \`/sekret off\`` : "";
    const c0 = CFG.chars[keys[0]];
    const ex = c0.outfits ? `${Object.keys(c0.outfits)[0]} topless` : (Object.keys(c0.states)[1] || "dressed");
    return `👗 **Stroje** (skopiuj komendę; stroje kilku osób łącz przecinkiem, np. \`/pic ${shortName(keys[0])} ${ex}, ${keys[1] ? shortName(keys[1]) + " dressed" : "x2"}\`)\n\n${blocks.join("\n\n")}${sec}`;
  }
  function wardrobeHelp(k, st) {
    const c = CFG.chars[k], n = shortName(k), cur = currentOutfit(k, st[k]);
    const rows = Object.entries(c.outfits).map(([id, o]) => {
      const vers = ["partial", "topless"].filter(v => o[v]);
      const now = cur !== id ? "" : outfitOf(k, st[k]) ? ` **(teraz${verOf(k, st[k]) !== "dressed" ? ": " + verOf(k, st[k]) : ""})**` : " (ostatni strój)";
      return `- \`/pic ${n} ${id}\` – ${o.label}${o.hair ? ` · włosy: ${o.hair}` : ""}${vers.length ? ` · też ${vers.map(v => `\`${v}\``).join(", ")}` : ""}${now}`;
    });
    const other = Object.entries(c.states).filter(([s, v]) => !v.outfit)
      .map(([s, v]) => `\`/pic ${n} ${s}\` – ${v.label}${st[k] === s ? " **(teraz)**" : ""}`);
    const hair = c.hair ? `\nFryzura: ${Object.keys(c.hair.variants).map(h => `\`${h}\``).join(", ")} (dopisz w /pic, np. \`/pic ${n} nude down\`)` : "";
    const tan = c.tan ? `\nOpalenizna: ${tanOn(k) ? "**włączona**" : "wyłączona"} – \`/pic ${n} tan\` włącza (zostaje w wątku), \`/pic tan off\` wyłącza` : "";
    return `**${k}** – strój: \`/pic ${n} <strój>\`, wersja: \`/pic ${n} <strój> topless\` albo sama wersja dla obecnego stroju: \`/pic ${n} partial\`\n${rows.join("\n")}${other.length ? `\nInne: ${other.join(", ")}` : ""}${hair}${tan}`;
  }
  function commandsText() {   // /komendy
    const n = (CFG.scenes || []).length;
    return `❓ **Komendy**
**Start**
- \`/sceny\` – lista scen${n ? ` (${n})` : ""}, \`/start N\` – zacznij scenę nr N, \`/start\` – losowa scena (tylko w nowym wątku)
**Rozmowa**
- \`/ai <uwagi>\` – odpowiedź ${CFG.main}, np. \`/ai be more playful\`
- \`/user <uwagi>\` – AI pisze w imieniu Rona według Twoich uwag
- \`/nar <uwagi>\` – narrator opisuje scenę
**Obrazy**
- \`/pic\` – obraz bieżącej sceny (${CFG.main} sama), \`/pic ${CFG.main}, Ron\` – oboje
- \`/pic <uwagi>\` – z Twoimi uwagami, np. \`/pic close-up\`, \`/pic (pov:1.3)\`; \`x2\` – dwa różne obrazy
- \`/pic ${shortName(keys[0])} <strój>\` – wymuszony strój (lista: \`/stany\`)
- kadr: \`close-up\`, \`upper body\`, \`cowboy shot\`, \`full body\`
- \`/img x2 <prompt>\` – własny pełny prompt, \`/styl\` – style obrazów
**Inne**
- \`/stany\` – stroje z gotowymi komendami, \`/komendy\` – ta lista, \`/ping\` – wersje, \`/lore\` – lorebook (Perchance)`;
  }

  // ---- argument parsing for /pic ----
  function parsePicArgs(raw) {
    let text = " " + String(raw).replace(/<[^<>]*>/g, " ") + " ";   // unfilled "<...>" placeholders from buttons
    const forced = {}, forcedVer = {}, tan = {};
    const unknown = [];
    text = text.replace(tokenRe, (m, who, sep, st, ver) => {
      const k = keyOfAlias(who); const s = st.toLowerCase(); const v = ver && ver.toLowerCase();
      const c = k && CFG.chars[k];
      // keep the name: it selects who is in the picture
      if (c && c.outfits && c.outfits[s]) { forced[k] = withVersion(k, s, v || "dressed") || s; return ` ${who} `; }
      if (c && c.outfits && VERSIONS.includes(s)) { forcedVer[k] = s; return ` ${who} `; }
      if (c && c.tan && s === "tan") { tan[k] = true; if (v) forcedVer[k] = v; return ` ${who} `; }
      if (c && c.states[s]) { forced[k] = s; return ` ${who} ${v && !c.outfits ? v : ""} `; }
      if (sep === "-") { unknown.push(m); return ` ${who} `; }
      return m;                                    // "chichi kissing": not a state, leave it as a note
    });
    // "tan" / "tan off" without a name: the main character
    text = text.replace(/\btan\s+off\b/gi, () => { tan[CFG.main] = false; return " "; });
    text = text.replace(/\btan\b(?!\s+lines)/gi, () => { if (CFG.chars[CFG.main].tan) { tan[CFG.main] = true; return " "; } return "tan"; });
    let copies = 1;
    text = text.replace(/\bx([1-4])\b/i, (m, n) => { copies = +n; return " "; });
    const hair = [];
    if (hairRe) text = text.replace(hairRe, m => { hair.push(m.toLowerCase()); return " "; });
    let style = threadStyle();
    text = text.replace(styleRe, m => { style = m.toLowerCase(); return " "; });
    let size = null;
    text = text.replace(/\b(portrait|landscape|square)\b/i, (m) => { size = m.toLowerCase(); return " "; });
    const named = new Set(Object.keys(forced));
    for (const k of keys) if (nameRe[k].test(text)) { named.add(k); text = text.replace(new RegExp(nameRe[k].source, "gi"), " "); }
    const notes = text.replace(/\s*,\s*(,\s*)+/g, ", ").replace(/^[\s,]+|[\s,]+$/g, "").replace(/\s+/g, " ");
    return { forced, forcedVer, tan, unknown, copies, hair, size, style, named: [...named], notes };
  }

  // ---- classifier ----
  function recentText(n = 8) {
    return oc.thread.messages
      .filter(m => !(m.hiddenFrom || []).includes("ai") && m.author !== "system")
      .slice(-n)
      .map(m => `${m.author === "user" ? "Ron" : (m.name || CFG.main)}: ${String(m.content).replace(/<image>[\s\S]*?<\/image>/g, "")}`)
      .join("\n\n");
  }
  function classifierPrompt(present = [CFG.main]) {
    const st = getState();
    const lines = keys.map(k => {
      const c = CFG.chars[k];
      if (c.outfits) {
        const cur = currentOutfit(k, st[k]);
        const other = Object.entries(c.states).filter(([s, v]) => !v.outfit).map(([s, v]) => v.desc ? `${s} (${v.desc})` : s);
        return `${k.toUpperCase()}: outfit and version, e.g. "${cur} dressed". Outfit one of: ${Object.entries(c.outfits).map(([id, o]) => `${id} (${o.desc})`).join(", ")}. Version one of: dressed (worn normally), partial (${VERSION_DESC.partial}), topless (${VERSION_DESC.topless})${other.length ? `; or instead of outfit and version: ${other.join(", ")}` : ""}. Current: ${outfitOf(k, st[k]) ? `${cur} ${verOf(k, st[k])}` : st[k]}. Keep the current outfit unless the text clearly says ${k} changed clothes.`;
      }
      return `${k.toUpperCase()}: one of ${Object.entries(c.states).map(([s, v]) => v.desc ? `${s} (${v.desc})` : s).join(", ")} (current: ${st[k]})`;
    });
    const who = present.length === 1
      ? `The picture shows ONLY ${present[0]}, alone. Describe only ${present[0]}: no other people, no interaction with anyone (no "facing each other", "eye contact", "touching shoulder", "handing over"); if she looks at someone, write "looking at viewer".`
      : `The picture shows ${present.join(" and ")} together.`;
    return `Read this roleplay excerpt and describe the latest moment for an illustration. ${who}

---
${recentText()}
---

Answer in exactly this format, nothing else:
${lines.join("\n")}
SCENE: rich comma-separated English tags (1-4 words each, never copy sentences from the story) for this exact moment: pose and body position, action, facial expression and emotion, where the character is looking, what hides part of the body (e.g. submerged up to shoulders, behind the table), place with concrete details (furniture, props, nature), weather (max 40 words, no names, no clothing)
FRAME: one of close-up, upper body, cowboy shot, full body (choose what shows the moment best; if the lower body is hidden by water, a table or blankets, use upper body)
LIGHT: English tags for lighting, time of day, weather and mood (max 25 words), concrete and vivid, e.g. light sources, flashes, rain, steam. Examples: "warm golden sunlight streaming through window, sunbeams, light rays, backlighting, warm color grading, romantic atmosphere" or "warm lamplight, candlelight glow, warm color grading, romantic atmosphere" or "moonlight streaming through window, soft blue glow, light particles, cinematic lighting"

${CFG.secret ? `SECRET: yes or no (current: ${secretKnown() ? "yes" : "no"}). ${CFG.secret.classifierHint}\n` : ""}
AVOID: up to 10 comma-separated English tags that would contradict this moment (e.g. "daylight, sunny sky" for a night storm, "standing" for someone sitting in water)
Clothing rules: "dressed" = normal clothes; "partial" = clothes half off or open; "topless" = breasts bare; "nude" = no clothes. Keep the current state unless the text clearly says clothes were changed or removed.`;
  }
  // keep only short tags: drops copied story sentences and stray markup
  function tagsOnly(str, maxWords = 6) {
    return String(str || "").replace(/[*"“”]/g, "").split(/\s*,\s*/)
      .map(t => t.trim()).filter(t => t && t.split(/\s+/).length <= maxWords).join(", ");
  }
  function parseClassifier(txt) {
    const out = { states: {}, scene: "", light: "" };
    const st = getState();
    for (const k of keys) {
      const c = CFG.chars[k];
      const m = txt.match(new RegExp(`^\\s*${esc(k)}\\s*:\\s*"?([a-z]+)(?:[\\s:,-]+([a-z]+))?`, "im"));
      if (!m) continue;
      const w1 = m[1].toLowerCase(), w2 = (m[2] || "").toLowerCase();
      if (c.outfits && c.outfits[w1]) {               // "yukata topless" / "yukata" / "yukata nude"
        if (c.states[w2] && !c.states[w2].outfit) out.states[k] = w2;
        else out.states[k] = withVersion(k, w1, VERSIONS.includes(w2) ? w2 : "dressed") || w1;
      } else if (c.outfits && VERSIONS.includes(w1)) { // version only: keep the outfit
        out.states[k] = withVersion(k, currentOutfit(k, st[k]), w1) || st[k];
      } else if (c.states[w1]) out.states[k] = w1;
    }
    const s = txt.match(/^\s*SCENE\s*:\s*(.+)$/im);
    if (s) out.scene = tagsOnly(s[1]);
    const l = txt.match(/^\s*LIGHT\s*:\s*(.+)$/im);
    if (l) out.light = tagsOnly(l[1].replace(/'/g, ""));
    const fr = txt.match(/^\s*FRAME\s*:\s*(close-up|close up|upper body|cowboy shot|full body)/im);
    if (fr) out.frame = fr[1].toLowerCase().replace("close up", "close-up");
    const av = txt.match(/^\s*AVOID\s*:\s*(.+)$/im);
    if (av) out.avoid = tagsOnly(av[1].replace(/'/g, ""), 4);
    const sc = txt.match(/^\s*SECRET\s*:\s*(yes|no)/im);
    if (sc) out.secret = sc[1].toLowerCase() === "yes";
    return out;
  }
  // Sticky outfits (states with `sticky: true`, e.g. lingerie, towel, robe) stay until the text
  // says they came off. Other outfits (apron, training clothes) follow the classifier freely.
  function mergeStates(prev, next) {
    const res = { ...prev };
    for (const [k, s] of Object.entries(next)) {
      const sd = CFG.chars[k].states[prev[k]];
      // e.g. still in the towel: "dressed" (or the same outfit as before) is not enough to take it off;
      // a different outfit named by the classifier is
      if (sd && sd.sticky && verOf(k, s) === "dressed"
          && (!CFG.chars[k].outfits || outfitOf(k, s) === currentOutfit(k, prev[k]))) continue;
      res[k] = s;
    }
    return res;
  }

  // ---- prompt building ----
  function cleanScene(scene, present) {
    let s = " " + scene + " ";
    const absent = keys.filter(k => !present.includes(k));
    for (const k of absent) s = s.replace(new RegExp(nameRe[k].source, "gi"), " ");
    for (const n of CFG.blockedNames) s = s.replace(new RegExp(`\\b${esc(n)}\\b`, "gi"), " ");
    for (const k of present) s = s.replace(new RegExp(nameRe[k].source, "gi"), " ");
    if (present.length === 1) {
      const g = CFG.chars[present[0]].gender;
      const other = g === "female" ? /\b(man|men|boy|boys|male|guy|husband|him|his|he|couple)\b/gi
                                   : /\b(woman|women|girl|girls|female|lady|wife|her|she|couple)\b/gi;
      s = s.replace(other, " ");
    }
    s = s.replace(/\b(child|children|kid|kids|son|sons|daughter)\b/gi, " ");
    s = s.replace(clothingRe, " ");               // outfit comes only from the state
    // names were removed above: fix what they leave behind
    s = s.replace(/\b(looking|staring|glaring|gazing|smiling)\s+(at|towards?)\s*(?=,|$)/gi,
                  (m, v) => present.length === 1 ? `${v} at viewer` : `${v} at each other`);
    s = s.replace(/\b(at|to|towards?|over|with|for)\s*(?=,|$)/gi, " ");
    if (present.length === 1) {   // solo picture: interaction tags would draw a second person
      s = s.replace(/\b(looking|staring|gazing|glancing)\s+(at|into)\s+(each other|eyes|his eyes|her eyes)\b/gi, "$1 at viewer");
      s = s.split(/\s*,\s*/).filter(t => !/\b(each other|eye contact|facing (him|her|someone)|touching (his|her)? ?(shoulder|arm|hand|chest|face)|hand on (his|her)? ?shoulder|holding hands|handing|embrac\w*|hug(s|ging|ged)?\b(?! (her |his |own )?(knees|legs|pillow|herself))|kiss\w*|couple|together|pressing bodies|pulling by collar)/i.test(t)).join(", ");
    }
    return s.replace(/\s*,\s*(,\s*)+/g, ", ").replace(/^[\s,]+|[\s,]+$/g, "").replace(/\s+/g, " ");
  }

  function ruleMatches(r, present, st, hairOf) {
    if (!present.includes(r.who)) return false;
    if (r.solo === true && present.length !== 1) return false;
    if (r.solo === false && present.length === 1) return false;
    if (r.states && !r.states.includes(st[r.who])) return false;
    if (r.notStates && r.notStates.includes(st[r.who])) return false;
    if (r.hair && hairOf[r.who] !== r.hair) return false;
    if (r.ver && !r.ver.includes(verOf(r.who, st[r.who]))) return false;
    if (r.outfits && !r.outfits.includes(outfitOf(r.who, st[r.who]))) return false;
    return true;
  }

  // lower-body words: neutral ones here, the rest from the character config (CFG.lowerWords)
  const LOWER_WORDS = ["hip", "hips", "thigh", "thighs", "leg", "legs", "knee", "knees", "feet", "foot", "toe", "toes",
    "lap", "pants", "lower body", "from behind", "from below", ...(CFG.lowerWords || [])];
  const LOWER = new RegExp(`\\b(${LOWER_WORDS.map(esc).join("|")})\\b`, "i");
  const FRAMES = { "close-up": "(close-up:1.2)", "upper body": "(upper body:1.2)", "cowboy shot": "cowboy shot", "full body": "full body" };
  function buildPrompt({ present, st, hairList, notes, scene, light, size, style, frame, avoid }) {
    // where does the close-up point? the player's notes decide first, then the scene text
    const lowerFocus = LOWER.test(notes || "") || (!notes && frame === "close-up" && LOWER.test(scene || ""));
    const isClose = f => (f === "close-up" && !lowerFocus) || f === "upper body";
    const parts = [];
    const neg = [CFG.negBase];
    const counts = present.map(k => CFG.chars[k].count);
    parts.push(CFG.quality);
    parts.push(present.length === 1 ? `${counts[0]}, (solo:1.3)` : `${counts.join(", ")}, couple, (two people:1.2)`);
    parts.push((CFG.styles[style] || CFG.styles[CFG.defaultStyle]).tags);
    const hairOf = {};
    for (const k of present) {
      const c = CFG.chars[k];
      const w = c.nameTag && ((c.nameWeights || {})[st[k]] ?? 1);
      if (w) parts.push(w === 1 ? c.nameTag : `(${c.nameTag}:${w})`);
      parts.push(c.look);
      const stDef = c.states[st[k]];
      if (c.hair) {
        // /pic token > outfit hair > hair of the last outfit (nude, towel) > default
        const forcedHair = hairList.find(x => c.hair.variants[x]);
        const o = c.outfits && c.outfits[currentOutfit(k, st[k])];
        const oHair = stDef.hair || (o && o.hair);
        const h = forcedHair || (c.hair.variants[oHair] ? oHair : c.hair.default);
        hairOf[k] = h;
        if (c.hair.variants[h].tags) parts.push(c.hair.variants[h].tags);
        if (!forcedHair && o && o.hairExtra && h === o.hair) parts.push(o.hairExtra);
        if (c.hair.variants[h].neg) neg.push(c.hair.variants[h].neg);
      }
      const hide = CFG.secret && CFG.secret.who === k && !secretKnown() && stDef.hidden;
      const up = !hide && isClose(frame) && stDef.upper;
      const v = hide ? stDef.hidden : up ? stDef.upper : stDef;
      parts.push(v.tags);
      if (v !== stDef && v.neg) neg.push(v.neg);
      // tan lines: only where skin shows (partial, topless, nude, skimpy outfits)
      if (c.tan && tanOn(k) && (stDef.skin || (c.tan.versions || []).includes(verOf(k, st[k])))) {
        parts.push(c.tan.tags);
        if (c.tan.neg) neg.push(c.tan.neg);
      }
    }
    if (notes) parts.push(notes);
    if (scene) parts.push(scene);
    if (frame && FRAMES[frame]) parts.push(FRAMES[frame]);
    if (frame === "close-up") parts.push(lowerFocus ? "lower body focus" : "portrait, face focus");
    parts.push(light || CFG.defaultLight);
    if (isClose(frame)) neg.push("full body");
    if (avoid) neg.push(avoid);
    if (CFG.raisedArmsWho && present.includes(CFG.raisedArmsWho) && CFG.raisedArms.test(`${notes} ${scene}`)) parts.push(CFG.raisedArmsTags);
    for (const r of CFG.negRules) if (ruleMatches(r, present, st, hairOf)) neg.push(r.neg);
    const res = size === "landscape" ? "768x512" : size === "portrait" ? "512x768" : size === "square" ? "512x512"
              : (present.length === 1 ? CFG.sizes.solo : CFG.sizes.duo);
    const prompt = parts.filter(Boolean).join(", ").replace(/\s*,\s*(,\s*)+/g, ", ");
    return { prompt, negative: neg.join(", "), resolution: res };
  }

  function imageTags(p, copies) {
    const out = [];
    for (let i = 0; i < copies; i++)
      out.push(`<image>${p.prompt}${",".repeat(i)} (negativePrompt:::${p.negative}) (resolution:::${p.resolution})</image>`);
    return out.join("\n");
  }

  // ---- messages ----
  function sys(content, extra = {}) {
    oc.thread.messages.push({ author: "system", hiddenFrom: ["ai"], expectsReply: false, content, ...extra,
                              customData: { engine: true, ...(extra.customData || {}) } });
  }
  function removeMessage(message) {
    const i = oc.thread.messages.lastIndexOf(message);
    if (i >= 0) oc.thread.messages.splice(i, 1);
    else if (oc.thread.messages.at(-1) && oc.thread.messages.at(-1).content === message.content) oc.thread.messages.pop();
  }
  const textOf = r => typeof r === "string" ? r : (r && (r.text || r.generatedText)) || "";

  // ---- commands ----
  async function cmdPic(args) {
    const a = parsePicArgs(args);
    let present = a.named.length ? a.named : [CFG.main];
    present = keys.filter(k => present.includes(k));           // stable order
    let st = getState();
    let scene = "", light = "", frame = "", avoid = "";
    // The classifier always runs: it gives the scene text even when tokens force the outfits.
    try {
      const r = await oc.generateText({ instruction: classifierPrompt(present), stopSequences: ["\n\n\n"] });
      const c = parseClassifier(textOf(r));
      st = mergeStates(st, c.states);
      if (CFG.secret && c.secret === true && !secretKnown()) setSecret(true);   // sticky: once known, stays known
      scene = c.scene;
      light = c.light;
      frame = c.frame || "";
      avoid = c.avoid || "";
    } catch (e) { warn("klasyfikator:", e); }
    st = { ...st, ...a.forced };
    for (const [k, v] of Object.entries(a.forcedVer)) {   // "/pic chichi topless": version of the current outfit
      const s = withVersion(k, currentOutfit(k, st[k]), v);
      if (s) st[k] = s;
    }
    if (Object.keys(a.tan).length) saveData({ tan: { ...((oc.thread.customData || {}).tan || {}), ...a.tan } });
    const fm = a.notes.match(/\b(close-up|close up|upper body|cowboy shot|full body)\b/i);   // player's framing wins
    if (fm) frame = fm[1].toLowerCase().replace("close up", "close-up");
    setState(st);
    scene = cleanScene(scene, present);
    const p = buildPrompt({ present, st, hairList: a.hair, notes: cleanScene(a.notes, present), scene,
                            light: cleanScene(light, present), size: a.size, style: a.style,
                            frame, avoid: cleanScene(avoid, present) });
    let content = imageTags(p, a.copies);
    content += `\n\n<span style="opacity:.6;font-size:85%">Stan: ${keys.map(k => `${k}=${st[k]}${CFG.chars[k].tan && tanOn(k) ? " +opalenizna" : ""}`).join(", ")}${CFG.secret ? ` · tajemnica: ${secretKnown() ? "odkryta" : "ukryta"}` : ""}${a.unknown.length ? ` · nieznane tokeny: ${a.unknown.join(", ")} (zobacz /stany)` : ""}</span>`;
    sys(content, { customData: { pic: true, state: { ...st } } });
  }

  function cmdImg(args) {
    let copies = 1;
    let text = args.replace(/^\s*x([1-4])\b/i, (m, n) => { copies = +n; return ""; });
    text = text.replace(/<\/?image>/gi, "").replace(/\(seed:::[^)]*\)/gi, "").replace(/\s+/g, " ").trim();
    if (!text) { sys("`/img` wymaga promptu, np. `/img x2 1girl, ...`"); return; }
    // copies differ by trailing commas placed before the first (param:::value)
    const idx = text.search(/\([a-zA-Z]+:::/);
    const variant = i => idx < 0 ? text + ",".repeat(i)
      : text.slice(0, idx).trimEnd() + ",".repeat(i) + " " + text.slice(idx);
    const out = [];
    for (let i = 0; i < copies; i++) out.push(`<image>${variant(i)}</image>`);
    sys(out.join("\n"));
  }

  function cmdStyle(args) {
    const want = args.trim().toLowerCase();
    if (CFG.styles[want]) {
      saveData({ style: want });
      sys(`Styl w tym wątku: **${want}** – ${CFG.styles[want].label}`);
      return;
    }
    const cur = threadStyle();
    sys("**Style obrazów**\n" + Object.entries(CFG.styles)
      .map(([k, v]) => `- \`${k}\` – ${v.label}${k === cur ? " (teraz)" : ""}`).join("\n")
      + "\n\n\`/styl s2\` ustawia styl w tym wątku, \`/pic s3\` zmienia go dla jednego obrazu.");
  }

  function cmdSecret(args) {
    if (!CFG.secret) { sys("Ta postać nie ma tajemnicy."); return; }
    const a = args.trim().toLowerCase();
    if (a === "on") setSecret(true);
    else if (a === "off") setSecret(false);
    sys(`Tajemnica (${CFG.secret.who}): ${secretKnown() ? "**odkryta** – obrazy pokazują ją w pełni" : "**ukryta** – obrazy jej nie zdradzają"}. Zmiana: \`/sekret on\` / \`/sekret off\`.`);
  }

  // ---- scenes (/sceny, /start) ----
  function storyStarted() {
    return oc.thread.messages.some(m => (m.author === "ai" || m.author === "user") && !(m.customData && m.customData.engine));
  }
  function cmdScenes() {
    const list = CFG.scenes || [];
    if (!list.length) { sys("Ta postać nie ma listy scen."); return; }
    sys(`🎬 **Sceny** – wpisz \`/start N\` (np. \`/start 1\`), \`/start\` = losowa\n\n` +
        list.map((sc, i) => `**${i + 1}.** ${sc.title}${sc.note ? ` – ${sc.note}` : ""}`).join("\n"));
  }
  function cmdStart(args) {
    const list = CFG.scenes || [];
    if (!list.length) { sys("Ta postać nie ma listy scen."); return; }
    if (storyStarted()) { sys("`/start` działa tylko w nowym wątku, przed pierwszą wiadomością. Otwórz nowy wątek i wpisz `/start N`."); return; }
    const n = parseInt(args, 10);
    const i = Number.isInteger(n) && n >= 1 && n <= list.length ? n - 1 : Math.floor(Math.random() * list.length);
    const sc = list[i];
    setState(sc.state || {});
    saveData({ scene: i + 1 });
    sys(`🎬 Scena ${i + 1}: **${sc.title}** · strój: ${keys.map(k => `${k}=${getState()[k]}`).join(", ")}`);
    // hidden from the player; the AI answers it with the opening (written anew every time)
    oc.thread.messages.push({ author: "system", hiddenFrom: ["user"], expectsReply: true, customData: { engine: true, scene: i + 1 },
      content: `Write the opening scene of this story as ${CFG.main}'s first message. Scene: ${sc.prompt}` });
  }

  function pickOpening(n) {
    const list = CFG.openings;
    const i = Number.isInteger(n) && n >= 1 && n <= list.length ? n - 1 : Math.floor(Math.random() * list.length);
    return i;
  }
  function placeOpening(i) {
    const o = CFG.openings[i];
    setState(o.state || {});
    saveData({ opening: i + 1 });
    oc.thread.messages.push({ author: "ai", content: o.text, customData: { opening: i + 1, state: getState() } });
  }
  function cmdOpening(args) {
    if (!CFG.openings || !CFG.openings.length) { sys("Otwarcia są pod przyciskami nad polem odpowiedzi."); return; }
    const hasUser = oc.thread.messages.some(m => m.author === "user" && !String(m.content).startsWith("/"));
    if (hasUser) { sys("`/otwarcie` działa tylko przed pierwszą wiadomością w wątku."); return; }
    oc.thread.messages = oc.thread.messages.filter(m => !(m.customData && m.customData.opening));
    const n = parseInt(args, 10);
    placeOpening(pickOpening(n));
  }

  function ensureOpening() {
    if (!CFG.openings || !CFG.openings.length) return;   // openings come from shortcut buttons
    const cd = oc.thread.customData || {};
    if (cd.opening) return;
    if (oc.thread.messages.some(m => m.author === "ai" || m.author === "user")) { saveData({ opening: -1 }); return; }
    placeOpening(pickOpening());
  }

  async function onMessage({ message }) {
    if (!message || message.author !== "user") return;
    const m = String(message.content || "").trim().match(/^\/(pic|img|stany|stroje|ping|otwarcie|styl|sekret|sceny|start|komendy|pomoc)\b\s*([\s\S]*)$/i);
    if (!m) return;
    const cmd = m[1].toLowerCase(), args = m[2] || "";
    removeMessage(message);
    if (cmd === "ping") {
      const dbz = ((oc.character.customData || {}).PUBLIC || {}).dbz || {};
      sys(`✅ Działa. Postać: **${CFG.main} v${dbz.version || "?"}** · obrazy (images.js): ${CFG.version} · silnik obrazów: v${ENGINE_VERSION}${dbz.engine && dbz.engine !== "inline" ? ` (z GitHuba, ${dbz.engine})` : ""}${Object.entries(globalThis.dbzModules || {}).map(([n, v]) => ` · ${n}: v${v}`).join("")} · ostrzeżenia CFG: ${checkConfig().length}`);
    }
    else if (cmd === "stany" || cmd === "stroje") sys(helpText());
    else if (cmd === "komendy" || cmd === "pomoc") sys(commandsText());
    else if (cmd === "sceny") cmdScenes();
    else if (cmd === "start") cmdStart(args);
    else if (cmd === "pic") await cmdPic(args);
    else if (cmd === "img") cmdImg(args);
    else if (cmd === "otwarcie") cmdOpening(args);
    else if (cmd === "styl") cmdStyle(args);
    else if (cmd === "sekret") cmdSecret(args);
  }

  return { checkConfig, parsePicArgs, parseClassifier, mergeStates, cleanScene, buildPrompt, imageTags,
           classifierPrompt, helpText, getState, setState, ensureOpening, onMessage, allStates };
})();

ENG.checkConfig();
oc.thread.on("MessageAdded", ENG.onMessage);
ENG.ensureOpening();
