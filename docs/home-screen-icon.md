# An app's icon on the phone's home screen

[Back to the README](../README.md)

Every app in Bayit, salary included, can have its own icon on the phone's home screen. Tapping it opens Bayit straight into that app, on the app's own splash.

**Android:** hold the app's tile, choose **Add to home screen**, and the phone asks once to place the icon.

**iPhone:** apps can't add icons themselves, so the icon is a Shortcuts shortcut. It takes about a minute. The pictures show a phone in Hebrew:

<p align="center">
<img src="screenshots/home-icon/guide.gif" alt="Walkthrough: from holding the app's tile in Bayit to the new icon opening the app" width="300">
</p>

<table>
  <tr>
    <td align="center" width="25%"><img src="screenshots/home-icon/01-long-press.png" alt="1. Hold the tile" width="180"><br><b>1. Hold the tile</b><br><sub>Long-press the app in Bayit, then "הוספה למסך הבית"</sub></td>
    <td align="center" width="25%"><img src="screenshots/home-icon/02-sheet.png" alt="2. Choose the picture" width="180"><br><b>2. Choose the picture</b><br><sub>Emoji and color, Bayit's icon or a photo, then "הוספה דרך קיצורים"</sub></td>
    <td align="center" width="25%"><img src="screenshots/home-icon/03-save-image.png" alt="3. Save the picture" width="180"><br><b>3. Save the picture</b><br><sub>"שמירת תמונה" puts it in Photos. Shortcuts opens next</sub></td>
    <td align="center" width="25%"><img src="screenshots/home-icon/04-add-action.png" alt="4. Add the action" width="180"><br><b>4. Add the action</b><br><sub>"הוספת פעולה", search "בית", pick "פתיחת אפליקציה בבית"</sub></td>
  </tr>
  <tr>
    <td align="center" width="25%"><img src="screenshots/home-icon/05-pick-app.png" alt="5. Pick the app" width="180"><br><b>5. Pick the app</b><br><sub>It stays picked in the shortcut</sub></td>
    <td align="center" width="25%"><img src="screenshots/home-icon/06-add-to-home.png" alt="6. To the home screen" width="180"><br><b>6. To the home screen</b><br><sub>Tap the name at the top, then "הוספה למסך הבית"</sub></td>
    <td align="center" width="25%"><img src="screenshots/home-icon/07-choose-photo.png" alt="7. Name and picture" width="180"><br><b>7. Name and picture</b><br><sub>Tap the icon, "בחירת תמונה", pick the saved picture</sub></td>
    <td align="center" width="25%"><img src="screenshots/home-icon/08-home-screen.png" alt="8. Done" width="180"><br><b>8. Done</b><br><sub>The icon opens the app inside Bayit</sub></td>
  </tr>
</table>

## What the Dynamic Island shows

<table>
  <tr>
    <td align="center" width="33%"><img src="screenshots/home-icon/09-island-bayit.png" alt="When you tap the icon" width="180"><br><b>When you tap the icon</b><br><sub>For a moment it shows Bayit's icon: iOS always shows the app that runs the shortcut, and no app can change that</sub></td>
    <td align="center" width="33%"><img src="screenshots/home-icon/10-island-live-compact.png" alt="Live Activity" width="180"><br><b>Live Activity</b><br><sub>An app that starts one (<code>api.liveActivity</code>) shows its own emoji and a timer or value</sub></td>
    <td align="center" width="33%"><img src="screenshots/home-icon/11-island-live-expanded.png" alt="Expanded" width="180"><br><b>Expanded</b><br><sub>Long-press it: name, title, timer, progress and a button</sub></td>
  </tr>
</table>

<sub>Pictures are mockups with a sample app ("פתקים") and sample text.</sub>

Each icon opens `salarypro://app?id=<id>`, which tells Bayit which app to open.
