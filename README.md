# NBA/ABA Elo ranking game

Two players, one question: who was better? Your answers build a personal Elo
ranking of the top 250 players by Basketball-Reference
[Hall of Fame probability](https://www.basketball-reference.com/leaders/hof_prob.html).

    python3 elo.py                  # play (progress saves after every answer)
    python3 elo.py --leaderboard    # print your full ranking
    python3 elo.py --save sam.json  # use a separate save file

Needs Python 3 and nothing else.

- Everyone starts at 1500, with K = 32. Hall of Fame probability doesn't affect ratings.
- "Don't know enough" changes no ratings. That player comes up less often, but isn't
  removed. If you don't know someone but the answer is still obvious, pick the winner.
- Matchups favor the players you've seen least, against opponents with similar ratings.
- You pick eras on first launch, and `e` changes them mid-game. Players outside your
  eras are hidden from matchups and the leaderboard, but keep their ratings.
- A player belongs to a decade if they spent at least 5 seasons, or 40% of their
  career, there. The ABA switch hides anyone who ever played in the ABA.

## Web version

Open `web/index.html` in a browser for the same game with a pixel-art court. Your pick
plays out as a jumper, drive, post-up, steal or block, based on each player's style.

- Use **Import or export** to move a `ratings.json` save between the terminal and the web page.
- Playing styles live in the `offense` and `defense` columns of `players.csv`. These are
  hand-labelled estimates. After editing them, run `python3 web/build_data.py`.
