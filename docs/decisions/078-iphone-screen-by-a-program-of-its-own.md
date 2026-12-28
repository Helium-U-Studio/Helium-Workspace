# 078: an iPhone's screen comes through a program you install yourself

Date: 2026-12-28 (3.8.0).

## Context
Show a phone's screen in Helium, by Bluetooth if possible. The phone is an iPhone.
- Bluetooth carries about 1 to 2 Mbit/s to an iPhone; its screen needs 5 to 20. iOS offers no screen over Bluetooth.
- iOS gives its screen to other devices only by AirPlay (Screen Mirroring). A web page on the phone cannot capture it (Safari on iOS has no `getDisplayMedia`), and an app of our own would need a Mac to build, a paid developer account and Apple's review.
- AirPlay on other systems is known only through free programs: UxPlay (GPL-3.0), on Windows as `uxplay-windows`. Part of it answers Apple's FairPlay; whether that may be passed on is unclear.

## Decision
- **Helium does not contain or download an AirPlay receiver.** You install `uxplay-windows` once. Helium says why, who makes it, and that its installer is not signed.
- **Helium starts it** with `-vrtp`, an option of the program that passes the picture on as RTP/H.264. It goes to a free port on 127.0.0.1, never to the network. The sound stays with the program.
- **`phone.rs` puts the packets together, the page decodes them** with WebCodecs, which is in WebView2 and uses the graphics card. No decoder is added to Helium.
- The program reads its options from a file. Helium keeps what stood there and puts it back when the panel closes. It ends only a program it started, and starts only files with that program's name.
- Shown, not operated: AirPlay has no way back.

## Alternatives considered
- *Bundling UxPlay*: Helium would have to be GPL as a whole, or ship a second program with its source, with the FairPlay question on our side.
- *`shairplay` (Rust, LGPL)*: mirroring is not finished.
- *Letting the program show its own window and capture that*: worse picture, and its window in the way.
- *A cable*: Apple's USB screen protocol needs a driver swap on Windows.

## Consequences
- Needs the same Wi-Fi for both, no internet. Setting it up takes a few minutes, once.
- Not tried with a real iPhone while it was made: a stand-in sends the same kind of stream in the tests.
- The program's own changes can break it. What Helium counts on: the name of the program, `arguments.txt`, `-vrtp`.
- On a Mac the system's own AirPlay Receiver does this; Helium points to it.
