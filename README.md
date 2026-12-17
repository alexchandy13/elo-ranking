# NBA/ABA Elo ranking game

Two players, one question: who was better? Your answers build a personal Elo
ranking of the top 250 players by Basketball-Reference
[Hall of Fame probability](https://www.basketball-reference.com/leaders/hof_prob.html).

    python3 elo.py                  # play (progress saves after every answer)
    python3 elo.py --leaderboard    # print your full ranking
    python3 elo.py --restore        # bring back players you marked as unknown
    python3 elo.py --save sam.json  # use a separate save file

Needs Python 3 and nothing else.

- Everyone starts at 1500, with K = 32. Hall of Fame probability doesn't affect ratings.
- "Don't know enough" changes no ratings and removes that player from future matchups.
- Matchups favor the players you've seen least, against opponents with similar ratings.
