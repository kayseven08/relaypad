# Relaypad

Use up to four phones as controllers on one Mac. Each player scans their own QR code, and the Mac forwards inputs to DSU clients or to a game with keyboard bindings. The phone connects directly to the manager over the local network. Install the manager application from releases and follow the instructions below.

## Start on a Mac

**Desktop build** — Open the Relaypad DMG in Finder, drag Relaypad into Applications, eject the disk image and launch Relaypad from Applications. Quit any running copy before replacing it. The local Apple Silicon build includes Node, the manager window, web assets and a compiled keyboard helper. It targets macOS 14 or newer. Leave the window open during play. Closing it stops the bridge. The generated files live in `dist/` and are excluded from version control.

**From source** — Install Node.js 22.15 or later, then run the following commands in the project directory.

```sh
npm ci
npm start
```

Open [the local manager](http://127.0.0.1:8080) on the Mac using that exact address. Press Control-C to stop it. Run one copy at a time. The app and the source server use the same ports.

## Pair and play

1. Put the Mac and phones on the same trusted Wi-Fi. If macOS prompts for local network access, allow it for the app running Relaypad.
2. Select **Player 1** and scan its code with the phone’s camera. For a test on the Mac, click **Open controller here**.
3. Check that the phone shows **P1** and that pressing A lights up the manager preview.
4. Choose a game input method below. Repeat with a different tab for each additional player. A green dot marks a connected slot.
5. Tap **Exit** to disconnect. **Disconnect P1 & renew link** revokes that player’s old code. The other players keep playing. Restarting the manager invalidates every link.

### Choose the game input

| Game support | Manager setting | Game configuration |
| --- | --- | --- |
| DSU or Cemuhook | Mac output **Off** | Add `127.0.0.1` UDP `26760`. Map players 1–4 to slots 0–3. |
| Hollow Knight with default keyboard bindings | **Hollow Knight keys** | Focus the game. Use Player 1. |
| Other keyboard games | **Generic keys** | Map the game to the Player 1 bindings below. |
| Shared-keyboard local multiplayer | **Multiplayer keys** | Assign the four sets of bindings below in the game. |

DSU stays active with every setting. The client count measures recent UDP subscriptions. Some emulators only use DSU motion. Relaypad does not register a system-wide Xbox controller.

**Keyboard access** — Enable a keyboard preset and follow the macOS prompt. In System Settings → Privacy & Security, look for Accessibility or Device Control and Data Access. Allow the app named by macOS. If missing, use the add button to select Relaypad or the terminal app running the source server. Click **Retry output**. The source version requires Swift Command Line Tools for keys. The packaged app includes the compiled helper.

Only grant this permission on a trusted setup. Keyboard events go to whichever app is in front. Switch Mac output off before switching away from the game.

| Preset | Movement | A | B | X | Y |
| --- | --- | --- | --- | --- | --- |
| Hollow Knight | Arrows | Z jump | A focus | X attack | D dream nail |
| Generic | Arrows | Space | Z | X | Y |
| Multiplayer P1 | Arrows | Z | X | C | V |
| Multiplayer P2 | W A S D | F | G | H | R |
| Multiplayer P3 | I J K L | U | O | P | Semicolon |
| Multiplayer P4 | 8 4 5 6 on the number row | 1 | 2 | 3 | 7 |

Movement uses the D-pad or left stick. The multiplayer movement columns list up, left, down and right. Multiplayer keys map movement and four face buttons. In Hollow Knight, R1 dashes and Start sends Escape. In Generic, L1/R1 send Q/E, L2/R2 send A/D, L3/R3 send V/C and Select/Start send Tab/Return.

## Haptics and holds

Tap **Haptics** to cycle Light, Firm and Off on browsers with the Vibration API. A button press or a new D-pad direction produces a short pulse. Holding a button keeps its input active without buzzing repeatedly. Edit mode stays silent. Feedback preferences are stored locally per browser origin.

On touch devices exposing Safari’s switch control, Relaypad attempts a single system tick with On and Off settings. Browser and device settings can suppress it. **Visual only** means the browser exposes neither method. This is local input feedback. The game does not send rumble through these presets.

Keep a finger on a face or shoulder button to hold it while another finger moves a stick or presses another button. Sliding outside a face button keeps it held until the last finger lifts. D-pad sliding intentionally changes direction. Interrupted touches, lost capture, page blur and disconnections release controls.

## Customize your phone

Tap **Layout**. Drag controls, use the slider to resize, or select a control by name to hide or restore it. **Reset** previews the defaults. **Save** stores and activates the profile. **Cancel** drops unsaved changes. Save before rotating or changing profiles.

Each orientation has three layouts in local browser storage. They are shared across player slots at the same manager address. To move a layout to another phone or manager, choose **Export layout** from the layout menu. Open the destination in the same orientation, select a profile, choose **Import layout**, review it and tap **Save**. The JSON contains geometry and visibility only.

Slide a finger between adjacent arrows for diagonal movement. The touchpad accepts two fingers. Click sends a touchpad press. Tap **Expand** to toggle fullscreen where supported. The controller requests a screen wake lock during play when the browser permits it. Backgrounding the page disconnects the phone and returning attempts to reconnect.

## One scanner bookmark for multiple Macs

The manager shows a local scanner URL ending in `/scan/`. Bookmark it if that Mac is normally running. The .local name uses Bonjour. The Mac’s LAN IPv4 address also works. For a permanent address that works independently of any one Mac, build the static scanner.

```sh
npm run build:scanner
```

Serve the **contents** of [dist/scan](dist/scan/) at one HTTPS origin or subdirectory. On macOS the build also creates `dist/Relaypad-scanner.zip`. Open the URL on the phone and use **Add to Home Screen** or the browser’s install command. The scanner can cache its public files for offline use. It does not cache manager status, credentials or controller traffic.

Tap **Scan manager QR** and confirm the Mac’s address. The phone navigates to the selected manager’s controller, which may open in the browser outside the installed scanner. The Mac must be running and reachable. The scanner accepts private or shared IPv4 manager addresses. If live scanning is unavailable, choose a QR photo, paste the pairing link or scan with the system camera.

### Keep the controls on the same domain

The static build includes the playable controller. Use a dedicated HTTPS site you control. The page receives the pairing secret and controller input, so avoid third-party scripts. No public relay is required.

1. Host the contents of `dist/scan/` on your site and bookmark it. The same bookmark works with multiple Macs.
2. For a fixed start page with the ordinary HTTP desktop app, leave **Stay on this site for HTTPS managers** off. After scanning, the phone opens the local Mac’s controller address.
3. To keep the controller itself on your domain and share layouts across Macs, run each source manager with trusted TLS and set the exact HTTPS origin of your static page. Omit any path and trailing slash. Substitute your domain, IP and certificate files.

```sh
CONTROLLER_ORIGIN=https://pad.example.com LAN_IP=192.168.1.42 \
  CERT=/path/cert.pem KEY=/path/key.pem npm start
```

4. Open the manager over HTTPS on the Mac, enable **Stay on this site for HTTPS managers** on your phone, scan and confirm. Allow local network access if the browser requests it. The controller opens a secure WebSocket directly to the Mac. The pairing link is transferred once through session storage and cleared on opening the controls. Reloading requires a rescan.

The host must serve JavaScript modules and the manifest with appropriate MIME types. If your host uses a Content Security Policy, allow the manager’s WSS endpoint in connect-src. A browser can still restrict connections to local addresses. For connection issues, uncheck the option and use the direct link. HTTP managers always use direct links.

## Network and motion

The default HTTP connection is unencrypted. Anyone who obtains a pairing link can claim its free slot. Keep codes private and avoid public Wi-Fi and port forwarding. The web server listens on TCP 8080 on all IPv4 interfaces. Management is restricted to loopback. DSU uses UDP 26760 on loopback only.

The desktop app uses HTTP. For HTTPS, motion sensors or a manual interface override, use the source server. Set `LAN_IP` to the Mac’s Wi-Fi address and optionally set `PORT` to change the web port.

```sh
LAN_IP=192.168.1.42 PORT=8080 CERT=/path/cert.pem KEY=/path/key.pem npm start
```

Both devices must trust the certificate. Include the LAN IP and 127.0.0.1 as IP subject alternative names and the .local hostname if used. Keep the private key on the Mac. Open https://127.0.0.1:8080 and rescan. Tap **Motion** on the phone and grant permission. Verify axis directions in the emulator. HTTPS on a separately hosted scanner does not provide HTTPS to the controller.

## Build the Mac app

Use macOS with Xcode Command Line Tools, project dependencies from `npm ci`, and a standalone Node runtime for the build machine’s architecture. The build checks dynamic libraries and rejects a Node executable linked against Homebrew libraries. Use the standalone macOS Node tarball with its adjacent LICENSE when packaging.

```sh
# With a standalone Node already on PATH
npm run build:mac

# With a separate standalone runtime, build the scanner and Mac app together
NODE_BINARY=/path/to/node-darwin-arm64/bin/node npm run build
```

For a local rebuild using a previously verified Relaypad bundle on this Mac, run the following command from the project directory. The builder stages the runtime before replacing the output.

```sh
NODE_BINARY="$PWD/dist/Relaypad.app/Contents/MacOS/node" npm run build
```

Both `npm run build` and `npm run build:mac` produce `dist/Relaypad.app`, an architecture-specific ZIP and a compressed disk image such as `dist/Relaypad-arm64.dmg`. Run `npm run build:dmg` to repackage an existing app without compiling it. The packager verifies the app signature and the image checksum before replacing the previous DMG. It checks the plist and ad hoc signature, loads packaged dependencies and runs a keyboard dry run. The app targets macOS 14. Only the Apple Silicon build has been checked here.

**Distribution** — The local build is ad hoc signed for personal use. It has no Developer ID signature or notarization. Before distributing, include the correct Node license using `NODE_LICENSE` if it is missing beside the runtime, review dependency notices, and sign and notarize the app for distribution.

## Troubleshooting and tests

- **Phone cannot connect** — Check the address under the QR. Restart after changing Wi-Fi. If a VPN or virtual interface was selected, set `LAN_IP` from source. Check guest-network isolation and the Mac firewall.
- **Player busy** — Use a different tab, exit the previous controller or renew that slot.
- **Manager sees input but the game does not** — Check the game’s input method, game focus, bindings and keyboard permission. A zero DSU count is expected for keyboard games.
- **Address in use** — Quit the other manager or DSU server first. Changing the web port alone does not change the DSU port.

Run `npm test` for simulated pairing, DSU, input, layout and keyboard tests. With the default HTTP manager running and P1 free, run `node smoke.js` from a second terminal to check a real WebSocket-to-UDP round trip.

The browser sends 56-byte input frames every 16 ms and on button changes. The Mac generates 100-byte [Cemuhook](https://v1993.github.io/cemuhook-protocol/) reports at a target of 125 Hz. Stale phone input expires after 750 ms. DSU subscriptions expire independently after five seconds.
