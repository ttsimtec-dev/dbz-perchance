# dbz-perchance
Runtime files for DBZ Perchance characters.

Generated from the private studio repo by `release.py`. Do not edit by hand.

- `code/image-engine.js` – the shared `/pic` image engine (each character brings its own config)
- `code/chat-style.js` – how messages look in the chat (e.g. thoughts)
- `code/session.js` – story state per thread (romance stage, secret), save and load
- `lore/` – lorebooks loaded by the characters (`world.txt`, `families.txt`, `ron.txt`, one file per character)
- `version.txt` – the release this folder belongs to

Every release has a Git tag (`v0.1.0`, …). Characters load files pinned to a tag through jsDelivr:
`https://cdn.jsdelivr.net/gh/ttsimtec-dev/dbz-perchance@<tag>/<path>`
