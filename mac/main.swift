import AppKit
import WebKit

final class Manager: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    let server = Process()
    let input = Pipe()
    let output = Pipe()
    let errors = Pipe()
    let home = URL(string: "http://127.0.0.1:8080/")!
    var window: NSWindow!
    var browser: WKWebView!
    var quitting = false
    var started = false
    var statusItem: NSStatusItem!

    @objc func showManager() {
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func stopOutput() {
        browser.evaluateJavaScript("document.querySelector('#mode').value='off';document.querySelector('#mode').dispatchEvent(new Event('change'))")
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let app = NSMenu()
        app.addItem(withTitle: "Quit Relaypad", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let item = NSMenuItem()
        menu.addItem(item)
        item.submenu = app
        let edit = NSMenu(title: "Edit")
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        let editItem = NSMenuItem()
        menu.addItem(editItem)
        editItem.submenu = edit
        NSApp.mainMenu = menu
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        statusItem.button?.image = NSImage(systemSymbolName: "gamecontroller", accessibilityDescription: "Relaypad")
        let quick = NSMenu()
        quick.addItem(withTitle: "Show Relaypad", action: #selector(showManager), keyEquivalent: "").target = self
        quick.addItem(withTitle: "Disable keyboard output", action: #selector(stopOutput), keyEquivalent: "").target = self
        quick.addItem(.separator())
        quick.addItem(withTitle: "Quit Relaypad", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        statusItem.menu = quick
        window = NSWindow(contentRect: NSMakeRect(0, 0, 1050, 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "Relaypad"
        window.minSize = NSSize(width: 640, height: 520)
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName("RelaypadManager")
        window.appearance = NSAppearance(named: .darkAqua)
        browser = WKWebView()
        browser.uiDelegate = self
        browser.navigationDelegate = self
        window.contentView = browser
        browser.loadHTMLString("<body style='background:#101015;color:#b5fa90;font:18px system-ui;padding:40px'>Starting Relaypad…</body>", baseURL:nil)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        let bin = Bundle.main.executableURL!.deletingLastPathComponent()
        server.executableURL = bin.appendingPathComponent("node")
        server.currentDirectoryURL = Bundle.main.resourceURL!.appendingPathComponent("bridge")
        server.arguments = ["server.js"]
        server.environment = ["PATH": "/usr/bin:/bin", "HOME": NSHomeDirectory(),
                              "RELAYPAD_DESKTOP": "1", "RELAYPAD_KEYS": bin.appendingPathComponent("relaypad-keys").path]
        server.standardInput = input
        server.standardOutput = output
        server.standardError = errors
        output.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if data.isEmpty { handle.readabilityHandler = nil; return }
            DispatchQueue.main.async {
                guard let self, !self.started, !self.quitting else { return }
                self.started = true
                self.browser.load(URLRequest(url: self.home))
            }
        }
        server.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async {
                guard let self, !self.quitting else { return }
                let data = self.errors.fileHandleForReading.readDataToEndOfFile()
                let detail = String(decoding:data, as:UTF8.self)
                self.fail(detail.contains("EADDRINUSE")
                    ? "Another program is using TCP 8080 or UDP 26760. Stop any running copy of Relaypad and open the app again."
                    : String(detail.prefix(900)))
            }
        }
        do { try server.run() }
        catch { fail(error.localizedDescription) }
    }

    func fail(_ text:String) {
        quitting = true
        let alert = NSAlert()
        alert.messageText = "Relaypad could not run the manager"
        alert.informativeText = text
        alert.runModal()
        NSApp.terminate(nil)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if url.absoluteString == "about:blank" { decisionHandler(.allow); return }
        guard url.scheme == home.scheme, url.host == home.host, url.port == home.port else {
            decisionHandler(.cancel); return
        }
        if action.targetFrame == nil {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
        } else { decisionHandler(.allow) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {
        let text = defaultText ?? ""
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(text, forType: .string)
        let alert = NSAlert()
        alert.messageText = "Pairing link copied"
        alert.runModal()
        completionHandler(text)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) {
        quitting = true
        input.fileHandleForWriting.closeFile()
        if server.isRunning { server.terminate() }
    }
}

let app = NSApplication.shared
let manager = Manager()
app.setActivationPolicy(.regular)
app.delegate = manager
app.run()
