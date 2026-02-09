# Hold'em Royale

Single-player Texas Hold'em with a GUI and Monte Carlo-driven bot decisions.

## Features
- Play against 1–7 bots.
- Each player starts with 1000 chips.
- Full Hold'em flow: blinds, betting rounds, flop/turn/river, showdown.
- Monte Carlo simulation for bot decision making.
- Attractive table UI, hand log, and action controls.

## How To Run
Open `index.html` in any modern browser.

## Controls
- **Fold**: fold your hand.
- **Check/Call**: check if no bet, otherwise call the current bet.
- **Bet/Raise**: use the slider to set the target bet.
- **All In**: push your entire stack.

## Settings
- **Bots**: number of AI opponents.
- **Monte Carlo**: simulation depth (Fast, Balanced, Deep).

## Rules (Summary)
- Texas Hold'em, single-table format.
- Blinds: small blind 10, big blind 20.
- Each player starts with 1000 chips.
- Betting rounds: preflop, flop, turn, river, then showdown.
- Best 5-card hand from 2 hole cards + 5 community cards wins.

## Notes
- All game logic is client-side in `app.js`.
- This is a single-table, single-player experience.
