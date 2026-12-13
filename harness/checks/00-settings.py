#!/usr/bin/env python3
import json
import tomllib
from pathlib import Path

for name in ("AGENTS.md", "README.md", "PROJECT.md"):
    if not Path(name).read_text().strip():
        raise SystemExit(f"Empty {name}")

with open(".codex/config.toml", "rb") as config:
    tomllib.load(config)
json.loads(Path(".claude/settings.json").read_text())

skills = Path(".agents/skills")
if not skills.samefile(".claude/skills"):
    raise SystemExit("Restore .claude/skills as a link to ../.agents/skills")
folders = sorted(p for p in skills.iterdir() if p.is_dir())
if not folders:
    raise SystemExit("No repository skills found")
for folder in folders:
    source = folder / "SKILL.md"
    header, separator, body = source.read_text().partition("\n---\n")
    if not header.startswith("---\n") or not separator or not body.strip():
        raise SystemExit(f"Missing frontmatter or instructions in {source}")
    fields = {}
    for line in header.splitlines()[1:]:
        key, _, value = line.partition(":")
        fields[key] = value.strip().strip("\"'")
    if fields.get("name") != folder.name or not fields.get("description"):
        raise SystemExit(f"Check name and description in {source}")
    print(f"  {folder.name}")
