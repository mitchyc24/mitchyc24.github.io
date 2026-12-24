# miNicheTrivia

Party trivia on the TV: each round every player names a niche topic, and one question is written about each. Everyone answers every question. 2 to 10 players, English or French.

- `index.html`: phone page (join, host settings, answers)
- `tv/index.html`: TV screen and Chromecast receiver; it runs the game
- `config.js`: Cast application ID and public Supabase settings
- `assets/scene.css` and `M.scene` / `M.sky` in `assets/common.js`: the Tenerife backdrop; the sky goes from day to night over a game
- `assets/`: shared code and the Bricolage Grotesque font (SIL OFL)
- `vendor/`: QR code library (qrcode-generator, MIT, Kazuhiko Arase)
- `supabase/`: copy of the deployed question function and database setup

## Chromecast
Uses its own Cast app, separate from Observatory. Receiver URL to register in the Google Cast SDK Developer Console:
`https://mitchyc24.github.io/apps/minichetrivia/tv/`. The application ID, `BEA3CAA1`, is set in `config.js`.

The Anthropic API key is a Supabase Edge Function secret and never appears in this repo.

## Scoring
100 points for a correct answer, plus 1 point for each second left (up to 20).

## Limits that protect your API credit
500 questions per room, 1,500 questions and 300 rooms per day (UTC). They are set in the database functions `take_questions` and `open_room`.

## Check the server
Open `https://uawvacpygnfldjgjrbgx.supabase.co/functions/v1/trivia?check=1`. `key_saved`, `key_accepted` and `realtime` should all be `true`.
