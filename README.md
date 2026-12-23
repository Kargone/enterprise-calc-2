# Enterprise turn calculator

A phone-first helper for the board game Enterprise. It tracks cash, goods, buildings, railroads, banks and shares, and shows the profit and result of a turn before you commit to it.

## Use it
Static files with no build step. Host the folder anywhere (GitHub Pages works) and open the link. Over HTTPS it works offline and can be added to a home screen. Each phone tracks one player and saves on that device.

## Files
- `engine.js`: all rules, costs and maths. Change balance numbers here.
- `app.js`, `style.css`, `index.html`: the screens.
- `sw.js`: offline copy. Updates appear the second time the app is opened.
- `test/engine.test.js`: run with `node --test test/*.test.js`.

## How the rules were read
- Running cost is the same at every building level.
- 1 ore makes 1 steel, 1 crude makes 1 refined oil.
- Costs are paid before output arrives, so coal and ore produced this turn can't be used until next turn. The ore part can be switched in the game menu.
- Bank deposits pay out at the start of the next turn.
- Each share bought or sold moves that company's price one step. This can be switched off in the game menu.
- Where the rules show "A => B", B is used.
- One step on the steel or refined oil price track is $1k.
- Card rounds count down when you end your own turn.
