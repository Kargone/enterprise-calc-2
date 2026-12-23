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
- Ore and crude can be used the turn they are produced. Coal can't: running costs are paid before output arrives.
- Railroads cost money to build but nothing to use, so railroad strikes have no effect.
- Banks always return 1.25x rounded up, whatever cards are in play, at the start of the next turn.
- Each share bought or sold moves that company's price one step.
- Sell prices start at the bottom of their track: wood and coal $3k to $6k, steel and refined oil $4k to $11k, in $1k steps. Depression puts them at the bottom and War at the top; earlier prices return afterwards.
- Character cards follow the front of the print sheet. Ohio mode halves the 4 free buildings to 2.
- Where the rules show "A => B", B is used.
- A turn runs: collect, produce, sell, buy, then bank deposits and shares. Sales can pay for buildings but not for running costs.
- Selling "All" keeps the materials planned buildings need. Anything still missing is bought at the market price, which is the sell price before any bonus.
- Connected cities cap trade each turn. Major: buys 10 and sells 5 each of steel and refined oil. Minor: buys 3 (8 for Weyerhaeuser and Carter) and sells 3 each of wood and coal.
- Lumberyards, coal mines, iron mines and oil fields always go outside a city. They cost every roll plus the building. The Pure Food and Drug Act does not change rolls in Canada.
- Factories, refineries and banks go inside a city, need no roll and cannot be in Canada.
- A cut-off railroad strands the cities and buildings you choose, for 3 rounds or until reconnected. Stranded buildings can run and fill their own storage; factories get no ore. The goods come back when the line reconnects.
- Connected cities start at 0, so nothing can be sold or bought until they are entered.
- "Profit each turn" compares a regular turn before and after the planned purchases, ignoring goods on hand.
- Card rounds count down when you end your own turn.
