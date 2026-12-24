# Relaypad Beta Preview — Offline play and phone feedback

You can now take Relaypad on a trip without setting up a hosted website. Connect your Mac and up to four phones to a private Wi-Fi network, open Relaypad, and scan a different player code on each phone. The router can stay disconnected from the internet.

## Changes since Beta

- **Offline mode is the desktop default.** Relaypad serves the controller and QR scanner from the Mac. Automatic network selection skips common VPN adapters. You can also select an interface manually or rescan after changing Wi-Fi.
- **Connection diagnostics** show each player’s round-trip time and how recently the Mac received an input frame. The manager displays both a Bonjour bookmark and a numeric address.
- **Button holds** stay active while you move another finger or slide off a face button. Two fingers holding the same button must both lift before it releases. Interrupted touches release their inputs.
- **Haptics** give a short pulse on button presses and D-pad direction changes. Choose Light, Firm or Off on supported browsers. Safari switch feedback is experimental. Held buttons don’t buzz repeatedly.
- **One controller website** can serve multiple Macs. The static web build includes a playable controller and an offline cache for public files. With a trusted HTTPS manager and an allowed website origin, layouts can stay on the same domain across Macs.
- **Mac builds now include a DMG.** Open the image and drag Relaypad into Applications. The build checks the app signature and disk image checksum.

## Upgrading

Quit the previous manager before replacing the app. Start the new version and rescan each player’s QR code. Changing the active network address or switching modes also disconnects players and renews all four links.

If you use a hosted controller, redeploy the scanner ZIP. For same-domain play, use Standard mode with a trusted HTTPS manager and configure `CONTROLLER_ORIGIN`. To keep an existing layout when changing website addresses, export it first and import it in the same orientation.

## Downloads

| File | Use |
| --- | --- |
| `Relaypad-arm64.dmg` | Install on an Apple Silicon Mac running macOS 14 or newer |
| `Relaypad-arm64.zip` | Extract the same Mac app from a ZIP |
| `Relaypad-scanner.zip` | Optional static website for Cloudflare Pages or another HTTPS host |

## Known limitations

- The Mac preview is ad hoc signed and has no Apple notarization. macOS may block it.
- Phones and the Mac must be able to reach one another. Relaypad does not create a hotspot. Guest Wi-Fi may isolate devices.
- Games need DSU support or keyboard bindings. System-wide virtual gamepad output and game-driven rumble remain unavailable.
- Motion requires trusted HTTPS. Haptic support varies by device and browser.
