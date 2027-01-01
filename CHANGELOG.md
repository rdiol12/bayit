# Changelog

Every change to בית (Bayit, formerly SalaryApp), newest first, grouped by what it gave the user.
Each line links to its pull request. Builds are numbered by hand since PR 81,
so a change reaches the phone in the first build made after it merged.

## January 1, 2027

### One menu for every app
- Holding an app opens a menu beside it, the same on בית's home screen and in האפליקציות שלי: open, add to the phone's home screen, widget, open when בית starts, edit, rename, update from a file, share as a file or a QR code, its page in the store or a way to upload it, and delete. Every app has it, old and new, and the salary app and .ipa apps have the rows that fit them
- Deleting asks first, as before, and says what goes with the app. In האפליקציות שלי a long press used to go straight to that question

### The connection to the store is a closed part
- The part of בית that talks to the store (signing in, sending and bringing apps, updates) comes ready-made. It isn't shown in the code editor, in its search or in a shared copy, and can't be changed there. Everything else in בית stays open to change
- A copy of בית that somebody shares works with the connection that is already on the phone that loads it. A phone with an older בית updates first
- Signing in stays as it was: nobody has to sign in again after the update

### Updating with one tap
- When there is a new version, a line on the home screen says so. Its page shows what changed and has one button, "עדכון": בית brings the new code, checks it and opens again, without installing. It is in the downloads page like everything else that comes, so you can close the page and carry on, and install when you want. The same page goes back to the version before
- Each update is signed, and the phone checks the signature with a key that is part of בית's code. The server it comes from can't make or change one. A version that is older, cut off or changed on the way isn't installed, and a version that doesn't reach the first screen goes back by itself, with everything as it was
- Changes you made to בית's code stay when the new version didn't touch the same file. Otherwise בית asks first and keeps your change aside, as a file you can share or load again
- A version that also changes parts only a build can bring says so, and leads to the download page
- Updates come through the store: once a day while it is on and you are signed in, with a switch of its own in the settings. While the store is off, בית doesn't contact it at all. Loading בית's code from a file or from GitHub works as before, and nothing there needs a signature

### Downloads and updates
- A download, an install or an update no longer freezes בית. The work is done in small pieces with the screen's turn between them, and the files come and are opened beside it, so you can go on using בית, close the store or open another app meanwhile
- "הורדות ועדכונים", one page for all of it, opens from the home screen and from the store while there is something in it: what each one does now, how much came, a way to stop it or try again, and what finished. The same progress shows where you pressed. Apps from the store and their updates, packages, the full Python, an app from another phone's QR code and בית's own code all go through it, two at a time
- An app changes only when all of it has arrived. Stopped, cut, out of room or with בית closed in the middle, the version before stays as it was, and a second try brings only the files that are missing. On iPhone, downloads wait while בית isn't on the screen and go on by themselves when you come back

### The store: whole projects and e-mail
- A .zip or an app file goes up to the store straight from the phone, without adding the app to בית first. Everything it needs goes along: screens, pictures, fonts, sounds, its own Swift and Objective-C modules, and its packages in exact versions. A page shows what goes up, what was left out and why, and lets you leave the project's `.env` at home
- An app in the store can be up to 8 MB (was 3). On Android, one over 1.5 MB can't be added, and the page says so
- An e-mail address for a store account, if you want one: a code by mail opens the account when the password is forgotten. Joining with an invitation code
- Updates are looked for again when you move between the tabs of the store, and very long lines of code are cut on the code page, so it opens fast

### Whole projects, more languages and packages
- A .zip of a whole project from a computer (Expo, React Native or Python) opens as one app: folders, screens by files, pictures, fonts, Tailwind classes and its package list. The first time it opens, one button installs every package it uses, in the project's own versions
- Whole apps can be written in Python, Lua and Ruby, or be a web page (HTML, CSS and JavaScript files), with the same parts, saved data, timers, charts and phone abilities. "אפליקציה חדשה בשפה אחרת" starts one, and the examples have one of each. The code editor colours Ruby, HTML and CSS too
- Python packages from PyPI: the first one brings the full Python 3.14, downloaded once. npm packages now have search, a choice of version, a check for updates, and a check of each file's signature; many that failed before work now, `firebase` among them. An error about a missing package offers to install it. `npm` and `pip` work in an app's terminal
- More than 60 popular packages with Swift or Kotlin work with nothing to install, because בית has its own version of each: camera, location, sensors, sound and recording, files, contacts, calendar, notifications, gestures, animations and more. Each app asks for each private thing by itself, and its page shows what was allowed, with a switch
- An app with a package בית can't run still opens: only that part stays empty, with the package's name
- Fixed: an .ipa app opened from its own icon on the home screen didn't start by itself, and its signing page could fail to open
- Direct phone access can call a short list of plain C functions (`objc.c`) and pass a real address (`objc.url`), and stays off until it's allowed for that app
- On iPhone, packages that bring their own Objective-C run with no new build: בית reads the package's code and runs it in the app's sandbox, for example `react-native-fs`, `react-native-sound` and `react-native-biometrics`. Such an app asks for direct phone access first. Packages that need another library still wait for a build
- Packages with their own Swift run the same way, with no build (iPhone): Sign in with Apple, location, ad tracking, the photo library, screen capture, store reviews and more. A project loaded from a computer keeps its own Swift and Objective-C modules

