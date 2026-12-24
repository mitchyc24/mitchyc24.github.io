# miNicheTrivia

Party trivia on the TV: one question is written about every topic the players choose, and everyone answers every question on their phone. Up to 10 players.

- **Classic** (2 or more players): each round, every player names a niche.
- **Pairs** (3 or more): each round, every player picks a topic for each other player that only the two of them would know. Topics stay secret, and the TV shows whose pair it was after the answer.

The host's Settings screen sets the number of rounds, the difficulty from 1 to 10 (normally 5 in Classic and 7 in Pairs), the time to choose topics (30 seconds to 10 minutes; automatic unless changed), the time to answer (10 to 90 seconds, normally 20) and the language on the TV. Each phone can be in English or French, and shows the question and options in its own language.

- `index.html`: phone page (join, host settings, answers)
- `tv/index.html`: TV screen and Chromecast receiver; it runs the game
- `config.js`: Cast application ID and public Supabase settings
- `assets/scene.css` and `M.scene` / `M.sky` in `assets/common.js`: the Tenerife backdrop; the sky goes from day to night over a game
- `assets/`: shared code and the Bricolage Grotesque font (SIL OFL)
- `vendor/`: QR code library (qrcode-generator, MIT, Kazuhiko Arase)
- `supabase/`: copy of the deployed question function and database setup

## Releasing a change
Raise `M.V` in `assets/common.js` and the `?v=` numbers in `index.html` and `tv/index.html` together. A Chromecast keeps running the version it was started with, so phones warn when the TV is older, and the TV names any phone that needs a refresh.

## Chromecast
Uses its own Cast app, separate from Observatory. Receiver URL to register in the Google Cast SDK Developer Console:
`https://mitchyc24.github.io/apps/minichetrivia/tv/`. The application ID, `BEA3CAA1`, is set in `config.js`.

The Anthropic API key is a Supabase Edge Function secret and never appears in this repo.

## Scoring
100 points for a correct answer, plus up to 20 for speed, in proportion to the time left. In Pairs, the two players a topic belongs to get 100 more each if they are the only two who are right.

## Limits that protect your API credit
500 questions per room, 1,500 questions and 300 rooms per day (UTC). They are set in the database functions `take_questions` and `open_room`.

## Check the server
Open `https://uawvacpygnfldjgjrbgx.supabase.co/functions/v1/trivia?check=1`. `key_saved`, `key_accepted` and `realtime` should all be `true`.
