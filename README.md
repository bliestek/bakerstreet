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

## Where the clue text comes from

`clues.json` was checked in December 2026 against the copy in [ACalderwood93/Sherlock-API](https://github.com/ACalderwood93/Sherlock-API), which uses the same numbering. That replaced 37 clues that had been entered wrongly (221, 930 to 940 and 960 to 984). Clues 14 to 54 and 925 to 983 were then checked against photos of the printed book where legible. Clue 35 differs between printings, and the printed book's version is used here.
