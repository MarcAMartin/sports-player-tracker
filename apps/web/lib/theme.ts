export type Theme = "dark" | "light";

const KEY = "statline.theme";
/** Fired on window whenever the theme changes (see use-theme.ts). */
export const THEME_EVENT = "statline:theme";
/** Browser toolbar colour for each theme (matches --bg in globals.css). */
const THEME_COLOR: Record<Theme, string> = { dark: "#0A1222", light: "#F3F6FB" };

/**
 * Runs in <head> before the page paints so a saved light theme never flashes dark.
 * Dark is the default for anyone who hasn't picked.
 */
export const themeBootScript = `(function(){try{if(localStorage.getItem("player-radar.session"))document.documentElement.classList.add("has-session");}catch(e){}try{var t=localStorage.getItem(${JSON.stringify(KEY)});if(t==="light"){document.documentElement.dataset.theme="light";var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",${JSON.stringify(THEME_COLOR.light)});}}catch(e){}})();`;

export function getTheme(): Theme {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  window.dispatchEvent(new Event(THEME_EVENT));
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Private mode etc.: the choice just won't be remembered.
  }
}
