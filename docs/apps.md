# The guide to building apps

[Back to the README](../README.md)

Everything an app in Bayit can do, and how. Code goes in **My apps → your app → the code editor**, or comes from a computer as a .zip.

- [A React app](#a-react-app)
- [A whole project](#a-whole-project)
- [Apps in other languages](#apps-in-other-languages)
- [Packages](#packages)
- [Saving data](#saving-data)
- [Screens and parts](#screens-and-parts)
- [Internet, maps, web pages and video](#internet-maps-web-pages-and-video)
- [The phone](#the-phone)
- [Outside the app: widget, badge, Siri, Live Activity](#outside-the-app)
- [Playing from two phones](#playing-from-two-phones)
- [Straight to the phone: any class, any function](#straight-to-the-phone)
- [Packages and plugins that need a build](#packages-and-plugins-that-need-a-build)
- [Files, sharing and updates](#files-sharing-and-updates)

## A React app

Write it in React (JSX or TSX) with React Native's components (`View`, `Text`, `Image`, `ScrollView`, `FlatList`, `TextInput`, `Switch`, `Pressable`, `Modal` and more) and every React hook. The code runs in a closed sandbox, and Bayit draws what it returns with the phone's real components.

```jsx
import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { useStore, api, Stack, useNav, Icon, LineChart } from "salaryapp";
import Stat from "./Stat"; // another file in the same app

export default function App() {
  const [tips, setTips] = useStore("tips", []); // saved on the phone and in backups
  // ...
}
```

`salaryapp` is Bayit's own module. Everything below that starts with `api.`, and the parts without a package name beside them, come from it.

- HTML tags work too: `div`, `span`, `p`, `h1` to `h6`, `img`, `button`, `input` and `textarea` become phone components, and `"12px"` becomes 12.
- `lodash`, `dayjs` and `zustand` are always there.
- Each app runs in a process of its own, so one that crashes or hangs doesn't take the others with it.
- `await api.longTask(fn, args, seconds)` runs heavy work on the side, up to a minute, without freezing the screen.

**Apps without code** are screens made of blocks: cards, charts, rules, pictures, HTML, and scripts in JavaScript, TypeScript, Python, Lua or Ruby. A script loads another file with `api.require("name")`, or `import name` in Python.

## A whole project

Load a .zip of an Expo, React Native or Python project and it opens as one app. It can have:

- folders, and paths that start with `@/`
- screens by files (`expo-router`, with stacks and tabs)
- pictures, `.svg`, fonts and JSON data
- Tailwind classes (NativeWind and the like)
- `EXPO_PUBLIC_` settings from `.env`
- `package.json` or `requirements.txt`. The first time it opens, one button installs every package its screens use, in the versions the project asks for
- its own Swift and Objective-C modules, on iPhone

What stays behind: tests, build settings, the rest of the `ios` and `android` folders, the secrets in `.env`, and files over 400 KB. A server's code is kept but not run, so a project that needs its server or its keys needs them here too.

## Apps in other languages

**My apps → New app in another language**, or a .zip with `main.py`, `main.lua`, `main.rb` or `index.html`.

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

- **The same parts in every language**: `Screen`, `Column`, `Row`, `Card`, `Text`, `Button`, `Input`, `Switch`, `Icon`, `Image`, charts, a `Canvas` to draw on and more. `store` saves data, `app` has what React apps get from `api`, `app.every` and `app.after` are timers, and `use("package")` brings any npm package.
- **Lua** writes a button as `ui.Button{ "Add", on_press = add }`, and **Ruby** as `Button("Add") { add }`.
- **Python** starts at once with a small Python inside Bayit. An app that installs a package gets the full Python 3.14, downloaded once (about 7 MB).
- **Ruby** is downloaded once, about 1 MB.
- **A web page** fills the screen, and its `localStorage` is saved with the app. It has no internet of its own.

An error shows the file and the line.

## Packages

On the app's page, **Packages**.

### npm

Search by words, or type a name (`date-fns`, `zod@3`, `firebase`), and tap to install. Tap an installed package to choose another version. "Check for updates" says what is newer.

Bayit goes online only then. It checks every file's signature, keeps only the files in use and compiles them itself, and after that `import` works offline. An app that lacks a package offers to install it where the error shows. `.patch` files, like those of patch-package, fix a package before it is used. An app can have up to 10 MB of packages.

### PyPI

Pure Python packages, and compiled ones that were published for the web, such as `numpy`. A package that needs C code nobody published that way (`torch`, `psutil`) says so.

### Phone packages with nothing to install

Bayit has its own version of more than 60, under their usual names: `expo-camera`, `expo-location`, `expo-sensors`, `expo-audio`, `expo-file-system`, `expo-notifications`, `expo-contacts`, `expo-calendar`, `expo-image-picker`, `expo-sqlite`, `react-native-mmkv`, `react-native-gesture-handler`, `react-native-reanimated`, `react-native-safe-area-context`, AsyncStorage and more. [The whole list](../src/bayit/engine/phoneKitNames.js).

### Packages with their own Swift or Objective-C (iPhone)

Many packages are Swift or Objective-C with no other library behind them: `react-native-fs`, `react-native-sound`, `react-native-biometrics`, `react-native-geolocation-service`, `expo-apple-authentication`, `expo-media-library` and others. Bayit installs them like any npm package and runs their own code with no build. It reads the source, runs it in the app's sandbox, and passes its calls to Apple's classes.

The app needs [direct phone access](#straight-to-the-phone), which stays off until you allow it.

What doesn't run this way:

- C++, and packages that lean on another company's library (Stripe, Firebase's native one, Lottie)
- SwiftUI, and views that a package draws by itself
- parts of iOS that exist only in Swift, raw memory, most C functions, and the Keychain

Such a method says so when it is called, and the rest of the package works. A method that must answer at once gives the answer it had when the app opened. On Android a package's Kotlin doesn't run this way, so there it needs [a build](#packages-and-plugins-that-need-a-build).

An app with a package that can't run still opens, with an empty box in its place.

## Saving data

| | How |
|---|---|
| Simple values | `const [x, setX] = useStore("x", 0)`, or `api.store` outside a component. Saved on the phone and in backups. |
| A database | Real SQLite for each app: `db.run("INSERT ...", [values])`, `db.all("SELECT ...")`, `db.transaction(...)`, and `useQuery("SELECT ...")`, which draws again when the data changes. |
| Files | `api.files` saves files in the app's folder and picks a file from the phone. |
| Secrets, like a sign-in | `expo-secure-store` with `getItemAsync`, `setItemAsync` and `deleteItemAsync`, or `api.secrets.get/set/remove`. Kept in the phone's Keychain or Keystore, up to 50 for an app and 2048 bytes each. They are never in a backup or in an app you share, and deleting the app deletes them. |

An app reads only its own data and secrets. An app you allowed direct phone access calls the phone itself, and this separation can't hold it back, so allow that only to apps you trust.

## Screens and parts

| | How |
|---|---|
| Moving between screens | `<Stack screens={{ home: Home, item: Item }} />` and `useNav()`: `nav.push("item", { id })` opens a screen with a back button, and `nav.back()` goes back. Screens also slide back with the finger, and keep their state. |
| Design | Icons (`Icon`, or `Ionicons` from `@expo/vector-icons`), gradients (`expo-linear-gradient`), drawing (`react-native-svg`) and animations (`<AnimatedView entering="up" layout>`). In Hebrew the screen runs right to left. |
| Charts | `BarChart`, `LineChart` and `ProgressRing`. |
| Touch | `onTouchStart`, `onTouchMove` and `onPress` get the finger's place (`e.nativeEvent.pageX`). `<TouchArea>` with `<Follow>` keeps a part stuck to the finger, for games and sliders, and `<DrawPad>` draws the line under it at once. |
| Ready parts | `<BottomSheet>` you swipe to close, `<DatePicker>` (the phone's own), and `<SwipeRow>`, a row whose buttons show with a swipe. |
| SwiftUI and Compose | `import { Host, Form, Toggle, Chart } from "@expo/ui/swift-ui"`, as in Expo's docs. Android has `@expo/ui/jetpack-compose`, and `@expo/ui` works on both. |

## Internet, maps, web pages and video

An app has no internet until you allow it. It asks once, and you can take it back under **Permissions** on its page.

| | How |
|---|---|
| Internet | `fetch()` or `api.fetch()`, and pictures over https. |
| Maps | `<Map region={...} markers={[...]} onPress={...} onMarkerPress={...} />`, with pictures from OpenStreetMap and no Google key. Code written for `react-native-maps` works too. |
| Web pages | `<WebView source={{ uri }} />` or `source={{ html }}` from `react-native-webview`, with `injectedJavaScript`, `onMessage`, `onLoad`, `onError` and a ref. Only https. Each one starts empty: a page's cookies and sign-ins aren't kept after it closes. No camera, microphone or files. |
| Video | `useVideoPlayer` and `<VideoView>` from `expo-video`, as in Expo's docs. Only https, and the source can carry `headers`. |

More about video:

- It is the phone's own player, with full screen, `play`, `pause`, `seekBy`, `replace`, `currentTime`, `playbackRate`, `volume`, `muted`, `loop`, and events through `useEvent` and `useEventListener` from `expo`.
- **A floating window**: `allowsPictureInPicture` and `startsPictureInPictureAutomatically` keep it playing over other apps when you leave.
- **Full screen by turning the phone**: `fullscreenOptions={{ enable: true, autoEnterOnRotate: true }}`.
- `onSwipeDown` hears a swipe down on the video, for example to make it small.

## The phone

Each private thing is asked for the first time an app uses it, for that app by itself. The switches are under **Permissions** on its page.

| | How |
|---|---|
| Location, camera, contacts, calendar, motion | `api.device.location()`, `takePhoto()`, `pickContact()`, `addToCalendar({...})`, `motion()`, `clipboard.get/set` |
| Notifications | `api.notifications.send({ title, body })` shows one with the app's own name and picture, and `.schedule({ ... })` sends it later or on repeat. A tap opens the app. |
| Reminders | `api.reminders`, at a date, after a while, or every day or week |
| Watching an address | `api.notifications.watch({ id, url, field, every: 30, title, body: "Now {{value}}" })` looks at an https address in the background and notifies when it changes. Up to 10, and the phone decides when, at least 15 minutes apart. |
| Touch and sound | `api.haptic()`, `api.sound.tone()`, `api.sound.play()` |
| Scanning | `api.scanCode()` opens the phone's code scanner |
| Sending out | `api.share(text)`, `api.print(html)`, `api.saveFile(name, text)` |
| Other apps in Bayit | `api.apps` lists them, opens one with values and sends it messages |
| Salary numbers | `useData()` for this month, `api.salary.month(2026, 12)` for any month |
| Apple Intelligence | `swift.ai.respond("...")` asks the model on the phone (iOS 26), with no internet |
| In the background | A script in "background" mode runs now and then while Bayit is closed. The phone decides when. |

## Outside the app

| | How |
|---|---|
| A widget | `api.widget.set({ items: [...] })`, or a `widget` field in `app.json`. It can show `title`, `value`, `text`, `stats`, `list`, `progress`, `button` and `spacer`, in three sizes and on the lock screen. `{{name}}` is filled from the app's saved data, so the widget changes by itself, also with the app closed. `api.widget.action()` says which button opened the app. |
| A number on the tile | `api.badge.set(3)`, and `api.badge.clear()`. Bayit's own icon shows the sum. |
| Siri and Shortcuts | `api.actions.set([{ id: "add", title: "Add a cup" }])` offers what your app does, and `api.actions.launched()` says which one opened it. |
| Live Activity | `api.liveActivity.start({ title, value, progress, timer, button })` on the lock screen and the Dynamic Island, `.update()` and `.end()`. On Android it is an ongoing notification. |
| The share menu | `api.share.accept(["text", "url", "image", "file"])` puts your app in the phone's share menu, and `api.share.received()` gives what was sent. |
| An icon on the phone's home screen | [How to add one](home-screen-icon.md) |

To put a widget on the phone, add the one named **"אפליקציות בית"** (Bayit apps) and pick the app in its settings. On iPhone it needs iOS 17 or newer. The "Water" example has one.

## Playing from two phones

Apps can pass messages between phones through [the store of apps](../README.md#the-store-of-apps), so the store has to be on and each player signed in.

```js
// one phone
const room = await api.rooms.create({ game: "tictactoe", players: 2 });
// room.code is what the other player types

// the other phone
const room = await api.rooms.join(code, { game: "tictactoe" });

room.send({ cell: 4 });                       // any JSON up to 4 KB
room.on((e) => {
  if (e.type === "message") play(e.from, e.data);
});
```

- `room.on` hears `message` (in the same order for everyone, yours too), `players`, `offline`, `online` and `closed`.
- `room.me` is your seat, `room.players` is `[{ seat, name, here }]`, and `room.link` is a link for an app from the store.
- After a dropped connection it goes on by itself. Joining again with the same code gives the same seat and all the messages from the first.
- The app never gets a sign-in or an address, and gets names only of players who agreed.
- At most 20 messages in 2 seconds. A room ends after 10 minutes with nobody in it.

## Straight to the phone

An app can call the phone's own classes by name, with nothing to compile. It asks once for **direct phone access**. If Bayit closes in the middle of such a call, the next launch turns that access off for the app that caused it and says so.

**Any class**, with `objc` on iPhone and `java` on Android:

```js
import { objc } from "salaryapp";

const dev = await objc.UIDevice.currentDevice();
await dev.batteryLevel();
```

- In Objective-C an underscore is a colon: `setTorchModeOnWithLevel_error_(0.5, null)`. `Cls.new("initWithStyle", 2)` makes an object. On Android, `x.ui.method()` runs on the UI thread.
- **Callbacks**: `objc.block("@@", (data, err) => ...)`, `objc.delegate(["MKMapViewDelegate"], { ... })`, and `java.proxy("android.hardware.SensorEventListener", { ... })`.
- **The phone's own views**: `<NativeView object={map} />` shows one inside the app's screen.
- **More of Apple**: `objc.loadFramework("MapKit")`, `objc.url("https://...")`, and a short list of plain C functions with `objc.c("AudioServicesPlaySystemSound", "v", ["I", 1104])`.

**Any Swift or Kotlin function**:

- On iPhone, `swift.find("SHA256", { framework: "CryptoKit" })` returns functions and their symbols, and `swift.auto(symbol, { args, self })` calls one with plain values. For generic functions and special types there is `swift.fn(symbol, { args, self, returns })`, where the app describes the call. A wrong description can crash Bayit.
- On Android, `kotlin.find("repeat", { package: "kotlin.text" })`, `kotlin.fn("kotlin.text.StringsKt", "repeat", "ab", 3)`, and `kotlin.suspend(...)`.

**Encryption**, with no permission needed: `swift.crypto.*` has hashing, HMAC, AES-GCM, ChaChaPoly, Ed25519 and X25519, with the same calls on both phones.

The "Straight to the phone" example shows live data, the flashlight, brightness and a class explorer.

## Packages and plugins that need a build

**A package that Bayit can't run by itself** can be compiled into your own build. The app puts it on a list ("Copy the list for the build"). Paste the list into the `native_packages` box when you start a build, or add it to [`native-packages.json`](../native-packages.json). After that, `import` works as usual.

**Compiled plugins (experimental)** are Swift or Kotlin that load without a new Bayit build. A folder in [`native-plugins`](../native-plugins) is built by the "Build native plugin" workflow into a `.salaryplugin` file. Open it in **My apps → Plugins**, and call it with `api.plugin("device-info", { method: "battery" })`. On iPhone the file must be signed with the same certificate as Bayit (the secrets `IOS_CERT_P12_BASE64` and `IOS_CERT_PASSWORD`).

## Files, sharing and updates

- **Files**: each app is also a folder, `apps/<id>/`, with its code and `app.json`. On iPhone it is in Files → On My iPhone → Bayit. Files you copy there, or load with "Load files", are picked up.
- **Updating**: "Update the app from a file" takes a shared app, a .zip of the whole app, or only the code files that changed. It says what will change and asks first. The app keeps its name, picture, permissions, data and sign-ins.
- **Sharing**: as one QR code, as a file, or in the store. [How each one works](../README.md#share-an-app). A shared app carries the exact versions of its packages, so the other phone gets the same files.
