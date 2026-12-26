# Copyright 2026 PengyuW007
# https://github.com/PengyuW007/arguslens
# SPDX-License-Identifier: MPL-2.0

"""Read exactly one installer without using archive paths or permissions on disk."""

import stat
import sys
import zipfile


def extract(archive, expected, output, limit):
    with zipfile.ZipFile(archive) as bundle:
        entry, = bundle.infolist()
        if (entry.orig_filename != expected or entry.flag_bits & 1
                or stat.S_IFMT(entry.external_attr >> 16) not in (0, stat.S_IFREG)
                or entry.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)
                or not 0 < entry.file_size <= limit):
            raise ValueError("Invalid installer entry")
        with bundle.open(entry) as source, open(output, "xb") as target:
            while chunk := source.read(1024 * 1024):
                target.write(chunk)
            if target.tell() != entry.file_size:
                raise ValueError("Incomplete installer")


if __name__ == "__main__":
    extract(*sys.argv[1:4], int(sys.argv[4]))
