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
//  v1.5.0 (test 8: pictures felt flat and frontal): the classifier also picks a camera ANGLE
//  (three-quarter view, from side, from below, from above, from behind, dutch angle, front view);
//  an angle written by the player in /pic wins.
//  v1.6.0 (test 9, 73 pictures rated by the player): good = medium/close framing, a clear light
//  source (lamp, sunset, moonlight, backlight), a detailed place; bad = flat midday light, full-body
//  frontal shots, the same three-quarter angle every time, two-person acts in a solo picture. So: classifier
//  prefers cowboy shot / upper body, always names a directional light, avoids flat noon light; the
//  same angle twice in a row is swapped for another; two-person act tags (CFG.soloDrop, character config)
//  are dropped from solo pictures.
//  v1.7.0 (test 10: the player's /pic notes were too weak): player-led pictures. With notes, they
//  go right after the quality/count tags (before style, look and outfit), the classifier's SCENE
//  (pose, expression, place) is left out, its FRAME/ANGLE only when the notes name no camera, and
//  its LIGHT is cut to 4 tags. Notes are only cleaned of names, blocked names and children; the solo
//  filters (gender words, interactions, clothes, two-person acts) apply to the classifier's text only.
//  Optional CFG.acts (character config): { match: RegExp, tags, count, frame, drop: RegExp, dropNeg: RegExp }
//  – when the notes match, the act's tags are added, `count` replaces "1girl, (solo)", `drop` removes
//  matching tags from the prompt (e.g. her bulge) and `dropNeg` from the negative (e.g. "1boy");
//  focus: "face" keeps a close-up on her face (upper-body outfit tags). A possessive name in the
//  notes ("ron's hand") does not put that character in the picture.
//  v1.8.0 (M4, places): optional CFG.places = { id: { label, desc, tags } } – fixed looks of known
//  places. The classifier picks PLACE (or none); "/pic kitchen" forces one. The place's tags go in
//  after the outfit, so the same room looks the same in every picture. /miejsca lists them.
//  v1.9.0 (M5, session): the last place is kept per thread (lastPlace); /start N etap X wie tak|nie
//  starts a scene at a chosen romance stage / secret (scene fields `stage`, `known`; stored as
//  customData.story); globalThis.dbzEngine exposes state helpers to shared/code/session.js.
//  v1.9.1 (test 11: thread customData was sometimes not saved): outfit, place and story are also
//  kept in the customData of the thread's own messages (start note, pictures) as a fallback.
//  v1.9.3: optional CFG.chars[k].short = the name used in /stany and /komendy commands (e.g. "a18");
//    without it: first letters-only alias, else the key (as before).
//  v1.10.0 (Mrs. Lili, chat test 22: after the change Lilith still wore Lili's robe, but every
//    picture drew the human, because each day outfit sets hair "human"): optional two forms,
//    CFG.chars[k].form = { base: "human", alt: "demon", label: "Lilith", hint, worn, swap }.
//    The form is kept per thread (customData.form), set by the classifier's FORM line, by
//    "/forma demon|human", or by a hair token in /pic ("/pic lili demon"). In the alt form the
//    base hair of an outfit becomes the alt hair (her clothes, her demon body), `worn` tags are
//    added to base-form outfits (e.g. clothes too tight), and `swap` maps states (nude -> demon).
//    The form decides both ways (player 2026-12-28): in the base form an alt outfit (the queen's
//    gown) is worn by the base body (Lili in the gown); forcing an outfit never changes the form.
//    A form name in /pic counts only at the end of a comma part ("/pic lili robe demon"); inside a
//    note ("curled demon horns") it stays a note (portrait test 2026-12-28).
//    Status line, /stan and the session reminder show the form.
//  v1.10.1 (chat test 23: "/forma demon" said Lilith, the next /pic drew Lili): the player's form
//    (/forma, or a form word in /pic) is locked against the classifier's FORM line until
//    "/forma auto"; the form is also kept in the /pic and /forma messages, because the thread's
//    customData was not saved (the export had it empty). A /start scene can set the form
//    (scene.form, e.g. "demon" for scenes in the Demon Realm); otherwise every scene starts in the base form.
//  v1.10.2 (player: "why 'naga' and not nude like everywhere?"): with two forms /stany lists only
//    nude / erect ("in the current form"), and the form help says /pic lili nude demon.
//  v1.11.0 (player 2027-01-01): /pov – 30 ready-made shots for every character (button 🎥 POV). The
//    outfit, place and light still come from the story (classifier); the shot brings the pose,
//    the camera and the minimum undress (ver: topless / partial / nude). Ron is never drawn: shots
//    1-20 are from his point of view or, with "cień", only his shadow; shots 21-30 are solo. The shot
//    list lives in the private studio (shared/private/pov-shots.js, CFG.pov), not in this public file.
//  v1.11.1 (test 24): in a /pov shot the character's acts stay out (they turned poses around),
//    shots can add their own negative (shot.neg), the shadow mode is replaced by "niew" – an
//    invisible partner seen from the side (the shadow was drawn as a plain shadow on the wall),
//    and the /pov list has one copyable line per shot.
//  v1.11.2 (test 25): shots marked hideOwn (she pleasures him) drop her own anatomy tags from the
//    outfit (the pattern comes from the private file), so the model draws his and not hers.
//  v1.12.0 (player 2027-01-02): /włosy – armpit and pubic hair chosen per thread (options and words in
//    the private file shared/private/body-hair.js, colour per character in CFG.chars[k].bodyHair);
//    the character's own hair tags are swapped where they show. Tan and body hair are kept in the /pic
//    messages as well, because the thread's customData is not always saved.
//  v1.12.1 (test 27, Chi-Chi): once /włosy changes one part, the other part is drawn as the
//    character's default (CFG.chars[k].bodyHair.armpit / .pubic), so armpit hair no longer spills.
//  v1.9.2: "/wczytaj …" then "/start N" (before writing anything) = a new scene with the saved story
//  as background memory: the continuation is dropped, the summary stays as an AI-only memory note
//  and the saved stage / secret are kept (unless "etap X" / "wie tak|nie" are given).
//  Reason: /pic pictures were flatter and lost the scene
//  compared with hand-written prompts (test 2, 2026-12-16).
//  build.py puts characters/<id>/images.js (the CFG) in front of this file.
//  Commands: /pic, /img, /stany, /styl, /sekret, /otwarcie, /ping
// =====================================================================

