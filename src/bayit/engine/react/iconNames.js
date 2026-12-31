/**
 * Apps written for other icon families (Material, Feather, FontAwesome...)
 * get the closest of the icons Bayit has: the same name when there is one,
 * a known other name for the same thing, or a plain circle.
 */
const SAME = {
  menu: "menu", bars: "menu", close: "close", times: "close", x: "close", clear: "close", cancel: "close-circle",
  check: "checkmark", done: "checkmark", tick: "checkmark", "check-circle": "checkmark-circle", "check-all": "checkmark-done", "done-all": "checkmark-done",
  plus: "add", "plus-circle": "add-circle", "add-circle-outline": "add-circle-outline", minus: "remove", "minus-circle": "remove-circle",
  delete: "trash", "delete-outline": "trash-outline", "trash-2": "trash-outline", "trash-can": "trash", "trash-can-outline": "trash-outline", "trash-o": "trash-outline",
  edit: "create", "edit-2": "pencil", "edit-3": "pencil", pen: "pencil", "square-edit-outline": "create-outline",
  "arrow-left": "arrow-back", "arrow-right": "arrow-forward", "arrow-back-ios": "chevron-back", "arrow-forward-ios": "chevron-forward", "arrow-upward": "arrow-up", "arrow-downward": "arrow-down",
  "chevron-left": "chevron-back", "chevron-right": "chevron-forward", "angle-left": "chevron-back", "angle-right": "chevron-forward", "angle-up": "chevron-up", "angle-down": "chevron-down",
  "keyboard-arrow-left": "chevron-back", "keyboard-arrow-right": "chevron-forward", "keyboard-arrow-down": "chevron-down", "keyboard-arrow-up": "chevron-up", "expand-more": "chevron-down", "expand-less": "chevron-up", "caret-down": "caret-down", "arrow-drop-down": "caret-down", "arrow-drop-up": "caret-up", "menu-down": "caret-down", "menu-up": "caret-up",
  gear: "settings", cog: "settings", "cog-outline": "settings-outline", tune: "options", sliders: "options",
  user: "person", account: "person", "account-circle": "person-circle", "account-outline": "person-outline", "user-circle": "person-circle", users: "people", group: "people", "account-group": "people", "user-plus": "person-add", "account-plus": "person-add",
  magnify: "search", bell: "notifications", "bell-outline": "notifications-outline", "bell-off": "notifications-off", calendar: "calendar", "calendar-today": "calendar", event: "calendar", clock: "time", "clock-outline": "time-outline", "access-time": "time-outline", schedule: "time-outline", history: "time-outline", timer: "timer",
  email: "mail", "email-outline": "mail-outline", envelope: "mail", phone: "call", message: "chatbubble", "message-circle": "chatbubble-outline", "message-square": "chatbox-outline", chat: "chatbubbles", comment: "chatbubble", comments: "chatbubbles",
  "map-marker": "location", "map-pin": "location-outline", "location-on": "location", place: "location", "my-location": "locate", directions: "navigate",
  favorite: "heart", "favorite-border": "heart-outline", "star-border": "star-outline", "star-o": "star-outline", grade: "star", "thumb-up": "thumbs-up", "thumb-down": "thumbs-down",
  eye: "eye", visibility: "eye", "eye-off": "eye-off", "visibility-off": "eye-off", "eye-slash": "eye-off", lock: "lock-closed", unlock: "lock-open", "lock-outline": "lock-closed-outline", key: "key", vpn_key: "key",
  info: "information-circle", "info-outline": "information-circle-outline", information: "information-circle", "information-outline": "information-circle-outline", help: "help-circle", "help-outline": "help-circle-outline", question: "help", warning: "warning", "alert-triangle": "warning-outline", alert: "alert", "alert-circle": "alert-circle", error: "alert-circle", "exclamation-triangle": "warning",
  photo: "image", picture: "image", "image-outline": "image-outline", "photo-camera": "camera", "camera-alt": "camera", videocam: "videocam", video: "videocam", microphone: "mic", mic: "mic", "microphone-off": "mic-off", "volume-up": "volume-high", "volume-high": "volume-high", "volume-off": "volume-mute", "volume-x": "volume-mute", "volume-2": "volume-high",
  "play-arrow": "play", "play-circle-filled": "play-circle", "skip-next": "play-skip-forward", "skip-previous": "play-skip-back", "skip-forward": "play-skip-forward", "skip-back": "play-skip-back", "fast-forward": "play-forward", rewind: "play-back", shuffle: "shuffle", repeat: "repeat", music: "musical-notes", "music-note": "musical-note",
  "shopping-cart": "cart", "cart-outline": "cart-outline", "credit-card": "card", "credit-card-outline": "card-outline", tag: "pricetag", tags: "pricetags", money: "cash", "attach-money": "cash", bank: "business", store: "storefront", gift: "gift",
  file: "document", "file-text": "document-text", "file-document": "document-text", "file-document-outline": "document-text-outline", description: "document-text", folder: "folder", "folder-open": "folder-open", save: "save", "content-save": "save", "content-copy": "copy", copy: "copy", clipboard: "clipboard", paperclip: "attach", attachment: "attach", "attach-file": "attach", link: "link", "external-link": "open-outline", "open-in-new": "open-outline", launch: "open-outline",
  share: "share-social", "share-2": "share-social", "share-variant": "share-social", "file-download": "download", download: "download", "cloud-download": "cloud-download", upload: "cloud-upload", "cloud-upload": "cloud-upload", refresh: "refresh", "refresh-cw": "refresh", sync: "sync", autorenew: "sync", undo: "arrow-undo", redo: "arrow-redo",
  "more-vert": "ellipsis-vertical", "more-horiz": "ellipsis-horizontal", "more-vertical": "ellipsis-vertical", "more-horizontal": "ellipsis-horizontal", "dots-vertical": "ellipsis-vertical", "dots-horizontal": "ellipsis-horizontal", "ellipsis-v": "ellipsis-vertical", "ellipsis-h": "ellipsis-horizontal",
  dashboard: "grid", "view-list": "list", "format-list-bulleted": "list", "list-ul": "list", apps: "apps", "view-dashboard": "grid", "bar-chart": "bar-chart", "bar-chart-2": "bar-chart", "chart-line": "trending-up", "trending-up": "trending-up", "pie-chart": "pie-chart", "chart-pie": "pie-chart", filter: "filter", "filter-list": "filter", sort: "swap-vertical",
  logout: "log-out", "sign-out": "log-out", "log-out": "log-out-outline", "exit-to-app": "log-out", login: "log-in", "sign-in": "log-in", power: "power", "power-off": "power", wifi: "wifi", bluetooth: "bluetooth", battery: "battery-full", "flash-on": "flash", "flash-off": "flash-off", zap: "flash", lightbulb: "bulb", "lightbulb-outline": "bulb-outline",
  "weather-sunny": "sunny", sun: "sunny", "weather-night": "moon", moon: "moon", cloud: "cloud", "weather-rainy": "rainy", umbrella: "umbrella", thermometer: "thermometer", water: "water", droplet: "water", fire: "flame", leaf: "leaf",
  car: "car", "directions-car": "car", bus: "bus", train: "train", airplane: "airplane", plane: "airplane", bike: "bicycle", bicycle: "bicycle", walk: "walk", "directions-walk": "walk", run: "walk", dumbbell: "barbell", "fitness-center": "barbell", trophy: "trophy", award: "ribbon", flag: "flag", bookmark: "bookmark", "bookmark-border": "bookmark-outline", "book-open": "book", book: "book", school: "school", "graduation-cap": "school", work: "briefcase", briefcase: "briefcase", building: "business",
  globe: "globe", language: "language", translate: "language", web: "globe", code: "code-slash", terminal: "terminal", database: "server", server: "server", cpu: "hardware-chip", bug: "bug", tools: "construct", build: "build", wrench: "build", hammer: "hammer", palette: "color-palette", brush: "brush", layers: "layers", crop: "crop", maximize: "expand", minimize: "contract", fullscreen: "expand", send: "send", "paper-plane": "paper-plane", print: "print", "qrcode-scan": "qr-code", qrcode: "qr-code", "barcode-scan": "barcode", food: "fast-food", restaurant: "restaurant", utensils: "restaurant", coffee: "cafe", beer: "beer", pizza: "pizza", dog: "paw", cat: "paw", baby: "happy", smile: "happy", "emoji-emotions": "happy", frown: "sad", circle: "ellipse", "circle-outline": "ellipse-outline", "radiobox-marked": "radio-button-on", "radiobox-blank": "radio-button-off", "radio-button-checked": "radio-button-on", "radio-button-unchecked": "radio-button-off", "checkbox-marked": "checkbox", "check-box": "checkbox", "checkbox-blank-outline": "square-outline", "check-box-outline-blank": "square-outline", "check-square": "checkbox", square: "square", home: "home", "home-outline": "home-outline", house: "home",
};

/** The Ionicons name to draw. has(name): does Ionicons have it? Pure. */
export function iconName(name, family, has) {
  const raw = String(name || "").trim();
  if (!raw) return "ellipse-outline";
  if (!family || family === "Ionicons") return has(raw) ? raw : has(`${raw}-outline`) ? `${raw}-outline` : "ellipse-outline";
  const n = raw.toLowerCase().replace(/_/g, "-");
  if (SAME[n] && has(SAME[n])) return SAME[n];
  if (has(n)) return n;
  const bare = n.replace(/-(outlined?|o|alt|fill(ed)?|solid|regular|circle|variant|rounded|sharp|\d+)$/, "");
  const light = /outline|-o$/.test(n);
  const base = SAME[bare] || bare;
  if (light && has(`${base}-outline`)) return `${base}-outline`;
  if (has(base)) return base;
  return "ellipse-outline";
}
