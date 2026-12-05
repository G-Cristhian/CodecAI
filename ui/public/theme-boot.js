// Run before first paint. Tests keep this key aligned with theme-key.ts.
(() => {
  const root = document.documentElement;
  root.setAttribute("data-theme", "light");
  try {
    const theme = localStorage.getItem("codecai-theme");
    if (theme === "dark") root.setAttribute("data-theme", "dark");
    else if (theme === "auto") root.removeAttribute("data-theme");
  } catch {
    // Light is the default when storage is unavailable.
  }
})();
