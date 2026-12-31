// A whole project as it is on a computer: folders, screens by files, Tailwind,
// a picture and a package list. Bayit installs date-fns when it is first opened.
import { Stack } from "expo-router";

export default function Layout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: "טיול" }} />
      <Stack.Screen name="item/[id]" options={{ title: "פרטים" }} />
    </Stack>
  );
}
