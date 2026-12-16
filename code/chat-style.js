// =====================================================================
//  shared/code/chat-style.js  ·  chat style v1.0.0 (2026-12-16)
//  Display only (what the player sees); the AI still reads and writes plain markdown.
//  - thoughts written as ***text*** are shown in italics WITHOUT bold, in the character's
//    accent color (CFG.chat.thought), slightly transparent
//  Colors come from the character config: CFG.chat = { thought: "<css color>" }.
//  Needs `oc` and `CFG` in scope (build.py pastes it or its loader runs it).
// =====================================================================
{
  const STYLE_VERSION = "1.0.0";
  const chat = (typeof CFG !== "undefined" && CFG.chat) || {};
  const THOUGHT = `font-style:italic; font-weight:normal; color:${chat.thought || "inherit"}; opacity:0.9;`;

  function styleText(text) {
    // ***thought*** (also ___thought___ and **_thought_** / _**thought**_ that the model sometimes writes)
    return text
      .replace(/\*\*\*([^*\n]+?)\*\*\*/g, (m, inner) => `<span style="${THOUGHT}">${inner}</span>`)
      .replace(/(\*\*_|_\*\*|___)([^*_\n]+?)(_\*\*|\*\*_|___)/g, (m, a, inner) => `<span style="${THOUGHT}">${inner}</span>`);
  }

  oc.messageRenderingPipeline.push(function ({ message, reader }) {
    if (reader !== "user") return;
    // style only plain text: HTML tags (e.g. generated images) stay intact
    message.content = String(message.content || "")
      .split(/(<image>[\s\S]*?<\/image>|<[^>]*>)/)
      .map((part, i) => (i % 2 ? part : styleText(part)))
      .join("");
  });

  globalThis.dbzModules = Object.assign(globalThis.dbzModules || {}, { "chat-style": STYLE_VERSION });
}
