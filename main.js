// Starts the app: icons, views, routing, quiet reconnect, the connection dot on the Sticky tab.
"use strict";
import { $, conn, fillIcons, reconnectQuietly, route } from "./app.js";
import "./notes/notes.js";
import "./files/files.js";
import "./device/device.js";

fillIcons();
const badge = () => $("tabBadge").classList.toggle("on", conn.state === "on");
conn.addEventListener("change", badge);
badge();
route();
reconnectQuietly();
