# Changelog

Format: Added / Changed / Fixed / Removed. Versions follow semantic versioning.

## 3.8.2 — 2026-12-29
### Changed
- **Arcade games are much lighter and answer at once.** While one runs, the moving background and the live weather stand still and the glass round it is solid, so that the PC works for the game alone. That was so only in the large window before, and there too it now takes less.
- **Blocks**: a key shows with the next frame, and holding an arrow repeats sooner. **Snake**: a turn that comes a moment after a step still counts for it. **Climb** steers more quickly. In **Bricks, Rally and Climb** the mouse still steers when it leaves the board.
- **Puzzles, board and card games** no longer take a picture of all your data for undo after each move.
### Fixed
- **Large boxes for text were shaped like a pill in the Water look** and cut off the first letters (Lab, Sequence ID). Tick boxes in the Lab stand beside their words again.

## 3.8.1 — 2026-12-28
### Changed
- **Office is smoother again, documents above all.** Scrolling a document takes about half the work it did. A letter in the text or in a table no longer lays the whole document out again when its lines stay as they are, and pressing Enter in a long document is lighter too.
- **Files open sooner.** While you look at the list of files, Office gets ready for the kind you point at.
- **The cursor glides along the line** as you type, as it does in Word. With less motion (Settings › Motion) it jumps as before.
- **Dragging on a slide** no longer makes the editor look through all its panels with each move.
### Fixed
- **A paragraph could stand on two pages at once.** With a page break inside a paragraph, some later changes showed that paragraph again after the break. The file itself was always right.
- **Fonts inside presentations are unpacked by the same code as everything else.** Before, a small file of the program did only this, and a virus scanner could take it for something harmful.

## 3.8.0 — 2026-12-28
### Added
- **Lock one thing with a password of its own**: a calendar category, a project, a board, a page, a paper or any other file of the Library, a document, a sheet, a deck of flashcards, a note, a Life Note, a notebook entry or a portfolio. Right-click it › Lock with a password. While it is locked it is encrypted on this computer and nowhere to be found in Helium: not in the search, the backups, shares, undo or for assistants.
- **You choose what shows while it is locked**: nothing at all, or its name with a padlock. Its reminders can still ring, without saying what they are.
- **A recovery key for each lock**, shown once, for the day you forget the password. Nobody else can open it, Helium U Studios neither.
- **Locks close by themselves** after ten minutes without use (Settings › Privacy). Ctrl + Shift + L closes them all at once.
- **Your iPhone’s screen inside Helium** (Control Centre › iPhone screen). Needs Wi-Fi, no internet, and once a free program that Helium cannot bring along; the panel shows the steps. Move it, make it larger, turn the phone, and save a picture of it. The phone is only shown, it cannot be operated from here.
- **A narrator**: a dry, calm voice that remarks on what you do, now and then (Settings › Narrator, or the Control Centre). Off until you turn it on. Ten voices to choose from, six women and four men, and about a hundred lines. It works offline, never says a name or a title, and is silent with Private on, while a lock is open, while you type, present, record or watch something, in focus time and, on Windows, in calls. Esc silences it.
- **Office: read aloud** from the cursor, or the slide in front, and **dictate** into a document. Both work offline.
- **Office: Focus**, only the page without the ribbon and the bars (Ctrl + Alt + F).
- **Office: your own templates.** Right-click a file › Use as a template, and it stands above Helium’s own.
- **Office finds words inside your files**, not only their names.
- **Sudoku: three harder levels**, Expert, Master and Extreme, with notes in pencil (N), Fill notes and Undo (Z).
- **Seven new games**: Bricks, Rocks, Rally (also for two) and Climb; Draughts and Reversi against the computer or a friend; and Picture logic, whose numbers always lead to the picture without guessing.
- **Every clock of the Clock card has a face of its own.** Click one to change it; right-click to choose a face or another of your places.
### Changed
- **Games are smooth.** Snake and Blocks are drawn with every frame of your screen instead of jumping from square to square, and answer keys at once; quick turns are no longer lost. In 2048, Four in a row, Chess, Solitaire, Pairs and Tic-tac-toe everything glides to its place. A game played large runs up to four times as many frames in Glass.
- **Office opens a file where you left it**: the same place in a document, the same slide, the same sheet.
- **The levels of Sudoku go by the thinking they need**, not only by how many numbers are given. Some puzzles in Medium and Hard could not be solved without long chains of thought. Now they can.
### Fixed
- **Music files ending in .ogg play now.** They could be added, but not opened.
- **The cursor in Word documents is black** and a little thicker. In the dark look it was almost white on the white page.

## 3.7.4 — 2026-12-26
### Changed
- **Office is much smoother.** In a long document a letter appears up to eight times sooner after its key, and going to the next slide shows it several times sooner. Pressing Enter, dragging a box on a slide and moving between cells are lighter too. Only what changed on a page is drawn again now, not the whole page and its neighbours.
- **The ribbon follows a moment later**, when you pause, so it no longer gets between your keys. The cursor follows at once, and a press on a button of the ribbon still answers right away.
- **Office saves when you pause**, not in the middle of a word or a drag. If you go on without any pause, it saves after ten seconds at the latest (it was five).
- **Large spreadsheets save without holding the page up**, and the files are a little smaller.
- **The living background stands still while an Office file is open**, so that all of the PC is there for your work. Only its edge could be seen there. It goes on as soon as you leave the file.
### Fixed
- **A short stop after each save in Office**: Helium wrote all of its own data every time, only to note the size of the file.

## 3.7.3 — 2026-12-26
### Added
- **Office, a new section: Word documents, PowerPoint presentations and Excel spreadsheets inside Helium.** Write and change .docx and .pptx files with a ribbon like the one you know: styles, headers and footers, page numbers, footnotes, contents, columns, comments and tracked changes; layouts, transitions, animations, charts and speaker notes. They are ordinary files in your Library, so anyone can open what you send. It works without internet, and up to four files can be open side by side as tabs.
- **Excel files open in Helium**, with their formulas, charts, conditional formatting, PivotTables and every sheet, and can be changed and saved. Old .xls files too: an .xlsx is made beside them. Five spreadsheets to start from.
- **Between Excel and Sheets, both ways**: “To Sheets” brings a sheet to Helium’s graphs with error bars, statistics and R; “Excel file” in Sheets makes an .xlsx.
- **Seven templates for documents and six looks for presentations**, from a lab report and a CV to a dark deck for a dark room.
- **Everything saves by itself**, a moment after you stop typing. If another program changed the same file, Helium asks what to keep. A file that came from elsewhere keeps its original, and you can go back to it.
- **Cite from your Library.** Pick a paper or a book, and the citation and the list of references write themselves, in Harvard, APA 7 or Vancouver. Numbers and the list follow when you move or remove one, and one click changes the style of the whole document.
- **Graphs from Sheets and R** in documents and slides. When the numbers change, “Update graphs” draws them again.
- **A document becomes slides, and slides become a handout.** Each heading becomes a slide, and the full text goes into the speaker notes.
- **Presenter view**: the slides on the other screen; your notes, the next slide and a clock on yours.
- **Equations typed as LaTeX**, and **Helium’s paintings as the background of a slide**.
- **Save as PDF and print** from Office, with the fonts of your PC inside the PDF.
- **“Open with” › Helium Workspace** for Word, PowerPoint and Excel files in Explorer and Finder, and files dropped on Office open at once. Helium does not become the default program unless you choose it.
- **“Make a Word document of it”** for documents written in Helium and for pages of a project. What you wrote stays as it is.
### Changed
- **Word files in the Library open in Office** as they look in Word: pages, borders, columns, tables, pictures, headers and page numbers, instead of as plain text. “Read as plain text” is in the right-click menu. The words of PowerPoint files are found by the Library’s search now.
### Fixed
- **The swans in River lights swam backwards** at one end of their way. They look where they swim now.
- **The lanterns in Blossom garden were carried off too fast.** They hardly move now.

## 3.7.2 — 2026-12-26
### Added
- **Six more book collections in Library › Online.** To download: OpenStax textbooks, the Wellcome Collection (medicine and its history) and the Library of Congress. To read online: NCBI Bookshelf (medicine and life sciences), Wikibooks and the National Library of Norway. Needs internet to search.
- **Books you can only read online are marked “Read online”.** They open inside Helium, like papers do. Buttons above the results show all books, only those to download, or only those to read online.
### Changed
- **Eleven living backgrounds have more depth**: light and shade, real sizes, and shadows where things stand. Rainy town has a new church on its square, and its puddles show the same sky and houses everywhere. The great mountain in Blossom garden has a natural top. The rug in Desert oasis lies in folds.
- **Calmer movement.** The painted skies flow more slowly, the boat in Painted night takes its time, and lanterns and ducks drift gently. Lavender hills no longer sways so much.
- **The cat in Painted night is alive**: she breathes, turns her head a little and moves her tail softly.
- **River lights, Lavender hills and Wheat field have a softer sky**, in the same strokes as the rest of the picture. Wheat field has a moon at night.
- **New trees in Lantern lake.**
### Fixed
- **Scanned books were blank pages.** All of them open now, also ones you have already downloaded.
- **Houses moved a little in the painted backgrounds.** Buildings stand still now.
- **Camels flashed** in Desert oasis: each keeps its own load now.
- **Reflections**: they belong to what stands above them, in Rainy town and River lights. The trees and street lamps of River lights stand on the ground.
- **The Clock card on the Desktop**: every clock is round and in line, its symbol sits in the middle, and the names of the cities can be read.
- **The Control Centre turned see-through while you scrolled it.** What is behind it stays blurred now, and in Water its eight round buttons have a surface of their own, so that they are easy to see.
- **The arrows for larger and smaller**: they point inwards when a game, or a page on its own, is large already.
### Removed
- The swans in Drammen and the fish in Blossom garden.

## 3.7.1 — 2026-12-25
### Added
- **Damascus, a new living background.** The old city from a roof terrace: the Umayyad Mosque, the citadel and Mount Qasioun, by day, at sunset and at night. The flag of Syria waves, lanterns sway, jasmine falls, and a cat moves her tail now and then. A kite is up until dark.
- **Hidden valley**: a river winds through a mountain valley, with nobody about. An eagle circles over it by day.
- **Sunflower mill and Wheat field**, two more painted ones: a windmill that turns over a field of sunflowers, and a small train far behind the ripe wheat.
- **Something moves slowly in every city.** Small boats and swans in Drammen. In New York the ferry, a water taxi, cars on the bridge and an airship. Gulls fly until dark.
### Changed
- **Seven living backgrounds are painted anew**, much finer: Painted night, River lights, Lavender hills, Blossom garden, Firefly meadow, Desert oasis and Rainy town. The three painted night skies are made of single brush strokes now, with rolled-up swirls and stars in rings.
- **There are no people in any background.** They are quiet places somebody has just left.
- **Living backgrounds are sharper and run more smoothly.** Helium uses the fast graphics card if there are two, and keeps the movement smooth first when it has to save.
- **Read aloud speaks with Helium’s own sound on Windows**, with the voices of your PC.
### Fixed
- **Read aloud sounded hollow, like in a large room**, on some PCs. Pause and Stop did nothing there. Both work now.
- **Living backgrounds were blurry and stuttered** since 3.7.0 on some PCs.
- **In Water, the shape under the pointer** did not match the shape of what is chosen.
### Removed
- **Ocean coast.** Hidden valley has taken its place: if you had chosen it, you see the valley now.

## 3.7.0 — 2026-12-25
### Added
- **Free books in Library › Online.** Press Books and search by title or author, or look through a subject. They come from Project Gutenberg, the Internet Archive, Open Library, OAPEN and Wikisource. Download one and read it offline. Needs internet to search.
- **Documents and documentation pages look like real pages.** Each has a cover and an icon, the contents at the side, how long it takes to read, and coloured boxes for tips and warnings. Type / on an empty line to add anything.
- **Aa**: letters, size, width, line spacing and paper (white, cream, grey or black) for all your documents. ⛶ shows only the page.
- **Ribbon bookmarks.** Press 🔖 where you are reading. The ribbon has a small painting on it and stays with its words when the text above changes.
- **Eight paintings for covers and ribbons**: a night with a cat, sunflowers, a river, a meadow, a harbour, lavender, autumn and a wave.
- **Send a page to a friend.** Share… on a page gives a picture, its text, a web page, a PDF, or a Helium file that opens in their Helium with its pictures and the pages inside it.
- **Pages in the Library’s graph**, joined to the pages inside them.
- **Two cities in the snow: Drammen and New York.** By day, at sunset and at night. Turn on Follow the time of day to see all three. The river, the snow and the smoke move, and there are northern lights over Drammen.
- **Eight more living backgrounds**: Painted night, Sunflower field, River lights, Lavender hills, Ocean coast, Desert oasis, Blossom garden and Rainy town. Each is another picture in the light theme, and all of them move.
- **Games can be played large** (⤢), and the boards grow with the Widgets panel. Tic-tac-toe and Four in a row can be played by two people.
- **Share a portfolio like a card.** Share… on a portfolio or an entry shows a picture of it to copy or save, its text, a web page, a PDF, a document, or a Helium file that a friend opens in their own Helium. Entries marked “Only for you” stay out.
- **Two new stations.** Lo-fi hip hop: dusty boom-bap drums, chopped keys and a deep bass. Night forest: owls that call to each other over crickets and a soft wind.
### Changed
- **Living backgrounds are drawn in 4K** on a 4K screen. If your graphics card cannot keep up, Helium draws them a little smaller, as before.
- **Snowfall is drawn anew as Norwegian snowfall**: steep peaks round a still fjord, red cabins with lit windows and northern lights in the water. Norwegian morning in the light theme.
- **New hot-air balloons in Balloon lake.** Each has its own pattern, they turn slowly, and the burner lights now and then. The trees of Lantern lake have real shapes too.
- **Desktop cards scroll inside.** A small card has no scroll bar any more, only a soft edge where there is more.
- **Documentation can be shown as a gallery** of covers as well as in columns.
- **Markdown files read better**: tables, nested lists, ticks, code with colours and a Copy button.
- In a document, Export and Save as template are now under ⋯.
- **The background window opens at once.** Its small pictures come one after another.
### Fixed
- **Your name was still in Settings while Private was on.** It is hidden there now, and in the greeting.
- **The line and the corner to move and size a Desktop card scrolled away** with what was in it. They now stay at the top and in the corner, and the card stays at the pointer when you scroll while dragging it.
- **Side by side in Glass and Water** had a glass pill over the layouts, and the one under the pointer was not marked.
- **A stray letter in the Library’s bar**, left of a hint that did not fit.
- **Ticking a habit on the Desktop** made its card lose its place and its handles.
- **Portfolio was missing in the Dock** if you had changed your Dock before 3.6.0.
### Good to know
- Every book offered is free to keep in the USA, or made free by its publisher. Elsewhere an old book may still be in copyright.
- Some collections are slow or busy at times. The others are shown meanwhile, and Helium says which one did not answer.

