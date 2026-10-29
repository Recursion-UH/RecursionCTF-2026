#!/usr/bin/env python3
"""Apply rlimits in a fresh process, then exec the renderer."""

import os
import resource
import sys


def main():
    resource.setrlimit(resource.RLIMIT_CPU, (1, 1))
    resource.setrlimit(
        resource.RLIMIT_AS, (64 * 1024 * 1024, 64 * 1024 * 1024)
    )
    resource.setrlimit(
        resource.RLIMIT_FSIZE, (1024 * 1024, 1024 * 1024)
    )
    resource.setrlimit(resource.RLIMIT_NOFILE, (32, 32))
    if len(sys.argv) < 2:
        raise SystemExit(2)
    os.execvpe(sys.argv[1], sys.argv[1:], os.environ)


if __name__ == "__main__":
    main()
