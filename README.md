# Writter

[**Open Writter in your browser**](https://jahaziellem.github.io/writter/) · [Run locally](#run-writter-locally) · [Try the example](#try-the-night-bakery) · [Connect an MCP client](#connect-an-mcp-client)

Writter is a writing desk for stories told in several voices. Start with a single scene. Keep a note beside it, find a line you wrote last month, and assemble a book when the pieces belong together.

![The Brass Bell in Writter, with four narrative voices and a note beside the manuscript](docs/editor.png)

## Choose an edition

| | [GitHub Pages](https://jahaziellem.github.io/writter/) | Local installation |
|---|---|---|
| Start | Open the link on a phone, tablet or computer | Install Node.js 24+ and run the commands below |
| Library | IndexedDB in this browser | SQLite in `data/writter.sqlite` |
| Editing | Voices, notes, books, formatting and spelling | Same editor and features |
| AI | None | Optional Ollama, Codex and Claude |
| Model Context Protocol (MCP) | None | Optional read-only server for selected writings |
| Offline use | After the first load and dictionary downloads where service workers are supported | Local editing works offline after installation |

The two editions can run side by side. Each has its own library. [Transfer a copy](#move-a-library-between-editions) to switch devices or editions.

## Try The Night Bakery

A new library opens **The Brass Bell**, the first of two short scenes. A bell rings in a locked bakery. The baker holds the only key.

| Paragraph voice | Example | Shortcut |
|---|---|---|
| The self | At four in the morning, the bell above the bakery door rang. | Alt + 1 |
| Inner voice | *Check the back door before you wake the whole street.* | Alt + 2 |
| Dialogue | —Did you leave the window open? | Alt + 3 |
| Echo | «Tie a bell to anything you can’t afford to lose.» | Alt + 4 |

1. Open **Voices** and change the second paragraph to **Diálogo** (Dialogue). Read it aloud, then undo. Who heard the warning?
2. Edit **Why twice?** in the side panel. The note stays outside the manuscript. On a phone, use the panel button in the upper right.
3. Choose **Books → The Night Bakery → A Smaller Batch**. The bell returns in the last line. Try a different ending.
4. Open **Edit collection** to change the order, or **Export → Book · Print / PDF** to read the scenes together.

The [example source](example.js) includes both scenes, the note and the collection. Existing libraries keep their contents.

## Run Writter locally

Install [Node.js](https://nodejs.org/) 24 or later and Git. From a terminal on Windows, macOS or Linux, run

```sh
git clone https://github.com/JahazielLem/writter.git
cd writter
npm ci --omit=dev
npm start
```

Open [127.0.0.1:4781](http://127.0.0.1:4781/) and keep the terminal open. Windows users can also launch **Writter.cmd**. Wait for **Saved** before closing the server with Ctrl+C. The server listens on this computer's loopback interface. Keep it local.

### Write, organize and revise

- **Writings → +** creates an independent piece. **Uncollected** finds pieces outside books. The sliders button opens **Writing details** to rename a piece or turn it into a note.
- **Delete writing** uses the trash icon next to a writing or the button in Writing details. Confirming permanently removes the writing from the library and every book. Linked notes remain. Empty books can be filled again. Export a backup first if you may need to restore the text.
- **Create book** collects selected writings. Each book stores its own order and sections. Editing a shared piece updates every book that includes it. Removing it from a book leaves it in the library.
- **Voices** applies a role to selected words or the line containing the cursor. **Notes & drafts** lets you edit another piece alongside the first or in a separate window.
- **Mis obras** starts with the eight voices in the [sign guide](docs/signos.md). The original four voices remain in **Default**. Use **Add voice** beside the heading to customize signs, color, typography and narrative instructions. The first nine voices have Alt shortcuts. The plus beside the profile selector creates a new profile based on the current one. Changing signs only affects future assignments. Profiles and word catalogs live in this browser on this site and are separate from manuscript backups.
- **Archive** searches titles and passages. **Insert** copies a passage. **Edit** opens its source.
- **Rules** previews dialogue dashes, paired quotes, ellipses, spacing and optional voice detection. Apply to a selection or the full piece. **Autoformat external pastes** processes plain text without AI and preserves blank lines. Leave it off to keep external rich formatting.
- **Spelling** uses local dictionaries. Select the footer language codes to combine English, Spanish, French, German, Italian and Portuguese. A word recognized by any selected dictionary passes. Review the next word automatically, replace all exact matches, skip a word or add it to your personal dictionary. Enable Spanish even when typing on an English keyboard to see suggestions such as **autoengano → autoengaño**.
- **Spelling → Word catalogs** accepts pasted lists and UTF-8 TXT or CSV files. Each word becomes an entry, so omit headings. Catalogs apply across writings. Add the accented spelling to make it available as a suggestion.
- Use the sun or moon for themes, the image button for an illustration, or the expand icon for focus mode. Small screens tuck extra commands under **…**.
- **Export** offers plain text, JSON backup and printing. Choose Save as PDF in the print dialog for a PDF.

### Voice profiles

Open **Voices** and use **+** beside the profile selector to create a personal profile. Name it, edit the four roles and set their **Open** and **Close** symbols. Leave either field empty to omit that sign. Use the pencil to edit your profile later. The symbolic map belongs to the open writing or book.

Select a phrase, line or several lines, then choose a voice. Without a selection, only the current line changes. A line ends at an explicit break, including Shift+Enter. Visual wrapping does not split a line. Blank lines stay intact. Signs become part of the text, including when copied or exported. Choose **The self** with empty signs to remove an inserted pair, or undo the change.

The default inner voice uses an italic em dash, dialogue uses a regular em dash and echoes use «guillemets». Switching profiles leaves existing text alone. Profiles share a library and persist in browser storage for this site, independently of library exports. They are preferences, not separate login accounts.

### Optional AI

Open **AI** and choose a provider. For Ollama, start a local model on the default Ollama service. For Codex or Claude, install the corresponding CLI on your PATH and sign in. Check your session with `codex login status` or `claude auth status`.

Each writing keeps five histories — **Notes**, **Idea development**, **Corrections**, **Conversation** and **Final edit**. Pin a message to share it across channels in the current writing or book. Save an answer as a note, insert it, or select a passage to replace.

Changing providers retains the channel history. Cloud requests ask for confirmation. They include your prompt, recent messages, voice guide, symbolic map and pins. Sending the current selection or writing is optional and starts off for cloud providers. Earlier messages can already contain excerpts. Check what you share and your provider's usage limits.

### Connect an MCP client

Writter exposes a separate local **stdio** server for external MCP clients. The built-in AI panel works independently.

1. Start the local edition once to create its database. Open **Writing details**, check **Share this writing with MCP**, save and wait for **Saved**.
2. Register the server in your preferred client. Replace the example path with the absolute path to your clone. On Windows use a path such as `C:/Projects/writter/mcp.mjs`.

For Codex

```sh
codex mcp add writter -- node "/absolute/path/to/writter/mcp.mjs"
```

For Claude Code

```sh
claude mcp add writter -- node "/absolute/path/to/writter/mcp.mjs"
```

Start a new client session. Ask it to list shared writings, read the first three paragraphs of *The Brass Bell* and identify the change of voice.

| Tool | Result |
|---|---|
| `list_writings` | Titles and IDs explicitly shared with MCP |
| `read_writing` | Title, paragraph text, voice and spacing for an ID. Optional zero-based `offset` and `limit` of 1–100 paragraphs |

The server opens SQLite read-only. It omits chats, pins and unshared writings. Uncheck the setting and save to revoke future reads. An external client can retain or transmit material it already read. Only connect clients you trust.

## Move a library between editions

1. In **Export**, choose **Back up library · JSON** on Pages or **Library and chats · JSON** locally.
2. Move the file privately. Local exports can contain conversations. Never commit backups or upload them to the public site.
3. In the other edition, choose **Export → Import library · JSON**. The importer creates new copies and reconnects their notes and books. Repeated imports create duplicates. Chats, pins, MCP permissions and separately linked desktop images stay out of imports.

Back up before clearing browser storage or changing browsers. For a full local backup, stop the server and copy the **data** directory and any locally linked images under **public**. These files are unencrypted.

## Development

The [main branch](https://github.com/JahazielLem/writter/tree/main) contains the source. The [gh-pages branch](https://github.com/JahazielLem/writter/tree/gh-pages) contains only the generated website. Both use the same editor.

```sh
npm ci
npm run pages
npm run preview
```

Open [the static preview](http://127.0.0.1:4782/pages/). The build writes an allowlisted site to **pages/**. Keep local data, backups and server files out of the deployment.

Run `npm test`, `npm run test:mcp`, `npm run test:pages` and `npm run test:voices`. Browser tests use Edge on Windows and Playwright Chromium elsewhere. Install Chromium with `npx playwright install chromium` if needed. Tests use isolated databases and simulated AI replies.
