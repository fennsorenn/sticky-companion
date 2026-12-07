// The Sticky tab: connection, Wi-Fi transfer, links to the advanced pages.
"use strict";
import { $, sticky, conn, connect, deviceName, registerView, describe, ui, bluetooth } from "../app.js";

const LABEL = { unsupported: "No Bluetooth in this browser", off: "Not connected", connecting: "Connecting…", on: "Connected" };

function render() {
  const s = conn.state;
  $("dState").textContent = LABEL[s];
  $("dState").className = "pill" + (s === "on" ? " on" : s === "connecting" ? " busy" : "");
  $("dName").textContent = sticky.device ? deviceName() : "–";
  $("dInfo").textContent = s === "on" && sticky.info ? sticky.info : "–";
  $("dConnect").hidden = s === "on";
  $("dConnect").disabled = s === "connecting" || s === "unsupported";
  $("dDisconnect").hidden = s !== "on";
  $("dWifi").disabled = s !== "on";
  $("dHint").textContent = s === "unsupported"
    ? "Web Bluetooth is needed to talk to the Sticky: on iPhone open this app in Bluefy, on Android and computers use Chrome."
    : s === "off" ? "Wake the Sticky (press Action) if it does not show up." : "";
}
conn.addEventListener("change", render);

$("dConnect").onclick = async () => {
  try { await connect(); ui.toast(`Connected to ${deviceName()}`); }
  catch (e) { if (!/cancel/i.test(describe(e))) ui.toast("Could not connect: " + describe(e), true); }
};
$("dDisconnect").onclick = () => sticky.disconnect();

$("dWifi").onclick = async () => {
  const out = $("dWifiOut");
  $("dWifi").disabled = true;
  out.textContent = "Starting Wi-Fi on the Sticky…";
  try {
    // The Sticky serves the Files tab's Wi-Fi twin at /app; #back lets it link back here.
    const back = location.href.split("#")[0] + "#sticky";
    const url = `http://${await sticky.wifi()}/app#back=${encodeURIComponent(back)}`;
    // Only a tap may open it: this page is https and cannot load the Sticky's http page itself.
    out.innerHTML = `<a class="btn primary" target="_blank" rel="noopener"></a>` +
      `<p class="muted" style="font-size:.85rem;margin:.6rem 0 0">Leave the Wi-Fi screen on the Sticky to switch Wi-Fi off again.</p>`;
    out.querySelector("a").href = url;
    out.querySelector("a").textContent = "Open files over Wi-Fi";
  } catch (e) {
    out.textContent = "";
    ui.toast("Wi-Fi did not start: " + describe(e), true);
  } finally { render(); }
};

registerView("sticky", { el: $("v-sticky"), show: render });
render();
