import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exampleLibrary } from "./example.js";
const root = mkdtempSync(join(tmpdir(), "writter-test-"));
const file = join(root, "test.sqlite");
const db = new DatabaseSync(file);
db.exec("CREATE TABLE docs(id TEXT PRIMARY KEY,body TEXT)");
for (const item of exampleLibrary())
  db.prepare("INSERT INTO docs VALUES(?,?)").run(
    item.id,
    JSON.stringify({ ...item, chats: ["private draft"] }),
  );
const client = new Client({ name: "writter-check", version: "1.0.0" });
const request = (name, args = {}) => client.callTool({ name, arguments: args });
const data = async (...args) =>
  JSON.parse((await request(...args)).content[0].text);
try {
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["mcp.mjs"],
      env: { WRITTER_DB: file },
    }),
  );
  assert.deepEqual(await data("list_writings"), []);
  db.exec(
    "UPDATE docs SET body=json_set(body,'$.mcp',json('true')) WHERE id='first'",
  );
  assert.deepEqual(await data("list_writings"), [
    { id: "first", title: "The Brass Bell" },
  ]);
  const writing = await data("read_writing", {
    id: "first",
    offset: 1,
    limit: 1,
  });
  assert.equal(writing.paragraphs.length, 1);
  assert.equal(writing.paragraphs[0].voice, "inner");
  assert.ok(!JSON.stringify(writing).includes("private draft"));
  assert.equal((await request("read_writing", { id: "draft" })).isError, true);
  db.exec("UPDATE docs SET body=json_remove(body,'$.mcp')");
  assert.equal((await request("read_writing", { id: "first" })).isError, true);
  console.log("MCP passed: sharing, read access, pagination and revocation");
} finally {
  await client.close();
  db.close();
  rmSync(root, { recursive: true, force: true });
}
