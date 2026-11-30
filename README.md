# VEYΛORA Arcade & Experiments

A collection of browser games, game-launcher features, experiments, and companion projects. The main experience is **VEYΛORA Arcade**: a dark, responsive browser launcher for the games and prototypes in this repository.

> **Status:** This repository contains multiple projects at different stages of development. Some are playable, some are prototypes, and some are research/diagnostic experiments. A listing in the launcher does not mean every feature is production-ready.

## Main project: VEYΛORA Arcade

The root website is a browser-based game launcher built with HTML, CSS, and JavaScript.

### Launcher features

- Responsive arcade-style home screen and game library.
- Search, category filters, favorites, and recently played history.
- Player profile selection and local display customization.
- Embedded game view with reload and fullscreen controls.
- Optional Firebase Realtime Database integration for the website-wide player counter and community chat.
- Links to browser games, experimental projects, and downloadable builds.

The launcher is a static website. It does not itself emulate consoles or run a game server.

### Games and projects shown in the launcher

| Launcher entry | Repository location | What it is |
| --- | --- | --- |
| Eaglercraft | `eaglercraft/` | Browser builds of Eaglercraft, including several older versions. |
| Super Smash Flash 2 | `ssf2-player.html` and related assets | Ruffle-based browser game player. |
| Neon Run | `games/neon-runner/` | Godot Web export. A copy of its export is also present in `neon-runner/`. |
| Yippie | Referenced by the launcher | Godot web game entry; check the current launcher mapping and deployed files for availability. |
| The Last Signal | `the-last-signal/` | First-person horror game with solo play and an optional multiplayer backend. |
| PROJECT: ECHO | `project echo/` | Godot Web export. |
| New Game | `games/new-game/` | Godot Web export with a Windows portable-build workflow. |
| Android Lab | `browser/` and related experimental files | Experimental browser/emulator-related project entry; not a general Android emulator. |
| VEYΛORA Xbox Lab | `xbox360/` | Console research and diagnostic tools, not a complete Xbox emulator. |

Some game exports contain large binary assets. Keep the distinction between a launcher card, a working game build, and a completed/production-ready game clear when documenting new entries.

## Repository map

| Path | Purpose |
| --- | --- |
| `index.html` | Main VEYΛORA Arcade page and its interface structure. |
| `css/style.css` | Main launcher styling and responsive layouts. |
| `js/script.js` | Launcher behavior: navigation, profiles, library, game launching, and community UI. |
| `js/firebase-config.js` | Firebase web-app configuration placeholders/settings. |
| `firebase-database.rules.json` | Realtime Database security rules for the community features. |
| `eaglercraft/` | Eaglercraft browser builds and version files. |
| `games/` | Game exports and game-specific assets. |
| `neon-runner/` | Additional copy of the Neon Runner web export. |
| `project echo/` | PROJECT: ECHO Godot web export and its notices/licenses. |
| `the-last-signal/` | The Last Signal client, assets, tests, and standalone multiplayer server. |
| `browser/` | Experimental VEYΛORA browser page. |
| `play/` | VEYΛORA Play cloud-gaming frontend prototype. |
| `android-app/` | Android WebView wrapper for the arcade website. |
| `xbox360/` | Xbox-related inspection tools and a small CPU interpreter/WebAssembly experiment. |
| `updates/` | Update-related experiment files. |
| `main.js`, `package.json` | Electron wrapper and Windows packaging configuration for New Game. |
| `.github/workflows/` | GitHub Actions for Pages, Android, Windows, and WebAssembly experiments. |

## Run the main website locally

The main launcher is a static site and does not need a build step.

From the repository root, start a local HTTP server:

```bash
python -m http.server 8080
```

