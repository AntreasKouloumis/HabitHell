<p align="center"><img src=".github/icon.png" width="96" alt="HabitHell"></p>

# HabitHell

HabitHell is a habit tracker that makes finishing a habit feel huge and ignoring it feel bad. Every tick is a jackpot of halos, sparks and sound. Then the colour drains, and it shows you what you still owe today.

> Your eternal damnation, with daily rewards.

## How it works

- Habits are categories with subtasks, like Exercise with 10k steps and Hit the gym. Hold a subtask until it slams shut.
- Some ticks pay 2x, 5x or, rarely, 20x. Every tick also starts an hour in which the next one pays 2x, then 3x, up to 5x. It stays at 5x for as long as each tick comes within the hour.
- Your habits are carved into two stone tablets and numbered with Roman numerals, like commandments. Each one shows its halos inside a dark ring, which lights up as a golden halo when it is done. Open ones rise to the top, finished ones burn into the stone, get crossed out and sink. A tablet with nothing left to do cracks open with light, bursts into pieces and locks back together. All of them are always visible.
- Between the tablets, a glass vial of magma burns higher with every tick, and the halo above it lights up as the day fills.
- The time left today stands behind everything as a giant countdown that turns to follow your mouse.
- After each tick comes the comedown: the open habits glow red and the app tells you what is still rotting.
- Finish everything due today and the day turns golden, your streak grows and the noise stops.
- Leave one open and the streak dies at midnight. Yesterday is gone forever, and something laughs about it.
- The closer midnight gets, the redder the room, the faster the heartbeat and the louder the drone.
- The whole year is one heat chart, cut into grey stone and tilting with the mouse. Golden days are gold, lost days are black.
- Open Habits in the settings to edit your habits, set how many halos each one pays, and pick the weekdays each category is due. Drag the dots in front of a row to change the order. A day with nothing due does not break a streak.

Your habits and days are saved on your own device: in the browser, in the Windows app or on your phone. Each keeps its own copy. A connected PC and phone share theirs, and Android's own backup may copy the phone's.

## Windows app

- A small tab in a corner of the screen shows the number of open habits and a line that fills with the day. Click it to unfold the page. Drag it to another corner, or choose the position and padding in the settings; **Free** leaves it where you drop it.
- It stays open and on top until you fold it with the arrow. The cross closes HabitHell. **Big window** in the settings opens the wide view.
- **Start with Windows** is in the settings too. The icon beside the clock can quit the app.

To build it, install the [.NET SDK](https://dotnet.microsoft.com/download) 9 or newer and run `windows\build.bat`. It leaves `HabitHell.exe` in this folder and starts it. The app needs the .NET 9 desktop runtime and Microsoft's WebView2, which is part of Windows 11.

## Connect the PC and the phone

Choose **Pair a phone** in the settings on the PC, under **Phone app**. Then choose **Pair with PC** in the settings on the phone, under **PC**, and point the phone at the code.

- Both then show the same habits, days and halos. A tick on one reaches the other within seconds, even with the phone app closed, as long as its bubble is on.
- Changes made offline are merged once both are online at the same time. The relay between them stores nothing.
- Messages are encrypted with keys made from the code, so the relay cannot read them.
- The relay is the one LaunchWick uses. The Windows app reads its address from LaunchWick's settings, so LaunchWick must be set up for the phone on that PC first.
- The browser version does not sync.

## Android app

The app is this same page packed into an APK, with what a browser cannot do:

- A bubble over your other apps shows the hours left, the number of open habits and a ring that fills with the day. It throbs harder toward midnight. Tap it for the page in a sheet, or drag it onto the cross to turn it off.
- A reminder with a quote every hour from 8:00 to 23:00, and a last one at 23:30. Another one tells you when your multiplier runs out. They stop once the day is done. Android may deliver them late, less so while the bubble is on.
- Stronger vibration, and sound from the first second.
- It uses the internet only to reach a connected PC.

**Bubble** and **Reminders** switch on and off in the settings, behind the gear at the top right. The app needs Android 8 or newer.

To build it, install [Android Studio](https://developer.android.com/studio) and run `android\build.bat`. It leaves `HabitHell.apk` in this folder, signed with your PC's debug key. An APK built on another PC does not update it.

## Run it

Open `index.html` in a browser. There is nothing to install or build. Turn your sound up.

**Test lab**, in the settings, changes the time, forces a crit and skips days, so you can see a whole day in a minute. It never touches your real days.

| File | What it holds |
|---|---|
| `logic.js` | Days, streaks, halos, combos and dread, without any screen code |
| `audio.js` | All sound, generated with Web Audio, without samples |
| `back.js` | The giant countdown and the smoke behind everything, a WebGL shader |
| `fire.js` | The glass vial of magma, a WebGL shader |
| `stone.js` | The stone itself, cut in code: grain, pits and a worn rim |
| `shatter.js` | Cracks a tablet, breaks it into shards and puts it back together |
| `tablets.js` | The two stone tablets and the order of the habits on them |
| `fx.js` | 3D halos, fireballs, sparks, rays, shake and flash |
| `pace.js` | How often and how finely the page is drawn, so a mid-range phone stays smooth |
| `gaze.js` | Where the pointer is, for everything that follows it |
| `words.js` | The lines it says to you, which **Quotes** in the settings can change |
| `sync.js` | The encrypted link between the PC and the phone |
| `qr.js` | Draws the code that the phone scans |
| `sync.html` | The hidden page that keeps the link alive while the Android app is closed |
| `windows/` | The Windows app around these files: `Program.cs`, `Panel.cs` and `Pane.cs` |
| `android/` | The Android app around these files: `MainActivity.kt`, `BubbleService.kt`, `LensView.kt`, `Spring.kt`, `Nags.kt`, `Link.kt` and `Day.kt` |
| `app.js` | The screen, the hold, the comedown, the golden day and the midnight screen |

Run the tests with [Node.js](https://nodejs.org):

```
node --test
```

## License

MIT. Made by [Antreas Kouloumis](https://www.antreaskouloumis.com).