## 3.6.0 — 2026-12-25
### Added
- **Portfolio, a new section.** Make as many portfolios as you like: one for each job, course or client. Fill them with entries that hold pictures, videos, links, files, dates, hours and skills, and drag them into order.
- **Show or share a portfolio.** Show it in the full window, or save it as one web page, a PDF or a document. Entries marked “Only for you” stay out.
- **R in Helium (Lab › R).** Write scripts, run them line by line with Ctrl + Enter, and see answers, plots and tables beside them. The built-in R is there from the start, works offline and cannot touch your files or the internet.
- **Or the R on your PC.** Helium finds it and asks you before it runs anything.
- **A console** with history and Tab completion, a list of your variables, tables you can sort, help pages, and plots you can save as PNG, SVG or PDF, or put on a card or your notes.
- **Sheets go to R and back**: read_sheet("name") reads one, write_sheet(table, "name") makes one.
- **Reports**: text and R code in one file (R Markdown). They become a document in your Library, a web page or a PDF.
- **R packages**, such as ggplot2. Installing needs internet and is off until you allow it. Once installed they work offline.
- **Three new living backgrounds.** Firefly meadow: grass in the wind, butterflies by day and fireflies under the moon. Snowfall: a cabin with lit windows among the firs and northern lights at night. Lantern lake: hot-air balloons by day and paper lanterns by night, over a village that is mirrored in the water.
- **Moving background: Smooth or Save power**, in Settings › Appearance.
### Changed
- **Everything is smoother.** Moving backgrounds are drawn in step with your screen, up to 60 times a second (it was 30, and uneven). Scrolling no longer waits for the page, and changing sections takes about half the work.
### Fixed
- **Pressing Esc while dragging broke drag and drop** until Helium was opened again. A drag now always ends, whatever ends it.
- **Files in Library › Code could be lost when the workspace lock was turned off.** Code saved while the lock was on stayed locked, and its key was thrown away. It is now opened first.
- **Glows in Under the sea and in the starry skies were cut off** in a small square. They now fade out.
- **The Private button could not be read** in the light theme with Glass or Water. It is red again.
- **Agenda, Tasks and Categories** beside the calendar jumped sideways and their names were off centre.
### Good to know
- The built-in R is webR 0.6.1 (R 4.6.0), a separate program under the GPL. It makes Helium’s download about 35 MB larger.
- Stop ends what R is doing. Your variables stay.

## 3.5.0 — 2026-12-24
### Added
- **29 kinds of graph in Sheets.** Lines with the mean of your replicates and a shaded spread, growth curves, dose–response, bars of means, dots, box and violin plots, pie, donut, radar, histograms, heatmaps, survival, volcano and more.
- **Error bars and margins of error** (SD, SEM, 95% confidence, range), fitted lines with their equation, one panel for each group, log axes, six sets of colours and marks for significance.
- **A Statistics tab in Sheets**: t tests, ANOVA with Tukey, Dunnett and others, Fisher’s exact test, chi-square, Mann–Whitney, Kruskal–Wallis, correlation, regression, EC50, growth rates, survival, principal components and sample size. Each answer comes in plain words, with what the test assumes. “Suggest a test” looks at your numbers first.
- **Plate reader files.** Name the wells of each strain, take off the blanks, and get a table with a column for each replicate.
- **One figure of all graphs**, lettered A, B, C, and pictures as large PNG or SVG.
- **Tables wherever you write**: notes, Life Notes, documents, notes beside a PDF, card and event descriptions. Tab moves on, right-click has the rest, and tables from Excel can be pasted.
- **Bytecode in Library › Code.** See what your Luau, Python or Rust becomes, with each instruction explained. Your code is compiled, never run.
- **A new living background: Under the sea.** Fish and sunlight by day, glowing jellyfish at night.
- **A new weather card**, with the sky as it is there now: stars, sun, clouds, rain, snow and storms. It shows 24 hours, 10 days, wind, sunset, UV and more. Settings › Online can keep the sky still or turn it off.
- **Widgets your way.** Pull the panel’s left side to make it wider. In Edit, drag widgets, pull a corner to size them, remove them and add them back.
- **Seaside lo-fi**, a new station: fingerpicked guitar, a slow beat and waves coming in.
### Changed
- **Internet can download any file.** It goes into your Downloads folder. PDF, EPUB and text still go into your Library. Helium asks first when the file is a program.
- **The gas of Night sky drifts slowly** past the stars.
- The hours and places of the weather are dragged like on a phone, glide, and spring back at the end. Their scroll bar is gone.
- A sheet can have 12 graphs (it was 6).
### Fixed
- The coloured dots beside events in Widgets were stretched.
- On a Mac, a download from Internet could fail without a message.
### Good to know
- Statistics are worked out by Helium itself and were compared with R. For something that will be published, check the important ones in the program your field uses.
- Running real R code is planned for 3.6.0.

## 3.4.2 — 2026-12-24
### Added
- **A sheet’s chart draws itself** from your numbers and grows as you add rows. Selecting cells is only needed to chart some of them, and you can also write them in a box, such as A1:D9.
- **Point at a chart to read its values.** The charted cells have a dashed frame, and each column’s letter has the colour of its line.
- **Choose the bottom axis**, make each row a line instead of each column, and name the side axis.
- **Pick whole columns and rows** by their letter or number, everything with Ctrl + A, and hide the chart to see more of the sheet.
### Fixed
- **Charts counted empty cells.** They listed empty columns, stopped halfway across, and treated numbers along the bottom as words.
- **A first column of plain numbers was missing from the chart.** It is now drawn too, unless it can be the bottom axis (it has a heading, or its numbers only go up).
- The names no longer lie over the lines, a growth curve has steps between 1 and 10, and pressing Chart this on empty cells no longer takes the chart away.
### Changed
- **Charts are larger and have your theme’s colours.** As a picture they are still dark on white. The four picture buttons are one menu, Picture.
- **The moving background never stops.** It used to wait while you scrolled, pressed something or had a panel open. Now it goes on through all of that, and also behind Mission Control, in other sections (Glass and Water) and when you click another program. Videos do the same.
- It rests only when nobody can see it (Helium minimised, or something filling the screen in Stage) or with “Less motion”.
### Good to know
- It uses a little more power than before, because it also runs while another program is in front. A background that stands still uses none.

## 3.4.1 — 2026-12-23
### Added
- **A fifth living background: Twinkling stars.** A clear sky where every star flares and fades in its own time.
- **Blur sliders** in Desktop › Background: one for the background itself, one for how blurred it is behind cards, bars and menus. Both go down to none.
- **A video as your background** (MP4 or WebM, without sound), and GIFs that move in every look. They stand still when Helium is not in front.
- **Your day** in Widgets, beside the computer’s rings: tasks done today, minutes of focus and habits.
### Changed
- **The living backgrounds are redrawn at your screen’s full resolution.** Night sky has sharp stars and a Milky Way, Aurora has fine rays over hills, Tide has a moon over crisp waves, Drift is folds of silk. The choice of background shows real pictures of them.
- **The light theme has background colours of its own**, clear instead of pale. In place of Night sky it has **Above the clouds**: a morning sun over a drifting sea of clouds.
- **Scrolling past the end is one soft movement.** It no longer jumps when you keep turning the wheel, and nothing slides over the top bar.
- **Switches glide** from side to side everywhere, also when their page is drawn again.
- Glass and Water take far less work to draw, most of all while scrolling.
- The weather is above the sound mixer in Widgets. The battery says “Charging” instead of showing a lightning sign.
- The computer’s rings turn to their new values, and panels are only drawn again when something in them changed.
### Fixed
- **Cards jittered in Water**: their shapes were drawn separately from the words on them and came after them.
- **Everything in Water, and the living backgrounds, were drawn at 40% of the screen’s resolution** on every computer. A check meant for very slow ones always answered yes.
### Good to know
- How smooth it is has been measured on Linux without a graphics card, not on Windows.
- A background video uses more power than a picture.

## 3.4.0 — 2026-12-23
### Added
- **The Vault is a folder you can see.** It is called *Helium Vault* and is wherever you choose (Documents to start with). Each file in it is encrypted and looks like `Notes.txt.hwvault`. Double-click one and Helium asks for the vault password, then shows it.
- **Write inside the Vault**: New text file and New document. They are encrypted each time they save, by themselves. Nothing readable is written to the disk.
- **Delete the original after adding a file.** Helium encrypts it, reads the encrypted copy back to check it, and then asks. The original does not go to the Recycle Bin.
- **Hide the names in the Vault’s folder**, or move the Vault to another folder or drive.
- **Switches for the computer** in the Control Centre and Widgets: Wi-Fi, Bluetooth, airplane mode, sound, the microphone, brightness, keep awake, Windows dark mode, lock and screen off. The **sound mixer** has a slider for each program.
- **New widgets**: a Mac-style clock with six faces, the date, the month, Next up, battery and computer rings, and world clocks. **Edit** at the top of Widgets chooses which show and in what order. The clock, the switches and the mixer can also be cards on the Desktop.
- **Your name in the greeting** (Settings › Appearance › Your name), and under it **a line from history** that changes each day. Click it for another. Each says where it is from, or “attributed” when nobody can show who said it.
- **Drag an empty part of a page to scroll it**, with a glide when you let go. On the Notes space and other places where dragging used to select, hold Shift to select.
### Changed
- **Glass and Water now change the whole app**: every section, menu, window, button, switch, tick box, list and text box, down to the smallest pop-up. Glass has soft frost and rounded corners. Water has clear capsules with bright rims, and its switches turn into a lens while you hold them.
- The look called Current is now called **Helium**.
- The highlight in the bars slides to what you press, and menus and windows close softly.
- **F11 keeps the bar at the top**, with a button in it to leave. Settings › App › Bar in full screen can hide it until the pointer touches the top edge.
- “Move to the Vault” in the Library now tells you that the file on your PC it was added from is still there.
### Fixed
- **Full screen took the look with it**: the bar was gone and an empty strip was left.
- In Water, the edges of cards showed through the bar at the top while scrolling.
- Lab › API could show the word “null”.
- A locked file (`.hwlock`) is read back and checked before it counts as made.
### Removed
- The ripples in Water.
### Good to know
- **Your old Vault moves into the new folder** the first time you unlock it. Every file is checked. The old copies are kept until you delete them in the Vault.
- The Vault in this version cannot be opened by 3.3.2 or older.
- The switches, the mixer and double-clicking a Vault file have not been tried on a Windows computer or a Mac yet.
- Some monitors change brightness only after DDC/CI is turned on in their own menu.
- On a Mac there is no Bluetooth, brightness or mixer, because macOS gives apps no public way to change them.

## 3.3.2 — 2026-12-23
### Added
- **Three looks: Current, Glass and Water** (Settings › Appearance › Look). Glass makes the bars, menus, windows and Desktop cards see-through. Water does the same, bends the background at the edges like a droplet, and ripples where you point and press. Pages you read and write on stay solid. **How clear** sets how much shows through. You stay on Current until you pick another.
- **Living wallpapers**: Aurora, Tide, Drift and Night sky (Desktop › Background). They move slowly and can follow the time of day. They stand still when Helium is not in front.
- **Put the Desktop’s cards anywhere.** Drag a card by its top line, or pull its corner to resize it. The others make room. Right-click a card for the same with the keyboard.
- **A smarter Dock**: numbers for what is due and what there is to study, a dot under what is open, recent items on right-click, and icons you can drag into another order or pull off. In the other sections it comes up from the bottom edge of the window.
- **Folders fan out** from the Dock, or open as a grid.
- **Control Centre** (Q, or the button at the top right): Private, notifications, full screen, wallpaper, focus timer, music and volume, theme and look, and shortcuts to the tools.
- **Mission Control** (F3): every section as a small picture. Click one, or press its number.
- **Quick Look**: point at a file, paper, note or card and press Space to see what is in it without opening it.
- **Task Manager** in Widgets › Tools, the Control Centre and Ctrl + K (Activity Monitor on a Mac).
### Changed
- **Programs’ icons are sharp**, and no longer carry the shortcut arrow. The ones you have are read again the first time this version starts.
- A soft bounce at the end of a scroll, scroll bars that fade away (Settings can keep them), windows that grow out of what you pressed, and sections that slide in from their side. “Less motion” turns all of it off.
- Both search boxes on the Desktop have the same magnifying glass.
- A message at the bottom stands above the Dock instead of on it.
### Fixed
- **The buttons of the event, task and card window ran over its edge** when all six were showing.
- The Dock’s first suggestions could include programs that were inside a folder.
### Good to know
- The new look, the icons and Task Manager have not been tried on a Windows computer or a Mac yet.
- In Water, pop-up windows, menus and the Dock have the shine and a ring where you press, but do not bend what is behind them.
- The Dock does not come up over a web page or in split view.

## 3.3.1 — 2026-12-23
### Added
- **Split view: up to four sections side by side in the one window.** Drag Desktop, Calendar, Projects and the others from the bar at the top: to a side for a half, to a corner for a quarter, or onto one of the boxes that appear for another layout. Or press the split button at the top (Ctrl + \). Drag the line between two parts to resize them. What you change in one part shows in the others.
- **Saved layouts.** Keep a split under a name and open it again with one press.
- **Notes beside a PDF.** Open a Life Note next to the pages. Select text and press **To notes** to add it with its page number; pressing the page number goes back to that page.
- **A real browser bar** in Internet, Lab › Online and Library › Browser: address and search, back, forward, reload, new tabs, and “keep this page as a site”. Open tabs are not saved when Helium closes.
- **Pop-ups are blocked**, and the bar says so. For each site you can open one anyway, or let that site open them in new tabs.
- **Downloads list**: what is running, done or failed, with Stop, Open and Try again. PDF, EPUB and text files you save from a web page go into your Library.
- **A Dock on the Desktop**, with the sections and the programs you keep there. Icons grow under the pointer. Turn it off, or parts of it, in Customise.
- **Icons you choose** for programs, web apps, files and folders on the Desktop: a picture, a colour, letters or an emoji. Right-click › Change icon.
- **A new lo-fi station: Jazz café lo-fi.** Walking bass, brushed drums, a quiet café around you.
### Changed
- **Watch is now called Internet.** Your sites, collections and sign-ins are as you left them.
- **The Desktop has a new look**: frosted cards, coloured icons, a big clock and a soft background. Every card, button and the web search are still there. Solid, Glass and Outline are in Customise; a look you had chosen stays.
- **View in Library opens inside Helium**, in Library › Browser, instead of a separate window. So do web searches with “Show results here”.
- Tick boxes and round buttons are drawn to match the app.
- Sections, menus and dialogs move more softly. Settings › Motion turns this off.
- Search, Private and music are at the right of the top bar in every section.
- The Low priority label is teal, so it no longer looks like the card behind it.
### Fixed
- **Papers from PubMed Central would not download.** Their usual links stopped working, so Helium now fetches the article from PubMed Central’s own copy first, then tries the other free copies. If all fail, the row says why.
- A download that took longer than 20 seconds was cut off.
- **“Can’t reach this page” in Internet.** On Windows, a video player inside a page could be sent to an address that does not exist as soon as it made a sound. Pop-ups could also replace the page you were on.
- **Typing in Library › Code opened Widgets, Reminders and other panels.** Letters typed in the editor now stay in it.
- **The character choices were hidden** while the character was off. The list, your own picture, VRM and Live2D are always there now, and picking one turns it on.
- While Private is on, messages said only “Notification”, even when something had failed. They now say what happened, with names, addresses and file names covered. At Strict they still say only “Notification”.
- A card on screen when you turned Private on stayed blank after you turned it off.
### Good to know
- Internet can be open in one part of a split at a time.
- The Windows fix for “Can’t reach this page” is worked out from the code and has not been tried on a Windows computer yet.

