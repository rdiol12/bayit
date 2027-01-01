<div align="center">

<a href="https://www.buymeacoffee.com/rdiol12" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="45"></a>

<br><br>

<img src="assets/icon.png" alt="Bayit" width="110">

# Bayit (בית) · the app that runs your apps

**Bayit is an open source app for iPhone and Android that other apps live in. You build them on the phone itself, load them from a computer, or get them from someone else, and each one opens full screen with its own icon, data and permissions.**

<img src="https://img.shields.io/badge/Expo%20SDK-58-2b3137?style=for-the-badge" alt="Expo SDK 58"> <img src="https://img.shields.io/badge/iOS%20%7C%20Android-2b3137?style=for-the-badge" alt="iOS | Android"> <img src="https://img.shields.io/badge/Open%20Source-2b3137?style=for-the-badge" alt="Open Source">

<br>

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/bayit-home.png" alt="Bayit's home screen with a tile for each app" width="230"><br><sub><b>Your apps in one place</b></sub></td>
    <td align="center"><img src="docs/screenshots/code-editor.png" alt="The code editor with three open files" width="230"><br><sub><b>A real code editor</b></sub></td>
    <td align="center"><img src="docs/screenshots/store.png" alt="The store of apps" width="230"><br><sub><b>A store to share them</b></sub></td>
  </tr>
</table>

</div>

