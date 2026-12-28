# Troubleshooting and known issues

| Problem | Cause | Fix |
|---|---|---|
| "Windows protected your PC" | The app is signed with the studio's own certificate, which Windows does not know | More info → Run anyway |
| macOS says the app is damaged | Ad-hoc signed, not notarised | `xattr -cr "/Applications/Helium Workspace.app"` |
| Nothing opens on Windows | WebView2 missing | Install "WebView2 Runtime" from Microsoft, or use the installer, which fetches it |
| It shows a message at start and closes | Start-up failure | Send `crash.log` from the data folder |
| Window freezes or pauses, also after sitting idle | Not known yet (3.0 test 1 records it) | Send `hang.log` from the data folder: it notes both a frozen window (with what the program was in) and a paused page (with the slow jobs just before) |
| "Saved by a newer version" | Data file is from a later release | Update the app; nothing is overwritten meanwhile |
| "Your data file was damaged" | Interrupted write or disk fault | The backup was opened; the damaged file is kept as `calendar-data.corrupt-*.json` |
| Reminders did not fire | App was quit, or the PC asleep | Keep it in the tray; turn on Start with Windows. A reminder missed this way shows as "Missed reminder" at the next start |
| Search says "Indexing…" | The index is being built (first start after an update, or after it was deleted) | Wait a few seconds; titles are matched meanwhile |
| Search says "Full search is unavailable" | `index.sqlite` could not be created or read (disk full, folder not writable) | Free space or fix permissions, then restart. Close the app and delete `index.sqlite*` to force a rebuild; no data is in it |
| A file's text is not found by search | Only the first 2 MB of a file's text is indexed; PDFs, pictures, sound and video have no text | Search by title or tag |
| Restore says "not a Helium Workspace backup" | The file is not JSON, or not one of this app's data files | Pick a `helium-…json` or `calendar-data…json` file |
| Restore says "saved by a newer version" | The backup is from a later release | Update the app first |
| Online library: "no internet connection" | Offline, or a firewall blocks the app | Followed topics still show their last copy; downloaded items are in the Library |
| Online library: "is busy and asked us to slow down" | The service limits how often it is asked | Wait a minute. arXiv searches are spaced 3 seconds apart on purpose |
| "The site did not send the file itself" | The link led to a login, cookie or error page instead of the file | Use Open page and download in the browser, then + Add files |
| A Free download result has no Download button | It is already in your Library (the button says Open) | Open it |
| "Could not open the terminal" | PowerShell is missing or blocked by policy | Open it from the Start menu |
| "Could not use the microphone" | No microphone, or it is blocked | Windows Settings → Privacy & security → Microphone: allow desktop apps. Check the microphone is the default input |
| "This computer's web view can't record sound" | The system web view has no recorder (seen on Linux) | Record with another program and add the file with + Media |
| A voice note will not play elsewhere | It is WebM/Opus sound (`.weba`) | Open it with a browser or VLC |
| "This space holds 4000 strokes at most" | The drawing limit was reached | Erase some drawing, or Clear |
| The Widgets panel does not scroll while the pointer is on the weather hours | By design: the wheel there only moves the hours | Move the pointer off the hours row |
| A reminder typed as `at 5` came out as 17:00 | Bare hours 1 to 7 are read as the afternoon | Type `5am`, or check the preview line before pressing Enter |
| Spotify plays 30 seconds | Not signed in inside its player | Sign in there, or use Open in Spotify |

