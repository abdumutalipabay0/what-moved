// The same page in the engine of Safari (WKWebView), without a window that anybody sees. Mac only, needs nothing but Xcode's command line tools.
//   node test/webkit.mjs            runs this for the example, a recording in H.264 and the state without AV1
//   swift test/webkit.swift ADDRESS "JavaScript that says true when ready" "JavaScript whose value is printed" [picture.png] [width] [dark]
import WebKit; import AppKit
let a = CommandLine.arguments, W = a.count > 5 ? Double(a[5])! : 1280, app = NSApplication.shared; app.setActivationPolicy(.prohibited)
final class Seer: NSObject, WKNavigationDelegate, WKUIDelegate {
  let web: WKWebView, win: NSWindow; let begun = Date()
  override init() {
    let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent()          // nothing is kept
    web = WKWebView(frame: NSRect(x: 0, y: 0, width: W, height: 1700), configuration: c); win = NSWindow(contentRect: NSRect(x: -9000, y: -9000, width: W, height: 1700), styleMask: [.borderless], backing: .buffered, defer: false); super.init()
    win.contentView = web; if a.count > 6 { win.appearance = NSAppearance(named: .darkAqua) }; win.orderBack(nil); web.navigationDelegate = self; web.uiDelegate = self; web.load(URLRequest(url: URL(string: a[1])!)); DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.ask() }
  }
  func webView(_ w: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) { decisionHandler(.deny) }
  func ask() { web.evaluateJavaScript("Boolean(\(a[2]))") { v, _ in
    if v as? Bool == true { self.web.callAsyncJavaScript("return JSON.stringify(await (\(a[3])))", arguments: [:], in: nil, in: .page) { r in
      if case .success(let s) = r { print(s as? String ?? "nothing") } else { print("ERROR \(r)") }
      guard a.count > 4, a[4] != "-" else { exit(0) }
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { self.web.takeSnapshot(with: nil) { i, _ in if let t = i?.tiffRepresentation, let b = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]) { try! b.write(to: URL(fileURLWithPath: a[4])) }; exit(0) } } } }
    else if Date().timeIntervalSince(self.begun) > 150 { print("ERROR waited too long"); exit(1) } else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { self.ask() } } } }
}
let s = Seer(); app.run()
