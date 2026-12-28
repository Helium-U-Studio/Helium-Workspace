# Helium Workspace

A desktop workspace by **Helium U Studios**: calendar, tasks, projects with boards and documentation, notes, a library, music and a small lab. It works offline and keeps everything on your computer. No account, no tracking.

## Download

Go to **[Releases](../../releases/latest)** and pick the file for your computer.

| Your computer | File |
|---|---|
| Windows 10 or 11 | the one ending in `-Windows.zip`: open it, then run the setup inside |
| Mac, macOS 10.15 or later (Apple or Intel) | the one ending in `-Mac.dmg`: open it and drag Helium Workspace to Applications |
| Linux, most systems | the one ending in `-Linux.AppImage` |
| Ubuntu 22.04 or later, Debian 12 or later | the one ending in `-Linux.deb` |

## Opening it the first time

Your computer warns you, because this small studio does not pay for a certificate. Only download Helium from this page.

**Windows.** "Windows protected your PC" appears. Press **More info**, then **Run anyway**.

**Mac.** The first time you open it, macOS refuses. Then:
1. Open **System Settings › Privacy & Security** and scroll down.
2. Next to the message about Helium Workspace, press **Open Anyway** and enter your password.

If it says the app is damaged, open Terminal and run `xattr -cr "/Applications/Helium Workspace.app"`, then open it again.

**Linux AppImage.** Allow it to run, then open it: `chmod +x Helium-Workspace-*.AppImage`. If it asks for FUSE, install `libfuse2`.

**Linux .deb.** `sudo apt install ./Helium-Workspace-*-Linux.deb`

## Good to know

- Your data stays in a folder on your computer. In the app, **Data folder** (bottom left) opens it. Settings › Backup makes copies.
- Helium can update itself: **Settings › Updates**. Your data stays. (Versions before 3.2.0 cannot, and the Linux .deb does not: install the new download over the old one.)
- `latest.json` and the file ending in `-Mac-update` are for Helium's own updates. You do not need them.
- Library › Online finds free books and papers to download and read offline. It is off until you turn it on.
- Sheets has graphs and statistics for lab work. They work offline.
- Office: Word documents, PowerPoint presentations and Excel spreadsheets, written, changed, presented and printed inside Helium, with citations from your Library and graphs from your sheets.
- A password for one thing at a time: a calendar category, a project, a page, a file or a note, encrypted on this computer.
- Your iPhone's screen in a panel, over Wi-Fi (Windows; needs a free program you install once).
- A narrator, if you want one: a dry voice that now and then remarks on what you do. Ten voices, offline, off until you turn it on.
- Portfolio: as many portfolios of your work as you like, shown full screen or saved as one web page or a PDF.
- Lab › R runs R code: a built-in R that works offline and cannot reach your files, or the R on your computer.
- Claude can read and edit what you choose, if you turn it on (the **MCP** button, bottom left). It is off until you do, and Helium shows you each change first.
- The Vault keeps encrypted files in a folder you choose. If you forget its password and lose the recovery key, nobody can open them.
- Some features are Windows only: Gmail alerts, Windows Hello, the sound mixer, and playing YouTube through Helium's own sound.
- On Linux, the Desktop cannot start your other programs yet.
- To check a download, compare it with `SHA256SUMS.txt` in the same release.

## Problems and ideas

Open an [issue](../../issues). Say which system you use and which version (it is at the top of Settings).

## The source

It is all here. How to build it, what each part does and how it is tested: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). How to use the app: [the user guide](docs/USER-GUIDE.md). What changed: [CHANGELOG.md](CHANGELOG.md).

© 2026 Helium U Studios. Free under the [MIT licence](LICENSE). The open-source parts it is built from keep their own licences (webR, the built-in R, is a separate program under the GPL-3; the narrator's voices were made with Kokoro-82M, Apache 2.0, and Pocket TTS by Kyutai, CC BY 4.0): [docs/licences/THIRD-PARTY.txt](docs/licences/THIRD-PARTY.txt).