- **Write apps in React, Python, Lua, Ruby or plain HTML**, with packages from npm and PyPI.
- **Nothing to build or sign.** An app runs the moment you save it, and it can use the phone: camera, location, notifications, widgets, Siri, even iOS and Android classes by name.
- **It works offline**, with no account, and your data stays on the phone. An app gets the internet only after you allow it.
- **It comes with one app inside**: [salary and shift tracking](#the-salary-app), with net pay by Israeli law.

<sub>The name on the phone is בית in Hebrew and Bayit in English. The screens are in Hebrew, and switch to English in Bayit's settings. The pictures are drawn with made-up data.</sub>

## Contents

- [What's new in 2.1.0](#whats-new-in-210)
- [Get it](#get-it)
- [The home screen](#the-home-screen)
- [Build an app](#build-an-app)
- [Share an app](#share-an-app)
- [The store of apps](#the-store-of-apps)
- [Change Bayit from inside Bayit](#change-bayit-from-inside-bayit)
- [iPhone apps from .ipa files](#iphone-apps-from-ipa-files)
- [The salary app](#the-salary-app)
- [For developers](#for-developers)

More pages: [the guide to building apps](docs/apps.md), [an app's icon on the phone's home screen](docs/home-screen-icon.md), and [every change so far](CHANGELOG.md).

## What's new in 2.1.0

| | |
|---|---|
| **[Whole projects](#load-a-project-from-a-computer)** | Load a .zip of an Expo, React Native or Python project, and it opens as one app. |
| **[More languages](#languages)** | Whole apps in Python, Lua, Ruby or HTML. |
| **[Packages](#packages)** | Python packages from PyPI, a better npm, and more than 60 phone packages with nothing to install. |
| **[Swift without a build](#packages)** | On iPhone, packages and projects run their own Swift and Objective-C. |
| **[One QR code for a whole app](#share-an-app)** | Any app, straight from phone to phone, with no internet. |
| **[A store of apps](#the-store-of-apps)** | Upload, find, read the code and add. Off until you turn it on. |
| **[A new code editor](#the-code-editor)** | Tabs, search in every file, jump to where a name is made, and mistakes marked before you run. |
| **[Bayit's own code is open](#change-bayit-from-inside-bayit)** | Change it, share it or update it from inside the app. |

## Get it

Download the newest version from [Releases](https://github.com/rdiol12/bayit/releases).

- **Android**: open `Bayit.apk` on the phone.
- **iPhone** (iOS 16.4 or newer): `Bayit.ipa` isn't signed, so install it with a sideloading tool such as AltStore, SideStore or Sideloadly. [Which one also gives you the widgets](#installing-the-widget-with-sideloading).

Install a new version over the old one. Deleting Bayit deletes your apps and their data.

## The home screen

Every app is a tile: **Pay** (the salary app) first, then your own apps, the store if you turned it on, and **My apps**, where you make and change them.

- **Hold an app**, here or in **My apps**, for its menu: open it, put it on the phone's home screen with [its own icon](docs/home-screen-icon.md), add its widget, make Bayit open straight into it, edit, rename, update from a file, share, its place in the store, and delete. Every app has it, and nothing in the app's own code is needed for it.
- **Inside an app**, the button at the top right goes home. Hold it to see the apps that are open.
- **Apps stay open** just as you left them: up to four of your own, and the salary app.
- **Downloads and updates** has a button at the top while something comes: progress, stop, try again. Bayit keeps working meanwhile.
- **The gear** opens Bayit's settings: colors, language, what opens first, the store and Bayit's own code.

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/open-apps.png" alt="Open apps as cards" width="230"><br><sub><b>Open apps</b>: tap a card to go back to it, swipe it up to close</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/app-permissions.png" alt="An app's permissions, each with a switch" width="230"><br><sub><b>Permissions</b>: off until you allow them, for each app by itself</sub></td>
  </tr>
</table>

## Build an app

Open **My apps** and pick a way to start:

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/my-apps.png" alt="My apps: new app, examples, load files, scan a QR code" width="230"><br><sub><b>My apps</b>: start from nothing, an example, a file or a QR code</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/app-page.png" alt="An app's page: name, icon, colors and design" width="230"><br><sub><b>An app's page</b>: name, icon, screens, design, permissions and packages</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/code-files.png" alt="The files of an app in the code editor" width="230"><br><sub><b>Its files</b>: every app is a small project</sub></td>
  </tr>
</table>

- **Without code**: put screens together from blocks (cards, charts, lists, buttons, pictures), with simple rules and formulas.
- **With code**: React, or [another language](#languages).
- **From an example**: 25 ready apps to open, use and take apart. Their code is in [`docs/examples`](docs/examples).
- **From files**: an app someone shared, code files, or [a whole project](#load-a-project-from-a-computer).

A React app is written as usual, and Bayit draws it with the phone's real components:

```jsx
import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { useStore, api } from "salaryapp"; // Bayit's own module

export default function App() {
  const [cups, setCups] = useStore("cups", 0); // saved on the phone
  const more = () => { setCups(cups + 1); api.haptic(); };
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ fontSize: 60 }}>{cups}</Text>
      <Pressable onPress={more}><Text>One more cup</Text></Pressable>
    </View>
  );
}
```

**[The guide to building apps](docs/apps.md)** has everything an app can do: saved data and a database, screens, charts, maps, video, notifications, widgets, Live Activities, Siri, games on two phones, and the phone's own classes.

<img src="docs/screenshots/react-examples.png" alt="Example apps: a game, shift planner, receipts, night shift, my money, my payslip" width="100%">

<img src="docs/screenshots/everyday-apps.png" alt="Everyday examples: notes, drawing, weather, habits, focus" width="100%">

### The code editor

- **Files**: open files are tabs, each with its own undo. Find a file by a few letters, or search and replace in all of them.
- **Finding your way**: a list of a file's parts, and "Definition" jumps to where a name is made and back.
- **Mistakes** are marked at their line before the code runs: syntax, imports that lead nowhere, names nobody made.
- **Made for a phone**: names offered as you type, and a row above the keyboard with undo, arrows, selecting and the signs code needs.
- **A terminal** with Unix commands (`ls`, `grep`, `sed`, `tar`…), `npm`, `pip`, and `run` for your code.
- **AI help**, if you want it: with your own Claude or OpenAI key, or by copying the question to any AI app. It is off until you turn it on, and it shows each change before making it.

### Languages

| Language | |
|---|---|
| React, JavaScript, TypeScript | Inside Bayit |
| Python | A small Python is inside Bayit. An app that installs a package gets the full Python 3.14, downloaded once (about 7 MB) |
| Lua | Inside Bayit |
| Ruby | Downloaded once (about 1 MB) |
| A web page | `index.html` with its `.css`, `.js` and pictures |

Python, Lua and Ruby apps have the same parts, saved data and phone features as React ones. [How each one looks](docs/apps.md#apps-in-other-languages).

### Load a project from a computer

**My apps → Load files** takes a .zip of a whole Expo, React Native or Python project and opens it as one app, as it is: folders, screens by files (`expo-router`), pictures, fonts, Tailwind classes and its package list. The first time it opens, one button installs the packages it uses, in the versions it asks for.

Files over 400 KB, tests, build settings and the secrets in `.env` stay out. A project that talks to its own server still needs that server. [More on projects](docs/apps.md#a-whole-project).

### Packages

- **npm and PyPI**: search, install with a tap, choose a version, check for updates. Bayit checks each file's signature, and after that the package works offline.
- **Popular phone packages**: Bayit has its own version of more than 60, such as `expo-camera`, `expo-location`, `expo-notifications` and `react-native-reanimated`. They need no install.
- **Packages with their own Swift or Objective-C (iPhone)**: Bayit reads the package's source and runs it, with no new build. Many work, and not all. The app needs "Direct phone access", which is off until you allow it.
- **What needs a build**: packages in C++, or that lean on another company's library (Stripe, Firebase's native one, Lottie). An app that has one still opens, with an empty box in that place.

[What runs and what doesn't](docs/apps.md#packages).

## Share an app

<img align="right" src="docs/screenshots/one-qr.png" alt="A whole app in one QR code" width="230">

- **One QR code.** On the app's page, **Share as a QR code** shows one code for the whole app, with its code and packages. On the other phone, **My apps → Scan a QR code** adds it.
  - A small app is inside the code itself.
  - A bigger one goes straight from phone to phone, encrypted, while the code is on the screen: over the same Wi-Fi, a hotspot, or between two iPhones with no network at all. Both phones need 2.1.0 or newer.
- **A file**, sent any way you like. The other person opens it with Bayit.
- **The store**, for everyone.

What an app saved, its sign-ins and its permissions are never sent.

**Updating an app** from a newer file keeps its data, permissions and sign-ins: **Update the app from a file**, on its page.

<br clear="both">

## The store of apps

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/store.png" alt="The store: apps with their makers, downloads and likes" width="230"><br><sub>Search by name, newest or best loved first</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/store-app.png" alt="An app's page in the store" width="230"><br><sub>What an app is, what its code reaches for, and the code</sub></td>
  </tr>
</table>

People upload apps they built in Bayit, and others find them, read their code and add them. It is **off until you turn it on** in Bayit's settings (**Show the store**), and while it is off Bayit never contacts it.

- **Look around without an account:** search by name as you type, sort by new, most added or most liked, and open an app's page: who uploaded it, what it is and how to use it, how many added it and how many liked it.
- **With an account** (a user name, which is public, and a password) you can read the whole code, add an app, like it, report it and upload your own. Bayit adds the app by itself. The sign-in is kept in the phone's encrypted storage, the password is not kept. If the password is lost, a recovery code, shown once, opens the account. So does a letter, if you gave an e-mail address; nobody else sees it, and giving one is up to you.
- **Before adding,** the page lists what the code reaches for (the internet, notifications, the salary numbers and more). An added app starts with no permissions and asks as usual.
- **Updates** are offered in the store. They keep what the app saved, its look on your phone and its place. An update takes back "direct phone access", so it asks again for the new code.
- **Uploading** takes an app you have in Bayit, or a .zip or a file straight from the phone, up to 8 MB. Everything the app needs goes along: code, screens, pictures, fonts, sounds, its own Swift and Objective-C, and the exact version of each package. The packages themselves are not uploaded: each phone gets them from npm or PyPI and checks they are the same files. It sends the code and the design, never what the app saved, its permissions or its sign-ins. Bayit stops if it finds something that looks like a key or a password in the code.
- Likes and adds are shown as totals. Nobody can see who.
- Favorites stay on the phone.
- **Games on two phones:** an app can open a room for 2 to 8 players, who join with a six-letter code. How an app does it: [Playing from two phones](docs/apps.md#playing-from-two-phones).

Bayit connects to one store only, and its address can't be changed in the app. The part that talks to the store comes ready-made and isn't opened in the code editor; everything else in Bayit is.

## Change Bayit from inside Bayit

<img align="right" src="docs/screenshots/own-code.png" alt="Bayit's code: share, update from a file or from GitHub, edit" width="230">

Bayit's own code is open too. In its settings, **Bayit's code**:

- **Edit**: any file under `src/`, in the code editor. What you type is kept, and **Run** opens Bayit again with it.
- **Share Bayit**: one .zip with all of its JavaScript and your changes. Your data, sign-ins and apps are never in it.
- **Update from a file**: a .zip that someone shared, a .zip of this project, or only the `.js` files that changed.
- **Update from GitHub**: the newest code on `main`, without installing again. A copy of the project puts its own address in `src/bayit/own/files.js`.

A file someone gives you runs as Bayit itself, with access to everything in it. Load files only from people you trust.

**If a change breaks Bayit**, it goes back by itself. Code that doesn't reach the first screen is dropped at the next launch, and Bayit tells you the error. On iPhone there is also a switch for the built-in code in **Settings → Bayit**. Your changes are kept, so you can fix them.

**What still needs a build**: Swift and Kotlin, permissions, npm packages that aren't in Bayit yet, and Reanimated worklets (kept in `src/shared/worklets.js`). Bayit says so instead of loading such code.

<br clear="both">

<details>
<summary>How it works</summary>

<br>

A build puts Bayit's sources in the app, with the number the bundler gave each file (`scripts/own-code.js`, called from `metro.config.js`). A changed file is compiled on the phone with the compiler the script sandbox already has. A small script that runs first (`src/bayit/own/loader.js`) defines it under the same number, and the bundler's runtime keeps the first definition. Everything you didn't change stays the fast, prebuilt code.

</details>

## iPhone apps from .ipa files

On iPhone, Bayit also opens `.ipa` files: **settings → iPhone apps**, or "Open in Bayit" from Files.

- **See and change** every file inside: texts, pictures, and plists as JSON.
- **Web apps** (Cordova and the like) run right away.
- **Native apps** need one more step. Bayit prepares a copy of itself with the app's code inside, and you install that copy with SwiftIPA, signed with your own certificate. After that a tap opens the app, and three fingers held for a second bring you back.

Apps downloaded from the App Store are encrypted, so they don't run this way.

## The salary app

The first app in Bayit: shift tracking, net pay by Israeli law and pay analysis. It opens from the **Pay** tile, which also shows this month's net so far.

### Screenshots

<p align="center">
<img src="docs/screenshots/tour.gif" alt="A tour of the salary app" width="230">
</p>

#### Shifts

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/screenshots/calendar.png" alt="Calendar" width="200"><br><b>Calendar</b><br><sub>Hours for each day, and shift type by color</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/list.png" alt="Shift list" width="200"><br><b>List</b><br><sub>Start, end, hours and pay for each shift</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/add-shift.png" alt="Add shift" width="200"><br><b>Add a shift</b><br><sub>Templates, notes and a receipt photo</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/clock.gif" alt="Shift clock" width="200"><br><b>Shift clock</b><br><sub>One tap starts a shift, and the clock runs</sub></td>
  </tr>
</table>

#### Pay

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/monthly.png" alt="Monthly summary" width="220"><br><b>Monthly summary</b><br><sub>Estimated net to the bank, per job and all jobs together</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/payslip.png" alt="Payslip" width="220"><br><b>Payslip</b><br><sub>Earnings, deductions and employer contributions, with export</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/yearly.png" alt="Yearly summary" width="220"><br><b>Yearly summary</b><br><sub>Net, gross, hours and an estimated tax refund</sub></td>
  </tr>
</table>

#### Settings and menu

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/settings.png" alt="Settings" width="220"><br><b>Settings</b><br><sub>Several jobs, main job and tax coordination</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/menu.png" alt="Menu" width="220"><br><b>Menu</b><br><sub>Progress to the goal, backup and sending on WhatsApp</sub></td>
  </tr>
</table>

### Features

#### ⏱️ Shift tracking
- Log work, Shabbat, sick and vacation shifts
- Shift clock: "Start shift" and "End" save the shift by themselves (also from a long press on Bayit's icon and from the widget)
- Live Activity on iPhone: the running shift timer on the lock screen and Dynamic Island, with an **End** button that stops the shift right there (can be turned off in Notifications settings)
- Shift templates (morning, afternoon, night, regular)
- Calendar view and list view
- Receipt photos on shifts
- Duplicate existing shifts

#### 💰 Pay calculation
- Tiered overtime (125%, 140% and up)
- Automatic break deduction
- Sick days by law (day 1: 0%, days 2-3: 50%, day 4+: 100%)
- Daily travel allowance
- Monthly bonus

#### 💼 Several jobs
- Each job has its own name and pay settings (hourly or global salary, travel, bonus, pension, funds, overtime, pay cycle)
- Switch jobs at the top of the screen; shifts are kept per job
- A monthly summary of all jobs together (gross, travel, bonuses, deductions and net)
- Second job: 47% tax with no credit points, or the rate from a tax coordination certificate
- A global-salary job shows only hours per day, and the month's hours against the standard hours

#### 🇮🇱 Israeli net pay
- 2026 income tax brackets (10% to 47%, plus a 3% surtax above ₪60,130)
- Tax credit points (default: 2.25)
- Pension deduction (default: 6%) and the 35% tax credit on the employee's contribution
- Extra contributions you set yourself (study fund, provident fund and more)
- National Insurance and health tax separately (4.27% up to ₪7,703, 12.17% up to the ceiling)

#### 📊 Analysis and statistics
- Detailed monthly summary
- Yearly statistics and month-to-month comparisons
- End-of-month pay forecast
- Estimated yearly tax refund
- A visual view of the tax brackets
- Goal tracking with a progress bar

#### 📤 Export and sharing
- Payslips (full payslip and Excel export)
- Share on WhatsApp
- Backup and restore
- Document export

### Home screen widget

<div align="center">
<img src="docs/screenshots/widget.gif" alt="The widget: starting a shift, pages, large widget and lock screen" width="340"><br>
<sub>Starting and ending a shift from the widget, switching pages, the large size and the lock screen (illustration with sample data)</sub>
</div>

#### iPhone
- Today's work hours (including a shift running now, counted live)
- Estimated net for the current pay month, all jobs together
- Today's hours goal and the 8-hour alert time, when they're on
- "Start shift" / "End shift" buttons (per job): tapping opens the app, starts or stops the clock and saves the shift, just like a long press on the icon
- Small and medium sizes; the small one is one big button, and the medium one has up to two buttons plus each job separately (hours and net)
- Large size: also progress to the weekly/monthly minimum, this week's and month's hours, and the end-of-month net forecast
- Lock screen: circular (today's hours), rectangular (hours, goal and net) and inline

#### Android
- The same data and buttons as on iPhone, in one widget that changes its layout by size (small, medium or large)
- A shift running now is counted live

#### Installing the widget with sideloading

The widget is a separate extension, and it gets its data from the app through an App Group.

| Tool | Account | Widget |
|---|---|---|
| AltStore / SideStore | Free Apple ID | ✅ Works. The tool registers an App Group under its own name, and the app and widget find it by themselves. The widget takes one more App ID (2 of 10 per week) |
| Sideloadly | Free Apple ID | ⚠️ Reportedly no App Group on a free account: the app works, but the widget shows "no access to data". Don't tick "Remove app extensions" |
| Any tool | Paid developer account | ✅ Works |

### Default settings

| Setting | Value |
|---|---|
| Hourly rate | ₪40 |
| Pay period | 25th to 24th of the month |
| Break deduction | 30 minutes |
| Travel allowance | ₪22.60 a day |
| Monthly goal | ₪10,000 |
| Overtime 125% | Hours 8-10 |
| Overtime 140% | Hour 10+ |

## For developers

### Run it

You need Node.js 22 or newer, and Android Studio or Xcode. Bayit has native parts of its own, so it runs as its own app and not in Expo Go.

```bash
git clone https://github.com/rdiol12/bayit.git
cd bayit
npm install

npm run android   # build and open on Android
npm run ios       # build and open on iPhone (on a Mac)

npm test          # the tests
```

Once it is installed, `npx expo start` is enough for changes in JavaScript.

### Build it

**On GitHub**: Actions → **Build בית (Bayit)** → Run workflow, with a build number such as `2.1` or `305`. It builds `Bayit.ipa` and `Bayit.apk` and puts both on the [Releases](https://github.com/rdiol12/bayit/releases) page. Give each build a higher number than the last. The `native_packages` box takes npm packages with Swift or Kotlin to compile in, and `native-packages.json` holds the ones you always want.

**With EAS**:

```bash
npm install -g eas-cli

eas build --platform android --profile preview      # an APK to install
eas build --platform android --profile production   # an app bundle for Google Play
eas build --platform ios --profile production
```

### What it is made of

| Technology | Used for |
|---|---|
| React Native + Expo | Bayit itself |
| react-reconciler in a WebView | Running apps in a closed sandbox, drawn with the phone's own components |
| MicroPython, Pyodide, Fengari, Opal, Sucrase | Python, Lua, Ruby and TypeScript for apps |
| CodeMirror | The code editor |
| SQLite | A database for each app |
| Objective-C runtime, Java reflection | Direct phone access, and packages' own Swift and Objective-C |
| Reanimated, Gesture Handler | Movement and touch |
| SwiftUI + WidgetKit, RemoteViews | Widgets on iPhone and Android |

<details>
<summary>The folders</summary>

```
bayit/
├── App.js                  # Starts src/bayit/Bayit.js
├── app.json                # Expo config
├── src/
│   ├── bayit/              # Bayit, the main app
│   │   ├── Bayit.js        # Root: settings, theme, language, lock, opening apps
│   │   ├── Launcher.js     # The home screen
│   │   ├── OpenApps.js     # The apps that are open, and their cards
│   │   ├── BayitSettings.js
│   │   ├── IpaApps.js      # iPhone apps from .ipa files
│   │   ├── engine/         # Runs the apps
│   │   │   ├── MiniAppsManager.js  # "My apps"
│   │   │   ├── editor/     #   the code editor, screen editor, terminal, QR codes
│   │   │   ├── react/      #   the components apps are drawn with
│   │   │   ├── scripts/    #   the sandbox and its languages
│   │   │   ├── native/     #   direct phone access and plugins
│   │   │   └── blocks/     #   what screens without code are made of
│   │   ├── store/          # The store of apps
│   │   ├── own/            # Changing Bayit's own code
│   │   ├── hooks/          # Links, files and shares from outside
│   │   └── services/       # Salary widget, alerts and reminders
│   ├── apps/salary/        # The salary app
│   └── shared/             # Languages, theme, notifications, native bridge
├── modules/                # Native modules: widgets, phone bridge, .ipa, terminal,
│                           #   phone to phone, Bayit's own code
├── targets/                # iPhone extensions: widgets, Siri and Shortcuts, share menu
├── plugins/                # Expo config plugins
├── native-plugins/         # Compiled plugins for apps
├── scripts/                # Make the languages, the editor, examples, icons, the .ipa
├── docs/                   # The guide, examples and pictures
└── locales/                # Bayit's name and permission texts
```

</details>
