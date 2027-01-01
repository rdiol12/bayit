<div align="center">

<a href="https://www.buymeacoffee.com/rdiol12" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="45"></a>

<br><br>

<img src="assets/icon.png" alt="Bayit" width="110">

# Bayit (בית) · the app that runs your apps

**One app that runs apps: salary and shift tracking, plus apps you build on the phone itself in React, Python, Lua and even Swift. It needs no server and no internet; a store of apps is there for whoever turns it on.**

<sub>iOS and Android, built with React Native + Expo. The app's name on the phone is בית in Hebrew and Bayit in English.</sub>

<br>

<img src="https://img.shields.io/badge/Expo%20SDK-58-2b3137?style=for-the-badge" alt="Expo SDK 58"> <img src="https://img.shields.io/badge/iOS%20%7C%20Android-2b3137?style=for-the-badge" alt="iOS | Android"> <img src="https://img.shields.io/badge/Open%20Source-2b3137?style=for-the-badge" alt="Open Source">

<br><br>

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/bayit-home.png" alt="The home screen" width="230"><br><sub><b>Home screen</b></sub></td>
    <td align="center"><img src="docs/screenshots/react-apps.gif" alt="An app built inside Bayit" width="230"><br><sub><b>Your own app</b></sub></td>
    <td align="center"><img src="docs/screenshots/tour.gif" alt="The salary app" width="230"><br><sub><b>The salary app</b></sub></td>
  </tr>
</table>

</div>

---

## Contents

