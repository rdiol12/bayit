/**
 * <WebView> of react-native-webview, for the apps inside בית.
 *
 * A page can reach the whole internet, whatever its first address is, so
 * there is no web view at all without the app's internet permission, and
 * taking the permission back closes it. It loads only over https.
 *
 * Each web view starts empty: cookies and sign-ins of a page are kept only
 * while it is open, so an app never finds what a page kept in another app.
 * (Android has one place for all web views: there it is emptied, and a
 * page's storage is off.) A page also gets no files, camera or microphone.
 *
 * props: see makeWebView in scripts/langs/adapters.js. `commands` is what the
 * app asked through its ref, [{ n, op, value }]; each one runs once.
 */
import React, { useEffect, useRef } from "react";
import { Linking, View } from "react-native";
import Text from "../../../shared/i18n/Text";
import { t } from "../../../shared/i18n";
import { cleanPageSource, mayLoad } from "./mediaSource.js";

const MAX_MESSAGE = 1024 * 1024;
const code = (v) => (typeof v === "string" ? v : undefined);

const Note = ({ style, children }) => (
  <View style={[{ flex: 1, alignItems: "center", justifyContent: "center", padding: 16 }, style]}>
    <Text style={{ color: "#888", textAlign: "center" }}>{children}</Text>
  </View>
);

export default function AppWebView(props) {
  if (!props.allowNet) return <Note style={props.style}>{t("הדף צריך אינטרנט. אפשר לאשר לאפליקציה הזו גישה לאינטרנט ב\"האפליקציות שלי\".")}</Note>;
  const source = cleanPageSource(props.source);
  if (!source) return <Note style={props.style}>{props.source?.uri ? t("כתובת לא תקינה: {0}", String(props.source.uri).slice(0, 80)) : ""}</Note>;
  let WebView = null;
  try {
    WebView = require("react-native-webview").WebView;
  } catch {}
  if (!WebView) return <View style={props.style} />;
  return <Page {...props} source={source} WebView={WebView} />;
}

function Page({ WebView, source, commands, style, ...p }) {
  const web = useRef(null);
  // Asked before this page was here: it isn't for this one.
  const done = useRef(commands?.length ? commands[commands.length - 1].n : 0);
  useEffect(() => {
    for (const c of commands || []) {
      if (c.n <= done.current) continue;
      done.current = c.n;
      const w = web.current;
      if (!w) continue;
      if (c.op === "inject") w.injectJavaScript(`${c.value}\n;true;`);
      else if (c.op === "post") w.postMessage(String(c.value));
      else if (["reload", "goBack", "goForward", "stopLoading"].includes(c.op)) w[c.op]();
    }
  }, [commands]);
  // The app hears e.nativeEvent, like in react-native-webview.
  const tell = (fn) => (fn ? (e) => fn(e.nativeEvent) : undefined);
  return (
    <WebView
      ref={web}
      source={source}
      incognito
      domStorageEnabled={false}
      cacheEnabled={false}
      sharedCookiesEnabled={false}
      thirdPartyCookiesEnabled={false}
      allowFileAccess={false}
      mixedContentMode="never"
      mediaCapturePermissionGrantType="deny"
      javaScriptCanOpenWindowsAutomatically={false}
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={(req) => mayLoad(req.url)}
      onOpenWindow={(e) => {
        // A link that asks for a window of its own: the app's, or the phone's browser.
        if (p.onOpenWindow) p.onOpenWindow(e.nativeEvent);
        else if (/^https?:\/\//i.test(e.nativeEvent.targetUrl)) Linking.openURL(e.nativeEvent.targetUrl).catch(() => {});
      }}
      injectedJavaScript={code(p.injectedJavaScript)}
      injectedJavaScriptBeforeContentLoaded={code(p.injectedJavaScriptBeforeContentLoaded)}
      injectedJavaScriptForMainFrameOnly={p.injectedJavaScriptForMainFrameOnly !== false}
      injectedJavaScriptBeforeContentLoadedForMainFrameOnly={p.injectedJavaScriptBeforeContentLoadedForMainFrameOnly !== false}
      scrollEnabled={p.scrollEnabled !== false}
      allowsInlineMediaPlayback={p.allowsInlineMediaPlayback === true}
      allowsFullscreenVideo={p.allowsFullscreenVideo === true}
      mediaPlaybackRequiresUserAction={p.mediaPlaybackRequiresUserAction !== false}
      allowsBackForwardNavigationGestures={p.allowsBackForwardNavigationGestures === true}
      // Listening is what gives the page window.ReactNativeWebView.
      onMessage={p.onMessage ? (e) => String(e.nativeEvent.data).length <= MAX_MESSAGE && p.onMessage(e.nativeEvent) : undefined}
      onNavigationStateChange={p.onNavigationStateChange}
      onLoadStart={tell(p.onLoadStart)}
      onLoad={tell(p.onLoad)}
      onLoadEnd={tell(p.onLoadEnd)}
      onError={tell(p.onError)}
      onHttpError={tell(p.onHttpError)}
      style={[{ flex: 1 }, style]}
    />
  );
}
