# Runjhun

A free web app for working through Alfred's Basic Adult All-in-One Course, Book 1, one lesson at a time. It runs on phones, tablets and computers, and works offline apart from the videos. There are no ads.

- **41 lessons** by book page, each linked to Dr. Maria Pisarenko's free video on YouTube.
- **Four steps** for each lesson: watch, hands alone, together, straight through. Learned lessons come back after 1, 3, 7, 14 and 30 days.
- **Check my notes:** teach the app a piece by playing it once correctly, then play it again and see which notes and which rhythms were off. The hard part can be practiced until it is right three times.
- **Guide me:** the app marks the next key and waits for you.
- **Practice:** read notes, hear distances and keep the beat. The notes and distances grow with the lessons.
- **Any keyboard from 37 to 88 keys,** by USB in Chrome or Edge on Android or a computer. Anywhere else, iPads included, use the microphone, which hears one note at a time, or tap the keys on the screen.

Light and dark mode follow the device or your own choice, and the layout suits a device held upright or sideways.

## Where data is kept

On the device. There is no practice history: only the step of each lesson, the day it comes back, the notes of the tunes you taught, and the time each last changed. What you play is never saved, and sound from the microphone never leaves the device. Sync is optional and happens only when you tap **Sync now**.

## Put it online

1. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. The workflow tests the app and publishes it.

## Sync

Sync uses the free plan of the Firebase project `runjhun-570d3`: Google sign-in and one Firestore record per person. [`firestore.rules`](firestore.rules) lets each person reach only their own record. Merging a change to that file does not publish it: paste it into **Firestore > Rules** in the Firebase console.

To run your own copy, create a project, turn on Google sign-in, add your address under **Authentication > Settings > Authorized domains**, publish the rules, and put your web app's configuration in [`app/config.js`](app/config.js).

## Work on it

`npm test` needs Node.js 22 or newer and nothing else. `npm run dev` serves the app. There is no build step. After `npm install`, `npm run vendor` renews the bundled Firebase library.

Do not add pages, scans or arrangements from the book to this repository. This project is not connected with the publisher or the video teacher. The code is under the [MIT license](LICENSE). The music shapes in `app/staff.js` come from [Bravura](https://github.com/steinbergmedia/bravura), under the SIL Open Font License 1.1.