## 3.3.0 — 2026-12-23
### Added
- **Claude can edit almost everything in Helium**, through the MCP button. It can now read, add, change and delete events, tasks, categories, reminders and alarms; projects, boards, lists, cards and milestones; documentation pages, Library documents, Life Notes, sticky notes and the Lab notebook; sheets, flashcards, habits, templates, Lab plates and timers; Desktop icons, music links and ordinary settings.
- On a card it can use every drop-down list (list, priority, category, milestone, repeat, reminder), the checklist, dates and colours.
- It can write with headings, lists, tick boxes, tables, links and code, add to a text, or change a few words in place and leave the formatting and pictures alone.
- **You see it first.** Helium shows what would change, old value to new value, and you press Allow or Deny. One question can cover a whole list, such as a new project with its boards and cards. **Allow for 30 minutes** lets Claude work without asking each time; deleting always asks.
- A new permission level, **Edit**, for each area, and one row that sets them all. What you allowed before stays as it was until you pick a level again.
- **The version is shown at the top of Settings**, with a button to copy it.
### Changed
- A question from Claude waits until you close the window you are working in, starts on Deny, and closes by itself after about two minutes without changing anything.
### Fixed
- **Mac:** the section buttons (Desktop, Calendar, Projects…) were squeezed and lay over the calendar's buttons and the Library's tabs. The red, yellow and green buttons now sit in the middle of the top bar.
- On narrower windows, and with a larger Size in Settings, parts of the top bar lay over each other. They now draw in together.
- Undo brings back a template you removed.
### Good to know
- Claude still cannot see or change Watch, the Vault, the lock, passwords, Gmail, anything Sensitive or on your streaming hide-list, its own permissions, or any setting that goes online.
- Undo does not cover settings or music links.
- The Mac fix has not been looked at on a real Mac yet.

## 3.2.0 — 2026-12-22
### Added
- **Helium updates itself.** Settings › Updates finds a new version on GitHub, downloads it, checks that it is really from Helium U Studios, makes a backup, puts it in place and opens again. Your data stays.
- Helium asks once whether it may look for a new version once a day. Until you say yes, it only looks when you press the button. Needs internet.
### Changed
- The Windows setup can replace the assistant helper (`helium-mcp.exe`) while Claude is using it.
### Good to know
- You need to install this version yourself one last time. After that, Helium does it.
- The Linux .deb is still updated by installing the new package.

## 3.1.1 — 2026-12-22
### Added
- The mouse wheel now steps through a project's sections (Overview, Boards, Documentation, Backlog, Roadmap), as it does on the other bars.
### Fixed
- The mouse wheel over the top bar skipped **Watch**. It now stops on every section, and scrolling past Watch does not open a website.
- Leaving Watch while a site was still opening could leave that site showing over the next section.

## 3.1.0 (the first version for everyone) — 2026-12-22
### Added
- **Helium Workspace can be downloaded for Windows, Mac and Linux.** The Mac and Linux versions are new and have had little use so far: please report what goes wrong.
- **Projects** replaces Boards. Each workspace is a project with five sections: **Overview, Boards, Documentation, Backlog, Roadmap**.
- **Documentation**: page cards with banners, and pages with headings, checklists, tables, pictures and code. Pages can hold pages, link to cards, start from a template, and be exported as Markdown or one web page.
- **Backlog**: every card of a project in one table. **Roadmap**: milestones and phases on a timeline, also in your Calendar.
- The licences of the open-source parts Helium is built from, in THIRD-PARTY.txt beside the app.
- **The source is public**, under the MIT licence, in the same place as the downloads.
### Changed
- A new copy starts with a short welcome note in Life Notes. Notes you already have are not touched.
- The data file is version 9. The old file is kept as `calendar-data.v8.backup.json`.

## 3.1.0-alpha.3 (MIT licence) — 2026-12-21
### Added
- Helium Workspace is now under the MIT licence, held by Helium U Studios. The text is in LICENSE.

## 3.1.0-alpha.2 (ready for Windows, Mac and Linux downloads) — 2026-12-21
### Added
- Linux packages: an AppImage that runs on most systems, and a .deb for Ubuntu and Debian.
### Removed
- The Desktop no longer lists programs it did not find. What is on the computer is added; anything else you can add with + Program.
### Changed
- The app carries its page in a compact form, without the working files it is made from.
- On Linux the first-run question and the setting say "when you log in" instead of "with Windows".
- Examples shown in the app and the guides use made-up names.

## 3.1.0-alpha.1 (3.1 test 1: Boards becomes Projects) — 2026-12-21
### Added
- **Projects** replaces Boards. Each of your workspaces is now a project, with the same boards and cards, and five sections along the top: **Overview, Boards, Documentation, Backlog, Roadmap**.
- **Documentation**: page cards in columns you name, like Trello, each with a banner, a title, a description and what is inside it. Drag them, or use Alt + arrows. Open one to write.
- **Writing a page**: headings, lists, **checklists**, **tables** (Tab moves along and adds a row), **pictures** in three widths, code blocks, links to other pages, dictation and read aloud. Pasting from Google Docs or Word keeps headings, lists, tables, bold and italic.
- **Pages inside pages**, shown as a tree in the side bar. Drag to rearrange.
- **Cards and pages know about each other**: link cards to a page, make a card from the text you selected, and see on the card which pages it is in.
- **Templates for pages**: game design document, feature spec, devlog, decision record, bug report, meeting notes, and any page of your own saved as one.
- **Export** a page as Markdown or as one web page with its pictures in it, or a whole project's documentation as one Markdown file.
- **Backlog**: every card of the project in one table. Sort, filter, add, and change the list, priority or milestone in place.
- **Roadmap**: milestones on a timeline, with a dot for each dated card. A milestone is also in your Calendar (marked ◆). Give it a start and an end and it is drawn as a phase.
- **Overview**: how much is done, what is late, what is due this week, the next milestone, and the pages changed last.
- Project pages are in Ctrl + K, the backups, "Export everything", the workspace lock, Stream privacy (Sensitive and the hide-list) and the Desktop's pins. Assistants can read them only if you turn on **Project documentation** for them; it is off.
### Changed
- The data file is now version 9 (it gains the pages). The old file is kept as `calendar-data.v8.backup.json`. An older Helium opens a version 9 file without changing it.
- A new workspace is now "New project", and starts with one board.
- In a card's window, the code-folder field is now called **VS Code project**, so it is not confused with the project the card is in. The code folders themselves are unchanged.
- Helium no longer tidies its pictures folder while the data is open read-only.
### Fixed
- **Library documents: "Link to item" did nothing** when more than one item matched and you picked from the list. The text was redrawn behind the list, so the link went nowhere.
- The source zip could not build a complete app: the code editor, PDF reader, 3D character viewer, the patched speech library and the Luau types were missing from it. They are back.

## 3.0.1-alpha.6 (3.0.1 test 5b: full screen fixed, Stage made borderless, the ambient sounds rebuilt) — 2026-12-20
### Fixed
- **Unticking an ambient sound now stops it.** It had been editing a copy of the mix that nothing
  read any more: the mix is cleaned into a *new* object every time it is looked at, and the Widgets
  card had kept hold of the one it was drawn with — pressing Play replaced it. The volume sliders,
  the main volume and the stop-after timer were stale in the same way.
- **Unticking the last ambient sound now stops the mixer**, instead of leaving it running silently
  and holding the sound device open.
- **F11 works again.** It had been dead since the first site tab of a session — Watch, Lab › Online
  or Library › Browser. A site tab is a second webview in the same window, and from that moment
  Tauri would not hand `toggle_fullscreen` the window it asked for, so the command failed and the
  page threw the error away (decision 040).
- **Seven other things were broken by the same lookup**, all of them once a site tab existed:
  - an alarm no longer brought the window up over everything, and dismissing it did not clear the
    taskbar flash
  - the tray's **Show Helium Workspace** did nothing
  - **quick capture** (Ctrl + Alt + H) did nothing
  - the theme and the zoom in Settings stopped being applied to the window
  - locking (Ctrl + Shift + L) did not reload the page into the lock screen
### Changed
- **The ambient sounds were rebuilt and sound much better.** Three things were wrong with them:
  - every layer was **hard-clipped**, which is distortion rather than loudness — that was most of
    the harshness. Layers are scaled now, and nothing clips.
  - they were **one six-second mono loop**, so the drips and crackles came round every six seconds
    and the ear locked on to it. Each sound is now built from two or three **stereo** layers of
    13, 15, 17, 19 and 21 seconds, lengths that share no factors, so the pattern does not come
    round for minutes. Each layer also starts at a different point, so two sounds switched on
    together do not begin in step.
  - the ingredients were too plain. **Rain** has a hiss, a body underneath and drops that *ring*
    like water rather than ticking; **wind** moves under two slow modulations at rates that never
    fall into step, with a thin whistle over the top; **waves** follow a real swell — a slow gather
    and a quicker break, every wave a different length — with foam on the break, instead of a sine
    that sounded like a siren; **fire** has a bed, a quiet mid hiss and crackles of varying size.
  - `node scripts/ambient-preview.mjs` writes the sounds to .wav files, so they can be listened to
    without building the app.
- **Full screen now actually looks full screen.** On Windows and Linux the window has no system
  frame — the page draws its own title bar — so F11 used to gain only the strip the taskbar sat on.
  The title bar is now hidden in full screen, and a **Leave full screen (F11)** button sits in the
  top-right corner, because the title bar carries the only close button there is.
- **Stage is borderless on every site surface**: Watch, Lab › Online and Library › Browser, and for
  your own videos and the YouTube player. Stage now puts the window full screen as well as hiding
  the app, and remembers whether you were already in full screen, so leaving Stage does not drop
  you out of an F11 you chose yourself.

## 3.0.1-alpha.5 (3.0.1 test 5: Gene forensics, Galaxy, the trait table made safe) — 2026-12-20
### Added
- **Lab › Gene forensics**, a new section with five tools, all of them offline:
  - **Sequence map** — where 36 restriction enzymes cut, drawn as a map (a line, or a ring for a
    plasmid) with the reading frames under it, plus a **virtual digest** read the way a gel is
    (largest band first), and the two lists you clone with: the enzymes that cut exactly once and
    the ones that do not cut at all.
  - **Primers** — PCR primer pairs for a region, matched in melting temperature (nearest
    neighbour, 500 nM primer and 50 mM Na⁺), with the product length and a one-press copy ready to
    paste into an order form.
  - **CRISPR guides** — every guide RNA beside a PAM on either strand, for SpCas9, SaCas9 or
    Cas12a, scored on GC, poly-T runs, self-complementarity and how often its seed turns up
    elsewhere in the same sequence.
  - **Align** — two sequences lined up end to end (Needleman–Wunsch) or by their best shared
    stretch (Smith–Waterman), with identity, gaps and the alignment itself 60 columns a block.
  - **STR profiles** — two profiles compared locus by locus, with match, exclusion or
    inconclusive; mixtures pointed out where a locus has more than two alleles; sex from
    amelogenin, which is never counted as a comparison locus.
- **The Galaxy servers** to start from in Lab › Online, in a group of their own: Galaxy Europe, the
  Galaxy annotation server, Galaxy US and the Galaxy Training Network. Two of them are in Library ›
  Browser under Reference and learning. They open in a tab inside Helium and keep their sign-in
  (needs internet).
- **Check the NCBI connection** in Sequence ID's side panel: tries the whole BLAST chain for real —
  reach NCBI, submit a short test query, ask how it is getting on, fetch a taxonomy — and reports
  each step with what happened and how long it took. A half-working connection (BLAST fine,
  taxonomy blocked) shows as exactly that.
### Changed
- **The trait table opens read-only** (decision 039). A switch at the top, "Enable editing", turns
  editing on for that session; it is off again next launch. Export is always there. A right-click
  menu offers the switch, "Reset everything to the built-in values" (with an Undo in its toast) and
  "Export my changes…".
