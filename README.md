# SaveYourFood, clickable mock-up

Clickable mock-up of the SaveYourFood app (food waste, Abomey-Calavi and Cotonou), up to date with the MVP.
The screens are in French, like the app.

Live: https://harry06-x.github.io/saveyourfood-maquette/

- Static site: no build step, no cookies, no analytics, and no request to another site (the fonts are served from here).
- Every page carries a strict Content Security Policy: nothing loads from another site, and only the page's own scripts run (pinned by hash).
- Every screen is a plain HTML page. `dc-mini.js` fills each screen from its own template and logic (text and attribute values only, never markup or code), and scales the phone frame to the window.
- All data is fictional: no account, no payment and no real personal data. Search engines are asked not to index it.
- The app itself lives in a separate private repository.

Fonts: Poppins and Londrina Solid, under the SIL Open Font License 1.1 (see `fonts/LICENSES.txt`).