const ENGINE_VERSION = "1.12.1";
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
      if (c.form) {
        for (const h of [c.form.base, c.form.alt]) if (!(c.hair && c.hair.variants[h])) out.push(`${k}: form "${h}" nie jest fryzurą (hair.variants)`);
        for (const [a, b] of Object.entries(c.form.swap || {})) if (!c.states[a] || !c.states[b]) out.push(`${k}: form.swap ${a}->${b}: nieznany stan`);
      }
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
  const PLACES = CFG.places || {};
  const placeRe = Object.keys(PLACES).length ? new RegExp(`\\b(${Object.keys(PLACES).map(esc).join("|")})\\b`, "i") : null;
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
  // v1.12.0: tan and body hair are kept in the /pic messages too (the thread's customData is not always saved)
  const lastData = key => { const m = [...oc.thread.messages].reverse().find(m => m.customData && m.customData[key] !== undefined);
    return m ? m.customData[key] : undefined; };
  const tanData = () => (oc.thread.customData || {}).tan || lastData("tan") || {};
  const tanOn = k => !!tanData()[k];
  // ---- body hair (v1.12.0): options in the private file (CFG.bodyHair), colour per character ----
  const BH = CFG.bodyHair || null;
  const bhData = () => (oc.thread.customData || {}).bodyHair || lastData("bodyHair") || {};
  const bhOf = k => bhData()[k] || {};
  // ---- two forms (optional CFG.chars[k].form) ----
  const lastMsgData = key => { const m = [...oc.thread.messages].reverse().find(m => m.customData && m.customData[key] !== undefined);
    return m ? m.customData[key] : undefined; };
  const formData = () => (oc.thread.customData || {}).form || lastMsgData("form") || {};
  const formLocked = k => !!(((oc.thread.customData || {}).formLock || lastMsgData("formLock") || {})[k]);
  const formOf = k => { const f = CFG.chars[k].form; if (!f) return null;
    const v = formData()[k]; return v === f.alt ? f.alt : f.base; };
  const altOn = k => !!CFG.chars[k].form && formOf(k) === CFG.chars[k].form.alt;
  // lock: true = the player chose it (the classifier may not change it), false = back to automatic
  function setForm(k, v, lock) {
    const patch = { form: { ...formData(), [k]: v } };
    if (lock !== undefined) patch.formLock = { ...((oc.thread.customData || {}).formLock || lastMsgData("formLock") || {}), [k]: lock };
    saveData(patch);
  }
  const formCD = () => ({ form: { ...formData() }, formLock: { ...((oc.thread.customData || {}).formLock || lastMsgData("formLock") || {}) } });
  // nude in the alt form = the alt nude state (and back), so the body matches the form
  function formState(k, s) {
    const f = CFG.chars[k].form; if (!f || !f.swap) return s;
    if (altOn(k)) return f.swap[s] || s;
    const back = Object.entries(f.swap).find(([b, a]) => a === s);
    return back ? back[0] : s;
  }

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
  const shortName = k => (CFG.chars[k].short || (CFG.chars[k].aliases || []).find(a => /^[a-z]+$/i.test(a)) || k).toLowerCase();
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
  // the two forms, in plain words (in /stany and /forma)
  function formHelp(k) {
    const c = CFG.chars[k], f = c.form, n = shortName(k);
    if (!f) return "";
    const altName = f.label || f.alt, baseName = f.baseLabel || k;
    // v1.10.2 (player: "why naga and not nude like everywhere?"): the same nude / erect in both forms
    const swaps = Object.keys(f.swap || {}).map(b => `\`/pic ${n} ${b} ${f.alt}\``).join(", ");
    return `🌗 **Formy** – teraz: **${altOn(k) ? `${altName} (${f.alt})` : `${baseName} (${f.base})`}**. Każdy strój działa w obu formach: o wyglądzie decyduje forma, nie strój.
- \`/forma ${f.alt}\` – od teraz ${altName} na każdym obrazie (zostaje w wątku)
- \`/forma ${f.base}\` – od teraz ${baseName} na każdym obrazie
- \`/pic ${n} <strój> ${f.alt}\` albo \`/pic ${n} <strój> ${f.base}\` – ten obraz w tej formie (forma też zostaje), np. \`/pic ${n} robe ${f.alt}\`
${swaps ? `- nago: te same komendy co zawsze, w formie, w której jest teraz (\`/pic ${n} nude\`); w drugiej formie dopisz ją: ${swaps}\n` : ""}- ${formLocked(k) ? `**forma ustawiona przez Ciebie** – klasyfikator jej nie zmienia; \`/forma auto\` = znów zmienia się sama przy przemianie i o świcie` : `forma zmienia się sama, gdy w historii nastąpi przemiana albo świt (\`/forma ${f.alt}\` lub \`/forma ${f.base}\` ustawia ją na stałe)`}`;
  }
  function wardrobeHelp(k, st) {
    const c = CFG.chars[k], n = shortName(k), cur = currentOutfit(k, st[k]);
    const rows = Object.entries(c.outfits).map(([id, o]) => {
      const vers = ["partial", "topless"].filter(v => o[v]);
      const now = cur !== id ? "" : outfitOf(k, st[k]) ? ` **(teraz${verOf(k, st[k]) !== "dressed" ? ": " + verOf(k, st[k]) : ""})**` : " (ostatni strój)";
      const own = c.form && o.hair === c.form.alt ? ` · strój ${c.form.label || c.form.alt}` : c.form ? "" : o.hair ? ` · włosy: ${o.hair}` : "";
      return `- \`/pic ${n} ${id}\` – ${o.label}${own}${vers.length ? ` · też ${vers.map(v => `\`${v}\``).join(", ")}` : ""}${now}`;
    });
    // v1.10.2: with two forms only the base names (nude, erect) are listed; the form decides the body
    const altStates = new Set(c.form ? Object.values(c.form.swap || {}) : []);
    const other = Object.entries(c.states).filter(([s, v]) => !v.outfit && !altStates.has(s))
      .map(([s, v]) => `\`/pic ${n} ${s}\` – ${c.form && c.form.swap && c.form.swap[s] ? v.label.replace(/\s*\([^)]*\)\s*$/, "") + " (w obecnej formie)" : v.label}${st[k] === s || (c.form && c.form.swap && c.form.swap[s] === st[k]) ? " **(teraz)**" : ""}`);
    const hv = c.hair ? Object.keys(c.hair.variants).filter(h => !c.form || (h !== c.form.base && h !== c.form.alt)) : [];
    const hair = hv.length ? `\nFryzura: ${hv.map(h => `\`${h}\``).join(", ")} (dopisz w /pic, np. \`/pic ${n} nude ${hv[0]}\`)` : "";
    const tan = c.tan ? `\nOpalenizna: ${tanOn(k) ? "**włączona**" : "wyłączona"} – \`/pic ${n} tan\` włącza (zostaje w wątku), \`/pic tan off\` wyłącza` : "";
    return `${c.form ? formHelp(k) + "\n\n" : ""}**${k}** – strój: \`/pic ${n} <strój>\`, wersja: \`/pic ${n} <strój> partial\` (ubranie podwinięte, rozchylone albo odsunięte) albo \`topless\` (odsłonięty biust); sama wersja dla obecnego stroju: \`/pic ${n} partial\`\n${rows.join("\n")}${other.length ? `\nInne: ${other.join(", ")}` : ""}${hair}${tan}`;
  }
  function placesText() {     // /miejsca
    const rows = Object.entries(PLACES).map(([id, p]) => `- \`/pic ${id}\` – ${p.label}`);
    return rows.length ? `📍 **Miejsca** (dopisz do /pic, np. \`/pic ${Object.keys(PLACES)[0]}\`; bez tego miejsce wybiera klasyfikator)\n${rows.join("\n")}` : "Brak zdefiniowanych miejsc.";
  }
  function commandsText() {   // /komendy
    const n = (CFG.scenes || []).length;
    return `❓ **Komendy**
**Start**
- \`/sceny\` – lista scen${n ? ` (${n})` : ""}, \`/start N\` – zacznij scenę nr N (opcjonalnie \`etap 3 wie tak\`), \`/start\` – losowa scena (tylko w nowym wątku)
**Rozmowa**
- \`/ai <uwagi>\` – odpowiedź ${CFG.main}, np. \`/ai be more playful\`
- \`/user <uwagi>\` – AI pisze w imieniu Rona według Twoich uwag
- \`/nar <uwagi>\` – narrator opisuje scenę
**Obrazy**
- \`/pic\` – obraz bieżącej sceny (${CFG.main} sama), \`/pic ${CFG.main}, Ron\` – oboje
- \`/pic <uwagi>\` – z Twoimi uwagami, np. \`/pic close-up\`, \`/pic (pov:1.3)\`; \`x2\` – dwa różne obrazy
- \`/pic ${shortName(keys[0])} <strój>\` – wymuszony strój (lista: \`/stany\`)
- kadr: \`close-up\`, \`upper body\`, \`cowboy shot\`, \`full body\`${Object.keys(PLACES).length ? `\n- miejsce: \`/pic ${Object.keys(PLACES)[0]}\` (lista: \`/miejsca\`)` : ""}
- \`/img x2 <prompt>\` – własny pełny prompt, \`/styl\` – style obrazów
${(globalThis.dbzModules || {}).session ? `**Sesja**
- \`/stan\` – etap romansu, tajemnica, strój, miejsce
- \`/zapisz\` – zapis z podsumowaniem do skopiowania, \`/wczytaj <zapis>\` – ciąg dalszy w nowym wątku; \`/wczytaj <zapis>\` + \`/start N\` – nowa scena z pamięcią poprzedniej
- \`/etap N\`, \`/wie tak|nie\` – popraw etap lub tajemnicę; \`/start N etap X wie tak\` – scena od wybranego stanu
` : ""}**Inne**
${keys.some(k => CFG.chars[k].form) ? `- \`/forma ${CFG.chars[keys.find(k => CFG.chars[k].form)].form.alt}\` / \`/forma ${CFG.chars[keys.find(k => CFG.chars[k].form)].form.base}\` – forma na obrazach (zostaje w wątku; klasyfikator też ją zmienia)\n` : ""}- \`/włosy\` – owłosienie pod pachami i łonowe (do wyboru, zostaje w wątku)\n- \`/pov\` – gotowe ujęcia (z oczu Rona, z niewidzialnym partnerem albo sama), \`/pov N\` robi obraz\n- \`/stany\` – stroje z gotowymi komendami${Object.keys(PLACES).length ? ", \`/miejsca\` – znane miejsca" : ""}, \`/komendy\` – ta lista, \`/ping\` – wersje, \`/lore\` – lorebook (Perchance)`;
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
    // a form name counts only at the end of a comma part ("/pic lili robe demon", "…demon, smiling"),
    // not inside a note ("curled demon horns")
    const formNames = new Set(keys.flatMap(k => CFG.chars[k].form ? [CFG.chars[k].form.base, CFG.chars[k].form.alt] : []));
    if (hairRe) text = text.replace(hairRe, (m, _g, off, all) => {
      const w = m.toLowerCase();
      if (formNames.has(w) && !/^\s*(,|$)/.test(all.slice(off + m.length))) return m;
      hair.push(w); return " "; });
    let style = threadStyle();
    text = text.replace(styleRe, m => { style = m.toLowerCase(); return " "; });
    let size = null;
    text = text.replace(/\b(portrait|landscape|square)\b/i, (m) => { size = m.toLowerCase(); return " "; });
    let place = null;
    if (placeRe) text = text.replace(placeRe, m => { place = m.toLowerCase(); return " "; });
    const named = new Set(Object.keys(forced));
    // "ron's hand": a possessive is part of the note, not a request to draw Ron
    for (const k of keys) {
      text = text.replace(new RegExp(`(${nameRe[k].source})['’]s\\b`, "gi"), (m) => k === CFG.main ? "her" : "his");
      if (nameRe[k].test(text)) { named.add(k); text = text.replace(new RegExp(nameRe[k].source, "gi"), " "); }
    }
    const notes = text.replace(/\s*,\s*(,\s*)+/g, ", ").replace(/^[\s,]+|[\s,]+$/g, "").replace(/\s+/g, " ");
    return { forced, forcedVer, tan, unknown, copies, hair, size, style, place, named: [...named], notes };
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
FRAME: one of close-up, upper body, cowboy shot, full body (prefer cowboy shot or upper body; full body only when the whole pose matters, e.g. lying stretched out; if the lower body is hidden by water, a table or blankets, use upper body)
${Object.keys(PLACES).length ? `PLACE: one of ${Object.entries(PLACES).map(([id, p]) => `${id} (${p.desc})`).join(", ")}, or none (the known place where this moment happens; none if it is somewhere else)\n` : ""}ANGLE: one of ${ANGLES.join(", ")} (a dynamic camera angle that fits the moment; vary it, use front view only when the character faces the viewer head-on)
LIGHT: English tags for lighting, time of day, weather and mood (max 25 words), concrete and vivid, always with a directional light source and shadows (never flat even light; outdoors in daytime prefer golden hour, backlighting, dappled shade or sun from the side over midday sun), e.g. light sources, flashes, rain, steam. Examples: "warm golden sunlight streaming through window, sunbeams, light rays, backlighting, warm color grading, romantic atmosphere" or "warm lamplight, candlelight glow, warm color grading, romantic atmosphere" or "moonlight streaming through window, soft blue glow, light particles, cinematic lighting"

