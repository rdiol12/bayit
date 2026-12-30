/**
 * <WebPage> for the apps inside בית: a page or a PDF from the internet,
 * inside the app's own screen. Only for an app the user allowed to use the
 * internet, and only over https.
 *
 * Props (from the app, see adapters.js WebPage):
 *   uri      the page's address
 *   boxed    runs the page in a closed box: its scripts work, but it has no
 *            storage and no sign-in, and can't move the app elsewhere. What
 *            it posts to its parent window arrives in onMessage(text, JSON).
 *   onLoad(), onError(message), onMessage(text), style
 *
 * A link to another site opens in the phone's browser.
 */
import React, { useMemo } from "react";
import { Linking, View } from "react-native";
import Text from "../../../shared/i18n/Text";
import { t } from "../../../shared/i18n";
import { boxedPage, cleanPageUri, pageStep } from "./mediaSource.js";

export default function AppWebPage({ uri, boxed, style, allowNet, onLoad, onError, onMessage }) {
  const address = cleanPageUri(uri);
  const source = useMemo(
    () => (!address ? null : boxed ? { html: boxedPage(address), baseUrl: "https://bayit.app/" } : { uri: address }),
    [address, boxed],
  );
  if (!allowNet || !source) {
    return (
      <View style={[{ flex: 1, alignItems: "center", justifyContent: "center", padding: 16 }, style]}>
        <Text style={{ color: "#888", textAlign: "center" }}>
          {allowNet ? t("כתובת לא תקינה: {0}", String(uri || "").slice(0, 80)) : t("הדף צריך אינטרנט. אפשר לאשר לאפליקציה הזו גישה לאינטרנט ב\"האפליקציות שלי\".")}
        </Text>
      </View>
    );
  }
  let WebView = null;
  try {
    WebView = require("react-native-webview").WebView;
  } catch {
    WebView = null;
  }
  if (!WebView) return <View style={style} />;
  return (
    <WebView
      key={address}
      source={source}
      originWhitelist={["*"]}
      javaScriptEnabled
      allowsInlineMediaPlayback
      allowsBackForwardNavigationGestures={false}
      setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={(req) => {
        // The box itself, by the made-up address its page is given.
        if (boxed && /^https:\/\/bayit\.app\/?$/.test(req.url)) return true;
        const step = pageStep(req, address, !!boxed);
        if (step === "open") Linking.openURL(req.url).catch(() => {});
        return step === "load";
      }}
      onLoadEnd={() => onLoad?.()}
      onError={(e) => onError?.(String(e?.nativeEvent?.description || ""))}
      onHttpError={(e) => onError?.(String(e?.nativeEvent?.statusCode || ""))}
      onMessage={(e) => onMessage?.(String(e.nativeEvent.data))}
      style={[{ flex: 1, backgroundColor: "#fff" }, style]}
    />
  );
}
