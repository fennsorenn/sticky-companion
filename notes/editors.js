// The Markdown editors the notes page can use. Each one is loaded only when picked.
// Adapter: async mount(el, text, onChange) -> { getText(), destroy() }
"use strict";

function css(href) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = href;
  document.head.append(l);
}

function script(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error("could not load " + src));
    document.head.append(s);
  });
}

const dark = () => matchMedia("(prefers-color-scheme: dark)").matches;

export const EDITORS = {
  toastui: {
    label: "Toast UI",
    about: "Formatted view (no Markdown signs), switch to Markdown at the bottom. Tap a checkbox to tick it. About 750 KB.",
    async mount(el, text, onChange) {
      css("../vendor/toastui/toastui-editor.css");
      const { default: Editor } = await import("../vendor/toastui/toastui.js");
      const ed = new Editor({
        el, initialValue: text, initialEditType: "wysiwyg", previewStyle: "tab", height: "auto",
        minHeight: "55vh", usageStatistics: false, hideModeSwitch: false,
        toolbarItems: [["heading", "bold", "italic", "strike"], ["ul", "ol", "task"], ["hr", "quote"]],
        events: { change: () => onChange() },
      });
      return { getText: () => ed.getMarkdown(), destroy: () => ed.destroy() };
    },
  },
  easymde: {
    label: "EasyMDE",
    about: "Markdown text with formatting shown inline and a toolbar; eye button for a preview. About 340 KB.",
    async mount(el, text, onChange) {
      css("../vendor/easymde/easymde.min.css");
      await script("../vendor/easymde/easymde.min.js");
      const ta = document.createElement("textarea");
      el.append(ta);
      const ed = new window.EasyMDE({
        element: ta, initialValue: text, spellChecker: false, status: false, autofocus: false,
        forceSync: false, minHeight: "50vh", autoDownloadFontAwesome: true,
        toolbar: ["bold", "italic", "heading", "|", "unordered-list", "ordered-list",
          { name: "task", action: (e) => {
              const cm = e.codemirror, c = cm.getCursor(), line = cm.getLine(c.line);
              const m = /^(\s*)(?:[-*+]\s+(?:\[[ xX]\]\s*)?)?/.exec(line);
              cm.replaceRange(m[1] + "- [ ] ", { line: c.line, ch: 0 }, { line: c.line, ch: m[0].length });
              cm.focus();
            }, className: "fa fa-check-square-o", title: "Task item" },
          "|", "preview"],
      });
      ed.codemirror.on("change", () => onChange());
      return { getText: () => ed.value(), destroy: () => { ed.toTextArea(); ed.cleanup?.(); ta.remove(); } };
    },
  },
  ink: {
    label: "ink-mde",
    about: "Plain Markdown text with live styling, made for phones; lists continue on Enter, toolbar on top. About 2.1 MB.",
    async mount(el, text, onChange) {
      const { ink } = await import("../vendor/ink-mde/ink-mde.js");
      const box = document.createElement("div");
      box.style.minHeight = "55vh";
      el.append(box);
      const ed = await ink(box, {
        doc: text,
        hooks: { afterUpdate: () => onChange() },
        interface: { appearance: dark() ? "dark" : "light", attribution: false, toolbar: true, lists: true },
        lists: { bullet: true, number: true, task: true },
        toolbar: { upload: false, image: false, code: false, codeBlock: false },
      });
      return { getText: () => ed.getDoc(), destroy: () => { ed.destroy?.(); box.remove(); } };
    },
  },
};
