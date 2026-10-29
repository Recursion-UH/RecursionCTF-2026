import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


def package_extension(source: Path, destination: Path) -> None:
    with ZipFile(destination, "w", ZIP_DEFLATED) as archive:
        for path in sorted(source.rglob("*")):
            if path.is_file():
                archive.write(path, path.relative_to(source))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    package_extension(args.source, args.destination)


if __name__ == "__main__":
    main()