### A store of apps
- "חנות האפליקציות": people upload apps they built in בית, and others search them by name, read their code and add them; בית adds the app by itself. Each page shows who uploaded it, the maker's explanation, and how many added and liked it. Looking around needs no account; reading the code, adding and uploading need a user name and a password. The sign-in is kept encrypted on the phone. Off until it is turned on in בית's settings, and while it is off בית never contacts it. A link to an app in the store opens its page
- Games on two phones or more: `api.rooms` in an app opens a room with a six-letter code, and the players' phones pass messages through the store's server. בית asks before the first game, and shows a player's name to the others only if they agree. Works only while the store is on
- New apps wait for the store owner's approval, and the store never runs what is uploaded
- בית connects to one store only: its address is built in and can't be changed in the app

## December 31, 2026

### A whole app in one QR code
- "שיתוף בקוד QR" now shows one code that stands still, also for a big app, instead of dozens of codes one after another. Scanning it in האפליקציות שלי adds the app by itself, with all its screens, code and installed packages, and offers to open it. A small app is inside the code; a bigger one comes straight from the phone that shows the code, encrypted, over the same Wi-Fi or a hotspot, or between two iPhones even without a network. No server and no internet. What the app saved, its sign-ins and its permissions are not sent. The iPhone's camera can scan the code too: בית opens and asks before adding. The codes one after another are still there, for a network that blocks phones from each other and for older versions. Needs the new build on both phones
- An app shared as a file or as several codes also carries the list of packages it needs. It was left out before

### בית's own code
- The code editor is new, for the apps you built and for בית's own code. Typing stays quick in the longest files, with colors in all of them, and Hebrew can be typed in the code; two Hebrew texts side by side no longer change places on the screen. Above the keyboard: undo and redo, arrows that repeat while held, a select key that makes the arrows stretch the selection, the signs code needs, and a strip that offers names while you type (a name from another file brings its import) and actions for what is selected. Long lines wrap under their own indent, or scroll. Two fingers change the size of the letters. Runs on a build that has "הקוד של בית", without a new one
- Many files at once: open files are tabs, each with its own undo and place, also after בית was closed. A few letters find a file, "חיפוש בכל הקבצים" searches and replaces in all of them, "חלקי הקובץ" lists the functions of a file and goes to a line, and "להגדרה" jumps to where a name is made, with a way back
- Mistakes are marked at their line before the code runs: the syntax, imports of files, packages or names that aren't there, and names nobody made. When changed code of בית doesn't start, the page opens the file at the line that failed
- In בית's own code, what is typed is kept by itself, "הרצה" at the top of the editor runs it, and "הצגת השינויים" shows what changed in a file, with a button that puts each change back
- "הקוד של בית", in בית's settings: בית itself is now open like the apps inside it. "שיתוף בית" sends all of its code in one file, with the changes made to it and nothing of the person's own (no data, sign-ins or apps). "עדכון בית מקובץ" loads such a file from anyone, or a .zip of the project; "עדכון בית מ-GitHub" gets the newest code from the project's page. "עריכת הקוד של בית" opens every screen and file in the code editor, with a search and a check while typing. Running the changes opens בית again with them, without installing anything. Before a file is loaded, one line says that it runs with access to everything in בית. Needs the new build
- Fixed: on a phone every file was refused, with "Cannot read property 'strictCheck' of undefined", so בית's code could not be changed at all in the first build that had it. The phone's engine treats loops in code it compiles itself in its own way; בית now prepares them for it
- If the changed code doesn't reach the first screen, the next launch goes back by itself to the version before it, or to the code בית was built with, and says why. In the iPhone's Settings, בית has a page with a switch for the built-in code. Code that needs a package this build doesn't have is not loaded. Native parts (Swift, Kotlin, permissions, packages) still need a build. After a new build, the changes can be moved to it. Needs the new build

### Apps inside בית
- Apps fill the whole screen. A strip in בית's own colour used to show above every app, behind the clock. An app's own colour now goes up to the edge (its background, its header or the top of its gradient), and the clock and the battery turn white or black to be read on it. The salary app's blue header goes up too, and its lists run down to the bottom edge, behind the tab bar. The clock is white in the open apps switcher. Needs the new build
- Every app has the salary app's home button, at the top right: a tap goes to בית's home screen and a long press opens the switcher. It sits in a thin row of its own, so it covers nothing of the app. It replaces the small handle and pulling the app down, and the chevron in apps with a title bar. Swiping from the edge still works. Web apps from .ipa files have the button too. Needs the new build
- Fixed: an app you built could come back from the background with only its background showing, for example after going home and opening another app. Hidden apps now keep their size and place. Needs the new build
- Fixed: when the phone closed the hidden page an app's code runs in (to free memory), the app could stay stuck, or start again without what it saved last. Needs the new build
- Video in React apps can go on in a floating window (picture in picture) when the user leaves the app, for the phone's home screen or for another app inside בית; the window's return button goes back to the app. Turning the phone sideways can fill the screen with the video, and turning it back returns. A swipe down on the video is an event the app can use, for example to go on in a small player. Each is a prop of `VideoView`, written in the README. Needs the new build
- "עדכון האפליקציה מקובץ", a button at the top of the page of each app you built, installs a new version of that app over the one you have: from a shared app file, or a .zip with a whole app or only the code files that changed. It says what will change and asks, saves, and says when it is done. The app keeps its name, picture, permissions, everything it saved and its sign-ins. Needs the new build
- Fixed: updating an app from a file also saved changes on its page that were not saved yet, for example the header switched on by a touch while scrolling. It now asks about them first. Tabs the user hid stay hidden after an update with new screens. Needs the new build
- Three more packages work in React apps, written as in their own docs: web pages (`WebView` from `react-native-webview`), video in the phone's own player (`useVideoPlayer` and `VideoView` from `expo-video`) and encrypted storage (`expo-secure-store`, or `api.secrets` in any app). Pages and videos load only over https and only with the app's internet permission, asked once; taking it back closes them. Cookies and sign-ins of a page are not kept or shared between apps. Each app reads only its own secrets; they stay out of backups and shared apps and go when the app is deleted. Needs the new build