## Known limitations
- News: "did not give a news feed the app can read" means the address is a web page, not a feed. Look for an RSS link on the site. The four starting feeds have not been fetched from the build machine.
- "Snip the screen" does nothing: the button hands Windows the address `ms-screenclip://capture/image?rectangle`. It needs the Snipping Tool that comes with Windows 11 (or Snip & Sketch on Windows 10). Win + Shift + S does the same job. Not tried on Windows from the build machine.
- "YouTube handed over the same 200 songs again": YouTube did not move on to later songs for that playlist, so only its first 200 can be played from here. This paging relies on YouTube's `index` setting for embedded players and has not been tried against live YouTube from the build machine.
- Spotify playlists: next, previous, shuffle, repeat and picking a song happen inside the Spotify player. The app cannot drive them; Spotify's embedded player has no such controls for the host page.
- YouTube playlist panel says "Waiting for YouTube": the player has not reported its list. Check the internet connection; a private playlist or one whose owner disabled embedding will not load.
- Quick capture hotkey "Not working: Another program is already using Ctrl + Alt + H": close that program, then switch the setting off and on.
- Time zones: events imported from `.ics` are stored as local times, without a zone. Search results and the Markdown export show a zoned event's own clock time.
- Notes on a Library item are not yet found by Ctrl+K search.
- Online library: three sources so far (Europe PMC, arXiv, Project Gutenberg). The access label is taken from what each service reports and can be wrong for a particular paper. Result fields were written from the services' documentation and tested against a stand-in server, not the live services.
- Hot topics show the newest matches for your words, not a measure of popularity.
- The PowerShell buttons have not been run on Windows.
- Flashcards are plain text (no pictures or formatting), and a deck lists its first 500 cards; all of them are studied.
- The focus timer counts a whole session or nothing: a session ended with Skip or Reset is not logged. If the app is quit mid-session, the session finishes (and is counted) the next time the app starts after its end time.
- Voice notes are sound only; there is no speech-to-text yet. Recording was tested with a stand-in recorder, not a real microphone.
- Written documents keep their pictures inside the data file; a document stops taking pictures at about 4 MB.
- A shelf can be in one bookcase only, and bookcases cannot be nested.
- Drawing: strokes cannot be selected, moved or recoloured after they are made; the eraser removes whole strokes. A space holds 4,000 strokes.
- Handwriting and Casual fonts depend on what the computer has installed; if a font is missing the text falls back to the default font.
- Attached videos play only in formats the system web view can decode (MP4/H.264 and WebM on Windows).
- The calculator works with ordinary double-precision numbers (about 15 significant digits); it has no complex numbers or units.
- A PDF's words are found by Ctrl + K only after you have opened it once in the Library's reader (before that, its title and tags). Scanned PDFs have no text to find.
- Reminders, alarms and event reminders do not fire while the app is quit (decision 003). They need it open or in the tray.
- Reminder text is read in English only.
- The zip from Export everything is not restored by the app; unzip it into the data folder by hand.
- Undo history is lost when the app closes, and covers fewer than 80 steps when the data is very large (16 MB of text is the cap).
- Windows and macOS builds are not launched during development here; the in-app tests run on Linux.
- Events have no time zone of their own.
- `tsc` type checking is not enabled (decision 004).

## Helium will not update itself
- **"This copy of Helium runs from a folder":** download the setup from the releases page once, run it, and open Helium from the Start menu from then on. Your data stays.
- **"The download is not signed by Helium U Studios":** nothing was installed. Try again later; if it stays, download the new version from the releases page and report it there.
- **"The update to … did not go in":** Helium opened again as the old version. Try once more, or run the new setup yourself.
- **The setup says a file cannot be written:** close Claude (it may be running `helium-mcp.exe`) and press Retry.
- **After an update something is missing:** Settings › Backup › Restore…, and pick the newest copy marked "safety".

## Library › Code says a language server is "not running"
Press the status bar item: it shows why. **Rust:** "rust-analyzer is not installed" means rustup has only its stand-in; run `rustup component add rust-analyzer`, then press Restart the server. **Python:** install pyright (`npm install -g pyright`, or `pip install pyright`) or pylsp (`pip install python-lsp-server`); Helium looks on PATH and in npm's global folder. **Luau:** "missing from this copy of Helium" means `lsp\luau-lsp.exe` is not beside `Helium Workspace.exe` (keep the zip's folder together) or not in the install folder; reinstall. Antivirus programs sometimes hold back a program the first time it runs; luau-lsp.exe is signed by Helium U Studios as the copy Helium ships, like Helium itself.

## A recording has no sound
In the screen picker, tick **Share audio** (Windows may call it "Share system audio"). Sound can only be shared from a whole screen or a browser tab on some systems, not from a single window. If the picker shows no audio option, that system does not offer the PC's sound to apps; use **Record the screen** (Snipping Tool) instead.

## The Desktop says a program is not there
The program was uninstalled or moved after it was added. Remove its icon (Delete) and add it again from **Programs on this PC** or **Add a program…**.

## A usual program is missing from the Desktop
The Desktop only finds programs with a shortcut in the Start Menu or on a desktop. Use **Add a program…** and pick its .exe (or its shortcut).

## Gmail says it did not accept the email and app password
Use an app password, not your normal Google password: Google account › Security › 2-Step Verification (must be on) › App passwords. Type the 16 letters with or without the spaces. Work and school accounts may not allow app passwords; their administrator decides.

