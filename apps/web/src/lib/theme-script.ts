export const THEME_KEY = "ordershield-theme";

/**
 * Runs in <head> before first paint so the page never flashes the wrong theme. It also notes the
 * time of day, which tints the sky in light mode.
 */
export const THEME_SCRIPT = `(function(){var t;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t;var h=new Date().getHours();document.documentElement.dataset.sky=h>4&&h<11?"morning":h>15&&h<20?"evening":"day"})()`;