- [Home screen](#home-screen)
- [Apps in Bayit: build an app inside the app](#apps-in-bayit-build-an-app-inside-the-app)
- [The store of apps](#the-store-of-apps)
- [Change Bayit from inside Bayit](#change-bayit-from-inside-bayit)
- [The salary app](#the-salary-app)
- [Install and run](#install-and-run)
- [Build](#build)
- [Tech](#tech)
- [Project structure](#project-structure)

<sub>The app's screens are in Hebrew by default and switch to English in Settings. Screenshots use sample data.</sub>

## Home screen

<div align="center">
<img src="docs/screenshots/bayit-home.png" alt="Bayit's home screen: salary, apps built in Bayit, and My apps" width="270">
</div>

Bayit opens on a screen where every app is a tile: **Salary** first, then the apps you built or loaded, and last **My apps** to create and edit them.

- Tap a tile to open the app. Closing it brings you back home.
- Long-press a tile to add the app to the phone's home screen, or to make Bayit open straight into that app (a small bolt marks it).
- The first time you open an app, Bayit offers once to add it to the phone's home screen. Its icon there opens the app directly, without Bayit's home screen first.
- The gear on the home screen opens Bayit's own settings.
- Everything stays on the phone and works offline. Only an app you allowed can use the internet, and the store of apps, if you turn it on.

## Apps in Bayit: build an app inside the app

<div align="center">
<img src="docs/screenshots/mini-apps.gif" alt="Building an app: design, a code module with syntax checking, saving and a home screen icon" width="320">
</div>

From the home screen, **My apps** builds a whole app inside Bayit, with its own screens, data, code and design. It gets a tile on Bayit's home screen, and you can also give it its own icon on the phone's home screen that opens straight into it. Everything works offline, and an app you allow can use the internet.

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/mini-apps-list.png" alt="The list of apps" width="200"><br><b>My apps</b><br><sub>A new app, or load files from the phone</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/mini-apps-design.png" alt="Design" width="200"><br><b>Design and behavior</b><br><sub>Colors, font, text size, corners, title and tab bar</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/mini-apps-code.png" alt="A code module with a syntax error" width="200"><br><b>Code modules</b><br><sub>Syntax is checked as you type, with the line number</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/mini-apps-icon.png" alt="Choosing an icon" width="200"><br><b>Home screen icon</b><br><sub>Emoji and color, the original icon or a photo</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/mini-apps-home.png" alt="The icon on the home screen" width="200"><br><b>On the home screen</b><br><sub>Illustration: a separate icon for each app</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/mini-apps-open.png" alt="The app open" width="200"><br><b>Opens straight in</b><br><sub>With its own screens, tabs and colors</sub></td>
  </tr>
</table>

### What you can build

- **Screens**: every block of the screen editor (cards, charts, rules, scripts), plus an image block and a free HTML/CSS block.
- **Code in several languages**: JavaScript, TypeScript, Python, Lua, Ruby and React (JSX/TSX), in a closed sandbox with no network. All but Ruby ship inside the app; Ruby is downloaded once. [A whole app can be in any of them](#whole-apps-in-other-languages), or be a web page. Modules load with `api.require("name")`, and in Python with `import name`.
- **Syntax checking**: every module is checked as you type and before saving. An error shows the line and the module's name.
- **Phone features**: haptics, notifications, sharing, printing to PDF, saving a file, picking a photo, and data saved per app (`api.store`).
- **Design**: light or dark mode, main color, background, cards, text, 8 fonts, text size and corners.
- **Files**: each app is also saved as a folder `miniapps/<id>/` with `app.json` and code files (`.js` `.ts` `.py` `.lua`). Copy files there from the Files app, or load them with "Load files", and the app picks each one up. You can also share a whole app as a file.
- **One QR code**: "Share as a QR code", at the bottom of the app's page, shows one code for the whole app: every screen, all of its code and the npm packages it has installed. On the other phone, My apps → "Scan a QR code" adds the app by itself, with no file to save. A small app is inside the code. A bigger one goes straight from phone to phone, encrypted with a key that is only in the code, while the code is on screen: over the same Wi-Fi, over one phone's hotspot, or between two iPhones with Wi-Fi on even without a network. No server and no internet. What the app saved, its sign-ins and its permissions are never sent. If a network doesn't let the phones see each other, the same screen can show the app as several codes, one after another.
- **Updates**: "Update the app from a file", at the top of the app's page, installs a new version over the app: a shared app file, or a .zip with a whole app or only the code files that changed. It says what will change and asks first. The app keeps its name, picture, permissions, saved data and sign-ins.

### React apps

<div align="center">
<img src="docs/screenshots/react-apps.gif" alt="Loading a React app from a zip file, using it and editing the code with syntax checking" width="320">
</div>

Write a whole app in React (JSX or TSX) with React Native components (`View`, `Text`, `Image`, `ScrollView`, `TextInput`, `Switch`, `Pressable`, `Button` and more) and every React hook. The code runs in the closed sandbox, and Bayit draws what it returns with the phone's real components.

```jsx
import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { useData, useStore, api, Stack, useNav, Icon, LineChart } from "salaryapp";
import Stat from "./Stat"; // another file in the same app

export default function App() {
  const data = useData();                       // net, hours, shifts, goal, live
  const [tips, setTips] = useStore("tips", []); // saved on the phone and in backups
  ...
}
```

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/react-apps-zip.png" alt="Loading from a zip file" width="200"><br><b>From a .zip</b><br><sub>App.jsx and the files beside it, or "Open with Bayit" from any app</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/react-apps-open.png" alt="A React app open" width="200"><br><b>Real components</b><br><sub>Full screen, without Bayit's own parts</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/react-apps-code.png" alt="A syntax error in React code" width="200"><br><b>Edit on the phone</b><br><sub>Syntax is checked as you type, with the line</sub></td>
  </tr>
</table>

### Loading a whole project

Load a .zip of a project from a computer (Expo, React Native, or Python) and it opens as one app, as it is: folders and `@/` paths, screens by files (`expo-router`, with stacks and tabs), pictures, `.svg` and fonts, JSON data, Tailwind classes (NativeWind and the like), `EXPO_PUBLIC_` settings from `.env`, and `package.json` or `requirements.txt`. When it opens for the first time, one button installs every package its screens use, in the versions the project asks for. A package with Swift or Kotlin that Bayit doesn't have leaves an empty box in its place, and the rest works.

What stays behind: tests, build settings, the `ios` and `android` folders, a server's code (it is kept but not run), secrets in `.env`, and files over 400 KB. A project that needs its server or its keys needs them here too.

### Whole apps in other languages

My apps → "New app in another language", or a .zip with `main.py`, `main.lua`, `main.rb` or `index.html`.

```python
from ui import *

count = store.get("count", 0)          # saved on the phone
place = ""

def add():
    global count
    count += 1
    store.set("count", count)
    app.haptic()

async def where():
    global place
    here = await app.device.location()  # asks the user first
    place = f"{here['lat']:.3f}, {here['lng']:.3f}"

def view():
    return Screen(
        Text(f"Count: {count}", size=40, bold=True),
        Button("Add", on_press=add),
        Button("Where am I?", on_press=where),
        Text(place),
        title="Counter",
    )
```

- **The same parts in every language**: `Screen`, `Column`, `Row`, `Card`, `Text`, `Button`, `Input`, `Switch`, `Icon`, `Image`, charts, a `Canvas` to draw on and more, `store` for saved data, `app` for [what React apps get from `api`](#more-for-react-apps), timers (`app.every`, `app.after`) and `use("package")` for any npm package. In Lua: `ui.Button{ "Add", on_press = add }`. In Ruby: `Button("Add") { add }`. An error shows the file and the line.
- **Python** starts at once with a small Python inside Bayit. An app that installs a package gets the full Python 3.14 (downloaded once, about 7 MB), with packages from PyPI: pure Python ones, and compiled ones made for the web (`numpy`). Packages that need C code nobody published that way (`torch`, `psutil`) say so.
- **Ruby** is downloaded once, about 1 MB.
- **A web page** (`index.html` with its `.css`, `.js` and pictures) fills the screen. `localStorage` is saved with the app. It has no internet of its own.

### Ready-made examples

<img src="docs/screenshots/react-examples.png" alt="Example apps: a game, shift planner, receipts, night shift, my money, my payslip" width="100%">

My apps → Examples has apps in React, one each in Python, Lua, Ruby and as a web page, and one whole Expo project. Among them: **Catch the paycheck** (a game: drag a wallet to catch coins), **Shift planner** (a monthly board that adds shifts to the salary app and to the phone's calendar), **Receipts** (photograph receipts and send a file for a refund), **Night shift** (a 24-hour clock with overtime), **My money** and **My payslip** (gross to net). Their code is in [`docs/examples`](docs/examples), and each one is also a .zip you can open on the phone with "Open with Bayit".

<img src="docs/screenshots/everyday-apps.png" alt="Everyday apps: notes, drawing, weather, habits, focus" width="100%">

Not everything has to be about pay. There are everyday apps too: **Notes** (search, colors, pinning, saved in a database), **Drawing** (draw with your finger, the drawing is saved), **Weather** (a weekly forecast, needs internet permission), **Habits** (streaks and a 12-week map) and **Focus** (a Pomodoro timer with a notification at the end).

### More for React apps

| | How |
|---|---|
| Internet | `fetch()` or `api.fetch()`, and images over https. Only for an app you allowed: it asks once, and you can turn it off in "Permissions". Bayit itself stays offline. |
| Phone features | `api.device.location()`, `takePhoto()`, `pickContact()`, `addToCalendar({...})`, `motion()`, `clipboard.get/set`. Each asks for permission the first time. |
| Screens | `<Stack screens={{ home: Home, item: Item }} />` and `useNav()`: `nav.push("item", { id })` opens a screen with a back button, `nav.back()` goes back. |
| Design | Icons (`Icon` or `Ionicons` from `@expo/vector-icons`), gradients (`LinearGradient` from `expo-linear-gradient`), SVG drawing (`react-native-svg`), popups (`Modal`), lists (`FlatList`) and animations (`<AnimatedView entering="up" layout>`). In Hebrew the screen is laid out right to left. |
| Touch | `onTouchStart`/`onTouchMove`/`onPress` get the finger's position (`e.nativeEvent.pageX`), so you can drag, draw and play. |
| Charts | `BarChart`, `LineChart` and `ProgressRing` from `salaryapp`, drawn as real SVG. |
| Database | Real SQLite for each app: `db.run("INSERT ...", [values])`, `db.all("SELECT ...")`, `db.transaction(...)`, and `useQuery("SELECT ...")`, which redraws when the data changes. Saved as the app's `data.sqlite` and included in backups. Runs inside the app, offline. |
| Web pages | `import { WebView } from "react-native-webview"`: `<WebView source={{ uri }} />` or `source={{ html }}`, with `injectedJavaScript`, `onMessage`, `onLoad`, `onError` and a ref (`injectJavaScript`, `postMessage`, `reload`, `goBack`). Only https, and only with the app's internet permission, also for the app's own html (a page can reach the internet). Each web view starts empty: cookies and sign-ins of a page are not kept after it closes and are not shared between apps, and `localStorage` may be missing. No camera, microphone or files. `onShouldStartLoadWithRequest` is not supported. |
| Video | `import { useVideoPlayer, VideoView } from "expo-video"`, as in Expo's docs: `const player = useVideoPlayer("https://…", (p) => p.play())` and `<VideoView player={player} style={{ aspectRatio: 16 / 9 }} />`. The phone's own player and controls, full screen included, with `play`, `pause`, `seekBy`, `replace`, `currentTime`, `playbackRate`, `volume`, `muted`, `loop`, and events through `useEvent` / `useEventListener` from `expo`. The source can carry `headers`. Only https, and only with the app's internet permission. It pauses when another app comes to the screen. Floating window: `allowsPictureInPicture` and `startsPictureInPictureAutomatically` keep it playing over the other apps when the user leaves (on iPhone also when they go to another app inside Bayit), with `onPictureInPictureStart` / `Stop` and `ref.startPictureInPicture()`. Full screen by turning the phone: `fullscreenOptions={{ enable: true, autoEnterOnRotate: true }}` fills the screen when the phone is turned sideways while the video plays, and returns when it is turned back. `onSwipeDown` hears a swipe down on the video, for example to make it small. |
| Playing from two phones | `const room = await api.rooms.create({ game: "tictactoe", players: 2 })`, and on the other phone `await api.rooms.join(code, { game: "tictactoe" })`. `room.code` is what the other player types (`room.link` for an app from the store), `room.send(data)` passes any JSON up to 4 KB, and `room.on((e) => …)` hears `message` (`from`, `data`, in the same order for everyone, yours too), `players`, `offline`, `online` and `closed`. `room.me` is your seat and `room.players` is `[{ seat, name, here }]`. After a dropped connection it goes on by itself; joining again with the same code gives the same seat and all the messages from the first. It goes over [the store of apps](#the-store-of-apps), so the store must be on and the player signed in. The app gets no sign-in and no address, and names only of players who agreed. At most 20 messages in 2 seconds; a room ends after 10 minutes with nobody in it. |
| Encrypted storage | For what doesn't belong in the store, like a sign-in from a server: `import * as SecureStore from "expo-secure-store"` with `getItemAsync`, `setItemAsync` and `deleteItemAsync`, or `api.secrets.get/set/remove` in any app. Kept in the phone's Keychain / Keystore, up to 2048 bytes each and 50 per app. An app reads only its own, they are not in backups or in an app you share, and deleting the app deletes them. An app you allowed "direct phone access" calls the phone itself, so this separation can't hold it back: allow that only to apps you trust. |
| npm packages | On the app's page → "Packages": search npm by words or type a name (`date-fns`, `zod@3`, `firebase`) and tap to install; tap a package again to choose another version, and "Check for updates" says what is newer. Bayit downloads only then, checks every file's signature, keeps only the files in use, compiles them itself (import/export, JSX, TypeScript), and after that `import` works offline. An app that lacks a package offers to install it where the error shows. A `package.json` in a .zip says what to install, and `.patch` files (like patch-package) fix packages before use. A shared app carries the exact versions and signatures, so the other phone gets the same files. Up to 10 MB of packages per app. |
| Popular packages with Swift/Kotlin | Bayit has its own version of more than 60, under their usual names and with nothing to install: `expo-camera`, `expo-location`, `expo-sensors`, `expo-audio`, `expo-file-system`, `expo-notifications`, `expo-contacts`, `expo-calendar`, `expo-image-picker`, `expo-sqlite`, `expo-symbols`, `react-native-mmkv`, `react-native-gesture-handler`, `react-native-reanimated`, `react-native-safe-area-context`, AsyncStorage and more ([the list](src/bayit/engine/phoneKitNames.js)). What is private (location, camera, microphone, contacts, calendar, reminders, steps) the user allows for each app by itself, and can take back on the app's page. |
| Packages with their own Objective-C or Swift (iPhone) | Many packages are Objective-C or Swift with no other library behind them (`react-native-fs`, `react-native-sound`, `react-native-biometrics`, `react-native-geolocation-service`, `expo-apple-authentication`, `expo-tracking-transparency`, `expo-media-library`...). Bayit installs them like any npm package and runs their own code with no build: it reads the source in the package, runs it in the app's sandbox, and passes its calls to Apple's classes over the same bridge as `objc`. A project loaded from a computer keeps its own modules too: Expo's in `modules/<name>/ios` and React Native's in `ios/`. So it needs direct phone access, which stays off until you allow it for that app, and a build with that bridge (version 6). What doesn't run: C++, packages that lean on somebody else's library, SwiftUI and views a package draws itself, parts of iOS that exist only in Swift, raw memory and most C functions, and the Keychain. Such a method says so when it's called, and the rest of the package works. A method that must answer at once gives the answer it had when the app opened. Kotlin is a package's Android side, so on an iPhone its Swift or Objective-C runs instead. |
| Other packages with Swift/Kotlin | Without them an app still opens: such a part is an empty box with the package's name. To have one, add it at build time: the app puts them on a list ("Copy the list for the build"), you paste it into the `native_packages` box when you start a build (or add them to `native-packages.json`), and the build installs and compiles them (`scripts/native-packages.js`). After that `import MapView from "react-native-maps"` works: Bayit draws the components, and functions are called through it and return plain values. |
| Compiled plugins (experimental) | Swift/Kotlin code that loads **without** a new build, like LiveContainer: a folder in [`native-plugins`](native-plugins) is built by the "Build native plugin" workflow into a `.salaryplugin` file. Open it in My apps → Plugins, and apps call it with `api.plugin("device-info", { method: "battery" })`. On iPhone the file must be signed with the same certificate as Bayit (secrets `IOS_CERT_P12_BASE64` and `IOS_CERT_PASSWORD`). The plugin loader itself ships in one build. |
| Straight to the phone, nothing compiled | `objc` (iPhone) and `java` (Android) from `"salaryapp"` call any class and method of the phone by name, through the Objective-C runtime and Java reflection, with nothing to build: `const dev = await objc.UIDevice.currentDevice(); await dev.batteryLevel()`. In Objective-C an underscore is a colon (`setTorchModeOnWithLevel_error_(0.5, null)`), `Cls.new("initWithStyle", 2)` creates an object, and `x.ui.method()` runs on the UI thread on Android. The app asks once for "direct phone access". The "Straight to the phone" example shows live data, the flashlight, brightness, haptics and a class explorer. SwiftUI and CryptoKit are separate, in the next row. The bridge ships in one build. |
| Straight to the phone: callbacks and views | The phone calls the app back: `objc.block("@@", (data, err) => …)` for completion handlers, `objc.delegate(["MKMapViewDelegate"], { mapView_regionDidChangeAnimated_(m) {…} })` for delegates, and `java.proxy("android.hardware.SensorEventListener", { onSensorChanged(e) {…} })` for Android listeners. `<NativeView object={map} />` shows a phone view (a MapKit map, CalendarView, a camera preview) inside the app's screen. `objc.loadFramework("MapKit")` loads an Apple framework. `objc.c("AudioServicesPlaySystemSound", "v", ["I", 1104])` calls a plain C function (the ones listed in `SARuntime.m`), and `objc.url("https://…")` passes an address to a method that wants an `NSURL`. Any struct works (numbers in `values`), and an `NSError **` that comes back filled becomes an error with its message. If Bayit closes in the middle of a direct call, the next launch turns off direct access for the app that caused it and shows a message. |
| SwiftUI and Swift-only parts | Parts of iOS that exist only in Swift are open to apps. Real SwiftUI (and Swift Charts) through Expo UI, exactly as in Expo's docs: `import { Host, Form, Toggle, Chart } from "@expo/ui/swift-ui"` with modifiers like `padding()` and `onTapGesture()`. Android has Jetpack Compose (`@expo/ui/jetpack-compose`), and `@expo/ui` works on both. `swift.crypto.*` gives CryptoKit: hashing, HMAC, encryption (AES-GCM, ChaChaPoly), Ed25519 signatures and X25519 key agreement. Android has the same calls in the same formats. `swift.ai.respond("...")` asks Apple Intelligence, which runs on the phone (iOS 26) with no internet. No permission needed, since nothing leaves the phone. |
| Any Swift or Kotlin function, by name | An app finds a function and calls it, with no compiling and no new build per function. **On iPhone:** `swift.find("SHA256", { framework: "CryptoKit" })` returns the functions and each one's symbol. `swift.auto(symbol, { args, self })` calls with plain values, because the function's name says what each value is: `swift.auto("$sSS10uppercasedSSyF", { self: "shalom" })`. That works for simple signatures (numbers, text, arrays, classes). For everything else there's `swift.fn(symbol, { args, self, returns })`, where the app describes the call: values of any type (`swift.value`), generic functions (`swift.meta`, `swift.witness`) and errors Swift throws. `async` functions work too, and the answer comes back when they finish. With no library name, the search is in Bayit's own code. **On Android:** `kotlin.find("repeat", { package: "kotlin.text" })`, `kotlin.fn("kotlin.text.StringsKt", "repeat", "ab", 3)` and `kotlin.suspend(...)` for suspend functions. All with the direct phone access permission. Limits: up to 16 integer and 8 floating-point values per call (8 integers for async). A wrong description in `swift.fn` can crash Bayit, and then the crash guard turns off that app's access. |
| More tools for every app | Components that the main app draws, so dragging stays smooth: `<BottomSheet>` (a bottom sheet you swipe to close), `<DatePicker>` (the phone's date and time picker) and `<SwipeRow>` (a swipe that reveals buttons). `<DrawPad>` draws the line under the finger at once, and `<TouchArea>` with `<Follow>` keeps a part stuck to the finger (games, sliders). Screens of a `<Stack>` slide back with the finger and keep their state. `api.reminders` for reminders at a date, after a while, or every day / week, with cancel and list. `api.notifications.send({ title, body })` shows a notification with the app's own name and picture, once the user allows notifications for that app (`.schedule()` for later or on repeat; a tap opens the app). `api.sound.tone()` and `api.sound.play()` for sounds. `api.scanCode()` opens the phone's code scanner. `api.files` saves files in the app's folder and picks a file from the phone. `api.apps` lists the other apps, opens one with values and sends it messages. `api.salary.month(2026, 12)` gives the salary numbers of any month. Each saved app has its own WebView, a separate process: an app that crashes or hangs doesn't affect the others. Example: "Toolbox". |
| Home screen widget | Every app can have its own widget, described as data: what a small, medium and large widget and the lock screen show (`title`, `value`, `text`, `stats`, `list`, `progress`, `button`, `spacer`). Text can hold `{{name}}` slots that Bayit fills from the app's store (`useStore`), so the widget updates by itself whenever the data changes, even with the app closed. Set it with `api.widget.set({ items: [...] })` or a `widget` field in app.json; `api.widget.action()` tells which widget button opened the app. Add the phone's **"אפליקציות בית"** widget and pick the app in its settings: every app with a widget, salary included, is listed there by itself, with no new build per app (iPhone: iOS 17+). Example: "Water". |
| Bundled packages | `lodash`, `dayjs` and `zustand` ship with the app. Your own bundled code (a .js file) loads as a module. |
| HTML tags | `div`, `span`, `p`, `h1`–`h6`, `img`, `button`, `input` (including checkbox) and `textarea` become phone components, and `"12px"` becomes 12. |
| Heavy work | `await api.longTask(fn, args, seconds)` runs `fn` separately (up to a minute) without freezing the screen. |
| Background | A script in "background" mode runs now and then while the app is in the background. The phone decides when (at least 15 minutes apart). |

### Phone home screen icon

Every app in Bayit, salary included, can have its own icon on the phone's home screen. Tapping it opens Bayit straight into that app, on the app's own splash.

**Android:** tap **"הוספה למסך הבית"** and the phone asks once to place the icon.

**iPhone:** apps can't add icons themselves, so the icon is a Shortcuts shortcut. It takes about a minute:

<p align="center">
<img src="docs/screenshots/home-icon/guide.gif" alt="Walkthrough: from holding the app's tile in Bayit to the new icon opening the app" width="300">
</p>

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/screenshots/home-icon/01-long-press.png" alt="1. Hold the tile" width="180"><br><b>1. Hold the tile</b><br><sub>Long-press the app in Bayit, then "הוספה למסך הבית"</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/home-icon/02-sheet.png" alt="2. Choose the picture" width="180"><br><b>2. Choose the picture</b><br><sub>Emoji and color, Bayit's icon or a photo, then "הוספה דרך קיצורים"</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/home-icon/03-save-image.png" alt="3. Save the picture" width="180"><br><b>3. Save the picture</b><br><sub>"שמירת תמונה" puts it in Photos. Shortcuts opens next</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/home-icon/04-add-action.png" alt="4. Add the action" width="180"><br><b>4. Add the action</b><br><sub>"הוספת פעולה", search "בית", pick "פתיחת אפליקציה בבית"</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="docs/screenshots/home-icon/05-pick-app.png" alt="5. Pick the app" width="180"><br><b>5. Pick the app</b><br><sub>It stays picked in the shortcut</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/home-icon/06-add-to-home.png" alt="6. To the home screen" width="180"><br><b>6. To the home screen</b><br><sub>Tap the name at the top, then "הוספה למסך הבית"</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/home-icon/07-choose-photo.png" alt="7. Name and picture" width="180"><br><b>7. Name and picture</b><br><sub>Tap the icon, "בחירת תמונה", pick the saved picture</sub></td>
    <td align="center" width="25%"><img src="docs/screenshots/home-icon/08-home-screen.png" alt="8. Done" width="180"><br><b>8. Done</b><br><sub>The icon opens the app inside Bayit</sub></td>
  </tr>
</table>

#### What the Dynamic Island shows

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/screenshots/home-icon/09-island-bayit.png" alt="When you tap the icon" width="180"><br><b>When you tap the icon</b><br><sub>For a moment it shows Bayit's icon: iOS always shows the app that runs the shortcut, and no app can change that</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/home-icon/10-island-live-compact.png" alt="Live Activity" width="180"><br><b>Live Activity</b><br><sub>An app that starts one (<code>api.liveActivity</code>) shows its own emoji and a timer or value</sub></td>
    <td align="center" width="33%"><img src="docs/screenshots/home-icon/11-island-live-expanded.png" alt="Expanded" width="180"><br><b>Expanded</b><br><sub>Long-press it: name, title, timer, progress and a button</sub></td>
  </tr>
</table>

<sub>Pictures are mockups with a sample app ("פתקים") and sample text.</sub>

Each icon opens `salarypro://app?id=<id>`, which tells Bayit which app to open.

## The store of apps

People upload apps they built in Bayit, and others find them, read their code and add them. It is **off until you turn it on** in Bayit's settings (**Show the store**), and while it is off Bayit never contacts it.

- **Look around without an account:** search by name as you type, sort by new, most added or most liked, and open an app's page: who uploaded it, what it is and how to use it, how many added it and how many liked it.
- **With an account** (a user name, which is public, and a password; no mail) you can read the whole code, add an app, like it, report it and upload your own. Bayit adds the app by itself. The sign-in is kept in the phone's encrypted storage, the password is not kept. A recovery code, shown once, opens the account if the password is lost.
- **Before adding,** the page lists what the code reaches for (the internet, notifications, the salary numbers and more). An added app starts with no permissions and asks as usual.
- **Updates** are offered in the store. They keep what the app saved, its look on your phone and its place. An update takes back "direct phone access", so it asks again for the new code.
- **Uploading** sends the code and the design, never what the app saved, its permissions or its sign-ins. Bayit stops if it finds something that looks like a key or a password in the code.
- Likes and adds are shown as totals. Nobody can see who.
- Favorites stay on the phone.
- **Games on two phones:** an app can open a room for 2 to 8 players, who join with a six-letter code. See `api.rooms` under [More for React apps](#more-for-react-apps).

The store is a small server that anyone can run: [`store-server`](store-server/README.md). Its address is typed in Bayit, or set for everyone in `src/bayit/store/link.js`.

## Change Bayit from inside Bayit

Bayit's own code is open too. **הגדרות בית ← הקוד של בית** (Bayit settings, "Bayit's code"):

- **Share Bayit**: one `.zip` with all of its JavaScript, your changes included. It holds code only: your data, sign-ins and apps are never read for it.
- **Update from a file**: a `.zip` that someone shared, a zip of this project, or only the `.js` files that changed, in their folders (`src/...`).
- **Update from GitHub**: the newest code on this project's `main`. A copy of the project puts its own address in `src/bayit/own/files.js`.
- **Edit the code**: any file under `src/`, in the code editor: tabs, search and replace in every file, jump to where a name is made, and mistakes marked at their line. What you type is kept by itself, and "Run" opens Bayit again with it.

A file someone gives you runs as Bayit itself, with access to everything in it, so load files from people you trust.

**When a change breaks Bayit.** Code that doesn't reach the first screen is dropped at the next launch: Bayit goes back to the version before it, or to the code it was built with, and tells you the error. On iPhone you can also turn on **Settings → Bayit → Use the built-in code**. Your changes are kept, so you can fix them.

**What still needs a build**: Swift and Kotlin, permissions, npm packages that are not in the app yet, and Reanimated worklets (kept together in `src/shared/worklets.js`). Bayit says so instead of loading such code. After you install a new build, it offers to move your changes to it.

**How it works.** A build puts Bayit's sources in the app, with the number the bundler gave each file (`scripts/own-code.js`, called from `metro.config.js`). A changed file is compiled on the phone with the compiler the script sandbox already has. A small script that runs first (`src/bayit/own/loader.js`) defines it under the same number, and the bundler's runtime keeps the first definition. Everything you didn't change stays the fast, prebuilt code.

## The salary app

Salary is the first app in Bayit: shift tracking, net pay by Israeli law and pay analysis. It opens from the "Salary" tile on the home screen (which also shows this month's net so far), and its header has a button back to Bayit. Long-press the tile to make Bayit open straight into salary.

### Screenshots

<sub>All screenshots and the numbers in them are sample data.</sub>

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

## Install and run

### Requirements
- Node.js 22 or newer
- npm
- Expo CLI

### Steps

```bash
# Clone the project
git clone https://github.com/rdiol12/SalaryApp.git
cd SalaryApp

# Install dependencies
npm install

# Start the dev server
npx expo start
```

### Run on a device

```bash
# Android
npm run android

# iOS
npm run ios
```

## Build

### GitHub Actions

The iOS and Android build runs in GitHub Actions only when started by hand (Actions → Build בית (Bayit) → Run workflow), with a build number you choose (for example 1.0):

- **iOS**: built on macOS with xcodebuild into `Bayit.ipa`
- **Android**: built on Ubuntu with Gradle into `Bayit.apk`

The files are on the run's Artifacts and on the [Releases](https://github.com/rdiol12/SalaryApp/releases) page.

### Local build with EAS

```bash
# Install the EAS CLI
npm install -g eas-cli

# Android APK (development)
eas build --platform android --profile development

# Android APK (release)
eas build --platform android --profile production

# iOS
eas build --platform ios --profile production
```

## Tech

| Technology | Used for |
|---|---|
| React Native + Expo | The app framework |
| react-reconciler + WebView | React apps running in a sandbox |
| MicroPython (wasm), Pyodide, Fengari, Opal, TypeScript | Languages for apps |
| expo-sqlite | A database for each app |
| Objective-C runtime / Java reflection | Direct phone access |
| React Native Reanimated | Animations |
| AsyncStorage | Local storage |
| React Native Calendars | Calendar view |
| Chart Kit | Charts |
| Expo Image Picker | Photos |
| Expo Notifications | Local notifications (8 hours, daily goal, backup) |
| SwiftUI / WidgetKit | The iPhone widget |
| RemoteViews (Kotlin) | The Android widget |

## Project structure

<details>
<summary>Show the folders</summary>

```
SalaryApp/
├── App.js                      # Entry point: starts src/bayit/Bayit.js
├── app.json                    # Expo config (name on the phone: בית / Bayit)
├── locales/                    # The app's name in Hebrew and English
├── src/
│   ├── bayit/                  # Bayit, the main app
│   │   ├── Bayit.js            # Root: settings, theme and language, lock, opening apps
│   │   ├── Launcher.js         # The home screen, a tile for each app
│   │   ├── AuthScreen.js       # Face ID / passcode lock
│   │   ├── hooks/              # Links and files opened from outside, permissions at launch
│   │   ├── own/                # Changing Bayit's own code from inside it
│   │   └── engine/             # The engine that runs apps: screens, blocks, scripts,
│   │       ├── react/          #   React apps in a sandbox, drawn components,
│   │       ├── scripts/        #   languages (JS, TS, Python, Lua, Ruby), triggers,
│   │       ├── native/         #   direct phone access (objc/java/swift/kotlin), plugins
│   │       ├── editor/         #   the screen editor
│   │       └── MiniAppsManager.js # "My apps": create, edit, packages, permissions
│   ├── apps/
│   │   └── salary/             # The salary app
│   │       ├── components/     # Calendar, list, statistics, settings, payslip, menu
│   │       ├── hooks/          # Shifts, settings, shift clock, widget
│   │       ├── utils/          # Pay and tax math, overtime, backup, export (+ tests)
│   │       ├── screens/        # First-run welcome
│   │       └── constants/      # Tax brackets and deduction rates
│   └── shared/                 # Used by both: languages (i18n), theme,
│                               #   glass and sheet components, notifications, native bridge
├── docs/examples/              # Source of the example apps
├── native-plugins/             # Compiled plugins (Swift/Kotlin)
├── targets/widget/             # The salary widget (SwiftUI / WidgetKit)
├── modules/                    # Native modules: widget, phone bridge, plugin loader
├── plugins/                    # Config plugins (widget, app name)
└── scripts/                    # Building languages, examples, native packages, Bayit's own sources, IPA packing
```

</details>
