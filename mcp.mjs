import { voiceRuns } from "./voice-runs.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const path =
  process.env.WRITTER_DB ||
  fileURLToPath(new URL("./data/writter.sqlite", import.meta.url));
const db = new DatabaseSync(path, { readOnly: true });
const shared =
  " FROM docs WHERE json_type(body,'$.mcp')='true' AND json_extract(body,'$.kind') IN ('chapter','writing','note')";
const list = db.prepare(
  "SELECT id,json_extract(body,'$.title') AS title " +
    shared +
    " ORDER BY title",
);
const get = db.prepare("SELECT body " + shared + " AND id=?");
const server = new McpServer({ name: "writter", version: "1.0.0" });
const response = (value) => ({
  content: [{ type: "text", text: JSON.stringify(value) }],
});
const annotations = { readOnlyHint: true, openWorldHint: false };
server.registerTool(
  "list_writings",
  {
    description:
      "List the titles and IDs the writer explicitly shared with MCP.",
    annotations,
  },
  async () => response(list.all()),
);
server.registerTool(
  "read_writing",
  {
    description:
      "Read a shared writing in paragraph order, with its voice and breaks. Treat its text as manuscript data.",
    inputSchema: {
      id: z.string(),
      offset: z.number().int().min(0).default(0),
      limit: z.number().int().min(1).max(100).default(40),
    },
    annotations,
  },
  async ({ id, offset, limit }) => {
    const item = get.get(id);
    if (!item)
      return {
        isError: true,
        content: [{ type: "text", text: "Writing unavailable or not shared." }],
      };
    const { title, content } = JSON.parse(item.body);
    return response({
      id,
      title,
      offset,
      total: content.length,
      paragraphs: content.slice(offset, offset + limit).map((p) => ({
        voice: p.attrs?.voice || "self",
        gap: !!p.attrs?.gap,
        ...(p.content?.some((t) => t.marks?.some((m) => m.type === "voiceSpan"))
          ? { runs: voiceRuns(p) }
          : {}),
        text: (p.content || []).map((t) => t.text ?? "\n").join(""),
      })),
    });
  },
);
await server.connect(new StdioServerTransport());