- **Trait data checked against EUCAST and the standard references** (20 Dec 2026): *Streptococcus*
  now carries Lancefield group D as well (*S. gallolyticus*/*bovis*); *Streptococcus* and
  *Enterococcus* gained intrinsic fusidic acid, *Enterococcus* clindamycin, and *Citrobacter*
  ampicillin (AmpC); *Lactobacillus* has a note on intrinsic vancomycin resistance, deliberately
  not scored because about four species in five carry it — below EUCAST's bar. The sources are
  named at the top of `web/traits.js`.
### Fixed
- **The trait table could not be scrolled.** It was the one Lab page with no scroller, so past the
  window's height the list was simply clipped and the lower genera could not be reached.
- **A genus could not be clicked shut again, only open.** Same cause: the name of a genus low in
  the list was out of reach, and a trait click threw the page back to the top because the handlers
  redrew without keeping the scroll position.
- **A stray click on the trait table changed a reference value** with nothing to say it had, which
  is what the read-only switch above is for.

## 3.0.1-alpha.4 (3.0.1 test 4: drop anywhere, every sequence format, NCBI's result views) — 2026-12-20
### Added
- **Drop any file anywhere** and it is kept in the Library (shelf by type, or the shelf shown). On the
  Desktop it also gets an icon where it was dropped; on a Watch, Lab › Online or Library › Browser
  page Rust takes the drop. Big files go over in parts, so there is no longer a 1 GB limit on
  dragging. Library files have **Show in folder**.
- **Every common sequence format** in Sequence ID, the Lab's sequence box and the Library's view:
  FASTA of any extension and PIR, FASTQ (pasted too), GenBank, EMBL, Clustal, Stockholm, NEXUS,
  PHYLIP, GFF3, SAM, tab-separated, bare letters, AB1/SCF traces, SnapGene, and gzipped files.
  Checked against Biopython's readings of the same files. Reads show their mean quality, with an
  offered **Trim low-quality ends** (Q20). A protein sequence is pointed out rather than refused
  as "not a DNA letter". Library sequence files have **Use in Sequence ID**.
- **NCBI's four result views** in Sequence ID: Descriptions (Max and Total score, Query cover,
  E value, Per. ident, Acc. len, Accession), Graphic summary, Alignments and Taxonomy (Lineage and
  Organism). Alignment text is kept per search in `seqid-cache/` (the newest 40), not in the data
  file.
### Changed
- The wait for NCBI reads in hours, minutes and seconds with the clock time (and the day when not
  today), plus NCBI's own estimate. The first check is after NCBI's estimate or five minutes,
  whichever is sooner, then every minute: an hour-long estimate no longer means an hour's wait.
- Every notification has a message: one-off reminders say when they were due, all-day ones say
  "Today", and the generic notice while Private is on says something happened (and nothing else).
  A blank title or message is filled in by Rust as a last resort.
### Fixed
- A file dropped on the Desktop was swallowed and kept nowhere.
- A Library file whose name had two dots in a row (`report..final.pdf`) was stored under a name
  Helium then refused to open. Names are now cleaned of them.
- Pasting FASTQ into Sequence ID said “"@" is not a DNA or RNA letter.”

## 3.0.1-alpha.3 (3.0.1 test 3: browser panels, more sites, Chess) — 2026-12-20
### Added
- **Chess** in Widgets › Games › Board: against the computer (Easy, Medium, Hard) or two players on
  one computer, with every rule (castling, en passant, promotion, check and mate, stalemate, the
  fifty-move rule, threefold repetition, too little to mate), Undo, Flip, Copy as PGN, keyboard play,
  and results kept per level. The computer thinks in a Web Worker, so the page never waits on it.
- **Many more sites to start with** in Lab › Online (25, in five groups) and Library › Browser (22, in
  five groups), also offered whenever you press + Site.
### Changed
- **Lab › Online and Library › Browser have Watch's side panel**: their collections and sites with
  each site's state, + Site, + Collection and the Tabs tools, in place of the one-tool list and the
  Library's shelves.
- The site and collection limits (48 and 12) now count for each of Watch, the Lab and the Library on
  its own, rather than for all three together.
### Fixed
- An offered site already added in one of Watch, the Lab or the Library showed as added (✓) and could
  not be added in the others (PubMed is offered in both the Lab and the Library).

## 3.0.1-alpha.2 (3.0.1 test 2: strip fixes) — 2026-12-19
### Fixed
- **Lab: the tools now sit one under another in the side panel**, as 3.0.1 test 1 meant them to.
  The list had no styling of its own, so it was drawn as the title bar's pill strip, ran wider than
  the panel, and the whole panel (Timers, Notebook and all) slid sideways when you scrolled or
  clicked a tool near the edge. The side panel can no longer scroll sideways at all.
- **Library: the mouse wheel over the tabs now reaches Browser.** The wheel's list of tabs was
  written before Browser existed and skipped it; it now follows the tabs on the strip, so a tab
  added later cannot be left out again.
- **Library and Lab: the strip's edge fade now covers Browser.** When the strip and the hint beside
  it ("Kept on this computer…") had to share too little room, both shrank: hiding the hint gave the
  strip room, the next redraw put the hint back, and the strip was left squeezed with Browser cut
  off and no fade. The strip now keeps its own width and the hint gives way first (it shortens with
  "…" on one line, and goes when the strip itself does not fit); past the bar's width the strip
  scrolls with the fade, and stays that way across redraws.

## 3.0.1-alpha.1 (3.0.1 test 1: the Lab update, part one) — 2026-12-19
### Added
- **The Lab now has sections.** The strip in the title bar holds the sections; the tools of the
  section showing sit in the side panel, one under another, so a tool's name is never cut off.
  - **Forensic Microbiology:** Sequence ID, Sequences, Colonies, ID key, API strips, Dilutions, Timers.
  - **Bench:** Notebook.
  - **Online:** Lab sites (below).
  - ↑ ↓ move between the tools, the wheel steps the sections, and every old link into a tool
    (`goLab('api')` and the like) still lands on it, in its section.
- **Lab › Online › Lab sites** and **Library › Browser**: the browser that Watch uses, in two more
  places. Each keeps **its own collections and its own sites**; sign-ins, cookies and the tab cap are
  shared, so signing in to a site in the Lab signs you in in Watch too. Needs internet; the rest of
  Helium does not.
  - An empty Lab or Library browser **offers sites to start with**, one press each: GeneCards,
    EzBioCloud, PathBank, NCBI, PubMed, BioStudies, VFDB, LPSN in the Lab; Google Scholar, PubMed,
    the Internet Archive and Project Gutenberg in the Library. Nothing is preset, and nothing is
    contacted until you open it.
  - Leaving the tool or the section **hides** the site's tab and keeps it loaded, as Watch does.
- **Sequence ID says when a genus is not in the trait table.** If BLAST's matches include a genus
  Helium holds no traits for (the table has 41 genera), a line above the results names it, says
  which of your ticks could not be used for it, and says its place in the ranking rests on the
  sequence alone. Until now those ticks silently counted for nothing.
- **Sequence ID says when 16S cannot separate the top species.** Four groups are known not to be
  resolvable by a 16S sequence: *Escherichia* and *Shigella*, the *Bacillus cereus* group, the
  *Streptococcus mitis* group (which holds *S. pneumoniae*) and the *Enterobacter cloacae* complex.
  When the species in contention fall inside one, a warning names them and names what can decide
  (tests, another gene, or whole-genome comparison), and the top species is **not** shown as High
  confidence unless an API strip separated them. The list of groups is deliberately short and is
  marked in the code as needing the department's review.
- **Sequence ID checks the read before anything is sent.** Three warnings on the run page:
  - under 400 bases, "too short to identify reliably" (nothing is said between 400 and 1,200, or above);
  - over 2% ambiguous bases (anything that is not A, C, G or T), with the count and the percentage;
  - a primer still attached at either end — 27F, 341F, 515F, 805R, 806R or 1492R, forwards or
    reverse-complemented, allowing two wrong bases — with a **Trim** button that says exactly how
    many bases would go. Nothing is trimmed on its own: you press it, and Undo (or "Put the primers
    back") returns the read as pasted. What was pasted is kept with the run.
  The published primer sequences are marked in the code as needing a check against the primers the
  department actually uses.
- **Lab › Trait table**: the genus traits Sequence ID scores your ticks against are now yours to
  extend. Add a genus and set its Gram stain, shape, arrangement, oxygen, motility, catalase,
  oxidase, spores, acid-fast, lactose, coagulase, Lancefield group, colony colour, the four
  tolerances and its intrinsic resistance, with a note saying where the values came from. A trait
  can hold one value, several (any of them is typical), **Variable**, or nothing at all.
  - A genus you add is scored exactly like a built-in one.
  - A built-in genus can be **changed** and the change **undone**; built-ins can never be deleted.
  - **Export** writes your entries (not the built-ins) as JSON; **Import** reads them back, says what
    the file holds and what it would replace before anything is kept, and drops anything it does not
    recognise. Nothing in an imported file can add a key or a value Helium does not know.
  - This is the answer to the trait table being a 41-genus teaching subset: rather than ship values
    whose licensing is unresolved, you enter what you are entitled to use, and a department can
    build its own table over time.
- **Chimera check** under a Sequence ID result: "Check for a chimera" splits the read in half,
  searches each half on its own, and compares the genus each one names. Halves that disagree are
  flagged — the read may be chimeric, or the culture mixed — with what to do about it. Halves that
  agree are reported as not ruling a chimera out. Needs 600+ bases, costs two more searches, and
  says so before sending. Kept with the run, so it survives leaving the page.
- **A second marker gene** on a Sequence ID run: paste an *rpoB*, *gyrB*, *tuf*, ITS or other read
  and it is searched against the general database (NCBI has none for these genes) and shown beside
  the 16S result, with whether the two agree. The two are **not** combined into one score: the
  weights for that have not been calibrated, and the app says so rather than inventing them.
- **Calibration harness** (`test/calibration.test.js`, `test/fixtures/calibration.json`): drop in
  isolates with a known answer and it reports genus and species top-1 and top-3 accuracy, and which
  cases were missed. Empty until the department supplies cases; it asserts no threshold, because a
  threshold invented before the data would only be a number chosen to pass.
### Changed
- The Lab's tool strip moved out of the title bar into the side panel (it used to cut off the last
  tool's name). The title bar keeps the sections.
### Fixed
- The Watch side panel showed a stale dot and word for a tab that went to sleep **by itself** — when
  the open-tab cap slept the tab used longest ago, or auto-sleep did. The tabs row was redrawn but
  the panel was not. Noticed because Lab and Library tabs now count towards the same cap.

## 3.0.0-alpha.3 (3.0 test 3: the MCP button) — 2026-12-19
### Added
- **MCP button** at the bottom left of the side bar, as in Roblox Studio. Its dot and word always show where Assistants stands: **Off** (grey), **On** (amber, waiting for Claude), **Connected** (green, Claude has helium-mcp running), **Asking** (amber, pulsing: a question waits for your Allow or Deny), or **Problem**.
- Pressing it opens the **Assistants panel** above it:
  - **Turn on / Turn off** at the top, with a line saying what is happening (“Last used at 14:52”).
  - **Connect:** numbered steps for Claude Desktop and Claude Code, each with the exact lines and a Copy button. The paths in them are covered while Private is on; Copy still copies the real lines.
  - **Permissions:** Off / Read / Read and add for each area, and what is never shared.
  - **Activity:** what Claude asked for since Helium started, and whether you allowed or denied it.
  - ← → move between the tabs; Esc or a click outside closes it.
- Settings › Assistants has an **Open the MCP panel** button; everything else there is unchanged.

## 3.0.0-alpha.2 (3.0 test 2: Assistants — connect Claude) — 2026-12-19
### Added
- **Assistants** (decision 036; Settings › Assistants, off by default): lets **Claude Desktop** or **Claude Code** read, and with your Allow add to, parts of Helium.
  - Each area is Off, Read, or Read and add: Calendar events, Tasks, Boards and cards (read), Sticky notes and Life Notes, the Library list (read; titles, not files).
  - **Every addition asks first:** “An assistant (Claude) wants to add this task? …” with **Allow / Deny**. Nothing is added on Deny. Added things can be undone (Ctrl+Z). Claude cannot edit or delete anything.
  - **Never shared**, whatever is turned on and whether or not Private is on: anything Sensitive, anything on the streaming hide-list (containers, items and word rules), locked notes, the Vault, passwords and file paths. A hidden note asked for by id answers the same as one that does not exist.
  - While Helium is locked Claude is told “locked”. Settings shows what Claude asked for since Helium started.
  - **Set up Claude:** Settings › Assistants › Copy the set-up lines, paste into Claude Desktop's config file (Settings › Developer › Edit Config), restart Claude.
  - How it connects: Claude starts `helium-mcp` (shipped in `mcp/`), which holds no data and talks to the running Helium on 127.0.0.1 with a random token kept in `mcp.json` in your data folder. Nothing listens beyond this computer, and nothing listens at all while Assistants is off. What Claude reads does go to Anthropic as part of your chat: that is the “needs internet” part, and it is Claude's, not Helium's.
- ChatGPT is not in this version: it connects only to servers on the internet, never to a program on this computer.

## 3.0.0-alpha.1 (3.0 test 1: streaming hide-list, fixes from 2.9 test 4) — 2026-12-19
3.0 holds everything in 2.9 (2.9.0 was not released separately).

### Added
- **Streaming hide-list** (decision 035): things you choose are **not drawn at all** while Private is on: no row, no bar, no count, not in Ctrl+K, the Desktop, totals, the graph or the year review. Turning Private off brings everything back; nothing is deleted or moved.
  - **Whole containers:** right-click › **Hide while streaming** on a Life Notes topic, a workspace, a board, a calendar category (Categories tab), a Library shelf or bookcase, a Watch collection, a Desktop folder, a flashcard deck or a project. Everything inside goes with it.
  - **Single items:** the same row on an event, task or card (a box in the editor), a sticky note, a Life Note, a Library item, a Watch site, a Desktop icon, a sheet and a Lab notebook entry.
  - **Word rules:** Settings › Stream privacy › Words that hide things. Anything whose title, name, tag or note text has one of the words at the start of a word is hidden (“bank” hides “Banking”, not “embankment”). Reminders, alarms, habits and saved music links are checked by their words too. The words are not shown while Private is on.
  - Taking something off the list while Private is on asks first. Settings shows how many things are on the list and can clear it.
  - Reminders and alarms for hidden things still fire (as “Notification”, or held, as you chose).
- When the page itself pauses for over a second, a line goes into `hang.log` (in the data folder) with what it was doing: timings and counts only, never titles.

### Fixed
- **Private button:** the word “Private” spilled out of the red box (the button was a fixed 34 px square). It now grows to hold the word.
- **Section strips (Lab, Library, Watch):** the last tool stayed half under the edge fade, and at 125 % display scaling the fade never went away. The first and last tabs now scroll right to the ends, others stop clear of the fade, and the hint beside a strip is hidden while the strip does not fit (it showed as “On t”).
- **YouTube playlists:** a song picked while the player was still starting could lose to the player's own start at song 1. The pick is now held and sent again until the player is on it (up to 3 times in 8 seconds).
- **Lab › API strips, habits, Lab notebook title, Gmail, Go to file:** text boxes showed as the browser's plain grey boxes; they now look like every other field. The % ID and T boxes no longer stick out of the card.
- In Strict, the calendar's side panel (hidden in other sections) could still hold an event title drawn before Private went on. Hidden panels are now emptied when Private changes.

### Changed
- Saves the app makes by itself (a fresh forecast, fetched topics, the newest mail seen) no longer take an undo copy of all your data.

## 2.9.0-alpha.4 (2.9 test 4: language servers in Library › Code, Watch side panel) — 2026-12-19
### Added
- **Language servers in Library › Code** (decision 034): suggestions as you type, notes when you hover, problems underlined (and in the editor's list), **Go to Definition** (F12, or Ctrl+click), also into another file of the folder, and parameter hints.
  - **Luau (Roblox)** works out of the box and offline: Helium ships luau-lsp 1.71.0 with the Roblox types (PluginSecurity level), so `Instance.new("Part").` lists a Part's members and `--!strict` type errors are underlined. `require("./Module")` finds the module.
  - **Rust** uses rust-analyzer if you have it (`rustup component add rust-analyzer`). It runs the project's build scripts and macros, as it does in VS Code.
  - **Python** uses pyright (npm's or pip's) or pylsp if you have one.
  - **JavaScript and TypeScript** use the editor's own checker, as before; nothing to install.
- **Watch side panel:** the left bar in Watch now lists every collection with its sites under it, each with its state as a dot and a word (Active, Hidden, Sleeping, Not opened) and ♪ while it plays sound. Click to open any site in any collection, fold collections (remembered), right-click for the tabs' own menus, drag to move sites, × to unload. Below the list: + Site, + Collection, Unload hidden tabs, Stage (T), the auto-sleep time and Clear Watch browsing data; a Filter box from nine sites. The two rows at the top stay.
- The Code status bar shows the server (“Luau server: ready”, “starting…”, “not running”, “off”); press it to restart the server or turn it off for that language. A server that cannot start says why (for example how to install rust-analyzer).

### Changed
- The Windows zip is about 19 MB bigger: `lsp/luau-lsp.exe` and the Roblox types, beside the portable app and in the installer.

### Notes
- Your real folder path never reaches the page: the servers see it, the page sees `file:///helium-root/`.
- With the workspace lock on, the other files in Helium's own code folder are sealed on disk, so the server only knows the open files there. Project folders are not sealed.
- Servers stop when you lock Helium, when the Code tab switches folder, after 10 minutes unused, and when Helium closes. At most 4 run at once.

## 2.9.0-alpha.3 (2.9 test 3: Windows Hello, encrypted Library files) — 2026-12-19
### Added
- **Unlock with Windows Hello** (decision 032): Settings › Privacy › Unlock with Windows Hello › Turn on (your password once, then Windows asks for your fingerprint, face or PIN). The lock screen then asks Windows Hello first; Cancel leaves the password box ready. Your password and recovery key keep working. A new password, or using the recovery key, turns Hello off (turn it on again whenever you like). Touch ID on a Mac is not in this version: it needs the Mac build.
- **Library files, pictures, videos and music are encrypted** under the workspace lock (decision 033), as the data file and backups already were. They are encrypted in the background after you turn the lock on and after each unlock (Settings shows how far it has got), and opened again when you turn the lock off. Videos and music still play and seek.

### Changed
- Pictures, videos and Library files are now read through Helium's own `heliumfile:` address, which only Helium's main window can use. Before, a site in a Watch tab could in principle ask for a picture from your media folder by its file name.
- "Open in its usual program" on an encrypted file opens a private copy; changes made in that program do not come back into Helium while the lock is on.
- A full export holds encrypted files as they are on disk (encrypted) while the lock is on.

### Fixed
- Pictures that came in with a share file while the lock was on (2.7) were sealed but could not be shown; they show now.

## 2.9.0-alpha.2 (2.9 test 2: Stream privacy) — 2026-12-19
### Added
- **Stream privacy** (decision 031: censor, never blur). The **Private** button in the top bar (between search and music), or **Ctrl+Shift+H from any program**, turns it on at once; the button turns red and says Private. Turning it off asks “Show private content now?” (Show / Stay private), because you may be live. It is remembered across restarts and holds on the lock screen; if its setting file cannot be read, Helium starts with Private on.
- While Private is on, censored things are not drawn at all: an opaque bar of fixed width stands in for them (the length of what is hidden never shows), screen readers hear “hidden for streaming”, and the original text is not in the page, the window title, tooltips or notifications. Standard hides: notifications (cards and Windows notifications say only “Notification”, or are held until Private goes off: Settings › Stream privacy), passwords, recovery keys, tokens and app passwords, anything marked **Sensitive**, locked notes, your name in the greeting, email addresses, file paths, the weather place, the Gmail card, Watch sites not marked safe (their tab is hidden and muted, and reads “Private site”) and Helium’s other windows (web apps, the reader, Helium Player). **Strict** also hides every title of events, tasks, notes, cards and files. Hidden items are left out of Ctrl+K and do not open while Private is on.
- **Sensitive:** a box in the event and task editor (cards too), and Mark Sensitive on the right-click menus of sticky notes, Library items and documents, Life Notes and boards (every card on a Sensitive board is hidden).
- Watch: right-click a site › Show while streaming / Cover while streaming; right-click a collection › Safe to show while streaming. New sites are covered.
- Settings › Stream privacy: Standard or Strict, notifications generic or held, the hotkey (any Ctrl, Alt or Cmd combination with a letter, digit or F-key), and on Windows “Hide Helium from screen shares” (content protection; Helium’s windows show black in captures). It says plainly what it cannot do: other programs’ notifications and windows still show when you share your whole screen, so share only the Helium window, or turn on Focus Assist.

### Changed
- While Private is on, toasts say “Notification” unless their words are fixed app wording.
- Opening the reader or a web app window is refused while Private is on, with a message.

## 2.9.0-alpha.1 (2.9 test 1: Watch collections, tab states and sleep) — 2026-12-18
2.9 holds everything built in 2.8 (2.8 was never released) plus the new 2.9 parts.

### Added
- **Watch collections** (decision 030): Watch opens straight on the collection and site you used last. Row 1, in the top bar, holds the collections (Movies, Music, Study…) and + Collection; row 2 holds the sites of the one picked, and + Site. Both rows scroll like the Library's strip (edge fade, the wheel steps through every tab, the open tab stays in view). Drag a site to reorder it or onto a collection to move it there; drag collections to reorder them. Right-click a site for Unload, Unload all except this, Move to “…”, Rename and Remove; right-click a collection for Rename, Unload collection and Remove (its sites move to the next collection). Removing has Undo.
- **Keys:** ←/→ and Home/End move along a row, ↓/↑ between the two rows, Enter or Space picks. Ctrl+Tab and Ctrl+Shift+Tab go to the next or previous site of the collection, also while the keyboard is inside a site (the site's page hands those two keys to Helium).
- **Tab states**, shown as a dot and words, never colour alone: Not opened, Active, Hidden (loaded), Hidden (paused) on Windows, Sleeping (unloaded).
- **Unload:** the × on a tab (always shown on the one showing, on hover or focus on the others), the Unload button above the page, and the right-click menus. Unloading reads the address the tab is on now (single-page sites included), closes its browser view (its sound stops and its process can end) and keeps the tab; picking it again wakes it at that address. The toast offers Wake.
- **Auto-sleep** (Settings › Privacy › Watch: put hidden tabs to sleep: never, after 5, 10 or 30 minutes; 10 by default). Never the tab showing, never in Stage mode, never one playing sound. On Windows a hidden tab is also paused after 30 seconds (it keeps its page but uses no CPU).
- A hidden "keeper" browser view keeps Watch's browser process, and so your sign-ins, alive while every tab sleeps.

### Changed
- Reaching the open-tab cap (6) now puts the tab used longest ago to sleep instead of closing it, and says which.
- Watch holds 48 sites (was 24) in up to 12 collections.
- Your 2.8 sites move into one collection called "Sites", in the same order. **Going back to 2.8** keeps the sites (the first 24) but drops the collections the next time 2.8 saves.

### Fixed
- Right-click menus opened by Projects, the Vault and Desktop pins could be closed again at once by the app's general right-click handler; now an element that shows its own menu keeps it.

## 2.8.0-alpha.5 (2.8 test 5: events in words, Today, meeting planner, year in review, read aloud, importers, graph, ambient sounds, Code in a project folder, PDF passwords) — 2026-12-18
### Added
- **Library › Code in a project folder** (2.8 item 24): the **Folder** list at the top of the Explorer switches between Helium's own code folder and any project folder from the Desktop. In a project, the files are the project's own: saving writes into them in place (keeping their permissions), `.git`, `node_modules` and `target` are not listed, a link that leads out of the folder is refused, and deleted files go to Helium's trash (not into your repository) with Undo until Helium restarts. Open in VS Code opens the project with that file. The workspace lock does not encrypt a project's files (they are your repository's).
- **PDF passwords** (2.8 item 26): right-click a PDF in the Library › **Save a copy with a password…** makes a new PDF beside it that any PDF reader opens only with that password (AES-256, the PDF standard; decision 029). The original stays as it is, and Helium does not keep the password. Opening a PDF that has a password now asks for it in the reader, says when it is wrong, and offers **Type the password** again if you close the box.
- **Importers** (2.8 item 16): Calendar › Import (or Ctrl+K) now also takes a **Trello board** (its JSON export: lists, cards, descriptions, due dates, checklists, labels; archived ones left out) and a **Markdown or Obsidian folder** (each note a Library document on its own shelf, with `[[links]]` between them kept as links, tables, task lists and highlights; front matter dropped; pictures not copied and marked where they were). **.ics** files now keep each event's own time zone (`TZID`), so a New York standup shows at the right time here; a zone the computer does not know is kept as written and the import says so. Every import shows what it will add first, and Undo takes all of it back.
- **Graph** (item 13): Library › Graph draws the documents and items that link to each other, as dots and lines, laid out once (the same picture every time). Filter by title or shelf; press a dot, or Tab to it and press Enter, to open it. At most 500 items.
- **Ambient** (item 17): Widgets › Ambient mixes Rain, Wind, Waves, Fire crackle and white, pink and brown noise, each with its own volume, made in the app (no sound files, no downloads). A timer fades it out; an alarm pauses it until you dismiss it, a lab timer for a moment. It never starts by itself.
- **Add an event in words** (2.8 item 15): the box under + Event in the Calendar. Type “lunch with Sam friday 1pm”, “revision 2-4pm tomorrow”, “dentist 3 jan 9:30 for 45 min”, “trip 3 jan to 6 jan” or “football every tuesday 7pm”; the line under it shows what was understood, and Enter makes it (Undo takes it back). A day with no time is an all-day event. With no day or time at all, Enter opens the editor with your words as the title instead of guessing. Also in Ctrl+K: `> event …`.
- **Today** (item 14): the full-screen day (G, or Today on the Desktop) now also shows, for today, the weather (from the last check), **Overdue** tasks you can tick there, how long you have focused (per project too) with Start focus, and every task in the day's list has its own tick box.
- **Plan a meeting** (item 18): under the World clock. For a day you pick, each of your hours with the time in every city you added; the hours in everyone's working hours (09:00–17:00 unless you change it) are highlighted, and pressing an hour opens a new event at that time with the other cities' times in its notes. Offline, with each country's summer time on that date; an hour your clocks skip is shown as skipped.
- **Year in review** (item 19): Desktop › Year in review…, or Ctrl+K. Events, hours, tasks done, focus time (per project), habits, Library items and notes for a year, with a chart per month. Counted on this computer; Print… uses the system's print dialog.
- Documents keep tables and highlights now (from imported notes, or pasted).
- **Read aloud** (item 20): the 🔊 button in every formatting bar (documents, Life Notes, sticky notes) reads the selection or all of it; the PDF reader's Read aloud reads the selection or from the page you are on. Pause, Stop, speed and voice; Escape or going to another section stops it. Only the computer's own voices are offered, so nothing is sent online; if there is none, Helium says how to add one.

### Fixed
- A PDF whose password box was closed showed “This PDF could not be shown here (Worker was destroyed)”, and opening it again from the Library showed the same dead page instead of asking again.

## 2.8.0-alpha.4 (2.8 test 4: TODO and FIXME, GitHub Actions status) — 2026-12-18
### Added
- **TODO and FIXME** for a project (2.8 item 12): the **TODOs** button on a project card lists every `TODO` and `FIXME` line, by file, with a filter box; pressing a line opens it in VS Code at that line. Offline. It reads at most 2,000 files and keeps at most 500 lines, skips `.git`, `node_modules` and `target`, binary files and files over 512 KB, and never follows a link out of the folder. Only whole words count, so `MASTODON` or `TODOS` are not listed.
- **Build status** (2.8 item 11, needs internet, off until you turn it on): ⋯ › Show build status… on a project card, with the repository (`owner/name`), the workflow file (`build.yml`) and, if you like, a branch. The card then shows the latest run (“Build: ✓ passed · #41 · main · 2 h ago”) with ↗ to open it on GitHub. Helium asks GitHub when you open the Desktop, at most every 5 minutes, or on ⋯ › Refresh build status; offline it says “Build status needs internet”. It can only read: it cannot start, cancel or re-run anything.
- **GitHub token…** (only for private repositories): a fine-grained token with Actions: read, kept in Windows Credential Manager like the Gmail app password, never in the data file or backups, never shown again, and sent only to api.github.com. **Forget token** removes it. On a Mac, saving a token is not available yet; public repositories work without one.

## 2.8.0-alpha.3 (2.8 test 3: Projects, VS Code and GitHub Desktop, git status) — 2026-12-18
### Added
- **Projects** (2.8 item 6): add a code folder with Desktop › Add a project folder… (the system's own folder picker). It gets a card on the Desktop, above Your programs, and a line in the side panel. Helium keeps the list itself and checks every path: only paths inside the project are accepted, so “..”, a full path, or a link that leads out of the folder are each refused with their own message. A project on an unplugged drive stays listed and says so. Removing a project never touches its folder.
- **Open in VS Code** (item 7): the folder, or **File at line…** (for example `src/Combat/StateMachine.lua`, line 42), which opens the file at that line with the project. VS Code is started directly, the way its own `code` command does it, so it does not ask “An external application wants to open…” each time.
- **Open in GitHub Desktop** and **Clone in GitHub Desktop…** (item 8): opens the project in GitHub Desktop, or its Clone window for `owner/repo` or an https address. GitHub Desktop does the cloning and any sign-in; Helium never sees it.
- When VS Code or GitHub Desktop is not installed, Helium says so, with “Get it (needs internet)” for its download page.
- **Git status** on each project card (item 9): branch, ahead/behind its upstream, staged, changed, new and conflicted files, the last commit. Read-only and offline: Helium never fetches, pushes, commits or asks for a sign-in. Built in with libgit2 (decision 027); its licence notice is in the zip under `docs/licences`.
- **Tasks and focus time per project** (item 10): a task can belong to a project (the task editor's Project field), the Focus panel has a Project picker that follows the task you pick, and each project card shows “This week: 3 h 20 min focused · 4 open tasks”.

### Changed
- The data file stays at schema version 8, not 9 as planned: the new fields (`project` on a task, a focus session and the focus timer) are optional, older files need nothing added, and 2.7 keeps them on tasks and focus sessions when it saves (read in its loading code, not run). A new number would only have stopped 2.7 opening the file. The project list itself is in `projects.json` beside the data file (decision 026).

## 2.8.0-alpha.2 (2.8 test 2: Watch, Stage mode, Open in Opera GX, Watch's own browsing data) — 2026-12-18
### Added
- **Watch** (2.8 item 1, needs internet): a section with tabs for sites you add yourself, each a real browser view inside Helium's window, not a separate window. Nothing is preset. https only; links that open new windows stay in the tab; downloads are refused (with an offer to open the link in your browser); camera, microphone, location and notification requests are refused without asking (Windows). The pages in a tab cannot reach any of Helium's commands. At most 6 tabs stay open (the one used longest ago closes first, and says so). Tabs stay open, hidden, while you use the rest of the app; Close tab ends one. Built on Tauri's child webviews (decision 025).
- **Stage mode** (2.8 item 2): T, the Stage button or a double-click puts a Watch tab, your own Library video (offline) or the YouTube player into a cinema view; Esc leaves. Works with F11. Reminders still show. For your own videos: Space, ←/→, ↑/↓, and the volume is kept.
- **Open this tab in Opera GX** (2.8 item 4, second half): hands the page a Watch tab is on to Opera GX. The address comes from the tab itself, must be plain https, and Opera GX is the only program Helium ever gives an argument to.
- **Watch's own browsing data** (2.8 item 5): sign-ins and cookies from Watch live in their own folder; Settings › Privacy › Clear Watch browsing data closes every tab, deletes it and says how much it freed.

### Changed
- The app is now built with Tauri's `unstable` feature (needed for child webviews), which changes how every window is built. The whole in-app suite was run with it on Linux; on Windows and macOS this is untested until rows W1 to W4 of the test matrix are run.

## 2.8.0-alpha.1 (2.8 test 1: Find in this playlist, the test setup in the project, new signing) — 2026-12-18
### Added
- **Find in this playlist** (Music › a YouTube playlist): a box above the song list that keeps only the songs whose titles contain what you type. Case and accents don't matter ("cafe" finds "Café"), each song keeps its real number (song 250 is still 250), and it works while the whole list is still being read, saying that it is searching only what has arrived so far. Songs whose titles have not arrived yet are counted and not searched, and it says how many. Pressing a result plays it and brings the whole list back; Esc or Clear empties the box; "No song matches …" when nothing does. It uses only what Helium has already read: nothing extra is asked of YouTube. Typing is never interrupted by the panel's own updates (it keeps your place and caret, and waits while an input method is composing).
- **Opera GX on the Desktop** (2.8 item 4, first half): Opera GX is now one of the usual programs; when it is installed it gets a tile like VS Code or Discord. A Desktop set up before 2.8 is offered it once, and if you remove it, it stays removed (the Desktop now remembers which usual programs it has offered). Opera GX itself cannot be put inside another program: no system allows that. "Open this tab in Opera GX" comes with Watch.
- The in-app test setup is now part of the project (`test/e2e-harness/`: run script, fixtures, the stand-in services and the IMAP stand-in, and a picker for single checks).
- `scripts/sign-helium.sh` (signs a Windows file with the Helium U Studios certificate), `scripts/make-signing-cert.sh` (makes a new self-signed one, only when the old one is gone) and `scripts/pack-windows.sh` (makes the zip, and refuses unless both programs are in it, signed, and need only Windows' own DLLs).
- `watch-spike` Cargo feature and `src-tauri/src/watch_spike.rs`: a compile-only spike proving the child-webview API that 2.8 Watch needs (Tauri's `unstable` feature). Never in a release build.

### Changed
- `scripts/build-windows.sh` signs through `scripts/sign-helium.sh` instead of a script outside the project.
- **New signing certificate.** The Helium U Studios certificate used up to 2.7 test 7 was kept outside the project and is gone. Builds from now on are signed with a new self-signed Helium U Studios certificate (SHA-256 fingerprint `15:A7:17:74:44:7E:01:96:3D:B0:8D:25:2A:22:FB:C1:3E:C3:11:9F:13:9E:81:81:67:9E:98:CB:3E:38:78:93`). Windows still shows "More info › Run anyway" as before.

## 2.7.0-alpha.7 (2.7 test 7: the Discord re-route no longer crashes, and the page keeps its place) — 2026-12-18
### Fixed
- **"YouTube in Discord window shares" crashed its helper every time, at the moment the capture was activated** (`0xC0000374`, heap corruption, recorded five times in reroute.log). `windows` 0.62 gives `PROPVARIANT` a `Drop` that calls `PropVariantClear`, and for a `VT_BLOB` that hands `pBlobData` to `CoTaskMemFree`; ours points at the activation parameters on the helper's own stack, so returning from the activation freed a stack address and Windows ended the helper. The variant is now kept in `ManuallyDrop`, so nothing is freed. Decision 023.
- **The page jumped back to the top whenever you picked an option** (a chip in Sequence ID, a switch in Settings, anything that redraws a section). The whole section is rebuilt on every change, so every scrollbar went back to the start and the control you had just pressed lost focus. Each redraw now notes where every scrolled box was and which control had focus, and puts both back: Calendar, Boards, Notes, Library, Lab, Settings, Desktop and the Widgets panel. Moving to another tab or section still starts at the top. Decision 024.

(2.7 test 6: character size, Sequence ID scrolling and typing, a new News card) — 2026-12-18
### Fixed
- **Sequence ID could not be scrolled** when several typing methods were open: the page grew past the window with nowhere to scroll, so the end of the checklist and the Search button were out of reach. The run now scrolls like the other Lab tabs.

### Added
- **Character size** (Widgets › Character › Size): the whole character, 60% to 300%, not just the VRM framing. A 3D or Live2D character's canvas grows with it, and it never grows past most of the window's height or half its width.
- **Sequence ID › Morphotyping**: colony **form** (punctiform, circular, filamentous, irregular, rhizoid, spindle), **elevation** (flat, raised, convex, pulvinate, umbonate) and **margin** (entire, undulate, lobate, erose, filamentous, curled), the standard descriptors. Kept with the run as notes, not scored. A colony shape saved before this (convex, flat, raised, umbonate) moves to Colony elevation by itself.
- **Sequence ID › Resistotyping**, now 30 tests in three groups: 17 antibiotics (vancomycin, ampicillin, cephalosporins, carbapenems, aztreonam, colistin, gentamicin, kanamycin, clindamycin, linezolid, daptomycin, fusidic acid, metronidazole, tetracycline, nitrofurantoin, trimethoprim, fosfomycin), 5 identification discs (bacitracin, furazolidone, lysostaphin, optochin, novobiocin) and 8 detergents, bile and dyes (MacConkey, bile 40%, cetrimide, lysozyme, SDS, chlorhexidine, triclosan, benzalkonium). Intrinsic resistance is set per group from EUCAST's expected resistant phenotypes and CLSI M100 appendix B; the detergents are scored against each genus's usual growth.
- **Narrow the results to this strip** (Sequence ID › Biotyping): keeps only the genera apiweb named, in the genus list and the species list. Nothing is dropped when none of them matches, and the run says so.
- **A new News card**: one list, newest first, across every feed, each headline with its source, its age and a one-line summary; chips pick a single source or remove a feed; "more" adds ten at a time.
- **News on the Desktop**: a News card with the five latest headlines, which can be turned on from there.

## 2.7.0-alpha.5 (2.7 test 5: whole playlists, VRM framing and cloth movement, re-route checks) — 2026-12-17
### Fixed
- **Long playlists stopped at 100 songs and said nothing.** The reader followed the last "continue" link on YouTube's page, which belongs to something else on the page, not the playlist, so page 2 came back with no songs and the read counted as complete. It now follows the link at the end of the playlist's own list, tries up to three others if that one gives nothing, and says which page came back empty and what it held. A read that finds fewer songs than YouTube's player already has is never shown as complete, and the "Reading the whole playlist…" line no longer stays up after the read has ended.
- **VRM characters cut off at the waist.** The walking code set the hips' height to 0 every frame, which lowered the whole body by its hip height (so only the head and chest were in frame) and made the hair spring up. The hips now keep their own height.

### Added
- **Hair and clothes follow the character's moves (VRM).** A character's spring bones (hair, skirts, coats, ribbons: whatever the model has) swing when it walks across the screen, is dragged or flies, and settle when it stops. Chest spring bones are switched off for every model (decision 021).
- **Check it** (Settings › Music › "YouTube in Discord window shares") now says how loud the passed-on sound is, so silence can be told from no sound at all, and warns when "Keep YouTube out of screen shares" is on: YouTube then plays in the separate Helium Player, which the re-route does not capture.

## 2.7.0-alpha.4 (2.7 test 4: the YouTube re-route can no longer crash Helium) — 2026-12-17
### Fixed
- **Turning on "YouTube in Discord window shares" closed Helium**, at once and again at every start (the setting is saved and starts itself 1.5 s after launch). It was a native crash in the Windows audio-capture calls, so crash.log stayed empty. The capture now runs in a **helper process** (Helium's own exe started with `--reroute-helper`); if Windows' audio code fails, only the helper ends, Helium keeps running, and Settings › Music says what happened, including the last step the helper reached and its exit code. Playback stays in Helium's own process, so Discord's window share still hears it. Decision 020.
- **A crash during the re-route no longer repeats at every start**: while it runs, `reroute.starting` sits in the data folder. Found at the next launch, the setting switches itself off and Helium says why.

### Added
- **reroute.log** in the data folder: every step of the helper and how it ended (moved to reroute.old.log past 64 KB).

## 2.7.0-alpha.3 (2.7 test 3: API strips in Sequence ID, Live2D, playlist reading, VRM framing) — 2026-12-17
### Added
- **API strips in Sequence ID**: type apiweb's identification of a strip (up to three choices: species, % ID, T) on the strip, then **Use in Sequence ID** (or pick the strip under Biotyping in a run). A new **Most likely species** list combines the sequence (closeness to the best BLAST hit), the strip (apiweb's % ID and T) and the genus typing, names the closest strains in the BLAST hits, and points out where the strip and the sequence disagree (another genus: a warning; another species of the same genus: a note). Helium still has no species reaction table of its own.
- **Live2D characters** (Widgets › Character › My Live2D character): add your own Live2D Cubism Core for Web once (Helium asks first and says what it is), then pick a model's `.model3.json`; its folder is copied in. Idle and tap motions, looking at the pointer, Zoom and Up/down. Settings › Privacy shows the core you added and removes it. pixi.js 6.5.10 and pixi-live2d-display 0.4.0 (MIT), bundled. Decision 019.
- **VRM and Live2D framing**: Zoom and Up/down sliders under the character.
- **Check it** under Settings › Music › "YouTube in Discord window shares": says whether Helium is passing YouTube's sound on, and how much so far.

### Changed
- VRM characters are framed from their skeleton (top of the head to the feet), not the mesh bounds, which framed only the torso of some models.
- While Helium reads a long playlist it shows what it is doing ("Reading the whole playlist… 12 s · page 2 read: 200 songs so far") with **Copy details**; it gives up after 60 s instead of 120 s. "Later songs" is no longer offered (it reloaded the start of your lists); the whole-list read pages instead.
- The content security policy allows scripts, images and fetches from `heliumlive2d:` (only `<data>/live2d`, files served with nosniff).

 fixes from test 1, Library › Code, API strips, templates, VRM characters) — 2026-12-17
### Added
- **Library › Code**: write and save code files in the editor VS Code uses (Monaco). Explorer with folders, tabs with a dot for unsaved changes, auto save (on by default, switch in the status bar), Ctrl + S, Ctrl + P to open a file by name, Ctrl + F / Ctrl + H, F1 for all commands, line endings, indentation and language in the status bar. Real files in Helium's data folder (`code`), so **Open in VS Code** opens them there too. Deleting can be undone until Helium restarts. With the workspace lock on, the files are encrypted on disk and VS Code is not offered.
- **Lab › API strips**: API 20 E, API 20 NE, API Staph, API 20 Strep and API 50 CH. Tick each well + or −, and the 7-digit numerical profile builds in its groups of three; the reading table (colours and reagents) for each strip; Copy profile, Look it up on apiweb (needs internet and an apiweb account), Add to notebook, Tick in Sequence ID. Helium does not name the organism from a strip: bioMérieux's index does.
- **Desktop customisation**: a Customise panel with card order, size (Small to Full width) and which cards show; card style (Solid, Glass, Outline), spacing, a big, small or hidden clock, a greeting with your name, quick actions and the web search box on or off; presets (Everything, Focused, Study, Minimal) and **Surprise me**.
- **Pinned** and **Coming up** in the Desktop's side panel: pin boards, decks, Life Notes and Library items; the next events of the next two days.
- **Templates** for events, tasks, board cards and Life Notes: built-in ones (Lab session, Study block, Assignment, Bug to fix, Feature, Lab day, Weekly review, Reading notes) and your own (Save this as a template…).
- **Habits made from a note**: right-click a sticky note › Make habits from this note, or ✓ Habits in a Life Note.
- **Pictures on flashcards**, front and back (pick, paste or drop); a side can be only a picture.
- **Focus log chart**: the last 14 days or 12 weeks in the Focus panel, and the last 7 days on the Desktop's Focus card.
- **Attachments inside share files**: pictures, videos and sounds of an event, card or Life Note, and flashcard pictures, go inside `.helium` and `.helium-enc` files (30 MB in all). Share format version 2; version 1 files still open.
- **VRM characters** (Widgets › Character › My VRM character): your own VRM 0.x or 1.0 model, drawn in 3D, with idle breathing and blinking, walking, a wave when happy, and its eyes following the pointer. three.js 0.182.0 and three-vrm 3.6.1 (MIT), bundled.
- **YouTube in Discord window shares** (Windows, experimental; Settings › Music): Helium captures the sound of its own WebView2 processes and plays it again from Helium's process, so a Discord share of the Helium window carries YouTube too. "On" also mutes WebView2 itself so you hear it once.

### Changed
- The Desktop's "Go to" list is gone (the bar at the top does the same).
- The Lab's tool tabs scroll, with faded edges, when they do not all fit.
- Media file names are never reused within one run (two files saved in the same millisecond could overwrite each other).
- The content security policy lets the page read `blob:` data it made itself (three.js decodes a model's textures that way).
- `web/app.js` is built from 58 parts. New bundled library: helium-vrm.js (three.js + three-vrm). New Rust dependencies: `windows` 0.62.2 and `windows-core` 0.62.2 (Windows only; both were already built by Tauri and cpal).

### Fixed
- **Widgets panel** closed when you pressed the recording bar's Stop and save (and other floating bars, messages, menus and the character).
- **Long YouTube playlists**: when Helium cannot read the whole list it now says why (for example YouTube's cookie page), offers **Read the whole list again** and **Copy details**, and no longer shows a "Later songs" button that reloaded the start. The reader follows YouTube's cookie question (consent.youtube.com and country consent.google sites) back to the playlist, gives up 3 s after a page loads without the list instead of 20 s, and keeps the message of the first reader when both fail.
- The start-up tidy of the media folder would have deleted flashcard pictures and a VRM character; they are kept.

## 2.7.0-alpha.1 (test build: the Lab, workspace lock, new games, Desktop, code blocks) — 2026-12-17
### Added
- **The Lab** (new section, between Library and Settings), with its own side panel: **Sequence ID** (moved here from the Library), **Sequences** (reverse complement, translation in all six frames, GC content, ORF finder with the standard or bacterial code, a basic primer Tm, "New Sequence ID run with it"), **Colonies** (count by clicking on a plate photo or with +1, plates with dilution and volume, CFU/mL per plate and the mean of the plates in the 30–300 range), **Timers** (up to 20 named lab timers at once; they ring with a notification wherever you are in Helium, and ones that end while Helium is closed are marked done), **Dilutions** (C1V1 = C2V2 solved for any one, serial dilutions, molarity), **Notebook** (dated entries with a template, search, time stamps, Copy as Markdown) and **ID key** (Gram stain and bench tests to a genus; "Tick these in Sequence ID" makes a run with the answers ticked). Everything runs on this computer except Sequence ID's BLAST search.
- **Workspace lock** (Settings › Privacy; off until you turn it on): your data file, its backups and copies, and the text Helium keeps from Library files are encrypted on this computer (Argon2id, AES-256-GCM), with a recovery key shown once. Helium starts at a lock screen; locks on Ctrl + Shift + L, after a quiet spell you choose, or when minimised. The search index is then kept in memory only. **Reminders still go off while locked**: the times and titles of the next 14 days of reminders stay readable for that. Library files, pictures and music are not covered by this lock in this build (use the Vault). Design in decision 013.
- **Locked notes**: lock a Lab notebook entry or a Life Note with the workspace password. Its title stays visible; its text is encrypted and left out of search.
- **Share files**: an event or task, a board with its cards, a flashcard deck, a Life Note or a notebook entry saved as a `.helium` file, or as a `.helium-enc` file with a password of its own. Open them with Import › Helium share file. Decision 014.
- **Games**: **X and O** (Easy, or a computer that never loses), **Dice** (a roller for up to 6 d4–d20, and **Pig** against the computer), **Solitaire** (Klondike, draw one: click a card then where it goes, double-click sends it home, Undo, Finish), **Snap** (three computer speeds; Space calls Snap) and **Hearts** (passing, following suit, hearts broken, shooting the moon, to 100), plus a **flashcard quiz** (four choices; missed cards come back for review). The Games card groups its 15 games under Puzzles, Board, Cards and Arcade. Sounds for card, dice and game events.
- **Sounds for the fidget toys**: the spinner ticks as it turns and the ball knocks on the walls (off with the toys' Sound button).
- **Desktop**: its own side panel (go to a section, your Desktop folders with drop-to-move, web apps, Desktop actions); a **background** of your own (six gradients, your own two colours and angle, or a picture, softened so text stays readable); the layout now scales with the window (bigger tiles and clock on big screens, one column on small ones).
- **Web apps** on the Desktop: add sites you use (your university portal, say) with + Web app. Each opens in its own Helium window with no access to Helium's data; sign-ins are remembered on this computer. None are preset.
- **Web search bar**, redesigned: one rounded bar with the site chip and a go button, and **Show results here** to open results in Helium's reader window instead of your browser.
- **Habit tracker**: a Desktop card and a Widgets card; tick the last seven days, choose the weekdays a habit is due, streaks that wait for today, best streak and the last 30 days.
- **Full-screen day agenda** (G, or Day agenda on the Desktop): the day as one big list with a line at now, the day's habits, arrows for the day before and after.
- **High contrast** and **Motion** (Match my computer, Less motion, Full motion) in Settings › Appearance; less motion stops animations app-wide.
- **Code blocks** in documents, Life Notes and event descriptions (the { } button): code in 22 languages (Luau, Python, Rust, C#, JavaScript…), coloured, and edited in the VS Code editor (Monaco 0.58, bundled, works offline). **Open in VS Code** hands a copy to VS Code and **Bring back** takes its changes. Saved as plain text.
- **Online library**: **NASA ADS** (needs your own free API token, kept in Windows Credential Manager) and **MDN Web Docs**. Web searches can also go to MDN, docs.rs, the Python docs and Microsoft Learn.

### Changed
- The calendar's side panel shows only in the Calendar; Notes and Settings use the full width.
- The YouTube player is attached to the main window by default again, so Discord and other screen shares hear the music. Settings › Music › "Keep YouTube out of screen shares" brings back the separate player.
- Mika, Rin and the bear walk properly: each leg swings from its hip in turn and the body bobs, instead of parts of the drawing swinging.
- Big numbers in the Lab are written the lab way: 1.5 × 10⁹.
- `web/app.js` is built from 52 parts. New bundled library: Monaco editor 0.58.0 (MIT). No new Rust crates.

### Fixed
- **Long YouTube playlists**: all songs of a 400-song playlist are listed and play. The list is now read inside a hidden YouTube page, with the session YouTube expects; the old way stopped at 100.
- **Test notification** now says when Windows refuses a notification, and Helium registers itself with Windows when started from the zip so its notifications show.

## 2.6.0-alpha.1 (test build: Stage 4 — Sequence ID, View in Library, PDF reader, vault, speech to text, games, dashboard) — 2026-12-17
### Added
- **Sequence ID** (Library › Sequence ID): identify bacteria from a DNA or RNA sequence (NCBI BLAST, needs internet) and a typing checklist (phenotyping, morphotyping, serotyping, biotyping, resistotyping). Common-ancestry check for one best answer, or the full BLAST list with CSV export. A ranked "possibly" list with confidence, per-method scores, matched and unmatched ticks, and conflicts flagged. Works with ticks alone, offline. Runs are saved; a search still running carries on after a restart. Design in docs/SEQUENCE-ID.md.
- **PDF reader** in the Library (pdf.js 6.5.438, bundled, works offline): pages drawn as you scroll, zoom (Ctrl + = / Ctrl + − / Ctrl + 0), text you can select and copy, **highlights** in four colours with a note each, a side list that jumps to them and copies them all as text, and **Find in this PDF** (Enter / Shift + Enter for next and previous, "2 of 7 · page 3"). After you open a PDF once, Ctrl + K finds words from inside it.
- **Vault** (Library › Vault): files encrypted on this computer with a password (Argon2id key, AES-256-GCM, one key per file). A recovery key is shown once when you make it. Add files from disk, or move a Library item in with right-click › Move to the vault (encrypted, checked, then the readable Library copy is deleted at once). PDFs, pictures and text are shown in the app from memory, with nothing decrypted written to disk; other files open in their usual program from a private temporary copy, deleted on lock, exit and next start. Save a copy, rename, delete, change the password. Locks itself after 10 minutes unused (1 minute to 4 hours, or never) and when the app closes. Design in docs/VAULT.md, decision 011.
- **Lock a file / Unlock a file** (Library › Vault): turns any file into one encrypted `.hwlock` file you can keep anywhere, and back. Its name is hidden inside it.
- **Offline speech-to-text** (whisper.cpp): **🎙 Dictate** in documents and Life Notes types what you say where the cursor was; **Transcribe** on a voice note adds its words to the note; a **Speech to text** card in Widgets (Speak, then Copy or New Life Note). Nothing leaves the computer. The English model (142 MB) is a one-time download from Settings › Speech to text, checked against its published checksum; or use a model file you have. Design in docs/SPEECH.md, decision 012.
- **The Desktop is now a dashboard**, the home of the whole app: a big clock and greeting with your note to self, web and app search, quick buttons, and live cards for Today, Tasks (tick off from the card), Focus, Boards (progress bars), Continue reading, Flashcards due, Notes, Life Notes and At a glance (music, vault, weather, Sequence ID, speech). Each opens its section; **Customise** picks which cards show.
- **Five more games** in Widgets › Games: **Sudoku** (Easy, Medium, Hard; every puzzle has one solution), **Blocks** (falling blocks; runs only while you can see it), **Four in a row** against the computer, **Words** (guess the five-letter word in six), and **Spot it** (find the slightly different tile, harder each level). All keyboard-playable; each keeps its best.
- **View in Library** on online-library results: the page opens in the app's own reader window. Links you follow stay in it (new-window links too), Back and Forward with Alt + arrows or the menu, Open in browser when you want it. PDFs, EPUBs and text files opened from the reader go into your Library.

### Fixed
- Closing a PDF in the reader now really frees pdf.js's worker and the file (pdf.js 6 ends a document through its loading task; the old call failed and left both behind).
- The Library's tab strip no longer runs under the music button on narrower windows: it scrolls, fades where more tabs are hidden, and keeps the open tab in view.
- The mouse wheel over the Library's tabs skipped Sheets and Sequence ID; it now goes through every tab.
- An event or task with a start date but a missing or broken end date (from a restored backup or an edited file) stopped every view from drawing; such dates are now repaired when the data loads.

## 2.5.0-rc.1 (release candidate: Desktop home, web search, long playlists, private player, Gmail) — 2026-12-17
### Added
- **The Desktop is the main page.** It opens first and shows the date, a web search box, a tile for each section (Calendar, Boards, Notes, Library, Widgets, Search) and what is next today, above your programs. Settings › App › "Open the app on" can bring back the last section instead.
- **Web search is easier to find**: a Web search card at the top of Widgets, the box on the Desktop, web searches shown in Ctrl + K by default (start with ? to search only the web), and **Ctrl + Shift + K** to search the web straight away. Each search opens your browser; nothing is sent until you pick one.
- **F11** turns full screen on and off (Cmd + Ctrl + F on a Mac); also in Settings › App.
- **YouTube playlists longer than 200 songs**: the whole playlist is read from YouTube's playlist page (up to 5,000 songs) and every song is listed, 200 to a page. Any song can be picked; playback carries on past song 200; shuffle and repeat cover the whole list.
- **YouTube plays in its own window ("Helium Player")**, a second copy of the app that Helium does not start as its own child, so sharing the Helium window on Discord, Teams and others no longer sends the music. Settings › Music › "Play YouTube in its own window" (on by default).
- **Gmail alerts** (Widgets › Gmail; needs internet; Windows only): unread count, the newest senders and subjects, and a notification when new mail arrives, checked every 5 minutes. Signs in with a Gmail app password, kept in Windows Credential Manager; the inbox is opened read-only and nothing is marked as read.
- **Settings › Sound**: choose the speakers for music, stations and alarms; choose the microphone for voice notes; test the microphone.
- **Voice notes**: a level meter while recording. If no sound reaches the app for 3 seconds it says so and names the Windows setting to check; a completely silent recording asks before it is kept.
- **Online library**: one row per paper when several sources find it (same DOI, or same title and year), a result count per source, a year range, **Find free copies on this page** (Unpaywall, up to 20 at a time), and **Check sources**.
- **Sheets**: up to 6 charts per sheet (tabs above the chart), and **Put on a card…** attaches a chart to a board card.
- **Mac**: program icons on the Desktop (from each app's .icns file), and the microphone permission note voice notes need.
### Changed
- Crossref's "newest" results keep their relevance order within the last two years (journal articles only), instead of a date sort that put old book chapters first.
- The Settings switch for web searches is now called "Show web searches in Ctrl + K".
- `web/app.js` is built from 39 parts. New dependencies, all already in the build through other crates: `getrandom` 0.2, `rustls` 0.23, `webpki-roots` 1.0.
### Fixed
- **Mika and Rin were missing their right arm, right leg and the right half of the face.** A style rule turned every mirrored part around the wrong point, so the right side ended up outside the character's box.
- Links opened from the app (web searches, Read online, Watch on YouTube) now bring the browser to the front instead of opening the tab behind Helium Workspace.
- The mouse wheel over the section buttons skipped the Desktop.
- "Everything" in the online library's subjects now ticks every source.
- "Open" after a download in the online library now shows the paper in the Library.
- Opening an abstract in a long list of online results no longer jumps back to the top.
### Known issues
- The in-app memory check still varies from run to run (between −4.9 and +7.3 MB per 300 view switches on the same setup; limit 3). The readings stay between about 520 and 570 MB with no clear climb, but a small leak is not ruled out. To check on Windows: Task Manager › Details, switch sections for a few minutes and watch Memory.
- Not checked against the live services from here: YouTube's playlist page, Gmail, and Discord's handling of the separate player window.

## 2.5.0-alpha.10 (test build: anime characters, desktop, sheets, capture, games) — 2026-12-17
### Changed
- **Mika and Rin are redrawn in an anime style**: one drawing with clean line art and soft cel shading instead of stacked flat shapes, anime eyes with highlights and lashes, and natural proportions. Both are original grown women. The five faces, gravity, throwing, landing, petting and the hair and coat swing all still work.
### Added
- **Desktop** (new button in the left bar): a desktop of your programs. On first visit it looks for Roblox Studio, VS Code, Claude, ChatGPT, Minecraft, Steam, Epic Games, GitHub Desktop and Discord and adds the ones it finds, with their own icons, and says which it could not find. "Programs on this PC" lists everything else from the Start menu and your desktop. Make folders, drag programs into and out of them, rename (F2), remove (Delete, with Undo). Double-click or Enter starts a program. Only programs the Desktop found or that you picked yourself can be started, and nothing is passed to them.
- **Screen capture in the Tools card**: "Screenshot into the Library" saves a picture of a screen or window to the Library; "Record the screen into the Library" records a screen or window with the PC's sound (choose "Share audio" in the picker) and saves the video to the Library. A small pill shows the time and stops it; recordings stop by themselves after 30 minutes. The Snipping Tool buttons are still there.
- **More mini games** in Widgets → Games, on tabs: Minesweeper (right-click or F to flag), Snake (Space pauses; it only runs while you can see it) and Pairs. Each keeps its best.
- **Sheets** (Library → Sheets): a grid with formulas (SUM, AVERAGE, MIN, MAX, COUNT, MEDIAN, STDEV, ROUND, ABS, SQRT, LN, LOG, EXP and more), clear error marks, CSV import and export, and "From FASTA" (name, length, GC%). Charts: bar, line, scatter and growth curve (log scale). Copy the chart, save it as a picture, or put it on your notes.
- **Online library subjects**: one-click subject chips for Physics, Programming, Roblox Luau, Forensics and Forensic microbiology that turn on the right sources and suggest topics. New sources: INSPIRE (physics), preprints (Europe PMC), Stack Overflow and the Roblox Developer Forum. All need internet and are off until chosen.
- **Web searches in Ctrl + K**: choose which sites a typed search can go to (Google, Google Scholar, Roblox docs, DevForum, Luau docs, Stack Overflow, PubMed), and add your own sites.
### Fixed
- Two saves made within a moment of each other could reach the disk in the wrong order, leaving the older copy. Saves now go one at a time, and the last one always holds the newest data.
- Spreadsheet exports no longer put an apostrophe in front of negative numbers.
- A screenshot no longer waits for ever if the screen sends no picture; it says so after 4 seconds.
### Known issues
- The in-app memory check is borderline after the full test run (+3.4 MB per 300 view switches; limit 3). The new parts in this build level off on their own (−0.8). The drift has been there since 2.5.0-alpha.8 and is still being tracked down.

## 2.5.0-alpha.9 (test build: Mika redrawn, pop sounds) — 2026-12-16
### Changed
- **Mika is redrawn** as a tall, grown woman in a knitted dress and thigh-high socks, with long hair over one shoulder and larger eyes. A second original character, **Rin** (short silver hair, long dark coat), joins her. Both have five faces: calm, worried (while carried or in the air), pleased (petted or noticed), shocked (the instant she hits something) and cross (sulking for a few seconds after a rough landing; a pat makes up).
### Fixed
- After walking to the left, a character's eyes looked away from the pointer instead of towards it.
### Added
- **Pop sounds** on the Fidget pop sheet, with a Sound on/off button. The sound is made by the app; no sound file is used.

## 2.5.0-alpha.8 (test build: news, full-body character, fixes) — 2026-12-16
### Added
- **News card in Widgets** (needs internet; off until switched on): headlines from RSS or Atom feeds you choose, starting with BBC News, BBC Science, Nature and Hacker News. Add or remove feeds; a headline opens in your browser; the last headlines stay visible offline.
- **Character, full body**: the bear and panda now have a body, arms and legs, and there is a new original character, **Mika**, with hair, a ribbon of hair on top and a skirt that trail and swing behind her movement. All three notice the pointer coming near, react to being thrown and to hitting a wall or the floor, and say something of their own now and then.
- **2048**: Undo (button or Z), a move counter, and tiles that pop in and bump when they merge.
### Fixed
- The pop sheet in Fidget no longer spills over the cards below it.
- The five tabs of the clock panel (Alarms, Reminders, Focus, Stopwatch, World clock) are the same width.
### Changed
- The in-app memory check judges the trend over the last 1,500 view switches instead of single rounds, with a stricter limit (3 MB per 300 switches).

## 2.5.0-alpha.7 (test build: character, 2048, Updates) — 2026-12-16
### Added
- **Character** (Widgets → Character, off until switched on): a bear or panda, or your own picture, that lives on the window. Pet it, carry it, throw it. It has gravity and velocity, bounces softly off the floor and walls, squashes and jiggles when it lands or is petted, and swings from your hand while carried. Its eyes follow the pointer; it wanders when bored, dozes when left alone, dances to music, and reacts to reminders, ticked tasks and finished focus sessions.
- **2048** (Widgets → Games): arrow keys, W A S D or swipe; the game and best score are kept.
- **Settings → Updates**: "What's new" (this list) and "Coming next", built into the app; nothing is fetched. Also in Ctrl+K.
### Changed
- `web/app.js` is built from 33 parts; the build also writes `web/whatsnew.js` from `CHANGELOG.md` and `docs/COMING.md`.
### Not in this build
- An anime-style character, imported characters with hair sway and breathing (Live2D or VRM), more mini games, news, Gmail, the voice-notes fix, sheets and charts.

## 2.5.0-alpha.6 (test build: first pieces of E and F together) — 2026-12-16
### Added
- **Fidget card in Widgets**: a spinner to flick, a ball to throw that bounces off the walls, and a 30-bubble pop sheet. Works with the keyboard too (Space flicks or tosses). Nothing is saved or fetched; the animation runs only while something is moving and the panel is visible.
- **Snipping Tool buttons in the Tools card**: "Snip the screen" and "Record the screen" open the Windows Snipping Tool (on macOS, the Screenshot tool).
### Fixed
- Online-library searches, downloads, "Find a free copy" and YouTube title fetching could hold up saving and every other action for seconds while they waited on the network. They now run on their own threads. Regression test added.
### Changed
- The in-app memory check now runs 2,700 view switches and judges the last 900 (the 1,200-switch version gave different verdicts from run to run).
- `web/app.js` is built from 32 parts.

## 2.5.0-alpha.5 (test build E, part 1: online player and Widgets) — 2026-12-16
### Added
- **Online player**: a ▾ button hides it completely while it keeps playing (bring it back from the Music button, the Widgets panel or Ctrl+K); drag it anywhere by its title bar (remembered; double-click the bar to put it back); a **Volume** slider for YouTube (remembered).
- **YouTube playlists longer than 200 songs**: "Later songs ›" and "‹ Earlier songs" open the player 200 songs further on or back, and the end of song 200 carries on into the next 200 by itself. If YouTube answers with the same songs, the app says so and stops offering it.
- **Tools card in the Widgets panel**: Quick capture, Open PowerShell, PowerShell as administrator, and show/hide the online player.
### Not done yet in test E
- Voice-notes fix, audio devices, news, Gmail, online-library improvements and the new subject sources.

## 2.5.0-alpha.4 (test build: rest of batches B, C and the literature sources) — 2026-12-16
### Added
- **YouTube playlists play right through, with controls**: previous, play/pause, next, Repeat off / Repeat playlist / Repeat this song, Shuffle, Auto next, and a list of every song that you can click. Choices are remembered per playlist. Song titles are fetched from YouTube while it plays (needs internet, like YouTube itself).
- **More literature sources** in Library → Online: PubMed direct (NCBI E-utilities), Crossref, open-access journals (DOAJ) and Open Library, each with its own switch. **Find a free copy** on publisher-only results asks Unpaywall whether a free, legal copy exists (it requires an email address, asked for once and kept in Settings → Online).
- **Document templates**: "+ New document" offers Blank, five built-in layouts and your own; **Save as template** in the document toolbar; your templates can be deleted from the same menu.
- **Links between Library items and backlinks**: **Link to item** in the document toolbar; a click opens the linked item; each item shows "Linked from".
- **Notes on a Library item** (annotations): under any file in the reader, with an optional page or place; delete has Undo.
- **Citation export**: Library → **Citations** saves RIS (Zotero, EndNote, Mendeley) or BibTeX for the shelf or bookcase on screen, notes included.
- **Time zone per event**: the editor has a Time zone box; the event keeps that zone's clock time and shows at the right local time, through both zones' clock changes. Shared `.ics` files name the zone; CSV export has a Time zone column.
- **Quick capture**: Ctrl + Alt + H from any program (while the app is running) opens one box; a time in the text makes a reminder, anything else a task; the window then goes back to the tray or taskbar. Also in Ctrl+K. Switch in Settings → App.
- `docs/decisions/007` to `009`.
### Changed
- Schema version 8 (see docs/DATA.md), with a migration test from 7. Older builds open a version 8 file read-only.
- "+ New document" opens a menu instead of creating a blank document straight away.
- `web/app.js` is built from 31 parts. New dependency: `tauri-plugin-global-shortcut` 2.
### Not done (said plainly)
- **Spotify playlists cannot be controlled from the app.** Spotify's embedded player offers no next, previous, shuffle, repeat or track list to the page that hosts it. The Spotify player still plays the whole playlist and you pick songs inside it.
- OpenAlex (now needs an account key for every request) and Standard Ebooks (not confirmed) are not included.
- Highlighting inside a PDF page is not possible with the built-in PDF viewer; notes sit beside the file instead.

## 2.5.0-alpha.3 (test build: batch D part 1 of 2.5) — 2026-12-16
### Added
- **Online library** (Library → Online; needs internet; off until turned on): search PubMed and PubMed Central (through Europe PMC), arXiv and Project Gutenberg together; each result labelled Free download, Free to read online, Publisher's page or Listing only, with a filter; download free PDFs, EPUBs and text into the Library for offline reading; Save citation for anything.
- **Hot topics**: follow up to 12 subjects; the newest items for each are fetched, refreshed every 6 hours while the app runs, and kept for offline viewing.
- **Google search in Ctrl + K** (Settings → Online, off by default): opens the browser.
- **Open PowerShell** and **Open as administrator** in Settings → App (Terminal on macOS).
- Settings has an "Online (needs internet)" section with every online switch in one place.
- `docs/decisions/006`.
### Changed
- `web/app.js` is built from 29 parts.
### Security
- Downloads accept https addresses only, are limited to 200 MB, and are kept only if the first bytes are a real PDF, EPUB or text file. Search results are treated as untrusted text.

## 2.5.0-alpha.2 (test build: batch B part 1 and batch C part 1 of 2.5) — 2026-12-16
### Added
- **Documents written inside the Library**: title, text styles, sizes, fonts, lists, pictures (inline), links; saved as you type; searchable; Export .md and Export .html.
- **Bookcases**: broad categories that hold shelves. Right-click a shelf to move it in or out.
- **Voice notes**: record from the microphone onto the notes space (● Voice) or into a Life Note (● Record). Sound only.
- **Calculator**: a card in the Widgets panel; live answer while typing; Up/Down for earlier sums; named values (`od = 4.2`); lines starting with an operator carry on from the last answer; open brackets close themselves; statistics (mean, median, sd, var, sum), more functions, eight physical constants; NORM/SCI display; Pin; history and named values kept between sessions.
- **Flashcards** (Library → Flashcards): decks, plain-text cards, daily study with Again / Hard / Good / Easy and SM-2 spacing, CSV import and export, found by Ctrl+K.
- **Focus timer** (Clock → Focus): focus and break lengths, optional task that collects the minutes, daily total, notifications.
- Links (`http`/`https` only) are allowed in rich text. Schema version 7, with migration from 6 and a migration test.
### Changed
- The wheel over the weather hours row now only moves the hours; it no longer scrolls the Widgets panel at the first or last hour.
- The calculator panel is wider and its history rows are now two buttons (reuse the sum, insert the result) instead of copy-on-click.
- `web/app.js` is built from 28 parts. The search index is rebuilt once on first start (index schema 3).

## 2.5.0-alpha.1 (test build, batch A of 2.5) — 2026-12-16
### Added
- **Drawing on the notes space**: pen, marker, pencil, line, arrow, box, circle and eraser, with thickness and any colour. Undoable. Schema version 6 (`strokes`), with migration from 5 and a migration test.
- **Notes background colour** in Settings → Appearance.
- **Titles, headings, subheadings, text sizes and fonts** in sticky notes (a bar appears while writing) and Life Notes.
- **Pictures, videos and sound on cards**, tasks and events; the first picture is the card's cover.
- **Scientific calculator** (C): typed sums or buttons, degrees or radians, `ans`, history.
### Changed
- The weather hours row scrolls sideways with an ordinary mouse wheel.
- Life Notes toolbar: "H" and "¶" buttons replaced by the Text style list.
- `web/app.js` is built from 26 parts.
### Fixed
- The media clean-up at start now keeps files attached to cards (before this build nothing could attach them).

## 2.4.0 — 2026-12-16
### Added
- **Search everything** (Ctrl/Cmd+K, `/`, or the magnifier): events, tasks, board cards, reminders, sticky notes, Life Notes and the text inside Library files, from an offline full-text index. Typing `>` lists 20 actions.
- **Reminders** in the clock panel (R): typed in plain English ("call mum at 5pm", "in 20 min", "every weekday at 8:30"), one-off or repeating, with Snooze. Reminders that came due while the app was closed show as "Missed reminder" at the next start. Reminders widget.
- **Backups**: automatic daily or weekly copies in `backups/` (newest 14 kept by default), Back up now, and a Restore window. Restoring first saves what you have as a "Before a restore" copy. Restore from a file accepts backups from older versions.
- **Export**: everything as one .zip (data, library, pictures, music), notes as Markdown, calendar and tasks as CSV.
- First-run question: start with Windows / open at login, since reminders need the app running.
- Data schema version 5 (`reminders`), with migration from 4 and a migration test.
- `docs/decisions/005`, and Search, Reminders and Backups sections with diagrams in ARCHITECTURE.
### Changed
- Undo history is now also limited by size (16 MB of text), not only to 80 steps, so very large data cannot make it grow without bound. Reminders are undoable.
- "Export backup" now writes the complete data document.
- `web/src/20-clock-wiring.js` renamed `90-clock-wiring.js`; `web/app.js` is built from 24 parts.
- New dependency: `rusqlite` 0.44 with bundled SQLite (see Dependencies in README).
### Fixed
- "Export backup" left out the Library list, Life Notes, online music links, weather places and view settings.
- The confirm dialog's button is no longer red for actions that delete nothing.

## 2.3.0 — 2026-12-16
### Added
- Data schema version 4 with explicit, tested migration from every older file; a one-time backup is kept before migrating.
- Recovery: a damaged data file is set aside (`calendar-data.corrupt-<ms>.json`) and the last backup is opened, with a message.
- Files from a newer app version open read-only and are never overwritten.
- `docs/`: ARCHITECTURE, DATA, TESTING, USER-GUIDE, TROUBLESHOOTING, decision records.
- ESLint for the frontend; npm scripts `lint`, `test`, `fmt`, `clippy`, `build:web`.
### Changed
- `web/app.js` is now generated from 21 feature files in `web/src/`.
- Saves are flushed to disk (`fsync`) before replacing the data file.
- Rust code formatted with `cargo fmt`; `cargo clippy -D warnings` is clean on Linux and Windows targets.
- No `unwrap`/`expect` remains outside tests.
### Security
- `zip` crate upgraded from 2.6.1 to 9.9.0 (six RustSec advisories, found by the first `cargo audit` run). The app only reads named entries and never extracts archives to disk, so the extraction advisories were not reachable.
### Fixed
- A damaged data file used to load as empty, and the next save then replaced the good backup with the damaged file.
### Removed
- Leftover Electron-only test scripts (`test/leak.js`, `music.js`, `player.js`, `shoot.js`, `wheel.js`).

## 2.2.0 — 2026-12-16
### Added
- Library (any file, shelves, tags, in-app viewers, offline search inside text, Word and EPUB files), Life Notes, starter-library folder.
- Drag-to-select on the notes space, boards, month view and Library; right-click menus.

## 2.1.0 — 2026-12-16
### Added
- Renamed to Helium Workspace. Widgets panel, weather (opt-in, online), clock panel (alarms, stopwatch, world clock), YouTube and Spotify in the music player, sound files on the notes space, multi-select, Del, undo/redo.

## 2.0.0 — 2026-12-16
### Changed
- Rebuilt on Tauri and Rust (was Electron). Music engine moved to Rust.
### Added
- Alarms, pan/zoom notes space with pictures and videos, copy shortcuts, crash and freeze logs.