Then open [http://localhost:8080](http://localhost:8080).

Use a local server rather than opening the page with a `file://` URL. Embedded games, browser storage, and browser security rules may not work correctly from a file URL.

## Firebase community features

The website-wide online counter and community chat use Firebase Realtime Database. They are separate from the games embedded in the launcher.

To configure them:

1. Open or create the Firebase project for the site.
2. Enable **Anonymous** sign-in in Firebase Authentication.
3. Create a Realtime Database.
4. Set the Firebase web-app values and database URL in `js/firebase-config.js`.
5. Publish the rules from `firebase-database.rules.json` in Realtime Database → Rules.

The chat UI limits messages to 300 characters. The Firebase project and its rules determine who can read and write data. Firebase web configuration is public client configuration, **not a secret**; security must come from correctly configured Firebase rules and authentication.

**Important security note:** the launcher's player selector/login is client-side code, not secure account authentication. Do not use it to protect private information or reuse an important password there. A real account system needs trusted server-side authentication and authorization.

## The Last Signal

The Last Signal is a separate browser game in `the-last-signal/`.

- Single-player runs in the browser and does not require the multiplayer server.
- Multiplayer uses a separate Node.js WebSocket server in `the-last-signal/server/`.
- The client is built with Vite; the project includes automated tests.
- The game has one connected facility and a limited objective progression. It is an early project, not a finished multi-level commercial game.

For full setup, controls, backend configuration, deployment, limitations, and tests, read:

- [The Last Signal guide](the-last-signal/README.md)
- [Multiplayer backend setup](the-last-signal/BACKEND-SETUP.md)
- [Server setup](the-last-signal/server/README.md)
- [Asset licenses](the-last-signal/ASSET-LICENSES.md)

Basic local single-player setup:

```bash
cd the-last-signal
npm ci
npm run dev
```

For multiplayer, the separate server must also be installed and started. Follow the game's README; a GitHub Pages deployment only hosts the static client and does not run the WebSocket server.

## VEYΛORA Play

`play/` contains a cloud-gaming frontend prototype. It includes a library-style interface and expects a separately hosted game-host API.

It is **not yet a complete cloud-gaming service**: the demo library is not a real Steam library, and secure Steam sign-in, game ownership retrieval, session management, and low-latency video/audio/controller streaming are not implemented.

See [play/README.md](play/README.md) for the API contract and security requirements.

## Xbox Lab

`xbox360/` contains experimental console-related code, including:

- Local disc-image inspection and limited XDVDFS directory listing.
- Input mapping tests.
- A small PowerPC instruction interpreter used for diagnostics.
- A WebAssembly build of that diagnostic CPU prototype.

**This is not a working Xbox 360 emulator.** The CPU prototype does not boot Xbox 360 games. The folder's README explains the difference between disc inspection, a diagnostic interpreter, and a real full-system emulator.

See [xbox360/README.md](xbox360/README.md).

## Android app

`android-app/` contains a native Android shell that displays the arcade site in an Android WebView. The included GitHub Actions workflow builds a debug APK and uploads it as a workflow artifact.

The APK is a WebView wrapper around the website; it is not a native port of every game. Game compatibility still depends on the Android WebView, device hardware, and the individual game export.

## Automated builds

The repository includes these GitHub Actions workflows:

| Workflow | Purpose |
| --- | --- |
| `.github/workflows/deploy-pages.yml` | Attempts to publish the repository to GitHub Pages. |
| `.github/workflows/build-android-apk.yml` | Builds the Android WebView wrapper and uploads a debug APK artifact. |
| `.github/workflows/build-new-game-windows.yml` | Packages `games/new-game/` as a portable Windows executable and publishes it to the `new-game-latest` release. |
| `.github/workflows/build-xbox360-wasm.yml` | Compiles the Xbox Lab diagnostic CPU prototype to WebAssembly. |
| `.github/workflows/build-xemu-wasm.yml` | Experimental xemu WebAssembly build probe; this is not evidence of a working browser emulator. |

To inspect results, open the repository's **Actions** tab. Workflow artifacts and GitHub Releases are separate from the source files in the repository.

### GitHub Pages size warning

The current Pages workflow checks out Git LFS assets and uploads the entire repository (`path: .`). That includes projects and large game assets that are not necessarily needed by the main launcher. Based on the tracked files and current LFS object sizes, the expanded upload is estimated at roughly **1.07 GB**, which is above GitHub Pages' 1 GB published site limit.

The deployment workflow should be changed to stage only the files required by the website, rather than uploading the entire repository. In particular, avoid including unused large local game copies and development-only projects in the Pages artifact. This README update does not change the workflow.

## Git LFS and large assets

Some large game files are stored with Git LFS. When cloning the repository, make sure Git LFS is installed if you need the full binary game assets:

```bash
git lfs install
git lfs pull
```

A normal Git checkout without LFS support may leave pointer files in place of the actual game assets. Some workflows intentionally fetch only selected LFS files to reduce their build size.

## Contributing and project status

This is a personal multi-project repository. Before adding a new game or experiment:

1. Put its source/export files in a clearly named folder.
2. Add a short README in that folder describing what works, how to run it, and what is still experimental.
3. Document third-party assets and their licenses.
4. Keep secrets, private credentials, and personal tokens out of browser code and commits.
5. Update this root README when the repository's project structure or build workflows change.

For bugs, include the project folder, browser/device, steps to reproduce, and any console or workflow error output.

---

**VEYΛORA — PLAY BEYOND WHAT'S NEXT.**
