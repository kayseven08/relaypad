import Foundation
import Security

let query: [String:Any] = [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrService as String: "local.relaypad.manager.worker",
    kSecAttrAccount as String: "Cloudflare Worker"
]
var status: OSStatus
switch CommandLine.arguments.last {
case "save":
    let value = FileHandle.standardInput.readDataToEndOfFile()
    guard !value.isEmpty, value.count < 1024 else { exit(64) }
    let change = [kSecValueData as String: value]
    status = SecItemUpdate(query as CFDictionary, change as CFDictionary)
    if status == errSecItemNotFound {
        status = SecItemAdd(query.merging(change) { _,v in v } as CFDictionary, nil)
    }
case "read":
    var request = query
    request[kSecReturnData as String] = true
    var item: CFTypeRef?
    status = SecItemCopyMatching(request as CFDictionary, &item)
    if status == errSecSuccess, let value = item as? Data {
        FileHandle.standardOutput.write(value)
    }
case "forget":
    status = SecItemDelete(query as CFDictionary)
default: exit(64)
}
if status == errSecItemNotFound { exit(2) }
exit(status == errSecSuccess ? 0 : 1)
