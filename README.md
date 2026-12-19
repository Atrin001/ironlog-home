# IronLog Home

**[Open IronLog Home](https://atrin001.github.io/ironlog-home/)**

Plan and track bodyweight workouts at home. The app includes Push, Pull, Legs, Abs + Conditioning, and a lighter Forearms + Abs option. Preview the exercises, see the muscles involved, and slow down the animations to study each step.

## Install

On iPhone, open the link in Safari, tap **Share**, then **Add to Home Screen**. Enable **Open as Web App** if available and tap **Add**. Launch the new icon online once and check Settings for **Offline files ready**.

Keep the app visible and the screen awake for reliable rest alerts. Sound depends on device settings. Vibration is available only in supported browsers.

## Your workouts

No account is needed. The workout journal lives in local browser storage on your device. Anyone with the site link can open the app, but the link does not include your workouts.

Use **Settings → Export backup** to save a JSON copy before changing phones, switching site addresses, or clearing browser data. Open the installed app on the new device and choose **Settings → Import backup**. Keep backup files private.

## Run locally

Serve this folder with `python -m http.server 8000 --bind 127.0.0.1` and open [localhost](http://127.0.0.1:8000/). The app uses browser modules and needs no build step. Update the cache version in `sw.js` when changing the offline files.
