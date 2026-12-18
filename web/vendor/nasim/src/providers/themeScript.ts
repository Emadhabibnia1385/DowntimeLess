// The no-flash script on its own, so a build config (vite.config) can read it without the library.

/** On `<html>`, says the scheme is Telegram's: the script then reads Telegram, never the saved choice. */
export const FOLLOW_ATTRIBUTE = 'data-nasim-follow';

/**
 * Applies the scheme to <html> while the page is parsed, before the first paint. On the website it is
 * the saved choice (`localStorage` key `nasim-theme`, or the app's `storageKey`, which the theme controller writes). In a Mini App
 * (`data-nasim-follow="telegram"` on <html>) it is Telegram's: the SDK's `colorScheme` when the SDK is
 * already loaded, else the launch address's `tgWebAppThemeParams` background, judged as the SDK judges it.
 * A saved «system» takes off a scheme the server wrote, so the device decides from the first paint.
 * Whatever is read is only compared with "light" and "dark", so nothing read ever becomes code or markup;
 * the script writes only the class and `data-theme`, and with nothing to go on it leaves the device's.
 */
export function nasimThemeScriptFor(storageKey = 'nasim-theme'): string {
  // Written as a string literal that cannot close the script element it sits in.
  const key = JSON.stringify(storageKey).replaceAll('<', '\\u003c');
  return (
    '(function(){try{var r=document.documentElement,m;if(r.getAttribute("data-nasim-follow")==="telegram"){var w=window.Telegram&&window.Telegram.WebApp;m=w&&w.colorScheme;if(m!=="light"&&m!=="dark"){var p=/[#&]tgWebAppThemeParams=([^&]*)/.exec(location.hash),b=p&&JSON.parse(decodeURIComponent(p[1])).bg_color;if(/^#[0-9a-f]{6}$/i.test(b)){var n=parseInt(b.slice(1),16),R=n>>16,G=n>>8&255,B=n&255;m=Math.sqrt(.299*R*R+.587*G*G+.114*B*B)<120?"dark":"light"}}}else m=localStorage.getItem(' +
    key +
    ');if(m==="system"){r.classList.remove("light","dark");r.removeAttribute("data-theme");return}if(m!=="light"&&m!=="dark")return;r.classList.remove("light","dark");r.classList.add(m);r.setAttribute("data-theme",m)}catch(e){}})()'
  );
}

/** `nasimThemeScriptFor` with Nasim's own key. */
export const nasimThemeScript = nasimThemeScriptFor();