## December 28, 2026

### Android
- Android: בית closed right away with a "keeps stopping" message instead of opening. Release builds now shrink and rename the app's code (a newer Expo default), and that removed a part the background task system needs as the app starts. Android builds no longer shrink the code, so בית opens again. It also keeps the real class names that the phone bridge for apps you built looks up by name. Needs the new build ([#166](https://github.com/rdiol12/SalaryApp/pull/166))
- Android: the first build after that failed with "Java heap space". Without the shrinking, the build needs more memory than Expo's default 2 GB, so it now gets 6 GB

## December 25, 2026

### Widgets
- iPhone: the salary icon in the Dynamic Island showed as an empty square while the shift timer ran (the lock screen showed it fine). The island now draws the icon itself (the blue square, white circle and ₪) instead of using the picture. Needs the new build ([#165](https://github.com/rdiol12/SalaryApp/pull/165))
- iPhone: apps added from an .ipa file are in the "אפליקציות בית" widget too, with their own icon picture, and a tap opens them. בית copies each .ipa app's icon where the widget can read it. Apps built in בית keep their emoji on their color. Needs the new build ([#165](https://github.com/rdiol12/SalaryApp/pull/165))
- Every app shows its own icon, the one on its tile in בית, wherever it appears outside the app: the "אפליקציות בית" widget (next to the title, and big on the widget of an app that has no widget of its own), its lock screen widgets, and an app's Live Activity on the lock screen and in the Dynamic Island. The salary app shows its ₪ icon there and on its own "שעות ושכר" widget, lock screen widget and shift timer, where a wallet symbol used to be. Apps you built show their emoji on their color, as on בית's home screen. An app's widget can also show its icon with `{ type: "icon" }`. Needs the new build ([#164](https://github.com/rdiol12/SalaryApp/pull/164))

## December 23, 2026

### Salary app
- The salary screens sometimes opened empty, with no shifts, until the app was closed and opened again. The screens started before the shifts finished loading and kept the empty list they started with. They now start with the shifts as they are when the screen actually starts, and pick up shifts that load later. Needs the new build
- A job could lose its shifts as the app opened. A shift saved in the first moment after launch (a shift ended from the widget, the lock screen timer or the app icon's menu, or a script that runs when the app opens) was saved as that job's whole list, over every shift stored for it. Such a change now waits until the job's shifts are read and is added to them. The widget, the app icon's menu and scripts also wait for the shifts before they act. Needs the new build

## December 22, 2026

### Apps inside בית
- Several apps can be open at once. Leaving an app (its handle, its chevron, the salary app's home button) keeps it open, just as it was left: its page, typed text, scroll and anything it was running. Up to 4 apps you built stay open, plus the salary app; opening a fifth closes the one used longest ago. A new "אפליקציות פתוחות" switcher (the button next to settings on בית's home screen, or a long press on an app's handle, chevron or the salary app's home button) shows each open app as a card with a picture of its screen. Tap a card to go back to that app, swipe it up or tap its ✕ to close it, or "סגירת הכל". The pictures need the new build; until then the cards show the app's icon. .ipa apps still run one at a time (an iOS limit) ([#162](https://github.com/rdiol12/SalaryApp/pull/162))

## December 21, 2026

### Widgets
- iPhone: the per-app entries in the widget list are out again. With them in the list the shift timer disappeared from the lock screen and the Dynamic Island (build after #159). The "אפליקציות בית" widget shows any app. Needs the new build ([#161](https://github.com/rdiol12/SalaryApp/pull/161))
- iPhone shift timer (lock screen and Dynamic Island): looks like the app now instead of a blue gradient. The card uses the app's card colour and follows the phone's light or dark mode, the timer is green like the running clock in the app and on the widget, with soft grey chips and a soft red "סיים" button. Needs the new build ([#160](https://github.com/rdiol12/SalaryApp/pull/160))
- iPhone: the widget part is back to one fixed list of widgets, as it was when the shift timer last showed on the lock screen and island: "שעות ושכר" and "אפליקציות בית" (which shows any app). The separate entry per app is out of the widget list for now. Needs the new build ([#158](https://github.com/rdiol12/SalaryApp/pull/158))
- While a shift is running, the timer on the widgets (home screen, lock screen, Android) and on the lock screen shift timer counts only the running shift, like the clock in the app. It used to add the hours already saved that day, so a second shift started at 8:00:00. Needs the new build ([#155](https://github.com/rdiol12/SalaryApp/pull/155))
- iPhone: the widgets stopped again in the build with the shorter widget list (1.9.1), so that change is taken back: the widget part is the same as in build 1.9, where the widgets ran. Every app has an entry in the widget list again, for now. Needs the new build ([#154](https://github.com/rdiol12/SalaryApp/pull/154))
- "בדיקת הטלפון": the test timer is drawn as plain text ("הטיימר מצויר ✓") and the widget log gets a "טיימר משמרת" line each time iOS asks for the timer's drawing, to find why the shift timer stays blank. Needs the new build ([#154](https://github.com/rdiol12/SalaryApp/pull/154))
- "בדיקת הטלפון" now says what the last attempt to show the shift timer on the lock screen did (started, updated, no shift, or the error iOS gave), to find why the timer is missing. A timer that already ended is no longer updated in place of starting a new one. Needs the new build ([#152](https://github.com/rdiol12/SalaryApp/pull/152))
- iPhone: no בית widget ran at all since build 1.12 (missing from the list, then gray or black), and the shift timer was gone from the lock screen and the Dynamic Island. The app places with no app were hidden in a way that makes iOS drop every widget. They are now simply left out. Needs the new build ([#150](https://github.com/rdiol12/SalaryApp/pull/150))
- iPhone: the widgets showed only gray bars. Each one looked up the shared data dozens of times while starting, slowly enough that iOS gave up. Now it looks once. Needs the new build
- Settings → "בדיקת הטלפון" now shows what the widgets have to show (salary data, apps) and their last runs: which widget, how it ended (ok / no data / no App Group) and how long it took. Running it also asks all widgets to refresh; run it again a few seconds later to see the result. Needs the new build
- "בדיקת הטלפון" also watches the widgets live for 8 seconds and lists each step they report (started, reading the shared data, done), so a widget part that doesn't start or gets stuck shows where. Needs the new build
- "בדיקת הטלפון" also shows how the widget part was signed at install (app id, App Group, profile), which widgets iOS has on screens, and starts a 5 second test Live Activity, reporting iOS's error if it can't. Needs the new build
- iPhone: בית's widgets are back in the home screen and lock screen widget lists. The widget and the app each had an App Intents type with the same name, which iOS couldn't tell apart. Needs the new build

### iPhone apps (.ipa) inside בית
- More for .ipa apps: each one has its own tile on בית's home screen and can get a phone home screen icon with its own picture; an installed app opens straight from its tile or icon. Inside an app a small "‹ בית" button (drag it anywhere, or hide it) comes back. Each app gets its own settings, apart from בית's. Frameworks with a name בית already has are renamed automatically instead of clashing. Cordova web apps get the basic plugins (device, clipboard, status bar, splash screen…). Long-press an app for: details (name, version, id, a new icon), a hex view for any file, export as .ipa to share, and its data (back up to a file, restore, reset). Needs the new build ([#136](https://github.com/rdiol12/SalaryApp/pull/136))
- בית opens `.ipa` files: pick one in בית's settings → "אפליקציות iPhone", or "Open in בית" from Files. You can browse and edit all its files (Info.plist and other plists as JSON, texts, images; any file can be replaced). Web/JS apps run right away. For native apps, "prepare install" builds a copy of בית with the app's code inside, which you install with SwiftIPA (signed with your own certificate, data kept). After that a tap restarts בית straight into the app, and three fingers held for a second come back. Needs the new build; App Store copies must be decrypted ([#135](https://github.com/rdiol12/SalaryApp/pull/135))

### Ways around what the phone doesn't let apps inside בית do
- iPhone home screen icon in one go: בית serves the icon's profile from the phone itself, Safari opens it and hands it to Settings, so there is no saving to Files first. A "פתיחת ההגדרות" link goes straight to the install screen ([#134](https://github.com/rdiol12/SalaryApp/pull/134))
- The widget list always has one spare "האפליקציה הבאה" entry, so an app made after this build still gets its own widget without waiting for the next one ([#134](https://github.com/rdiol12/SalaryApp/pull/134))
- Notifications from the internet without a server: an app can ask בית to look at an address now and then (`api.notifications.watch`, every 15 minutes or more) and get its own notification when what's there changes. It works with the app and בית closed, needs the app's internet and notification permissions, and is removed with the app ([#134](https://github.com/rdiol12/SalaryApp/pull/134))
- Android: each app's own home screen icon shows its badge number, drawn onto the icon ([#134](https://github.com/rdiol12/SalaryApp/pull/134))
- iPhone share menu: the apps that take what is shared are listed right in the share sheet. בית opens straight into the chosen app, and when iOS doesn't let it open, a notification a few seconds later does ([#134](https://github.com/rdiol12/SalaryApp/pull/134))

### Apps inside בית behave like installed apps
- Search and Siri: every app is in iPhone search (Spotlight) and opens from there, and in Siri and the Shortcuts app ("פתח את מים בבית"). An app can name things it does (`api.actions.set`), and each one becomes a Shortcuts action and a Siri phrase that opens the app with it. The apps you opened last are on the long-press menu of בית's icon (on Android also in the launcher's search) ([#133](https://github.com/rdiol12/SalaryApp/pull/133))
- Each app's own widget in the phone's widget list (iPhone, from iOS 16.4), next to "אפליקציות בית". Long-press a tile → "Add widget": on Android the launcher adds it already showing that app ([#133](https://github.com/rdiol12/SalaryApp/pull/133))
- Badges: an app sets a number (`api.badge.set`). It shows in red on its tile and its long-press menu item, and בית's icon shows the sum ([#133](https://github.com/rdiol12/SalaryApp/pull/133))
- A Live Activity for any app (`api.liveActivity.start`): a title, a value, a progress bar and a timer the phone counts, with one button, on the lock screen and in the Dynamic Island. On Android it is an ongoing notification, shown as a status bar chip on Android 16 ([#133](https://github.com/rdiol12/SalaryApp/pull/133))
- בית in the phone's share menu: share text, a link, pictures or files from any app to בית, pick which app gets them, and the app reads them with `api.share.received()` (it asks once with `api.share.accept`) ([#133](https://github.com/rdiol12/SalaryApp/pull/133))
- Maps: `<Map>` with markers and taps, with no Google key (OpenStreetMap, the same on both phones). Code written for react-native-maps works too. The map pictures need the app's internet permission, asked once ([#133](https://github.com/rdiol12/SalaryApp/pull/133))
- "בדיקת הטלפון" in בית's settings checks the new build's phone parts in one tap. New example app "מקומות" uses all of the above. Everything here except maps needs the new build ([#133](https://github.com/rdiol12/SalaryApp/pull/133))

### Share apps by QR code
- An app can now be shared as QR codes, not only as a file: app settings → קבצים → "שיתוף בקוד QR" shows the app as a few codes that change on screen, and on the other phone האפליקציות שלי → "סריקת קוד QR" collects them with the camera and adds the app. No internet needed. Very big apps (over about 60 KB) still go as a file ([#132](https://github.com/rdiol12/SalaryApp/pull/132))

### Apps on the phone's home screen, and בית's own settings
- The first time you open an app from בית (salary included), בית asks once whether to add it to the phone's home screen. Long-press any tile for its menu: "Add to home screen" starts right away (Android shows its own add prompt; on iPhone the icon file opens in the share sheet, then it's installed in Settings), or open that app straight when בית starts. The salary app has its own ₪ icon again, bundled with it, on its tile and its home screen icon, which opens straight into salary.
- The gear on בית's home screen opens בית's own settings (colors, language, what opens at launch, home screen icons for every app) instead of the salary settings, which stay inside the salary app and are one tap away from there ([#123](https://github.com/rdiol12/SalaryApp/pull/123))

### A widget for every app
- Every app inside בית can have its own home screen widget: the app describes it (a title, a big number, lines, side-by-side stats, a list, a progress bar, buttons, plus the lock screen), and בית fills `{{name}}` slots from the app's data, so the widget updates by itself whenever the data changes, even with the app closed. Add the new "אפליקציות בית" widget and pick an app in its settings: every app that has a widget, salary included, is listed there on its own, with no new build per app. A button on the widget opens the app with that action. Apps use `api.widget.set()` or a `widget` field in app.json; new example app "מים". iPhone needs iOS 17, and both phones need the new build ([#115](https://github.com/rdiol12/SalaryApp/pull/115))

### Notifications for each app
- Every app inside בית can send notifications, shown with that app's own name and picture (its emoji and color, its home screen icon, or a photo you pick). They're off until you allow them for that app, from a one-time question or a switch in its settings, and a test button shows how they look. Tapping one opens that app. On Android each app gets its own notification category. Apps use `api.notifications.send()` now, or `.schedule()` for a time or a repeat; the scripts' `notify()` uses the same switch. On iPhone they're communication notifications: the app's picture is the big icon and בית's icon is a small badge on it (needs the new build). All local, no server ([#112](https://github.com/rdiol12/SalaryApp/pull/112))

### Apps feel native
- Screens inside an app (`<Stack>`) follow the finger on a swipe back from the screen's edge, and each open screen keeps what it held. From an app's first screen the same swipe moves the whole app away, and pulling the handle at the top down drags the app closed. New parts drawn on the phone's side with no round trip: `<DrawPad>` (the line appears under the finger) and `<TouchArea>` with `<Follow>` (a part that sticks to the finger, for games). The example apps now use bottom sheets instead of pop-ups and swipe to delete rows ([#109](https://github.com/rdiol12/SalaryApp/pull/109))
- A page in an app no longer sits shifted to the side with its cards cut at the screen's edge: padding written on a scrolling list now goes around its content, as the phone expects, and a list that scrolls up and down can't be dragged sideways ([#127](https://github.com/rdiol12/SalaryApp/pull/127))
- Swipes work again, through the phone's own gesture system: a short swipe changes the salary tab (the page itself stays put), a swipe from the screen's edge goes one screen back inside an app or moves the app away from its first screen, and the handle pulls an app down. Drawing and the game's finger tracking use the same system ([#126](https://github.com/rdiol12/SalaryApp/pull/126))
- Screens no longer slide sideways with the finger: the salary pages stay put (tabs change from the tab bar), and an app's first screen doesn't move on an edge swipe. Only a screen you opened inside an app slides back, and the handle pulls an app down ([#125](https://github.com/rdiol12/SalaryApp/pull/125))
- Taps in apps are faster: after the first screen, the app's code sends only the parts that really changed, and only those are drawn again (before, the whole screen went back and forth and was redrawn on every tap). In a slowed-down browser the speed test's median went from about 75 ms to about 30 ms. The speed test now also shows where the time goes: the app's code, the way there and back, and drawing ([#124](https://github.com/rdiol12/SalaryApp/pull/124))

### Code editor
- A real terminal in the code workspace: Unix commands (ls, cp, mv, mkdir, grep, sed, awk, find, tar, gzip, diff, …) with pipes, redirects, `;` and `&&`, on the app's folder. On iPhone it is ios_system (the engine behind a-Shell), on Android the phone's own shell. Files the commands change come back into the editor. `run`, `js`, `python -c`, `lua -e`, `check` and `format` run your code in the sandbox. Needs a new build; no network commands ([#111](https://github.com/rdiol12/SalaryApp/pull/111))
- The code editor is now a pro editor: syntax colors, line numbers that stay in line (long lines scroll sideways), brackets and quotes that close themselves, Enter keeps the indent, a coding key row above the keyboard (Tab, brackets, arrows, undo/redo), find and replace, a Prettier "format" button, comment toggle, full screen and font size, a console for `console.log` after a test run, tap an error to jump to its line, and suggestions for your own names, keywords and what your modules export. Android now shows code in a monospaced font ([#106](https://github.com/rdiol12/SalaryApp/pull/106))
- Each app has a code workspace like a desktop editor: its folder (app.json, modules/, screens/) in a side panel, open files as tabs. App folders moved to Files → Bayit → apps ([#106](https://github.com/rdiol12/SalaryApp/pull/106))
- AI help in the editor: with your own Claude or OpenAI key (goes online only when you tap send, off until you turn it on), or offline by copying the request to any AI app and pasting the answer back. Changes are shown before they apply ([#106](https://github.com/rdiol12/SalaryApp/pull/106))

### Salary in the sandbox
- The sandbox salary screens are now the default for everyone. Each switch in Settings → Display still brings back its old screen. If the app closes twice right after opening, safe mode draws the old screens for that launch, and "stay with the regular screens" turns all the switches off. The old screens stay in the app for a few builds before they are deleted ([#122](https://github.com/rdiol12/SalaryApp/pull/122))
- The monthly summary can run in the sandbox too (its own switch in Settings → Display): the net card, global-job hours, all jobs, forecast, comparison, goal, charts (now drawn by the screen itself), payslip and employer cards, for one job or all jobs together ([#114](https://github.com/rdiol12/SalaryApp/pull/114))
- The yearly summary can run in the sandbox too (its own switch in Settings → Display): the year arrows, yearly totals, tax refund estimate, net by month and month details with their share buttons ([#116](https://github.com/rdiol12/SalaryApp/pull/116))
- The add shift and shift details sheets can run in the sandbox too (one switch in Settings → Display): dates, types, presets and templates, color tags with the color slider, pay breakdown, extra fields, notes, duplicate, photo and PDF. Sandbox apps get `<SheetHeader>`, a part of a `<BottomSheet>` that stays at the top ([#117](https://github.com/rdiol12/SalaryApp/pull/117))
- The payslip simulation can run in the sandbox too (its own switch in Settings → Display): the summary, the four sections, the full payslip, PDF, Excel and PocketFlow. Its numbers and HTML now live in one place (`utils/payslip.js`), used by the old sheet too ([#118](https://github.com/rdiol12/SalaryApp/pull/118))
- The settings sheet can run in the sandbox (switch "הגדרות"): every part of the old sheet, including the side menu shortcuts. The main app keeps the draft and its checks (`sandbox/settingsForm.js`) and does Face ID, the notification permission, backups and restore. Text fields in sandbox apps no longer lose keys typed while the app answers ([#119](https://github.com/rdiol12/SalaryApp/pull/119))
- The first-launch welcome can run in the sandbox (switch "הפעלה ראשונה"). Since it shows only once, Settings → Display has "הצגת ההפעלה הראשונה" to look at it without saving anything. The first config is built by one shared function (`sandbox/onboardingForm.js`). Sandbox apps get a "slideBack" animation ([#120](https://github.com/rdiol12/SalaryApp/pull/120))
- Phase 5: the phone services (home screen widget and Live Activity, widget links, app icon quick actions, backup reminder, the N-hours alerts and the daily target notification) now run in the main app from `src/bayit/services`, reading the stored config and shifts. The shift alerts follow the job being clocked, not the job on screen, and the clock bar only shows them ([#121](https://github.com/rdiol12/SalaryApp/pull/121))
- The calendar can run in the sandbox too (same switch list in Settings → Display): month grid, swipe or arrows to change month, tap a month to pick one, the chosen shift and its week. Day names are now in the app's language. Apps get `<SwipeArea onSwipe>` for sideways swipes ([#113](https://github.com/rdiol12/SalaryApp/pull/113))
- The shift list can run in the sandbox like the apps you build: Settings → Display → "New screens (preview)". Off brings back the old list ([#124](https://github.com/rdiol12/SalaryApp/pull/124))

### בית (Bayit), the main app
- בית has its own icon: a house with app tiles for a window, on the app's blue (new splash mark and Android adaptive icon too). Builds now say Bayit: the workflow is "Build בית (Bayit)", and the files are `Bayit.ipa` and `Bayit.apk`. The bundle id, App Group and data stay the same, so it installs over the old app ([#108](https://github.com/rdiol12/SalaryApp/pull/108))
- The app is now called בית (Bayit in English) and opens on its own home screen: salary is one app on it, next to the apps you built. Long-press a tile to open that app right away at launch. The salary screen has a home button, and closing any app returns home. The code is split to match: `src/bayit` (the main app and its app engine), `src/apps/salary` (the salary app) and `src/shared` ([#103](https://github.com/rdiol12/SalaryApp/pull/103))

## December 19, 2026

### Apps inside SalaryApp ("האפליקציות שלי")
- Apps feel native: no X button (swipe from the edge to go back, a sheet handle to close, Android's back button), open and close animations, a restart screen when an app stops, and no false "stuck" stop after coming back from the background ([#102](https://github.com/rdiol12/SalaryApp/pull/102))
- Swift by name, the rest: async functions, calls that describe themselves (`swift.auto`), up to 16 values, SalaryApp's own functions, and Kotlin functions by name on Android, including suspend functions ([#101](https://github.com/rdiol12/SalaryApp/pull/101))
- Any Swift function by name, with nothing compiled: apps find a function in an iOS framework and call it, including generics, classes and thrown errors ([#100](https://github.com/rdiol12/SalaryApp/pull/100))
- Swift-only parts of iOS for apps: real SwiftUI views and Swift Charts (Jetpack Compose on Android), CryptoKit, and Apple Intelligence on the phone ([#96](https://github.com/rdiol12/SalaryApp/pull/96))
- More for every app: bottom sheets, the phone's date picker, swipe rows, reminders at a time or on repeat, sounds, the code scanner, an app's own files, opening and messaging other apps, salary values of any month, and a separate WebView (process) per app; example "ארגז כלים" ([#99](https://github.com/rdiol12/SalaryApp/pull/99))
- Speed test for salary in the sandbox: tap timing and the "מבחן מהירות" app ([#98](https://github.com/rdiol12/SalaryApp/pull/98))
- Direct phone access: callbacks (blocks, delegates, listeners), phone views inside app screens (an Apple map, an Android calendar), any data type, and a crash guard ([#95](https://github.com/rdiol12/SalaryApp/pull/95))
- Plugin build workflow: pick the plugin from a menu ([#94](https://github.com/rdiol12/SalaryApp/pull/94))
- Direct phone access with nothing compiled: apps call iPhone (Objective-C) and Android (Java) classes by name, after one permission; example "ישר לטלפון" ([#93](https://github.com/rdiol12/SalaryApp/pull/93))
- The native-lab plugin and the "מעבדה נייטיב" example app ([#92](https://github.com/rdiol12/SalaryApp/pull/92))
- Compiled plugins loaded while SalaryApp runs, without a new build of SalaryApp ([#91](https://github.com/rdiol12/SalaryApp/pull/91))
- Native packages (Swift / Kotlin) for apps, added in the next build ([#90](https://github.com/rdiol12/SalaryApp/pull/90))
- npm packages for apps: install on tap, then offline; package.json and patches ([#89](https://github.com/rdiol12/SalaryApp/pull/89))
- Deleting an app removes everything it saved ([#88](https://github.com/rdiol12/SalaryApp/pull/88))
- A database (SQLite) for each app, plus everyday example apps: notes, drawing, weather, habits, focus ([#87](https://github.com/rdiol12/SalaryApp/pull/87))
- Bigger example apps: a game, a shift planner, receipts ([#86](https://github.com/rdiol12/SalaryApp/pull/86))
- React apps: screens and navigation, charts, icons, gradients, animations, phone features, long tasks, background work, internet per app with permission ([#84](https://github.com/rdiol12/SalaryApp/pull/84), [#85](https://github.com/rdiol12/SalaryApp/pull/85))
- Build your own apps inside SalaryApp, with their own design, code in TypeScript, Python, Lua or HTML, and home screen icons ([#82](https://github.com/rdiol12/SalaryApp/pull/82))

### Builds
- Build numbers like 0.5 are accepted ([#83](https://github.com/rdiol12/SalaryApp/pull/83))
- Builds run only by hand, with a chosen build number ([#81](https://github.com/rdiol12/SalaryApp/pull/81))

### Screen editor (the UI engine)
- Easier for everyone: no-code calculations and rules, plain-language errors, a guided tour ([#80](https://github.com/rdiol12/SalaryApp/pull/80))
- Custom shift fields (tips, km) usable in formulas, and any number card on the widget ([#79](https://github.com/rdiol12/SalaryApp/pull/79))
- Script triggers (shift start or end, new month, app open) and a better script editor ([#78](https://github.com/rdiol12/SalaryApp/pull/78))
- Chart block, conditional colors, templates gallery ([#77](https://github.com/rdiol12/SalaryApp/pull/77))
- Drag to move, and sharing screens by QR code ([#76](https://github.com/rdiol12/SalaryApp/pull/76))
- Safe mode, undo and versions, script safeguards ([#75](https://github.com/rdiol12/SalaryApp/pull/75))
- Share screens as files ([#73](https://github.com/rdiol12/SalaryApp/pull/73))
- Scripts in an offline sandbox ([#71](https://github.com/rdiol12/SalaryApp/pull/71))
- Formulas such as `=month.net` ([#70](https://github.com/rdiol12/SalaryApp/pull/70))
- Build your own pages ([#69](https://github.com/rdiol12/SalaryApp/pull/69))
- Edit screens and tabs in the app ([#68](https://github.com/rdiol12/SalaryApp/pull/68))
- Pages and tabs come from a layout document ([#67](https://github.com/rdiol12/SalaryApp/pull/67))

### Pay and language
- English, with left-to-right layout ([#74](https://github.com/rdiol12/SalaryApp/pull/74))
- Vacation and sick days count toward contract hours on monthly jobs ([#72](https://github.com/rdiol12/SalaryApp/pull/72))

### Look and feel
- Liquid Glass on iOS 26 and 120Hz ProMotion ([#63](https://github.com/rdiol12/SalaryApp/pull/63))
- Running shift on the lock screen and Dynamic Island (Live Activity) ([#56](https://github.com/rdiol12/SalaryApp/pull/56))
- Dark mode: light, dark or follow the phone, switching right away ([#54](https://github.com/rdiol12/SalaryApp/pull/54), [#59](https://github.com/rdiol12/SalaryApp/pull/59))
- Custom shift colors with your own meanings, a tag picker and fully colored calendar days ([#51](https://github.com/rdiol12/SalaryApp/pull/51), [#60](https://github.com/rdiol12/SalaryApp/pull/60))
- Redesigned side menu; its settings shortcuts open only their part; tapping beside it closes it ([#53](https://github.com/rdiol12/SalaryApp/pull/53), [#58](https://github.com/rdiol12/SalaryApp/pull/58), [#62](https://github.com/rdiol12/SalaryApp/pull/62), [#65](https://github.com/rdiol12/SalaryApp/pull/65))
- New About screen: creator, version, links, dedication, memorial candle, drag down to close ([#55](https://github.com/rdiol12/SalaryApp/pull/55), [#57](https://github.com/rdiol12/SalaryApp/pull/57), [#61](https://github.com/rdiol12/SalaryApp/pull/61), [#64](https://github.com/rdiol12/SalaryApp/pull/64))
- Drag-to-close works on all swipe sheets ([#66](https://github.com/rdiol12/SalaryApp/pull/66))
- More space below the net-to-bank card; no red and blue flash on the shift card ([#49](https://github.com/rdiol12/SalaryApp/pull/49), [#50](https://github.com/rdiol12/SalaryApp/pull/50))
- README with sample-data screenshots and a widget GIF ([#52](https://github.com/rdiol12/SalaryApp/pull/52))

## December 18, 2026
- Expo SDK 58 / React Native 0.88 ([#41](https://github.com/rdiol12/SalaryApp/pull/41)), with fixes after it: side menu taps and animation, the settings and add-shift sheets, drag-to-close ([#43](https://github.com/rdiol12/SalaryApp/pull/43)–[#48](https://github.com/rdiol12/SalaryApp/pull/48))
- Tax coordination: stepped rates above a monthly gross, a cumulative threshold from the start month, a tax card for coordinated jobs, and the rule on the payslip ([#37](https://github.com/rdiol12/SalaryApp/pull/37)–[#39](https://github.com/rdiol12/SalaryApp/pull/39), [#42](https://github.com/rdiol12/SalaryApp/pull/42))
- Monthly screen: a full page under the "כל העבודות" summary ([#46](https://github.com/rdiol12/SalaryApp/pull/46))
- Payslip: drag to close from its content; fewer build warnings ([#40](https://github.com/rdiol12/SalaryApp/pull/40))

## December 14, 2026
- README with screenshots and GIFs ([#36](https://github.com/rdiol12/SalaryApp/pull/36))

## December 4 to 10, 2026
- Home screen widget: hours, month pay, start and end shift ([#21](https://github.com/rdiol12/SalaryApp/pull/21)); large and lock screen sizes, every job's hours and pay ([#30](https://github.com/rdiol12/SalaryApp/pull/30)); pages inside the widget ([#31](https://github.com/rdiol12/SalaryApp/pull/31)); each job's hours today ([#34](https://github.com/rdiol12/SalaryApp/pull/34), [#35](https://github.com/rdiol12/SalaryApp/pull/35)); a correct live timer ([#33](https://github.com/rdiol12/SalaryApp/pull/33)); clearer "no access" states ([#24](https://github.com/rdiol12/SalaryApp/pull/24), [#25](https://github.com/rdiol12/SalaryApp/pull/25))
- Android home screen widget, same as iOS ([#32](https://github.com/rdiol12/SalaryApp/pull/32))
- "כל העבודות" summary chip and build numbers on iOS ([#31](https://github.com/rdiol12/SalaryApp/pull/31))
- Start and end shifts from the app icon ([#20](https://github.com/rdiol12/SalaryApp/pull/20))
- Alert at 8 hours with per-day overtime approval ([#15](https://github.com/rdiol12/SalaryApp/pull/15)); daily hours target for monthly jobs ([#16](https://github.com/rdiol12/SalaryApp/pull/16))
- Correct end-of-month forecast ([#17](https://github.com/rdiol12/SalaryApp/pull/17)); annual tax refund estimate ([#18](https://github.com/rdiol12/SalaryApp/pull/18))
- Safe backup and restore with a reminder ([#19](https://github.com/rdiol12/SalaryApp/pull/19))
- Notification permission at launch, with its status in Settings ([#22](https://github.com/rdiol12/SalaryApp/pull/22))
- Monthly screen: salary-month dates, no overlap, folded job details; travel pay in empty months ([#23](https://github.com/rdiol12/SalaryApp/pull/23), [#28](https://github.com/rdiol12/SalaryApp/pull/28))
- Payslip simulator: cleaner layout and close animation ([#27](https://github.com/rdiol12/SalaryApp/pull/27))
- Audit fixes: data safety, Shabbat and sick pay, Face ID lock ([#29](https://github.com/rdiol12/SalaryApp/pull/29))
- IPA packed so SwiftIPA accepts it ([#26](https://github.com/rdiol12/SalaryApp/pull/26))

## November 2026
- Salary month can end at the end of the calendar month ([#13](https://github.com/rdiol12/SalaryApp/pull/13)); monthly or custom dates per job, and a monthly stats crash fixed ([#14](https://github.com/rdiol12/SalaryApp/pull/14))
- Monthly jobs count night hours and contract minimum hours ([#11](https://github.com/rdiol12/SalaryApp/pull/11))
- No more ₪0 pay below the first overtime tier; named bonuses ([#10](https://github.com/rdiol12/SalaryApp/pull/10))
- Several jobs per worker, with the job name on shifts and in the week summary ([#7](https://github.com/rdiol12/SalaryApp/pull/7)–[#9](https://github.com/rdiol12/SalaryApp/pull/9))
- Monthly (global) worker type, 2026 Israeli deductions, extra funds, calendar swipe, shift notes ([#5](https://github.com/rdiol12/SalaryApp/pull/5)); Android CI fix ([#6](https://github.com/rdiol12/SalaryApp/pull/6))

## February 2026
- Android build and a Hebrew README ([#3](https://github.com/rdiol12/SalaryApp/pull/3)); releases with the APK and IPA ([#4](https://github.com/rdiol12/SalaryApp/pull/4))
- Yearly history with month navigation ([#2](https://github.com/rdiol12/SalaryApp/pull/2))
- First round of bug fixes and UI improvements ([#1](https://github.com/rdiol12/SalaryApp/pull/1))
