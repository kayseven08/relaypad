# Relaypad

Turn up to five phones into controllers for one Mac. Each player scans a QR code and plays in a browser. Relaypad sends input to games through **DSU (Cemuhook)** or **macOS keyboard bindings**. It does not register a system-wide Xbox controller.

[Downloads](https://github.com/kayseven08/relaypad/releases) · [Release notes](RELEASE_NOTES.md) · [Internet play](#internet-play) · [Offline play](#offline-play-and-travel) · [Cloudflare Pages](#deploy-to-cloudflare-pages) · [Build from source](#run-from-source)

## Start playing

You need an Apple Silicon Mac running macOS 14 or later, a phone with a modern browser and either a trusted local network or an internet relay. Direct pairing works without internet access. Leave the Mac manager open while you play.

1. **Install Relaypad.** Quit any previous copy. Open `Relaypad-arm64.dmg`, drag Relaypad into Applications, eject the image and launch the app. The packaged app includes Node.js and the keyboard helper. The current local build is ad hoc signed and macOS may block it.
2. **Join the same Wi-Fi.** Allow local network access on the Mac if prompted. The desktop app starts in Offline mode.
3. **Pair a phone.** Select **Player 1** and scan the QR code with the phone’s camera. Check that the phone shows **P1** and pressing **A** lights up the manager preview. To test without a phone, select **Open controller here**.
4. **Configure the game** using the table below. For multiplayer, select a different player tab for each phone. A green dot marks a connected player.

Tap **Exit** on the phone to free its slot. Choose **Disconnect P1 & renew link** on the Mac to revoke just that player’s link. Restarting the manager renews all five links.

## Internet play

The phone and Mac can use different networks. The Mac runs the game and manages players. [Relaypad on Pages](https://relaypad-82n.pages.dev/) serves the phone controller. A separate Cloudflare Worker forwards WebSocket traffic between the phone and Mac. Both connections are outbound. Do not forward TCP 8080 or either DSU port. This carries controller input only. It does not stream game video or audio.

### Deploy once

Use the Cloudflare account that owns `relaypad-82n.pages.dev`. Keep the Worker name and Pages hostname in this build. The Worker uses a SQLite-backed Durable Object per internet invitation. Cloudflare [documents the separate Worker requirement](https://developers.cloudflare.com/pages/functions/bindings/) and [WebSocket usage charges and limits](https://developers.cloudflare.com/durable-objects/platform/pricing/).

1. Update the **existing** Pages project. For Direct Upload deploy the new `dist/Relaypad-scanner.zip` as a production deployment. For Git integration push the changes and use `npm run build:scanner` with output directory `dist/scan`. Check that the home page offers **Paste pairing link or internet invite**. If the old scanner is cached, reopen it after the service worker updates.
2. In the repository root, deploy the relay. Wrangler will ask you to sign in. Copy the HTTPS address printed by deploy, such as `https://relaypad-link.YOUR-SUBDOMAIN.workers.dev`.

```sh
npx wrangler@4 login
npx wrangler@4 deploy --config relay/wrangler.jsonc
```

3. Generate a private host key on the Mac and save it in a password manager. The first command below copies a random 64-character key to the clipboard. The second registers that same value as the Worker secret. Run them together without copying anything in between. Keep this key off Pages and out of Git. The Worker refuses new hosts until the secret is set.

```sh
openssl rand -hex 32 | tr -d '\n' | pbcopy
pbpaste | npx wrangler@4 secret put HOST_KEY --config relay/wrangler.jsonc
```

4. In the updated Mac app, open **Network settings**, uncheck **Offline mode** and choose **Apply**. Choose an unoccupied player tab and open **Play over the internet**. Enter the Worker URL and host key, then select **Create internet invite**. By default the credentials stay in the open manager. Optionally click **Save in Keychain** to store one Worker URL and host key in macOS Keychain.
5. Share only the resulting invite link or QR with the intended player. They can open it directly or paste it on Pages. Confirm the connection on the phone. Test with Wi-Fi off on the phone and verify that only the invited player lights up in the manager. Create separate invites for other slots.

### Saved Worker credentials

Click **Load saved** on the Mac to fill the URL. Leave the key blank. The Mac reads the saved key when creating an invite and checks that the URL exactly matches the saved Worker. Only the URL is returned to the page. Saving replaces the previous record. Approve macOS Keychain access only for your own Relaypad build. Rebuilding the ad hoc signed app may prompt again.

**Forget** removes the saved entry. Stop active invites separately. To rotate the key, update the Worker secret and save the new value on the Mac. Saving locally never changes the Cloudflare secret. Keep credentials out of Pages, Git and invite messages.

### Play with multiple people online

Use one Mac manager and one Worker for the whole game. Each phone needs a different player link. For example, pair your own phone locally to P1, then invite friends to P2 and P3. For five remote players, start at P1 and repeat through P5.

1. Set **Standard mode** once, before pairing anyone. The Worker URL and host key stay in the manager while you switch tabs.
2. On each free tab, open **Play over the internet**, create the invite and privately send the matching player link. Leave the earlier slots sharing. Never send the host key.
3. Look for **Invited** while someone is joining, **Online** for a connected internet player and **Local** for a direct connection. Check that a button press lights up only that player's preview. **Stop sharing** affects the selected player.
4. Choose **Ryujinx keys (4P)** or **Ryujinx keys (5P)** for up to five Ryujinx players, **Multiplayer keys** for up to four shared-keyboard players, or configure the DSU slots below. The game must support the number of players you want. Share the game screen and audio separately if friends are elsewhere.

### Session controls and privacy

The relay accepts controller frames and handles connection state. The Mac manager, settings, Ryujinx setup and DSU endpoints remain local. Traffic is encrypted to and from Cloudflare. The relay can see the input and invitation credential. Use a Worker you own. Anyone with the full invite can reconnect to its free slot until the invite expires after two hours or you revoke it. **Stop sharing** ends that slot’s internet access. Switching mode, changing network address or quitting the manager stops all sharing.

**Shared party link** lets trusted friends choose seats. Create individual invites first, open the shared link panel, select the invited slots and copy the party link. Send the same link to the group. Seats are claimed on connection. If a seat is busy, reopen the link and pick another. For a private seat, leave it unchecked and send its own invite separately. Revoke a seat with **Stop sharing**. Changing the checkboxes does not revoke an earlier link.

Deploy the updated Pages build for this feature. An existing working relay requires no Worker changes. The group link carries the selected invite credentials in its URL fragment. The picker makes no extra polling requests. Unchanged internet frames are suppressed between 200 ms heartbeats, with continuous analog updates limited to about 31 Hz and digital changes sent immediately. Usage still counts toward Cloudflare quotas. Close unused invites and monitor the dashboard. There is no screen or voice transport.

Ryujinx presets send keys directly to the focused Ryujinx process. Other keyboard presets send keystrokes to the foreground app. Only invite trusted players, keep the game focused and stop sharing before switching apps. Do not send your host key to other players. If it leaks, stop all sessions and replace the Worker secret using the commands above.

- **Host key rejected** — Check the secret on the same Worker and paste the matching key on the Mac.
- **Relay unavailable** — Verify the Worker URL, internet access and deployment. The Mac needs a live connection for the duration of play.
- **Invite unavailable** — Check the Pages production domain and scanner version. Make sure the player slot is free, then create a new invite if necessary.
- The separate **Stay on this site for HTTPS managers** option applies only to direct connections. Internet invites do not require a TLS certificate on the Mac.

## Choose the game input

| Game support | Manager setting | Game configuration |
| --- | --- | --- |
| DSU or Cemuhook | Mac output **Off** | Add `127.0.0.1` UDP `26760`. Map players 1–4 to slots 0–3. P5 uses UDP 26761, slot 0. |
| Ryujinx local multiplayer | **Ryujinx keys (4P)** or **(5P)** | Install the bindings below for four or five players. |
| Hollow Knight with default keyboard bindings | **Hollow Knight keys** | Focus the game. Use Player 1. |
| Other keyboard games | **Generic keys** | Map the game to the Player 1 bindings below. |
| Shared-keyboard local multiplayer | **Multiplayer keys** | Assign the four sets of bindings below in the game. |

DSU stays active with every setting. The client count measures recent UDP subscriptions. Some emulators only use DSU motion. Relaypad does not register a system-wide Xbox controller.

**Keyboard access** — Enable a keyboard preset and follow the macOS prompt. In System Settings → Privacy & Security, look for Accessibility or Device Control and Data Access. Allow the app named by macOS. If missing, use the add button to select Relaypad or the terminal app running the source server. Click **Retry output**. The source version requires Swift Command Line Tools for keys. The packaged app includes the compiled helper.

Only grant this permission on a trusted setup. Keyboard events go to whichever app is in front. Switch Mac output off before switching away from the game.

### Ryujinx local multiplayer on macOS

1. Quit Ryujinx. Choose **Ryujinx keys (4P)** in the Mac manager for up to four players. Choose **Ryujinx keys (5P)** when adding a fifth phone.
2. Expand **Ryujinx keyboard setup** and click **Check settings** to review conflicts. **Back up & install profiles** disables Ryujinx shortcuts that use controller keys, which can include pause, mute, VSync, screenshots and showing the UI. It removes Handheld input and any previous Relaypad P5 assignment when switching to 4P. Reinstall whenever you switch player counts. Click **Check settings** again to verify.
3. Open Ryujinx. Each player uses **Keyboard** and **Pro Controller** with a separate profile such as `Relaypad-4P-Player1`. If your version shows the default profile, load the matching named profile for each player and apply. Pair each phone to its own slot and focus the game.

**4P** has 24 independent inputs per player. Both sticks have four digital directions and a click each. The D-pad has four separate directions. A/B/X/Y map directly, L1/R1 send L/R, L2/R2 send ZL/ZR, Start sends + and Select sends −. For Smash, press A to join and use R2 for ZR.

**5P** shares D-pad and left-stick movement within each player. P1–P4 retain right-stick directions. P5 retains R3 but has no right-stick movement. All players keep separate keys.

These presets assume a US keyboard layout. Relaypad sends these bindings directly to Ryujinx to avoid global brightness and media shortcuts. Keep the Ryujinx game window focused. Switching away releases held keys. Renamed builds whose app and executable names do not start with Ryujinx may receive no keys. Existing 4P and 5P profiles still work without reinstallation. Home, touchpad, motion and analog tilt are outside these keyboard profiles.

Check movement and A individually to detect a duplicate mapping.

| Player | Movement | A | Start |
| --- | --- | --- | --- |
| P1 | Arrows | Z | Return |
| P2 | WASD | F | Space |
| P3 | IJKL | U | Minus |
| P4 | 8 4 5 6 (number row) | 1 | 0 |
| P5 | 8 4 5 6 (keypad) | Keypad 1 | Keypad Enter |

From source, run `node ryujinx.js 5` to install or `node ryujinx.js --check 5` to verify without writing. Substitute 4 for four players. A custom Config.json path can follow the count. The installer updates input_config, player_input_assignments and named JSON profiles in profiles/keyboard. It removes Handheld mappings, preserves unrelated players and settings and backs up the original configuration and previously changed profile files. To undo, quit Ryujinx and restore the printed backup over `~/Library/Application Support/Ryujinx/Config.json`. Named profiles can remain unused.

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

## Manager shortcuts and diagnostics

Under **Player settings**, rename or color each pairing tab. **Swap game outputs** routes two phones to each other’s game slots, including keyboard and DSU output. Look at **Game P** to see the current destination. Names and colors stay in local browser storage. Swaps last until restart. The manager shows received frames per second, smoothed variation in arrival spacing, and skipped DSU sequence numbers. Internet idle suppression deliberately lowers the reported frame rate.

Minimize the Mac app to keep playing. Its menu bar gamepad icon reopens the window, disables keyboard output or quits. Under **Ryujinx keyboard setup**, quit Ryujinx and choose **Restore inputs and shortcuts → Find backups**. Select a backup made before the change. Restore replaces input mappings, assignments and shortcuts while retaining other settings and saving another backup. Profile files remain on disk.

Additional single-player keyboard presets accept Game P1.

| Preset | Movement | A / B / X / Y | L1 / R1 |
| --- | --- | --- | --- |
| WASD action | WASD | Space / E / R / F | T / Q |
| Arcade keys | Arrows | Z / X / A / S | P / D |
| Presentation remote | Arrows | Space / Backspace / B / W | Page Up / Page Down |

## Connect the DSUController phone app

1. Join the Mac and phone to the same trusted Wi-Fi network. Allow local network access on both devices. Internet access is optional.
2. Open [DSUController](https://github.com/breeze2/dsu-controller-guides) on the phone and find the server IPv4 address and UDP port in its settings. Keep the controller open.
3. Pick a free player in the Mac manager and expand **Connect DSUController app**. Enter the phone IP and port. Use source slot 0 unless the app reports another slot. Click **Connect**.
4. Check for **Receiving** and press a button to verify the manager preview. Choose a keyboard preset for Ryujinx or use the usual localhost DSU outputs. Use **Disconnect** to free the player.

Each phone can use slot 0 on its own IP. Repeat for other players or mix with web controllers. A source belongs to one player at a time. The manager subscribes directly over UDP on the selected subnet. Cloudflare invites only carry web controller input. The manager remembers the last submitted DSU endpoint per tab locally. After input starts, 750 ms of silence releases held controls. With **Retry for 30s** enabled, the subscription stays open during a short interruption. Without it the initial timeout is five seconds. Check the address, source slot and Wi-Fi client isolation if no input arrives.

## Haptics and holds

Rapid taps on the playfield send separate presses without requesting browser zoom. Touches just outside a button can activate the closest visible button within 10 CSS pixels. Layout editing uses exact positions.

Tap **Haptics** to cycle Light, Firm and Off on browsers with the Vibration API. A button press, a new D-pad direction, or first contact with either stick or the touchpad produces a short pulse. Lift and tap again for another click. Holding a button keeps its input active without buzzing repeatedly. Edit mode stays silent. Feedback preferences are stored locally per browser origin.

In Safari, **Tap feedback On** lets each control receive a direct tap through a native switch. A system tick may occur on release. Slides and long holds may be silent. Browser and device settings can suppress it. **Visual only** means the browser exposes neither method. This is local input feedback. The game does not send rumble through these presets.

Keep a finger on a face or shoulder button to hold it while another finger moves a stick or presses another button. Sliding onto another face button transfers the press. Sliding into empty space keeps the last button held. Turn off face sliding under Tune to lock each press. D-pad sliding intentionally changes direction. Interrupted touches, lost capture, page blur and disconnections release controls.

## Customize your phone

The controller defaults to landscape. The scanner and manager can still rotate normally. Where supported, **Expand** requests fullscreen and retries the native orientation lock. If the OS keeps the viewport upright, Relaypad turns the controls sideways with the top toward the left edge of the upright phone. Turn the phone counterclockwise to play. To use your saved portrait layouts, open **Tune**, disable **Lock controller to landscape**, and hold the phone upright. This preference is saved on the device.

**Upgrading from earlier releases** keeps all three slots per orientation and the active selections in the same browser on the same origin. Existing layouts with no tuning preferences start with 0% deadzones and face sliding off to preserve the original controls. Enable sliding in Tune when ready. Original `relaypad-1` exports still import directly.

After replacing a saved layout, choose **Layout → the layout dropdown → Previous save** in that slot and orientation. Preview the result and tap **Save** to restore it or **Cancel** to leave the current version intact. Each slot keeps one previous version starting with this update. Export a file before clearing website data or changing the controller origin.

Open **Tune** to change the left and right sticks independently. Start at 100% sensitivity and 8% deadzone. Increase the deadzone if small touches move your character. Increase sensitivity to reach full movement sooner. Floating centers use the first touch inside the stick. Right-stick inversion, button remapping, four themes and optional click sounds are saved per browser origin across layouts. Remapping changes the outgoing DSU button, including when the Mac converts it to a key. The tuning screen sends neutral input.

For sensors use HTTPS, tap **Motion** and grant access. In **Tune**, choose raw DSU, gyro aim (right stick) or tilt steering (left stick). Hold the device still and press **Calibrate** for 30 samples. Recalibrate after rotating. Calibration lasts for this session. Tap Motion again to stop sensors. Keyboard output uses digital thresholds even with motion.

In **Layout**, select a save slot, then **Templates**. Switch / Ryujinx places A on the right. Xbox and PlayStation use their familiar button labels. Smash retains both sticks, Kart and Party simplify the controls, and Platformer, Arcade and Presentation emphasize buttons. Templates change the phone layout. Choose the corresponding Mac output separately.

Tap **Layout**. Drag controls, use the slider to resize, or select a control by name to hide or restore it. **Reset** previews the defaults. **Save** stores and activates the profile. **Cancel** drops unsaved changes. Save before rotating or changing profiles.

Each orientation has three layouts in local browser storage. They are shared across player slots at the same manager address. To move a layout to another phone or manager, choose **Export layout** from the layout menu. Open the destination in the same orientation, select a profile, choose **Import layout**, review it and tap **Save**. The JSON contains geometry, visibility and the template name. Tuning is separate.

Slide a finger between adjacent arrows for diagonal movement. The touchpad accepts two fingers. Click sends a touchpad press. Tap **Expand** to toggle fullscreen where supported. The controller requests a screen wake lock during play when the browser permits it. Backgrounding the page disconnects the phone and returning attempts to reconnect.

## One scanner bookmark for multiple Macs

**Updating an installed scanner on iPhone or Android** — After the updated Pages build goes live, open the installed scanner online, let the offline cache update, fully close it and reopen it. Look for **Open controller** after scanning. Avoid clearing website data to preserve local layouts. Internet invites and opted-in HTTPS managers open inside the scanner. For regular HTTP managers use the direct link, or **Copy pairing link** and paste it into Safari or Chrome if the installed browser blocks the handoff. Update the Mac app too because it serves the local controller code.

Hosting is optional. The manager shows a local scanner URL ending in `/scan/`. Bookmark it if that Mac is normally running. The .local name uses Bonjour. The Mac’s LAN IPv4 address also works. For a permanent address that works independently of any one Mac, use the release’s `Relaypad-scanner.zip` or build the static scanner from source after running `npm ci`.

```sh
npm run build:scanner
```

Serve the **contents** of `dist/scan/` at one HTTPS origin or subdirectory. On macOS the build also creates `dist/Relaypad-scanner.zip`. Open the URL on the phone and use **Add to Home Screen** or the browser’s install command. The scanner can cache its public files for offline use. It does not cache manager status, credentials or controller traffic.

Tap **Scan manager QR**, allow camera access, center the entire QR code, check the displayed address and tap **Open controller**. The phone navigates to the selected manager’s controller, which may open in the browser outside the installed scanner. The Mac must be running and reachable. The scanner accepts private, link-local and shared IPv4 manager addresses. If live scanning is unavailable, choose a QR photo, paste the pairing link or scan with the system camera.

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

4. Open the manager over HTTPS on the Mac, enable **Stay on this site for HTTPS managers** on your phone, scan and confirm. Allow local network access if the browser requests it. The controller opens a secure WebSocket directly to the Mac. The hosted controller opens in the same document without a session storage handoff. Reloading requires a rescan.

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