## The Helium Player window does not open
The app plays YouTube in its own dock instead and says so. Check that no security program blocked a second copy of Helium Workspace from starting. You can also turn the separate window off: Settings › Music › Play YouTube in its own window.

## Friends on Discord still hear the music
Check that "Play YouTube in its own window" is on, and that you are sharing the Helium Workspace window, not the whole screen or the Helium Player window. If they still hear it, tell me: it means Discord picks up the player another way.

## Voice notes record but play silent
No sound reached the app. Check Windows Settings › Privacy & security › Microphone › "Let desktop apps access your microphone", that the microphone is not muted, and pick it in Settings › Sound › Microphone. Settings › Sound › Test the microphone says whether sound arrives.

## A long YouTube playlist shows only 200 songs
YouTube's playlist page could not be read (it changes now and then, and private playlists cannot be read at all). The note under the list says why; the 200-at-a-time pages still work.

## I forgot the vault password
On the locked vault, choose **Use the recovery key**, type the key you wrote down (capitals,
dashes and spaces don't matter), and choose a new password. Without the password or the recovery
key, the vault's files cannot be opened by anyone, including Helium U Studios: that is what
keeps them safe. A forgotten `.hwlock` password cannot be recovered at all.

## "This vault was made by a newer version of Helium Workspace"
A backup or a copied data folder came from a newer app. Install that version or newer; the
vault is left exactly as it is until then.

## The vault says its folder is not there (3.4)
It is on a drive that is not connected, or it was moved or renamed. Connect the drive, or press **Choose where it is…** and pick
the *Helium Vault* folder. Your files have not been changed.

## Double-clicking a `.hwvault` file does not open Helium (3.4)
The setup tells Windows that these files are Helium's; running Helium from an unpacked folder does not. Right-click the file ›
Open with › Choose another app › Helium Workspace, and tick Always. Or open it from Library › Vault.

## A vault file "belongs to another vault"
It was made with a different vault, so with another key. On the computer it came from, use **Save a copy…** and add that here.

## A file opened from the vault is still on disk
Copies opened in other programs are deleted when the vault locks and when the app closes. If
the program still had the file open, Windows refuses the delete; the copy then goes at the next
lock or the next start. The program may also keep its own copies or list the file in its recent
files.

## Speech to text says the processor is too old
It needs AVX2 (most PCs from 2013 on, every PC that runs Windows 11). Older processors cannot
run it; the rest of the app is unaffected.

## The speech model will not download
The download comes from huggingface.co, where whisper.cpp publishes its models. If that site is
blocked on your network, download `ggml-base.en.bin` on another connection and use **Use a model
file I have** in Settings › Speech to text. A download that does not match the published checksum
is never kept.

## Dictate typed nothing
"No words were heard" means the recording was silent or too quiet: check Settings › Sound ›
Test the microphone, and the system's microphone privacy setting.

## Forgot the workspace password
Use **Forgot it? Use your recovery key** on the lock screen. Without the password or the recovery key the workspace cannot be opened, by anyone.

## A backup "was locked with a different workspace password"
It was made while the workspace lock had another key (for example on another computer). Unlock that workspace and turn its lock off, or restore it there.

## Notifications do not show when Helium runs from the zip
Helium registers itself with Windows when it starts (2.7). If notifications still do not show, check Windows Settings › System › Notifications › Helium Workspace, and that Focus or Do not disturb is off. **Test notification** says when Windows refused one.

## The code editor shows "could not load"
The editor files are in the app; this happens only if they were removed. The plain box still edits and saves the code.

## Open in VS Code opens another program
VS Code was not found (its `vscode://` link is not registered), so the file opened in the program Windows uses for that kind of file. Install VS Code, or use Copy.

## Discord still does not hear YouTube (2.7 test 2)
Settings › Music › "YouTube in Discord window shares" must be **On**, and Discord must share the **Helium Workspace** window (not a screen). Read the line under the setting: "Could not start" means Windows refused the capture (it needs Windows 11 or an up-to-date Windows 10). If the share is silent with **On**, choose **On, without muting WebView2**. Sharing the whole screen with sound always works.

## "Helium could not read the whole playlist"
The player still plays the first 200 songs. Press **Read the whole list again**; if it fails again, press **Copy details** and send what it copied. It names the pages the reader went through (for example YouTube's cookie page).

## The 3D character does not appear
The message names the reason: the file is not a VRM model, or it is missing (choose it again). Very large models (over 100 MB) are refused. The character stands still with Less motion and while Helium is hidden. A model too dark or too small is how the model was made; another model may suit better.

## Open in VS Code is refused in Library › Code
With the workspace lock on, code files are encrypted on disk, so VS Code would only see scrambled text. Edit them in Helium, or turn the lock off in Settings › Privacy.

## A code file "is not text"
Library › Code opens text files in UTF-8 up to 4 MB. Other files (pictures, compiled files, files in other encodings) are not opened, so they cannot be damaged by saving.

## Helium closed when I switched on "YouTube in Discord window shares" (2.7 test 3)
Fixed in test 4: the capture runs in a helper process, so a failure no longer closes Helium. If you are still on test 3, open Helium and switch the setting to **Off** in Settings › Music within a second of starting (it starts itself after 1.5 s), or install test 4, which switches it off by itself after such a crash. crash.log stays empty for this kind of crash; test 4 writes **reroute.log** in the data folder (`%APPDATA%\Helium Workspace\reroute.log`) with each step the helper reached and how it ended.

## Discord: step by step (2.7 test 3)
1. In Helium, play a YouTube song. Settings › Music › "YouTube in Discord window shares" › **On**, then press **Check it**. "Working: … s passed on" means Helium's side is fine.
2. In Discord: User Settings › **Voice & Video** › Output Device: the speakers or headset you use.
3. In the same page, find **Screen Share** and turn on "Use an experimental method to capture audio from applications", if your Discord shows it.
4. Start the share from a voice channel, pick the **Helium Workspace** window (Applications tab), and make sure **Sound** (or "Also share application audio") is on before Go Live.
5. Still silent: try Voice & Video › Audio Subsystem › Legacy (Discord restarts), and do not run Discord as administrator while Helium is not (or the other way round).
6. If **Check it** says "no sound is coming from YouTube", the song is paused or YouTube plays elsewhere: press play in Helium's player.

## A Live2D character does not appear
The message says why: the core file is not Live2D Cubism Core for Web, the model folder has no `.moc3`, or the model needs a newer core. Use the core from the same Cubism SDK for Web version your model was made for (Cubism 3 or newer).


## Projects (2.8b)
- **"VS Code does not seem to be installed" but it is:** Helium looks where VS Code's installer puts it (the `vscode` link entry it writes in the registry, `%LOCALAPPDATA%\Programs\Microsoft VS Code`, `Program Files`; on a Mac, Applications). A portable VS Code (a zip with a `data` folder) writes no registry entry and is not found. Install it normally, or open the folder from VS Code itself.
- **"GitHub Desktop does not seem to be installed" but it is:** the same check, for its `x-github-client` entry and `%LOCALAPPDATA%\GitHubDesktop`. Starting GitHub Desktop once puts the entry back.
- **"Git says this folder belongs to another user account":** git's own safety rule for a repository made by another Windows account (common on a second drive). If the folder is yours, run the `git config --global --add safe.directory "…"` line the message gives, once, in a terminal; then ⋯ › Refresh git status.
- **"That leads outside SkyArena (through a link)":** the file is a shortcut-like link (a symbolic link or junction) to somewhere outside the project folder. Helium only opens files that are really inside the project; open that file from its real folder.
- **↑/↓ looks out of date:** Helium never fetches. The numbers are against what your other tool last fetched; fetch in GitHub Desktop, then Refresh.
- **A project says its folder is not there:** the drive is not connected or the folder moved. Connect the drive and come back to the Desktop; if it moved, remove the project and add the new folder (tasks keep only the project id, so re-link them in the task editor).

## Projects (3.1)
- **"This picture's file is missing"** on a page: the picture is not in `doc-media` in the data folder. A backup of the data file alone does not hold pictures; copy the `doc-media` folder from an "Export everything" zip.
- **An older Helium says the data is from a newer version**: 3.1 writes version 9. Use 3.1, or put `calendar-data.v8.backup.json` back in place of `calendar-data.json` to return to what you had before 3.1 (pages made since are not in it).
- **Turn the workspace lock off in 3.1, not in an older version**: older versions do not know the `doc-media` folder and would leave its pictures sealed.
- **Bold or a picture went missing when pasting**: text styles other than bold and italic are left out on purpose, and so are pictures that point to the internet. Paste the picture by itself.

## Claude and the MCP button (3.3)

- **Claude says an area is "not shared", though it is on:** it was set before 3.3. MCP button › Permissions: pick the level again.
- **Claude does not see the new tools:** restart Claude. It reads the list of tools only when it starts Helium's helper.
- **"Helium has a window open, so it could not ask":** close the editor or dialog that is open in Helium, then ask Claude again.
- **"Something changed in Helium while the question was open":** nothing was kept. Ask again; Claude reads the new state first.
- **Something Claude changed is wrong:** Ctrl+Z, or Settings › Data › Restore for something older.

## Downloads from Library › Online (3.3.1)

- **"The site sent a web page instead of the file":** the site wants a login or a click. Press **Open its page**: it opens in Library › Browser, and a PDF you save there goes into your Library.
- **"answered with an error (404)":** no free copy could be fetched. The article may have been taken down, or its licence may not allow a PDF. **Find a free copy** on another result of the same paper may help.
- **A download stopped by itself:** Helium was closed. Open Downloads and press Try again.

## Internet (3.3.1)

- **"Can't reach this page" where a video should be:** up to 3.3.0 on Windows, Helium itself could cause this. Reload the tab in 3.3.1. If it still shows, the site or its advert is not answering.
- **A sign-in window does not open:** it is a pop-up. Press **Pop-ups** in the bar and pick **Open them in new tabs** for that site. A few sites need their window to talk back to the page, and that does not work in a tab: sign in on the site's own page instead.
- **An open tab is gone after a restart:** open tabs are not kept. Press the star to keep a page as a site.

## A download from Internet (3.5)
- **It is not in the Library.** Only PDF, EPUB and text go there. Anything else is in your computer's Downloads folder: press **Show it** in Downloads.
- **“This page wants to save a program”.** Press **Save it** only when you meant to download it. Windows may still warn about it when you open it.
- **“This page tried to save many files at once”.** Helium stops a page after 12 in a minute. Wait a minute and try again.

## R (Lab › R, 3.6)
- **“The built-in R could not be loaded”**: its files are missing from this copy of Helium. They are in the folder `r/webr` beside the program. Unpack the whole zip, or install Helium again.
- **“R on this PC: not found”**: install R from cran.r-project.org, or press the button above the console › **Pick another R on this PC** and choose R.exe (in `bin`).
- **“R on this PC was not allowed to run”**: you said No, or took the permission back. Press **Start** to be asked again.
- **A package is not found**: the built-in R only has packages made for it. Thousands of CRAN's packages are there, but not all, and none that needs another program. Use the R on your PC for those.
- **Installing does nothing offline**: the first install needs internet. A package you installed before works without it.
- **It is slow or runs out of memory**: the built-in R is slower than an installed one and cannot use more than 4 GB. Use the R on your PC for large data.
- **After Stop, some variables are missing**: code that does not listen to Stop makes R start again. It then gets back the variables from before that run, if they are under 10 MB together (80 MB in the R on your PC).

## Helium does not feel smooth (3.6)
- Settings › Appearance › **Moving background: Save power** draws half as many pictures. A background that stands still costs nothing.
- The Glass and Water looks ask more of the graphics card than Helium.
- A moving background slows itself down when the graphics card has too much to do, and tries again after a minute.

## Bytecode says a program is missing (3.5)
- **Python**: install it from python.org and tick “Add python.exe to PATH”, then open the file again. Python from the Microsoft Store is not found, because Windows only shows Helium a stand-in for it.
- **Rust**: install Rust from rustup.rs. A file that uses other crates cannot be compiled by itself; that is said in the message.

## The weather's sky is heavy on an old computer (3.5)
Settings › Online › Sky behind the weather: **A still picture**, or **None**.

## Split view (3.3.1)

- **"Internet is already open in another part":** it can be in one part at a time. Library › Browser can be open beside it.
- **A part shows no side panel:** it is narrower than 900 pixels. Press ☰ in the part's bar.
- **It feels heavy with four parts:** each part is a whole page. Close one with ✕.

## Glass and Water (3.3.2)

- **The Look setting changes nothing:** high contrast is on, or the computer asks for less transparency (Windows: Settings › Personalisation › Colours › Transparency effects). Helium keeps its usual look then, and the setting says so.
- **Water does not bend the background:** the graphics driver does not offer WebGL to Helium, or it was reset. Update the driver and start Helium again.
- **My video is refused:** MP4 with H.264 and WebM work. iPhone videos are often HEVC, which Windows plays only with an extra from its Store.
- **It is not smooth, or the fan runs:** choose a still background, set Look to Helium, or Settings › Motion › Less motion. Laptops with two graphics cards: Windows Settings › Display › Graphics, add Helium and choose High performance.
- **Text is hard to read over a picture:** set How clear to Frosted, or raise Soften in Desktop › Background.
- **A program's icon is still blurry:** the program has no large icon of its own. Right-click it › Change icon… to choose one.

## Wi-Fi, Bluetooth, sound and brightness in Helium (3.4)

- **No brightness slider for a monitor:** turn on DDC/CI in the monitor's own menu (its buttons), then open the Control Centre again. Some monitors, docks and TVs do not have it.
- **No Wi-Fi or Bluetooth switch:** the computer has no such radio, or Windows does not let apps use it: Settings › Privacy & security › Radios.
- **Nothing connects after airplane mode:** if Helium was closed while it was on, turn Wi-Fi and Bluetooth on again in Windows' own settings.
- **A program is missing from the mixer:** it shows up once it plays a sound.
- **On a Mac** there is no Bluetooth, brightness or mixer: macOS gives apps no public way to change them.

## Dragging scrolls instead of selecting (3.4)

Hold Shift while you drag, or turn off Settings › Drag the background to scroll.

## Office (3.7.3)
- **“This file has a password, or is in the format used before 2007.”** Helium opens .docx, .pptx and .xlsx without a password, and .xls. Open the file in the program it came from, remove the password or save it as .docx, .pptx or .xlsx.
- **“This file is damaged.”** Right-click it › Open in its usual program. If that opens it, save it there again.
- **A page breaks at another place than in Word.** The two work out lines on their own. Where it matters, put in a page break (Ctrl+Enter) or send a PDF.
- **Another font than I chose.** It is not on this PC. The file keeps the name, so it is right on a PC that has it.
- **Update graphs leaves one as it was.** Its sheet, graph or R script was deleted or renamed. Put the graph in again.
- **The slides open in a window instead of on the other screen.** Only one screen was found. Connect it, choose “Extend” in the display settings, and start the presenter view again.
- **A changed file is not saved (red dot).** The disk is full, or another program holds the file. Helium tries again every 15 seconds; ⋯ › Save a copy outside Helium… puts it somewhere else.
- **I cannot get out of Focus.** Ctrl + Alt + F, or the button at the top right of the page.

## Locks for one thing (3.8)
- **I forgot the password.** Open it with the recovery key you got when you locked it: the same box takes both. Without either nobody can open it. “Lost the password and the recovery key?” deletes it.
- **I hid something and do not see where to open it.** Ctrl + K › Open something locked. Type its password; everything hidden that it fits opens.
- **“The project it belongs to is locked too.”** Open the project first, or press Open again to have it in a project of its own.
- **It locked itself while I was away.** After ten minutes without use. Settings › Privacy › Lock them again after.
- **I restored a backup and the lock is back, with an old password.** The backup is from before you changed it.
- **Something of it is still in a file I exported or shared before.** Helium cannot reach those. Delete them yourself.

## The narrator (3.8)
- **It says nothing.** Settings › Narrator › Hear it. If you hear that, it is only waiting: at least 20 minutes after each remark with Rarely, and never while something is in the way (see the user guide). A program that keeps the microphone open, such as a voice chat, silences it too.
- **It speaks during a call.** On a Mac Helium cannot tell that there is one. On Windows it looks at the default microphone only. Turn it off in the Control Centre, or turn Private on.
- **The words appear, but no sound.** The sound goes to the computer's default output. Look for Helium in the Windows sound mixer.

## iPhone screen (3.8)
- **“Helium” is not in the iPhone’s list.** Phone and PC have to be in the same Wi-Fi (not a guest network, no VPN on either). In Windows › Firewall › Allow an app, uxplay-windows needs a tick under Private. Turn the phone’s Wi-Fi off and on, and look again.
- **“uxplay-windows is running already.”** Right-click its icon beside the clock › Quit, then Try again. It has to be started by Helium to send the picture here.
- **“There is an arguments.txt for the whole computer.”** Move `C:\ProgramData\uxplay-windows\arguments.txt` away; the program reads it before anything Helium asks for.
- **The picture comes in a window of its own instead.** The program was started by itself, not by Helium. Quit it, and open the panel again.
- **The picture stands still.** On the iPhone: Screen Mirroring › Stop, then choose Helium again. The program’s makers know this from the first connection.
- **A film is black.** Apps can forbid mirroring. That is their choice, and Helium does not go around it.
- **The sound comes from the PC but I do not want it.** It is played by uxplay-windows; it has its own slider in the Windows sound mixer.
