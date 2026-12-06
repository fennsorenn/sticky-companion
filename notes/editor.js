// The note editor: Toast UI (vendored in ../vendor/toastui, loaded on first use). Follows the phone's dark mode,
// also when it switches while a note is open.
"use strict";

function css(href) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = href;
  document.head.append(l);
}

const darkQuery = matchMedia("(prefers-color-scheme: dark)");

// -> { getText(), destroy() }
export async function mountEditor(el, text, onChange) {
  css("vendor/toastui/toastui-editor.css");
  css("vendor/toastui/toastui-editor-dark.css");
  const { default: Editor } = await import("../vendor/toastui/toastui.js");
  const ed = new Editor({
    el, initialValue: text, initialEditType: "wysiwyg", previewStyle: "tab", height: "auto",
    minHeight: "60vh", usageStatistics: false, hideModeSwitch: false,
    theme: darkQuery.matches ? "dark" : "light",
    toolbarItems: [["heading", "bold", "italic", "strike"], ["ul", "ol", "task"], ["hr", "quote"]],
    events: { change: () => onChange() },
  });
  // The dark theme is one class on the editor's root (what theme: "dark" sets).
  const root = el.querySelector(".toastui-editor-defaultUI");
  const follow = () => root?.classList.toggle("toastui-editor-dark", darkQuery.matches);
  darkQuery.addEventListener("change", follow);
  return {
    getText: () => ed.getMarkdown(),
    destroy: () => { darkQuery.removeEventListener("change", follow); ed.destroy(); },
  };
}
