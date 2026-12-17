#!/usr/bin/env python3
"""Head-to-head Elo ranking game for the top 250 NBA/ABA players."""
import argparse
import csv
import json
import os
import random
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
START = 1500
K = 32
NEARBY = 20  # opponents are drawn from this many closest-rated players

MENU = """
  [1] {a} is better
  [2] {b} is better
  [3] Tie
  [4] Don't know enough about {a}
  [5] Don't know enough about {b}
  [6] Don't know enough about either

  [l] leaderboard   [u] undo   [q] save and quit
"""


def load_players():
    with open(HERE / "players.csv", newline="", encoding="utf-8") as f:
        return {row["id"]: row["name"] for row in csv.DictReader(f)}


class Game:
    """Every answer is kept in `history`; ratings are always rebuilt from it."""

    def __init__(self, players, path):
        self.players = players
        self.path = Path(path)
        self.history = []
        if self.path.exists():
            self.history = json.loads(self.path.read_text(encoding="utf-8"))
        self.replay()

    def replay(self):
        self.rating = dict.fromkeys(self.players, START)
        self.games = dict.fromkeys(self.players, 0)
        self.unknown = set()
        self.played = set()
        for event in self.history:
            self.apply(event)

    def apply(self, event):
        if event["type"] == "match":
            a, b, score = event["a"], event["b"], event["score"]
            expected = 1 / (1 + 10 ** ((self.rating[b] - self.rating[a]) / 400))
            change = K * (score - expected)
            self.rating[a] += change
            self.rating[b] -= change
            self.games[a] += 1
            self.games[b] += 1
            self.played.add(frozenset((a, b)))
        elif event["type"] == "unknown":
            self.unknown.update(event["ids"])
        elif event["type"] == "restore":
            self.unknown.clear()

    def record(self, event):
        self.history.append(event)
        self.apply(event)
        self.save()

    def undo(self):
        """Drop the last answer and return the pair it was about."""
        event = self.history.pop()
        self.replay()
        self.save()
        return event.get("pair")

    def save(self):
        # Write then rename, so an interrupted save can't corrupt the file.
        tmp = self.path.with_name(self.path.name + ".tmp")
        tmp.write_text(json.dumps(self.history), encoding="utf-8")
        os.replace(tmp, self.path)

    def next_pair(self):
        """Least-seen player against a similarly rated one they haven't faced."""
        pool = [p for p in self.players if p not in self.unknown]
        random.shuffle(pool)  # random order among equals; sorts below are stable
        for a in sorted(pool, key=self.games.get):
            rivals = [p for p in pool
                      if p != a and frozenset((a, p)) not in self.played]
            if rivals:
                rivals.sort(key=lambda p: abs(self.rating[p] - self.rating[a]))
                pair = [a, random.choice(rivals[:NEARBY])]
                random.shuffle(pair)
                return pair
        return None

    def leaderboard(self):
        ranked = [p for p in self.players
                  if self.games[p] and p not in self.unknown]
        return sorted(ranked, key=self.rating.get, reverse=True)

    def print_leaderboard(self, limit=None, start=0):
        ranked = self.leaderboard()
        if not ranked:
            print("\nNo ratings yet. Play a few matchups first.")
            return
        print(f"\n{'#':>4}  {'Player':<26}{'Elo':>6}{'Games':>7}")
        for i, p in enumerate(ranked[start:][:limit], start + 1):
            print(f"{i:>4}  {self.players[p]:<26}{self.rating[p]:>6.0f}"
                  f"{self.games[p]:>7}")


def read_key():
    """One keypress, no Enter needed. Falls back to line input."""
    try:
        import termios
        import tty
        fd = sys.stdin.fileno()
        old = termios.tcgetattr(fd)
    except Exception:  # Windows, or input is piped
        return input("> ").strip().lower()[:1]
    print("> ", end="", flush=True)
    try:
        tty.setcbreak(fd)
        key = os.read(fd, 32).decode(errors="ignore")
    finally:
        termios.tcsetattr(fd, termios.TCSADRAIN, old)
    if key in ("", "\x04"):  # Ctrl-D or closed terminal
        raise EOFError
    print(key if key.isprintable() else "")
    return key.lower()


def clear_screen():
    if sys.stdout.isatty():
        print("\x1b[H\x1b[2J", end="")


def show_leaderboard(game):
    """Full-screen leaderboard that stays up until the player leaves it."""
    total = len(game.leaderboard())
    start = 0
    while True:
        # Leave room for the header, the key hints and the prompt.
        size = max(1, shutil.get_terminal_size().lines - 6)
        clear_screen()
        game.print_leaderboard(size, start)
        hints = []
        if start + size < total:
            hints.append("[n] next page")
        if start:
            hints.append("[p] previous page")
        hints.append("[any other key] back to game")
        print("\n" + "   ".join(hints))
        key = read_key()
        if key == "n" and start + size < total:
            start += size
        elif key == "p" and start:
            start = max(0, start - size)
        elif key not in ("n", "p"):
            clear_screen()
            return


def play(game):
    pair = None
    while True:
        pair = pair or game.next_pair()
        if pair is None:
            print("\nNo matchups left among the players you know.")
            game.print_leaderboard()
            return
        a, b = pair
        name_a, name_b = game.players[a], game.players[b]
        done = sum(e["type"] == "match" for e in game.history)
        print(f"\n{'=' * 60}\nMatchup {done + 1}\n\n"
              f"    {name_a}   vs   {name_b}")
        print(MENU.format(a=name_a, b=name_b))

        while True:
            key = read_key()
            if key in ("1", "2", "3"):
                score = {"1": 1, "2": 0, "3": 0.5}[key]
                before = game.rating[a], game.rating[b]
                game.record({"type": "match", "a": a, "b": b,
                             "score": score, "pair": pair})
                for p, old in zip(pair, before):
                    new = game.rating[p]
                    print(f"  {game.players[p]}: {old:.0f} -> {new:.0f} "
                          f"({new - old:+.0f})")
                pair = None
            elif key in ("4", "5", "6"):
                ids = {"4": [a], "5": [b], "6": [a, b]}[key]
                game.record({"type": "unknown", "ids": ids, "pair": pair})
                names = " and ".join(game.players[p] for p in ids)
                print(f"  Got it, {names} won't come up again.")
                pair = None
            elif key == "l":
                show_leaderboard(game)
            elif key == "u":
                if not game.history:
                    print("  Nothing to undo.")
                    continue
                pair = game.undo()
                print("  Undid your last answer.")
            elif key == "q":
                return
            else:
                print("  Press 1-6, l, u or q.")
                continue
            break


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--leaderboard", action="store_true",
                    help="print your full ranking and exit")
    ap.add_argument("--restore", action="store_true",
                    help="bring back every player you said you don't know")
    ap.add_argument("--save", default=HERE / "ratings.json", metavar="FILE",
                    help="save file, e.g. one per person (default: ratings.json)")
    args = ap.parse_args()

    game = Game(load_players(), args.save)
    if args.leaderboard:
        game.print_leaderboard()
        return
    if args.restore and game.unknown:
        print(f"Brought back {len(game.unknown)} players.")
        game.record({"type": "restore"})
    try:
        play(game)
    except (KeyboardInterrupt, EOFError):
        print()
    print(f"\nSaved to {game.path}")


if __name__ == "__main__":
    main()
