import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent
source = root / "src"
version = json.loads((source / "manifest.json").read_text(encoding="utf8"))["version"]
destination = root / "dist" / f"zotero-paper-chat-{version}.xpi"
destination.parent.mkdir(exist_ok=True)
with ZipFile(destination, "w", ZIP_DEFLATED) as archive:
    for path in sorted(source.rglob("*")):
        if path.is_file():
            archive.write(path, path.relative_to(source).as_posix())
print(destination)
