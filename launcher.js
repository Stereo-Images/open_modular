/* Open one independent player per click; the launcher stays available. */
(() => {
  "use strict";
  const roomParam = new URLSearchParams(location.search).get("room") || "open";
  const room = /^[a-zA-Z0-9_-]{1,40}$/.test(roomParam) ? roomParam : "open";
  const playerUrl = new URL("modular.html", location.href);
  playerUrl.searchParams.set("room", room);
  const fallback = document.getElementById("popupFallback");
  const help = document.getElementById("popupHelp");
  fallback.href = playerUrl.href;
  let opened = 0;
  document.getElementById("launchPlayer").addEventListener("click", () => {
    const width = 520, height = 800, offset = (opened % 8) * 24;
    const left = Math.max(0, Math.min(screen.width - width, (screen.width - width) / 2 + offset));
    const top = Math.max(0, Math.min(screen.height - height, (screen.height - height) / 2 + offset));
    const popup = window.open(playerUrl.href, "_blank",
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`);
    help.hidden = Boolean(popup);
    if (popup) { popup.opener = null; opened++; }
  });
})();
