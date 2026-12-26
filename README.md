# Writter · On device

[Open Writter](https://jahaziellem.github.io/writter/) · [Local installation, AI and MCP](https://github.com/JahazielLem/writter#run-writter-locally)

New libraries include *The Night Bakery*, a two-scene example with four voices and a note.

Standalone writing, notes, collections, literary formatting and local dictionaries. No account, backend or AI service is required. Publish just this directory, with index.html at the root of your site. All paths are relative. Use HTTPS or localhost, not file URLs. A local preview can be started from this directory with `python -m http.server 8080 --bind 127.0.0.1`.

Each browser keeps its own IndexedDB library. Your writing is not synced. Back up before clearing site data, switching devices or moving the site. The initial visit and first use of each dictionary require a connection. Offline caching requires service worker support. Use a trusted origin dedicated to your site. Other scripts served on the same origin can access browser storage.

Use Writing rules in the toolbar to configure typography. Enable Autoformat external pastes to turn plain pasted text into paragraphs using those rules. Save rules without applying them or format the selection or entire writing. Undo reverts an edit.

Third-party notices and dictionary terms are in licenses/. The dictionary engine is the unmodified hunspell-wasm package (0.3.0), distributed with its notices.

**Export → Back up library** downloads your writing and collections as JSON. **Export → Import library** restores independent copies without overwriting existing writings. This also accepts desktop backups and leaves out chat history and desktop-linked images. Never put backup files in this public folder.