${keys.filter(k => present.includes(k) && CFG.chars[k].form).map(k => `FORM: ${CFG.chars[k].form.base} or ${CFG.chars[k].form.alt} (current: ${formOf(k)}). ${CFG.chars[k].form.hint || ""}\n`).join("")}${CFG.secret ? `SECRET: yes or no (current: ${secretKnown() ? "yes" : "no"}). ${CFG.secret.classifierHint}\n` : ""}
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
    const an = txt.match(new RegExp(`^\\s*ANGLE\\s*:\\s*(${ANGLES.join("|")})`, "im"));
    if (an) out.angle = an[1].toLowerCase();
    // the same angle twice in a row (usually three-quarter view) gets swapped for another dynamic one
    const lastAngle = (oc.thread.customData || {}).lastAngle;
    if (out.angle && out.angle === lastAngle && out.angle !== "front view") {
      const pool = ANGLES.filter(x => x !== out.angle && x !== "front view" && x !== "from behind");
      out.angle = pool[Math.floor(Math.random() * pool.length)];
    }
    if (out.angle) saveData({ lastAngle: out.angle });
    const pl = txt.match(/^\s*PLACE\s*:\s*([a-z_]+)/im);
    if (pl && PLACES[pl[1].toLowerCase()]) out.place = pl[1].toLowerCase();
    const av = txt.match(/^\s*AVOID\s*:\s*(.+)$/im);
    if (av) out.avoid = tagsOnly(av[1].replace(/'/g, ""), 4);
    const fo = txt.match(/^\s*FORM\s*:\s*([a-z]+)/im);
    if (fo) out.form = fo[1].toLowerCase();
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
  function cleanScene(scene, present, player = false) {
    let s = " " + scene + " ";
    const absent = keys.filter(k => !present.includes(k));
    for (const k of absent) s = s.replace(new RegExp(nameRe[k].source, "gi"), " ");
    for (const n of CFG.blockedNames) s = s.replace(new RegExp(`\\b${esc(n)}\\b`, "gi"), " ");
    for (const k of present) s = s.replace(new RegExp(nameRe[k].source, "gi"), " ");
    if (player) {                                  // the player's own notes: keep their words
      s = s.replace(/\b(child|children|kid|kids|son|sons|daughter)\b/gi, " ");
      return s.replace(/\s*,\s*(,\s*)+/g, ", ").replace(/^[\s,]+|[\s,]+$/g, "").replace(/\s+/g, " ");
    }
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
      s = s.split(/\s*,\s*/).filter(t => !/\b(each other|eye contact|facing (him|her|someone)|touching (his|her)? ?(shoulder|arm|hand|chest|face)|hand on (his|her)? ?shoulder|holding hands|handing|embrac\w*|hug(s|ging|ged)?\b(?! (her |his |own )?(knees|legs|pillow|herself))|kiss\w*|couple|together|pressing bodies|pulling by collar)/i.test(t) && !(CFG.soloDrop && CFG.soloDrop.test(t))).join(", ");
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
  const ANGLES = ["three-quarter view", "from side", "from below", "from above", "from behind", "dutch angle", "front view"];
  const ANGLE_TAGS = { "three-quarter view": "(three-quarter view:1.1), dynamic angle", "from side": "(from side:1.1), profile", "from below": "(from below:1.2), low angle", "from above": "(from above:1.2), high angle", "from behind": "(from behind:1.1), looking back", "dutch angle": "(dutch angle:1.2), dynamic angle", "front view": "" };
  const FRAMES = { "close-up": "(close-up:1.2)", "upper body": "(upper body:1.2)", "cowboy shot": "cowboy shot", "full body": "full body" };
  function buildPrompt({ present, st, hairList, notes, scene, light, size, style, frame, angle, place, avoid, noActs }) {
    // where does the close-up point? the player's notes decide first, then the scene text
    // player-led picture: the notes lead, the classifier's scene steps aside
    const lead = !!(notes && notes.trim());
    // v1.11.1: a /pov shot brings complete tags, so the character's acts stay out (test 24: "anal"
    // triggered "from behind, spread ass" and turned the missionary and the cowgirl around)
    const acts = lead && !noActs ? (CFG.acts || []).filter(x => x.match.test(notes)) : [];
    if (lead) {
      const camera = /\b(close[- ]?up|close up|pov|from (above|below|behind|side)|angle|view|shot|portrait|full body|upper body)\b/i.test(notes)
                     || acts.some(x => x.frame);
      scene = "";
      if (camera) { frame = (acts.find(x => x.frame) || {}).frame || ""; angle = ""; }
      light = (light || "").split(/\s*,\s*/).slice(0, 4).join(", ");
    }
    const faceAct = acts.some(x => x.focus === "face");   // e.g. oral: the close-up is on her face
    const lowerFocus = !faceAct && (LOWER.test(notes || "") || (!notes && frame === "close-up" && LOWER.test(scene || "")));
    const isClose = f => (f === "close-up" && !lowerFocus) || f === "upper body";
    const parts = [];
    const neg = [CFG.negBase];
    const counts = present.map(k => CFG.chars[k].count);
    parts.push(CFG.quality);
    const actCount = acts.find(x => x.count);
    parts.push(present.length === 1 ? (actCount ? actCount.count : `${counts[0]}, (solo:1.3)`) : `${counts.join(", ")}, couple, (two people:1.2)`);
    if (lead) parts.push(notes, ...acts.map(x => x.tags));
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
        let h = forcedHair || (c.hair.variants[oHair] ? oHair : c.hair.default);
        // alt form (e.g. Lilith in Lili's robe): her clothes, the alt body
        const baseWorn = !forcedHair && altOn(k) && h === c.form.base;
        if (baseWorn) h = c.form.alt;
        else if (!forcedHair && c.form && !altOn(k) && h === c.form.alt && o && outfitOf(k, st[k])) h = c.form.base;
        hairOf[k] = h;
        if (c.hair.variants[h].tags) parts.push(c.hair.variants[h].tags);
        if (!forcedHair && o && o.hairExtra && h === o.hair) parts.push(o.hairExtra);
        if (c.hair.variants[h].neg) neg.push(c.hair.variants[h].neg);
        if (baseWorn && o && outfitOf(k, st[k]) && c.form.worn) parts.push(c.form.worn);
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
    if (scene) parts.push(scene);
    if (place && PLACES[place]) parts.push(PLACES[place].tags);
    if (frame && FRAMES[frame]) parts.push(FRAMES[frame]);
    if (angle && ANGLE_TAGS[angle]) parts.push(ANGLE_TAGS[angle]);
    if (frame === "close-up") parts.push(lowerFocus ? "lower body focus" : "portrait, face focus");
    parts.push(light || CFG.defaultLight);
    if (isClose(frame)) neg.push("full body");
    if (avoid) neg.push(avoid);
    if (CFG.raisedArmsWho && present.includes(CFG.raisedArmsWho) && CFG.raisedArms.test(`${notes} ${scene}`)) parts.push(CFG.raisedArmsTags);
    for (const r of CFG.negRules) if (ruleMatches(r, present, st, hairOf)) neg.push(r.neg);
    const res = size === "landscape" ? "768x512" : size === "portrait" ? "512x768" : size === "square" ? "512x512"
              : (present.length === 1 ? CFG.sizes.solo : CFG.sizes.duo);
    let tags = parts.filter(Boolean).join(", ").split(/\s*,\s*/);
    let negTags = neg.filter(Boolean).join(", ").split(/\s*,\s*/);
    for (const x of acts) {
      // never drop the player's own words
      const own = new Set(notes.split(/\s*,\s*/));
      if (x.drop) tags = tags.filter(t => own.has(t) || !x.drop.test(t));
      if (x.dropNeg) negTags = negTags.filter(t => !x.dropNeg.test(t));
    }
    const prompt = tags.filter(Boolean).join(", ");
    return { prompt, negative: negTags.filter(Boolean).join(", "), resolution: res };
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


  // ---- /pov: ready-made shots (v1.11.0) ----
  // v1.11.0: the shots themselves (tags, negatives) are not in the public engine – they come from the
  // private studio file shared/private/pov-shots.js, which build.py adds to each character (CFG.pov)
  const POVD = CFG.pov || null;
  const POV_SHOTS = (POVD && POVD.shots) || [];
  const VER_RANK = { dressed: 0, topless: 1, partial: 2, nude: 3 };

  // ---- commands ----
  async function cmdPic(args, shot) {
    const a = parsePicArgs(args);
    let present = a.named.length ? a.named : [CFG.main];
    present = keys.filter(k => present.includes(k));           // stable order
    let st = getState();
    let scene = "", light = "", frame = "", angle = "", place = "", avoid = "";
    // The classifier always runs: it gives the scene text even when tokens force the outfits.
    try {
      const r = await oc.generateText({ instruction: classifierPrompt(present), stopSequences: ["\n\n\n"] });
      const c = parseClassifier(textOf(r));
      st = mergeStates(st, c.states);
      if (CFG.secret && c.secret === true && !secretKnown()) setSecret(true);   // sticky: once known, stays known
      for (const k of present) { const f = CFG.chars[k].form;
        if (f && !formLocked(k) && (c.form === f.alt || c.form === f.base)) setForm(k, c.form); }
      scene = c.scene;
      light = c.light;
      frame = c.frame || "";
      angle = c.angle || "";
      place = c.place || "";
      avoid = c.avoid || "";
    } catch (e) { warn("klasyfikator:", e); }
    // "/pic lili demon" / "/pic lili human": the player's form wins and stays
    for (const k of present) { const f = CFG.chars[k].form;
      if (f) { const h = a.hair.find(x => x === f.alt || x === f.base); if (h) setForm(k, h, true);
               else { const sd = a.forced[k] && CFG.chars[k].states[a.forced[k]] || {};
                      const fs = sd.outfit ? null : sd.hair;   // "/pic lili demon" (a state) sets it, an outfit does not
                      if (fs === f.alt || fs === f.base) setForm(k, fs, true); } } }
    st = { ...st, ...a.forced };
    for (const k of present) if (CFG.chars[k].form) st[k] = formState(k, st[k]);
    for (const [k, v] of Object.entries(a.forcedVer)) {   // "/pic chichi topless": version of the current outfit
      const s = withVersion(k, currentOutfit(k, st[k]), v);
      if (s) st[k] = s;
    }
    if (shot) {
      // the shot's least undress; outfit from the story; nude = the nude state (in her form)
      const k = CFG.main, c = CFG.chars[k];
      const cur = verOf(k, st[k]);
      const curRank = c.states[st[k]] && !c.states[st[k]].outfit ? 3 : (VER_RANK[cur] ?? 0);
      if (shot.ver && VER_RANK[shot.ver] > curRank) {
        const o = currentOutfit(k, st[k]);
        const s = shot.ver !== "nude" && withVersion(k, o, shot.ver);
        st[k] = s || (shot.erect && c.states.erect ? "erect" : "nude");
      } else if (shot.ver === "nude" && shot.erect && st[k] === "nude" && c.states.erect) st[k] = "erect";
      if (c.form) st[k] = formState(k, st[k]);
      frame = ""; angle = "";
    }
    if (a.place) place = a.place;                          // "/pic kitchen": the player's place wins
    if (place) saveData({ lastPlace: place });
    if (Object.keys(a.tan).length) saveData({ tan: { ...tanData(), ...a.tan } });
    const fm = a.notes.match(/\b(close-up|close up|upper body|cowboy shot|full body)\b/i);   // player's framing wins
    if (fm) frame = fm[1].toLowerCase().replace("close up", "close-up");
    if (new RegExp(`\\b(${ANGLES.join("|")}|pov|low angle|high angle)\\b`, "i").test(a.notes)) angle = "";   // player's angle wins
    setState(st);
    scene = cleanScene(scene, present);
    const shotNotes = shot ? [shot.tags, shot.erect ? POVD.erectTags : "", shot.alt ? (shot.altTags || POVD.altTags) : ""].filter(Boolean).join(", ") : "";
    const p = buildPrompt({ present, st, hairList: a.hair, notes: [shotNotes, cleanScene(a.notes, present, true)].filter(Boolean).join(", "), noActs: !!shot, scene,
                            light: cleanScene(light, present), size: a.size, style: a.style,
                            frame, angle, place, avoid: cleanScene(avoid, present) });
    if (shot) {
      // Ron is never drawn: his point of view, or (v1.11.1, "niew") an invisible partner seen from the side
      let tags = p.prompt.split(/\s*,\s*/);
      if (shot.pov && !shot.alt) tags = tags.map(t => t === "(solo:1.3)" ? "(solo focus:1.3)" : t);
      if (shot.alt) tags = tags.filter(t => !/^\(?(1boy|male pov|pov|pov hands|looking at viewer|looking up at viewer|looking down at viewer)(:[\d.]+\))?$/i.test(t)).map(t => t === "(solo:1.3)" ? "(solo focus:1.3)" : t);
      // v1.11.2 (test 25): in shots where she pleasures him (hideOwn) her own anatomy tags from the outfit
      // are dropped, otherwise the model draws her instead of him (the words come from the private file)
      if (shot.hideOwn && POVD.ownRe) {
        const own = new RegExp(POVD.ownRe, "i"), mine = new Set(shotNotes.split(/\s*,\s*/));
        tags = tags.filter(t => !own.test(t) || mine.has(t));
      }
      const seen = new Set();
      p.prompt = tags.filter(t => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase())).join(", ");
      p.negative += ", " + (shot.alt ? POVD.altNeg : POVD.povNeg) + (shot.neg ? ", " + shot.neg : "") + (shot.hideOwn && POVD.hideOwnNeg ? ", " + POVD.hideOwnNeg : "");
      if (shot.erect && POVD.erectNeg) p.negative += ", " + POVD.erectNeg;
    }
    // body hair chosen by the player (/włosy): her own hair tags out, the chosen ones in – where they show
    const mk = CFG.main, bh = BH && present.includes(mk) ? bhOf(mk) : {};
    if (BH && (bh.armpit || bh.pubic)) {
      const col = (CFG.chars[mk].bodyHair || {}).color || "";
      const fill = x => String(x || "").replace(/\{c\}/g, col);
      let tags = p.prompt.split(/\s*,\s*/), negs = p.negative.split(/\s*,\s*/);
      const sd = CFG.chars[mk].states[st[mk]] || {};
      const bare = !sd.outfit || ["partial", "nude"].includes(verOf(mk, st[mk]));
      // v1.12.1 (test 27): the part she did not change is drawn as the character's default (bodyHair.armpit /
      // .pubic), otherwise the chosen armpit hair spilled over the crotch of a shaved character
      const dflt = CFG.chars[mk].bodyHair || {};
      for (const part of ["armpit", "pubic"]) {
        const key = bh[part] || dflt[part];
        const opt = key && BH[part][key];
        if (!opt) continue;
        const re = new RegExp(BH.strip[part], "i");
        const had = tags.some(t => re.test(t));
        tags = tags.filter(t => !re.test(t)); negs = negs.filter(t => !re.test(t));
        const shows = part === "pubic" ? (had || bare) : (had || bare || verOf(mk, st[mk]) === "topless");
        if (shows) { tags.push(fill(opt.tags)); if (opt.neg) negs.push(fill(opt.neg)); }
      }
      p.prompt = tags.join(", "); p.negative = negs.join(", ");
    }
    let content = imageTags(p, a.copies);
    content += `\n\n<span style="opacity:.6;font-size:85%">${shot ? `🎥 ${shot.n}. ${shot.label}${shot.alt ? " (niewidzialny)" : ""} · ` : ""}Stan: ${keys.map(k => `${k}=${st[k]}${CFG.chars[k].tan && tanOn(k) ? " +opalenizna" : ""}${CFG.chars[k].form ? ` (forma: ${formOf(k)})` : ""}`).join(", ")}${place && PLACES[place] ? ` · miejsce: ${place}` : ""}${CFG.secret ? ` · tajemnica: ${secretKnown() ? "odkryta" : "ukryta"}` : ""}${a.unknown.length ? ` · nieznane tokeny: ${a.unknown.join(", ")} (zobacz /stany)` : ""}</span>`;
    sys(content, { customData: { pic: true, state: { ...st }, ...(place ? { place } : {}), ...(keys.some(k => CFG.chars[k].form) ? formCD() : {}), tan: { ...tanData() }, bodyHair: { ...bhData() } } });
  }

  function cmdHair(args) {
    const k = CFG.main, c = CFG.chars[k];
    if (!BH) { sys("Ta postać nie ma opcji owłosienia (brak pliku shared/private/body-hair.js przy budowaniu)."); return; }
    const a = " " + String(args).toLowerCase() + " ";
    const part = /\s(pachy|pacha|armpits?)\s/.test(a) ? "armpit" : /\s(łono|lono|pubic)\s/.test(a) ? "pubic" : null;
    const cur = { ...bhOf(k) };
    if (/\s(reset|domyślne|domyslne)\s/.test(a)) { if (part) delete cur[part]; else { delete cur.armpit; delete cur.pubic; } }
    else if (part) {
      const key = Object.keys(BH[part]).find(o => a.includes(" " + o + " ") || a.includes(" " + (BH[part][o].alias || "\u0000") + " "));
      if (key) cur[part] = key;
    }
    const all = { ...bhData(), [k]: cur };
    saveData({ bodyHair: all });
    const opts = part2 => Object.keys(BH[part2]).map(o => `\`${o}\``).join(", ");
    const now = part2 => cur[part2] ? `**${cur[part2]}**` : `domyślne${(c.bodyHair || {})[part2] ? ` (${c.bodyHair[part2]})` : " (jak w postaci)"}`;
    sys(`✂️ **Owłosienie (${k})** – pachy: ${now("armpit")}, łono: ${now("pubic")}. Zostaje w wątku, działa na obrazach, gdzie widać.\n` +
      `- \`/włosy pachy <opcja>\` – ${opts("armpit")}\n- \`/włosy łono <opcja>\` – ${opts("pubic")}\n- \`/włosy reset\` – jak w postaci (albo \`/włosy łono reset\`)`,
      { customData: { bodyHair: all } });
  }

  async function cmdPov(args) {
    let text = " " + String(args) + " ";
    if (!POV_SHOTS.length) { sys("Ta postać nie ma ujęć /pov (brak pliku shared/private/pov-shots.js przy budowaniu)."); return; }
    const mN = text.match(/\s(\d{1,2})\b/);
    if (!mN) {
      // v1.11.1: one shot per line, ready to copy
      const line = (x, i) => x.pov ? `\`/pov ${i + 1}\` · \`/pov ${i + 1} niew\` – ${x.label}` : `\`/pov ${i + 1}\` – ${x.label}`;
      const all = POV_SHOTS.map((x, i) => [x, i]);
      sys(`🎥 **Ujęcia** – strój, miejsce i światło z rozmowy; Rona nie ma na obrazie.\n` +
        `\`/pov N\` = z jego oczu, \`/pov N niew\` = z boku, z niewidzialnym partnerem. Uwagi i styl jak przy \`/pic\`, np. \`/pov 24 s4, in the throne hall\`.\n\n` +
        `**Z nim**\n` + all.filter(([x]) => x.pov).map(([x, i]) => line(x, i)).join("\n") +
        `\n\n**Sama**\n` + all.filter(([x]) => !x.pov).map(([x, i]) => line(x, i)).join("\n"));
      return;
    }
    const n = +mN[1];
    if (n < 1 || n > POV_SHOTS.length) { sys(`Nie ma ujęcia ${n} – jest ${POV_SHOTS.length}. \`/pov\` pokazuje listę.`); return; }
    text = text.replace(mN[0], " ");
    let alt = false;   // "niew" (invisible partner); "cień" still works as an alias
    text = text.replace(/(^|[\s,])(niewidzialny|niewidzialna|niew|invisible|cień|cien|shadow)(?=[\s,]|$)/gi, (m, pre) => { alt = true; return pre + " "; });
    const base = POV_SHOTS[n - 1];
    await cmdPic(text, { ...base, n, alt: alt && base.pov });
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

  function cmdForm(args) {
    const k = keys.find(x => CFG.chars[x].form);
    if (!k) { sys("Ta postać nie ma dwóch form."); return; }
    const f = CFG.chars[k].form, a = String(args).trim().toLowerCase();
    if (a === f.alt || a === f.base) setForm(k, a, true);
    else if (a === "auto") setForm(k, formOf(k), false);
    sys(formHelp(k), { customData: formCD() });
    if (globalThis.dbzSession) globalThis.dbzSession.update();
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
    // right after /wczytaj (nothing written yet): new scene, the saved story becomes background memory
    const msgs = oc.thread.messages;
    const li = msgs.findLastIndex(m => m.customData && m.customData.loaded);
    const loaded = li >= 0 && !msgs.slice(li + 1).some(m => m.author === "user" && !String(m.content || "").trim().startsWith("/"))
      ? msgs[li].customData : null;
    if (storyStarted() && !loaded) { sys("`/start` działa tylko w nowym wątku, przed pierwszą wiadomością (albo zaraz po `/wczytaj`). Otwórz nowy wątek i wpisz `/start N`."); return; }
    const n = parseInt(args, 10);
    const i = Number.isInteger(n) && n >= 1 && n <= list.length ? n - 1 : Math.floor(Math.random() * list.length);
    const sc = list[i];
    // "/start 3 etap 2 wie tak": the player's stage / secret instead of the scene's own
    const em = String(args).match(/\betap\s*([1-4])\b/i);
    const wm = String(args).match(/\bwie\s*(tak|nie)\b/i);
    const base = loaded && loaded.story ? loaded.story : { stage: sc.stage, known: !!sc.known };
    const stage = em ? +em[1] : base.stage;
    const known = wm ? wm[1].toLowerCase() === "tak" : !!base.known;
    let prompt = sc.prompt;
    if (loaded) {
      // drop the continuation (load note + the AI's continuation), keep the memory
      oc.thread.messages = msgs.filter((m, j) => j < li || (m.author === "system" && m.hiddenFrom && m.hiddenFrom.includes("ai")));
      if (loaded.summary) oc.thread.messages.push({ author: "system", hiddenFrom: ["user"], expectsReply: false,
        customData: { engine: true, memory: true, story: { stage, known } },
        content: `[Memory of earlier sessions – ${CFG.main} remembers all of it; the new scene below happens some time later: ${loaded.summary}]` });
    }
    if (em || wm || loaded) {
      const secret = (CFG.story && CFG.story.secret) || "the secret";
      prompt = `(romance stage ${stage}, Ron ${known ? `already knows ${secret}` : `does not know ${secret}`}) ` + prompt.replace(/^\s*\(romance stage[^)]*\)\s*/i, "");
    }
    setState(sc.state || {});
    // a scene can set the form (e.g. a scene in the Demon Realm starts as Lilith); automatic, not locked
    for (const k of keys) { const f = CFG.chars[k].form;
      if (f) setForm(k, sc.form === f.alt || sc.form === f.base ? sc.form : f.base, false); }
    saveData({ scene: i + 1, ...(stage ? { story: { stage, known } } : {}) });
    if (globalThis.dbzSession) globalThis.dbzSession.update();   // the opening already follows the stage
    sys(`🎬 Scena ${i + 1}: **${sc.title}** · strój: ${keys.map(k => `${k}=${getState()[k]}`).join(", ")}${stage ? ` · etap ${stage} · tajemnica: ${known ? "Ron wie" : "Ron nie wie"}` : ""}`);
    // hidden from the player; the AI answers it with the opening (written anew every time)
    oc.thread.messages.push({ author: "system", hiddenFrom: ["user"], expectsReply: true,
      customData: { engine: true, scene: i + 1, state: getState(), ...(stage ? { story: { stage, known } } : {}), ...(keys.some(k => CFG.chars[k].form) ? formCD() : {}) },
      content: `Write the opening scene of this story as ${CFG.main}'s first message. Scene: ${prompt}` });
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
    const m = String(message.content || "").trim().match(/^\/(pic|img|stany|stroje|miejsca|ping|otwarcie|styl|sekret|forma|pov|włosy|wlosy|sceny|start|komendy|pomoc)(?![\p{L}\d])\s*([\s\S]*)$/iu);
    if (!m) return;
    const cmd = m[1].toLowerCase(), args = m[2] || "";
    removeMessage(message);
    if (cmd === "ping") {
      const dbz = ((oc.character.customData || {}).PUBLIC || {}).dbz || {};
      sys(`✅ Działa. Postać: **${CFG.main} v${dbz.version || "?"}** · obrazy (images.js): ${CFG.version} · silnik obrazów: v${ENGINE_VERSION}${dbz.engine && dbz.engine !== "inline" ? ` (z GitHuba, ${dbz.engine})` : ""}${Object.entries(globalThis.dbzModules || {}).map(([n, v]) => ` · ${n}: v${v}`).join("")} · ostrzeżenia CFG: ${checkConfig().length}`);
    }
    else if (cmd === "stany" || cmd === "stroje") sys(helpText());
    else if (cmd === "komendy" || cmd === "pomoc") sys(commandsText());
    else if (cmd === "miejsca") sys(placesText());
    else if (cmd === "sceny") cmdScenes();
    else if (cmd === "start") cmdStart(args);
    else if (cmd === "pic") await cmdPic(args);
    else if (cmd === "img") cmdImg(args);
    else if (cmd === "otwarcie") cmdOpening(args);
    else if (cmd === "styl") cmdStyle(args);
    else if (cmd === "sekret") cmdSecret(args);
    else if (cmd === "forma") cmdForm(args);
    else if (cmd === "pov") await cmdPov(args);
    else if (cmd === "włosy" || cmd === "wlosy") cmdHair(args);
  }

  // for shared/code/session.js (save / load)
  globalThis.dbzEngine = { version: ENGINE_VERSION, keys, getState, setState, saveData, storyStarted,
    stateLabel: (k, s) => { const d = CFG.chars[k].states[s] || {}; return d.desc || d.label || s; },
    places: PLACES, tanOn, formOf, removeMessage, sys };

  return { checkConfig, parsePicArgs, parseClassifier, mergeStates, cleanScene, buildPrompt, imageTags,
           classifierPrompt, helpText, getState, setState, ensureOpening, onMessage, allStates };
})();

ENG.checkConfig();
oc.thread.on("MessageAdded", ENG.onMessage);
ENG.ensureOpening();
