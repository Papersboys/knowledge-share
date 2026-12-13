"""Summarize a comma-separated list of signed 32-bit integers."""

import re
import sys

WHITESPACE = " \t\n\r\f\v"


def summarize(text: str) -> str:
    if not text.strip(WHITESPACE):
        raise ValueError("expected at least one integer")

    numbers = []
    for position, field in enumerate(text.split(","), start=1):
        token = field.strip(WHITESPACE)
        if not re.fullmatch(r"[+-]?[0-9]{1,10}", token):
            raise ValueError(f"invalid integer at field {position}")
        value = int(token)
        if not -(2**31) <= value < 2**31:
            raise ValueError(f"invalid integer at field {position}")
        numbers.append(value)

    return f"count={len(numbers)} sum={sum(numbers)} min={min(numbers)} max={max(numbers)}"


if __name__ == "__main__":
    try:
        print(summarize(sys.stdin.buffer.read().decode("utf-8")))
    except ValueError as error:
        print(error, file=sys.stderr)
        sys.exit(2)
