const EMBEDDED_WEBVIEW_RE = /FBAN|FBAV|Instagram|Messenger|Line\/|MicroMessenger/i;

export function isEmbeddedWebView(userAgent: string): boolean {
  return EMBEDDED_WEBVIEW_RE.test(userAgent);
}
