"""Export sufficient statistics for an independent implementation."""

import argparse
import json
from pathlib import Path

from .audit import audit
from .model import analyze


def project(data, report):
    for i, key in enumerate(sorted(data["caps"])):
        yield i, data["caps"][key], -1
        for family in ("at_limit", "isolated_failures"):
            for seq in report[family].values():
                if seq is not None:
                    yield (
                        i,
                        data["caps"][key],
                        sum(data["actions"][a][key] for a in seq),
                    )


def measurements(data, report):
    return {
        "mutation_score": report["audit"]["mutation_score"],
        "resources": len(data["caps"]),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    data = json.loads(args.input.read_text())
    result = analyze(data)
    result["audit"] = audit(data, result)
    args.directory.mkdir(exist_ok=True, parents=True)
    rows = project(data, result)
    with (args.directory / "rows.tsv").open("w") as stream:
        for row in rows:
            print(*(format(float(x), ".17g") for x in row), sep="\t", file=stream)
    with (args.directory / "python.tsv").open("w") as stream:
        for name, value in measurements(data, result).items():
            print(name, format(float(value), ".17g"), sep="\t", file=stream)


if __name__ == "__main__":
    main()
