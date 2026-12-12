/**
 * /core/languages/HtmlDocumentDetector.ts — Smart HTML Document vs Pure JS Detector & Iframe Bridge
 * - Detects full HTML5 games (`<!DOCTYPE`, `<html`, `<canvas`, `<style>`) so they run inside
 *   a full-viewport sandboxed `<iframe srcdoc="...">` instead of failing in JS eval.
 * - Injects a single-line zero-newline-offset telemetry & error-forwarding bridge.
 */

export function isHtmlDocument(code: string): boolean {
  const sample = code.trimStart().toLowerCase();
  if (!sample) return false;
  return (
    sample.startsWith('<!doctype') ||
    sample.includes('<html') ||
    sample.includes('<canvas') ||
    sample.includes('<style')
  );
}

/**
 * Single-line minified bridge injected without adding extra newlines so user error line numbers stay accurate.
 */
const SINGLE_LINE_BRIDGE = `<style>html,body,canvas{touch-action:none!important;overscroll-behavior:none!important;}</style><script>(function(){var p=function(t,d){try{window.parent.postMessage({__xoIframeBridge:true,type:t,payload:d},'*');}catch(e){}};window.addEventListener('error',function(ev){p('error',{message:ev.message||'Runtime error',line:ev.lineno||undefined,column:ev.colno||undefined});});window.addEventListener('unhandledrejection',function(ev){var r=ev.reason;p('error',{message:(r&&r.message)?r.message:String(r||'Unhandled promise rejection')});});var oe=console.error,ow=console.warn,ol=console.log;console.error=function(){p('log',{level:'error',message:Array.prototype.slice.call(arguments).map(String).join(' ')});oe.apply(console,arguments);};console.warn=function(){p('log',{level:'warn',message:Array.prototype.slice.call(arguments).map(String).join(' ')});ow.apply(console,arguments);};console.log=function(){p('log',{level:'info',message:Array.prototype.slice.call(arguments).map(String).join(' ')});ol.apply(console,arguments);};var fc=0,lt=performance.now(),lastF=lt;function tick(n){fc++;var dt=n-lastF;lastF=n;if(n-lt>=500){p('telemetry',{fps:Math.round((fc*1000)/(n-lt)),frameTimeMs:Number(dt.toFixed(1))});fc=0;lt=n;}requestAnimationFrame(tick);}requestAnimationFrame(tick);})();</script>`;

export function buildSandboxedHtmlSrcDoc(rawCode: string): string {
  const hasHtml = /<html/i.test(rawCode);
  const hasHead = /<head[^>]*>/i.test(rawCode);

  if (hasHead) {
    return rawCode.replace(/<head[^>]*>/i, (m) => `${m}${SINGLE_LINE_BRIDGE}`);
  }
  if (hasHtml) {
    return rawCode.replace(/<html[^>]*>/i, (m) => `${m}<head>${SINGLE_LINE_BRIDGE}</head>`);
  }
  return `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">${SINGLE_LINE_BRIDGE}</head><body style="margin:0;background:#000;overflow:hidden">${rawCode}</body></html>`;
}
