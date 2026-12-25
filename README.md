# Runjhun

A free web app for working through Alfred's Basic Adult All-in-One Course, Book 1, one lesson at a time. It runs on phones, tablets and computers, and works offline apart from the videos. There are no ads.

- **41 lessons** by book page, each linked to Dr. Maria Pisarenko's free video on YouTube.
- **Four steps** for each lesson: watch, hands alone, together, straight through. Learned lessons come back after 1, 3, 7, 14 and 30 days.
- **Check my notes:** teach the app a piece by playing it once correctly over USB, then play it again and see which notes were wrong. Works with keyboards from 37 to 88 keys: set yours in Settings, and notes that it lacks are checked in the nearest octave. Needs Chrome or Edge on Android or a computer. Safari cannot read a keyboard.

Light and dark mode follow the device or your own choice, and the layout suits a device held upright or sideways.

## Where data is kept

On the device. There is no practice history: only the step of each lesson, the day it comes back, the notes of the tunes you taught, and the time each last changed. What you play in a check is never saved. Sync is optional and happens only when you tap **Sync now**.

## Put it online

1. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow tests the app and publishes it.

## Sync

Sync uses the free plan of the Firebase project `runjhun-570d3`: Google sign-in and one Firestore record per person. [`firestore.rules`](firestore.rules) lets each person reach only their own record. Merging a change to that file does not publish it: paste it into **Firestore > Rules** in the Firebase console.

To run your own copy, create a project, turn on Google sign-in, add your address under **Authentication > Settings > Authorized domains**, publish the rules, and put your web app's configuration in [`app/config.js`](app/config.js).

## Work on it

`npm test` needs Node.js 22 or newer and nothing else. `npm run dev` serves the app. There is no build step. After `npm install`, `npm run vendor` renews the bundled Firebase library.

Do not add pages, scans or arrangements from the book to this repository. This project is not connected with the publisher or the video teacher. The code is under the [MIT licence](LICENSE).
