# Runjhun

A free web app for working through Alfred's Basic Adult All-in-One Course, Book 1, one lesson at a time. It runs on phones, tablets and computers, and works offline apart from the videos. There are no ads.

- **41 lessons** by book page, each linked to Dr. Maria Pisarenko's free video on YouTube.
- **Four steps** for each lesson: watch, hands alone, together, straight through. Learned lessons come back after 1, 3, 7, 14 and 30 days.
- **Check my notes:** teach the app a piece by playing it once correctly over USB, then play it again and see which notes were wrong. Needs Chrome or Edge on Android or a computer. Safari cannot read a keyboard.

## Where data is kept

On the device. There is no practice history: only the step of each lesson, the day it comes back, the notes of the tunes you taught, and the time each last changed. What you play in a check is never saved. Sync is optional and happens only when you tap **Sync now**.

## Put it online

1. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow tests the app and publishes it.

## Switch on sync (optional, free plan)

1. Create a project in the [Firebase console](https://console.firebase.google.com). Use a new one, because rules belong to a whole project.
2. **Authentication:** turn on Google sign-in. Under **Settings > Authorized domains**, add your `github.io` address.
3. **Firestore Database:** create one in production mode, open **Rules**, replace everything with [`firestore.rules`](firestore.rules) and publish.
4. **Project settings > Your apps:** add a web app and copy its configuration into [`app/config.js`](app/config.js). It is public by design.

## Work on it

`npm test` needs Node.js 22 or newer and nothing else. `npm run dev` serves the app. There is no build step. After `npm install`, `npm run vendor` renews the bundled Firebase library.

Do not add pages, scans or arrangements from the book to this repository. This project is not connected with the publisher or the video teacher. The code is under the [MIT licence](LICENSE).
