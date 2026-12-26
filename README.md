# Relaypad

Turn up to five phones into controllers for one Mac. Each player scans a QR code and plays in a browser. Relaypad sends input to games through **DSU (Cemuhook)** or **macOS keyboard bindings**. It does not register a system-wide Xbox controller.

[Downloads](https://github.com/kayseven08/relaypad/releases) · [Release notes](RELEASE_NOTES.md) · [Offline play](#offline-play-and-travel) · [Cloudflare Pages](#deploy-to-cloudflare-pages) · [Build from source](#run-from-source)

## Start playing

You need an Apple Silicon Mac running macOS 14 or later, a phone with a modern browser and a trusted local network. Direct pairing works without internet access. Leave the Mac manager open while you play.

1. **Install Relaypad.** Quit any previous copy. Open `Relaypad-arm64.dmg`, drag Relaypad into Applications, eject the image and launch the app. The packaged app includes Node.js and the keyboard helper. The current local build is ad hoc signed and macOS may block it.
2. **Join the same Wi-Fi.** Allow local network access on the Mac if prompted. The desktop app starts in Offline mode.
3. **Pair a phone.** Select **Player 1** and scan the QR code with the phone’s camera. Check that the phone shows **P1** and pressing **A** lights up the manager preview. To test without a phone, select **Open controller here**.
4. **Configure the game** using the table below. For multiplayer, select a different player tab for each phone. A green dot marks a connected player.

Tap **Exit** on the phone to free its slot. Choose **Disconnect P1 & renew link** on the Mac to revoke just that player’s link. Restarting the manager renews all five links.

## Choose the game input

| Game support | Manager setting | Game configuration |
| --- | --- | --- |
| DSU or Cemuhook | Mac output **Off** | Add `127.0.0.1` UDP `26760`. Map players 1–4 to slots 0–3. P5 uses UDP 26761, slot 0. |
| Ryujinx local multiplayer | **Ryujinx keys (5P)** | Install the bindings below for four or five players. |
| Hollow Knight with default keyboard bindings | **Hollow Knight keys** | Focus the game. Use Player 1. |
| Other keyboard games | **Generic keys** | Map the game to the Player 1 bindings below. |
| Shared-keyboard local multiplayer | **Multiplayer keys** | Assign the four sets of bindings below in the game. |

DSU stays active with every setting. The client count measures recent UDP subscriptions. Some emulators only use DSU motion. Relaypad does not register a system-wide Xbox controller.

**Keyboard access** — Enable a keyboard preset and follow the macOS prompt. In System Settings → Privacy & Security, look for Accessibility or Device Control and Data Access. Allow the app named by macOS. If missing, use the add button to select Relaypad or the terminal app running the source server. Click **Retry output**. The source version requires Swift Command Line Tools for keys. The packaged app includes the compiled helper.

Only grant this permission on a trusted setup. Keyboard events go to whichever app is in front. Switch Mac output off before switching away from the game.

### Ryujinx local multiplayer on macOS

1. Quit Ryujinx. From the source directory run `node ryujinx.js 5` or `node ryujinx.js 4`. The script backs up `~/Library/Application Support/Ryujinx/Config.json` alongside the original, replaces the selected players’ bindings and removes Handheld input. For a custom config, append its path as a quoted argument. To undo, quit Ryujinx and copy the printed backup over Config.json.
2. Pair each phone with its own player tab. Choose **Ryujinx keys (5P)** and allow keyboard access. In Ryujinx, check that each player has Keyboard and Pro Controller selected. Keep the game focused.
3. In Smash, press A on each phone to join. D-pad or left stick produces digital movement. A/B/X/Y send the corresponding Switch buttons, L1 sends L (grab), R1 sends ZR (shield), and Start sends +. Right stick, analog tilt, and other buttons are unbound. The preset assumes a US keyboard layout.

Ryujinx uses [Cemuhook for motion](https://docs.ryujinx.app/guides/setup-guide/). Zero DSU clients is normal with this keyboard preset. Check per-game input overrides if the global bindings do not appear.


| Preset | Movement | A | B | X | Y |
| --- | --- | --- | --- | --- | --- |
| Hollow Knight | Arrows | Z jump | A focus | X attack | D dream nail |
| Generic | Arrows | Space | Z | X | Y |
| Multiplayer P1 | Arrows | Z | X | C | V |
| Multiplayer P2 | W A S D | F | G | H | R |
| Multiplayer P3 | I J K L | U | O | P | Semicolon |
| Multiplayer P4 | 8 4 5 6 on the number row | 1 | 2 | 3 | 7 |

Movement uses the D-pad or left stick. The multiplayer movement columns list up, left, down and right. Multiplayer keys map movement and four face buttons. In Hollow Knight, R1 dashes and Start sends Escape. In Generic, L1/R1 send Q/E, L2/R2 send A/D, L3/R3 send V/C and Select/Start send Tab/Return.

## Offline play and travel

For direct pairing, the Mac serves the controller, QR decoder and scanner. You can leave the internet port of a travel router unplugged. Relaypad does not create a hotspot.

**Before you travel**, launch the game offline once, then test a phone with the router disconnected from the internet. If the phone warns that Wi-Fi has no internet, stay connected. A ship or hotel network may block connections between devices even if both devices have internet access.

Open **Network settings** in the manager to check the connection.

| Setting or indicator | What to look for |
| --- | --- |
| Automatic | Selects a local IPv4 address and skips common VPN adapters. |
| Network → Apply | Select the adapter with the Mac’s Wi-Fi address. If that address disappears, pairing pauses until it returns or you choose another one. |
| Rescan | Checks immediately. Relaypad also refreshes the list every three seconds. |
| Phone connection | Shows round-trip time and the age of the last input frame. Frames arrive even when nobody presses a button. |
| Scanner bookmark | Use the Mac’s `.local` address on networks that support Bonjour. If the name fails, try the numeric address shown beside it. |

**Changing the active network address or mode disconnects all players and renews their QR codes.** Network settings apply to the current session.

Offline mode accepts phones on the selected local subnet and disables connections from a separate hosted website. Standard mode allows routed clients and a configured HTTPS website. Both modes keep manager controls on the Mac. The desktop app uses unencrypted HTTP, so use a private network and keep pairing links private.

## Haptics and holds

Tap **Haptics** to cycle Light, Firm and Off on browsers with the Vibration API. A button press or a new D-pad direction produces a short pulse. Holding a button keeps its input active without buzzing repeatedly. Edit mode stays silent. Feedback preferences are stored locally per browser origin.

On touch devices exposing Safari’s switch control, Relaypad attempts a single system tick with On and Off settings. Browser and device settings can suppress it. **Visual only** means the browser exposes neither method. This is local input feedback. The game does not send rumble through these presets.

Keep a finger on a face or shoulder button to hold it while another finger moves a stick or presses another button. Sliding outside a face button keeps it held until the last finger lifts. D-pad sliding intentionally changes direction. Interrupted touches, lost capture, page blur and disconnections release controls.

## Customize your phone

Tap **Layout**. Drag controls, use the slider to resize, or select a control by name to hide or restore it. **Reset** previews the defaults. **Save** stores and activates the profile. **Cancel** drops unsaved changes. Save before rotating or changing profiles.

Each orientation has three layouts in local browser storage. They are shared across player slots at the same manager address. To move a layout to another phone or manager, choose **Export layout** from the layout menu. Open the destination in the same orientation, select a profile, choose **Import layout**, review it and tap **Save**. The JSON contains geometry and visibility only.

Slide a finger between adjacent arrows for diagonal movement. The touchpad accepts two fingers. Click sends a touchpad press. Tap **Expand** to toggle fullscreen where supported. The controller requests a screen wake lock during play when the browser permits it. Backgrounding the page disconnects the phone and returning attempts to reconnect.

## One scanner bookmark for multiple Macs

Hosting is optional. The manager shows a local scanner URL ending in `/scan/`. Bookmark it if that Mac is normally running. The .local name uses Bonjour. The Mac’s LAN IPv4 address also works. For a permanent address that works independently of any one Mac, use the release’s `Relaypad-scanner.zip` or build the static scanner from source after running `npm ci`.

```sh
npm run build:scanner
```

Serve the **contents** of `dist/scan/` at one HTTPS origin or subdirectory. On macOS the build also creates `dist/Relaypad-scanner.zip`. Open the URL on the phone and use **Add to Home Screen** or the browser’s install command. The scanner can cache its public files for offline use. It does not cache manager status, credentials or controller traffic.

Tap **Scan manager QR** and confirm the Mac’s address. The phone navigates to the selected manager’s controller, which may open in the browser outside the installed scanner. The Mac must be running and reachable. The scanner accepts private, link-local and shared IPv4 manager addresses. If live scanning is unavailable, choose a QR photo, paste the pairing link or scan with the system camera.

### Deploy to Cloudflare Pages

**Manual upload** is quickest. Build the scanner, then open [Cloudflare’s dashboard](https://dash.cloudflare.com/). Under Workers & Pages, create an application, choose Pages and use the drag-and-drop option. Upload `dist/Relaypad-scanner.zip` or the `dist/scan` folder, name the project and deploy. Open the assigned `https://YOUR-PROJECT.pages.dev` address on your phone. The ZIP has index.html at its root. Keep the Mac server, certificates and desktop app private. See [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/).

**Automatic deployment** requires a Git-integrated Pages project from the start. Connect the updated GitHub or GitLab repository. Use the project root, no framework preset, build command `npm run build:scanner`, output directory `dist/scan` and environment variable `NODE_VERSION=24`. Leave dependency installation enabled. The full Mac build requires macOS and is unnecessary on Pages. A Direct Upload project cannot be converted to Git integration. See [Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/).

**Custom domain** is optional. In your Pages project choose Custom domains → Set up a custom domain. Add a subdomain such as `pad.example.com` and follow Cloudflare’s DNS prompts. For external DNS, associate the domain in Pages first, then add the requested CNAME pointing to the project’s pages.dev hostname. See [Custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/).

Before travel, open the site in the browser or installed web app you will use. Wait for “Scanner saved for offline use” and test reopening it with internet disconnected. Browser storage can be cleared or evicted. The Mac’s player QR always provides a separate direct path.

### Keep the controls on the same domain

The static build includes the playable controller. Use a dedicated HTTPS site you control. The page receives the pairing secret and controller input, so avoid third-party scripts. No public relay is required.

1. Host the contents of `dist/scan/` on your site and bookmark it. The same bookmark works with multiple Macs.
2. For a fixed start page with the ordinary HTTP desktop app, leave **Stay on this site for HTTPS managers** off. After scanning, the phone opens the local Mac’s controller address.
3. To keep the controller itself on your domain and share layouts across Macs, use Standard mode and run each source manager with trusted TLS and set the exact HTTPS origin of your static page. Omit any path and trailing slash. Substitute your domain, IP and certificate files.

```sh
CONTROLLER_ORIGIN=https://pad.example.com LAN_IP=192.168.1.42 \
  CERT=/path/cert.pem KEY=/path/key.pem npm start
```

4. Open the manager over HTTPS on the Mac, enable **Stay on this site for HTTPS managers** on your phone, scan and confirm. Allow local network access if the browser requests it. The controller opens a secure WebSocket directly to the Mac. The pairing link is transferred once through session storage and cleared on opening the controls. Reloading requires a rescan.

The host must serve JavaScript modules and the manifest with appropriate MIME types. If your host uses a Content Security Policy, allow the manager’s WSS endpoint in connect-src. A browser can still restrict connections to local addresses. For connection issues, uncheck the option and use the direct link. HTTP managers always use direct links.

## Run from source

Install Node.js 22.15 or later. Keyboard output from source also requires Swift Command Line Tools. Run these commands from the repository root.

```sh
npm ci
npm start
```

Open [the manager on this Mac](http://127.0.0.1:8080). Use that exact loopback address for manager access. Stop the server with Control-C before opening the desktop app. Both use the same ports.

### HTTPS and motion

Anyone with a pairing link can claim its free slot. Avoid port forwarding. The web server listens on TCP 8080 on all IPv4 interfaces. Management is restricted to loopback. DSU uses UDP 26760 and 26761 on loopback only.

The desktop app uses HTTP. For HTTPS and motion sensors, use the source server. Set `LAN_IP` to the Mac’s Wi-Fi address and optionally set `PORT` to change the web port.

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

## Troubleshooting

- **Phone cannot connect** — Check the address under the QR. Choose the correct interface in Network settings, apply and scan the new QR. Check guest-network isolation and the Mac firewall.
- **Player busy** — Use a different tab, exit the previous controller or renew that slot.
- **Manager sees input but the game does not** — Check the game’s input method, game focus, bindings and keyboard permission. A zero DSU count is expected for keyboard games.
- **Address in use** — Quit the other manager or DSU server first. Changing the web port alone does not change the DSU port.

## Verification

Run `npm test` for simulated pairing, network selection, offline caching, DSU, input, layouts and keyboard output. With the default HTTP manager running and P1 free, run `node smoke.js` from a second terminal to check a real WebSocket-to-UDP round trip.

The browser sends 56-byte input frames every 16 ms and on button changes. The Mac generates 100-byte [Cemuhook](https://v1993.github.io/cemuhook-protocol/) reports at a target of 125 Hz. Stale phone input expires after 750 ms. DSU subscriptions expire independently after five seconds.
