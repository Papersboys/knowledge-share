"""Count whitespace-separated words from standard input."""

import sys


def count_words(text: str) -> int:
    return len(text.split())


if __name__ == "__main__":
    print(count_words(sys.stdin.buffer.read().decode("utf-8")))
