# Baker Street clues

A companion for the 221B Baker Street board game. Enter a clue number from your case card, read the clue, and it is kept in a casebook that puts multi-part riddles together as you find them. Live at [bakerst.app](https://bakerst.app).

There is no build step. The site is the files in this folder:

- `index.html`, `style.css`, `app.js`: the page
- `parse.js`: turns the text of a clue into a riddle, a statement or "no clue"
- `clues.json`: the clue book, number to text
- `sw.js`, `manifest.webmanifest`: lets it be added to a home screen and used offline

Casebooks are saved in the browser on each device and are not sent anywhere.

## Run it

    npm start        # then open http://localhost:8000
    npm test         # needs Node 20 or later

## Clues to check

Clues 930 to 984 and 992 contain blocks of repeated text, as do 221 and 226, so some of them were probably copied in wrongly. The app asks players to check the paper book for these. Correcting `clues.json` makes the notice disappear by itself.
