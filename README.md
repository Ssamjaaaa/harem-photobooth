# HAREM photobooth

A photobooth website in plain HTML, CSS and JavaScript. No build step, no installs, works offline.

## Run it with XAMPP
1. Unzip and copy the `harem` folder into `C:\xampp\htdocs`.
2. Open the XAMPP Control Panel and press **Start** next to Apache.
3. In Chrome or Edge, go to `http://localhost/harem/`.
4. Press **Start Photobooth** and choose **Allow** when the browser asks for the camera.

## Run it without XAMPP
Double-click `index.html` to open it in Chrome or Edge. The browser may ask for the camera again on each visit.

## Put it online
Upload the folder to any host with https, such as GitHub Pages. Browsers block cameras on plain http sites, except localhost.

## Where things are
| File | What it holds |
| --- | --- |
| `index.html` | All four rooms: landing, booth, decorate, print |
| `css/style.css` | Colours and styles, grouped by room |
| `css/fonts.css` | Embedded fonts: Shrikhand, Smokum, Kodchasan |
| `js/art.js` | Logo, stickers, strip papers, photo frames |
| `js/filters.js` | Photo filters |
| `js/strip.js` | Layouts and the strip renderer |
| `js/camera.js` | Webcam, file import, sounds, error messages |
| `js/app.js` | Navigation, capturing, decorating, saving |

To add a sticker, paper, frame, filter or layout, add one entry to its list. The buttons appear by themselves.

## Booth for two
Press **Invite a friend**, send the link, and keep the page open. Both people need the live https site; a `localhost` link only works on the same computer.
The two browsers connect directly with [PeerJS](https://peerjs.com) (MIT, in `js/vendor`). Its free public server introduces them and may relay the encrypted connection. The code is in `js/duo.js`.
