/**
 * Runs from the page's HTML, before any of the app's scripts have arrived, so a tap answers straight away even on
 * a slow connection. Anything marked data-tap shows the moving dots once tapped (see .tap-dots in globals.css).
 * Links work without scripts. What doesn't is remembered and carried out by the page once it's ready:
 * a demo card in window.__kdTap, and the login form being sent in window.__kdSubmit.
 */
export const TAP_SCRIPT = `(function(){
var d=document;
d.addEventListener("touchstart",function(){},{passive:true});
d.addEventListener("click",function(e){
if(e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
var a=e.target.closest&&e.target.closest("[data-tap]");
if(!a||a.type==="submit")return;
a.setAttribute("data-busy","");
if(a.tagName==="BUTTON")window.__kdTap=a.getAttribute("data-tap");
},true);
d.addEventListener("submit",function(e){
var f=e.target;
if(!f.hasAttribute("data-wait")||f.hasAttribute("data-ready"))return;
e.preventDefault();window.__kdSubmit=true;
var b=f.querySelector("[type=submit]");if(b)b.setAttribute("data-busy","");
},true);
window.addEventListener("pageshow",function(e){
if(e.persisted)d.querySelectorAll("[data-busy]").forEach(function(x){x.removeAttribute("data-busy")});
});
})()`;

declare global {
    interface Window {
        __kdTap?: string | null;
        __kdSubmit?: boolean;
    }
}
