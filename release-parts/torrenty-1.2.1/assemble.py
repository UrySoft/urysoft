"""Reassemble the signed universal APK from pinned Maven libraries."""
from pathlib import Path
from urllib.request import urlopen
from hashlib import sha256
from io import BytesIO
from zipfile import ZipFile
import json
import zlib

root = Path(__file__).parent
layout = json.loads((root / "layout.json").read_text())
parts = (root / "signed-parts.bin").read_bytes()
result = bytearray()
previous = 0
for section in layout["native"]:
    with urlopen(section["url"], timeout=45) as response:
        jar = response.read()
    if sha256(jar).hexdigest() != section["digest"]:
        raise ValueError("Unexpected native library archive")
    with ZipFile(BytesIO(jar)) as archive:
        native = archive.read(section["filename"])
    compressor = zlib.compressobj(6, wbits=-15)
    result.extend(parts[previous:section["offset"]])
    result.extend(compressor.compress(native) + compressor.flush())
    previous = section["offset"]
result.extend(parts[previous:])
if sha256(result).hexdigest() != layout["apk"]:
    raise ValueError("Signed package digest mismatch")
Path("Torrenty-1.2.1.apk").write_bytes(result)
