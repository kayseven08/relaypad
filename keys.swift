import AppKit
import ApplicationServices

let testing = CommandLine.arguments.contains("--dry-run")
func requestKeyboardAccess() -> Bool {
    let key = kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String
    return AXIsProcessTrustedWithOptions([key: true] as CFDictionary)
}
guard testing || requestKeyboardAccess() else {
    fputs("Keyboard mode requires macOS Accessibility access for the launching app.\n", stderr)
    exit(77)
}
var held = Set<CGKeyCode>()
var recipient: pid_t?
var lastCheck: TimeInterval = 0
let traceFocus = testing && CommandLine.arguments.contains("--trace-focus")
var simulatedFocus: pid_t?

func focusedRyujinx() -> pid_t? {
    if testing { return simulatedFocus }
    guard let app = NSWorkspace.shared.frontmostApplication else { return nil }
    let names = [app.localizedName, app.executableURL?.lastPathComponent, app.bundleURL?.deletingPathExtension().lastPathComponent]
    guard names.contains(where: { $0?.lowercased().hasPrefix("ryujinx") == true }) else { return nil }
    return app.processIdentifier
}

func deliver(_ key: CGKeyCode, down: Bool, to pid: pid_t?) {
    if testing {
        print(pid ?? -1, key, down ? "down" : "up")
        return
    }
    guard let event = CGEvent(keyboardEventSource: nil, virtualKey: key, keyDown: down) else { return }
    if ryujinx {
        // Never send the extended Ryujinx key set through macOS's global HID tap.
        guard let pid else { return }
        event.flags = []
        event.postToPid(pid)
    } else {
        event.post(tap: .cghidEventTap)
    }
}

func update(_ next: Set<CGKeyCode>) {
    if ryujinx {
        if next.isEmpty && held.isEmpty { return }
        let now = ProcessInfo.processInfo.systemUptime
        if !testing && next == held && now - lastCheck < 0.05 { return }
        lastCheck = now
        let target = focusedRyujinx()
        if target != recipient {
            for key in held { deliver(key, down: false, to: recipient) }
            held.removeAll()
            recipient = target
        }
        guard recipient != nil else { return }
    }
    for key in held.subtracting(next) { deliver(key, down: false, to: recipient) }
    for key in next.subtracting(held) { deliver(key, down: true, to: recipient) }
    held = next
}
// DSU bits in descending order, then the left stick.
let solo: [CGKeyCode]
switch CommandLine.arguments.last {
case "hollow": solo = [123,125,124,126,53,36,48,4,7,6,0,2,8,48,14,31]
case "wasd": solo = [0,1,2,13,36,8,9,48,15,49,14,3,12,17,38,40]
case "arcade": solo = [123,125,124,126,36,8,9,48,0,6,7,1,2,35,3,4]
case "slides": solo = [123,125,124,126,36,115,119,53,11,49,51,13,121,116,124,123]
default: solo = [123,125,124,126,36,8,9,48,7,49,6,16,14,12,2,0]
}
// Left, down, right, up, X, A, B, Y. No shared keys between players.
let shared: [[CGKeyCode]] = [
    [123,125,124,126,8,6,7,9],
    [0,1,2,13,4,3,5,15],
    [38,40,37,34,35,32,31,41],
    [21,23,22,28,20,18,19,26]
]
let multi = CommandLine.arguments.last == "multi"
let four = CommandLine.arguments.last == "ryujinx4"
let ryujinx = four || CommandLine.arguments.last == "ryujinx"
let rows = CommandLine.arguments.dropLast().suffix(four ? 4 : 5).map { row in
    row.split(separator: ",").compactMap { CGKeyCode($0) }
}
if ryujinx && rows.map({ $0.count }) != (four ? [24,24,24,24] : [20,20,20,20,16]) { exit(64) }
if !testing { FileHandle.standardOutput.write(Data("ready\n".utf8)) }
// Start, X A B Y, L R ZL ZR, Select, L3 R3
let ryujinxBits = [4,8,9,10,11,13,12,15,14,7,6,5]
var players = Array(repeating: Set<CGKeyCode>(), count: ryujinx ? rows.count : shared.count)
signal(SIGINT, SIG_IGN)
signal(SIGTERM, SIG_IGN)
while let line = readLine() {
    if traceFocus && line.hasPrefix("focus ") {
        simulatedFocus = pid_t(line.dropFirst(6))
        continue
    }
    let data = line.split(separator: " ").compactMap { Int($0) }
    guard data.count == (ryujinx ? 7 : 5), players.indices.contains(data[4]) else { continue }
    let slot = data[4]
    let keys = ryujinx ? rows[slot] : (multi ? shared[slot] : solo)
    var next = Set<CGKeyCode>()
    for i in 0..<(ryujinx ? 16 : keys.count) {
        let bit = ryujinx && i >= 4 ? ryujinxBits[i-4] : (multi && i >= 4 ? i + 4 : i)
        if data[bit/8] & (128 >> (bit%8)) != 0 { next.insert(keys[four && i < 4 ? 20+i : i]) }
    }
    if data[2] < 80 { next.insert(keys[0]) }
    if data[2] > 176 { next.insert(keys[2]) }
    if data[3] < 80 { next.insert(keys[1]) }
    if data[3] > 176 { next.insert(keys[3]) }
    if ryujinx && keys.count >= 20 {
        if data[5] < 80 { next.insert(keys[16]) }
        if data[5] > 176 { next.insert(keys[18]) }
        if data[6] < 80 { next.insert(keys[17]) }
        if data[6] > 176 { next.insert(keys[19]) }
    }
    players[slot] = next
    let combined = players.reduce(Set<CGKeyCode>()) { $0.union($1) }
    if testing && !traceFocus { print(combined.sorted()) } else { update(combined) }
}
update([])
