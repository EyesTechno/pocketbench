// Runs before the page is drawn, so that it does not appear for a moment in the other colors. page/theme.js does the
// rest.
try {
  document.documentElement.dataset.theme = localStorage.getItem("pocketbench-theme") || "";
} catch {
  // Storage is blocked: the page uses the colors of the system.
}
