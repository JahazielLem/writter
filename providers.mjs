import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const flags = {
  codex: [
    "exec",
    "--ephemeral",
    "--ignore-user-config",
    "--skip-git-repo-check",
    "--sandbox",
    "read-only",
    "-c",
    'web_search="disabled"',
    "-c",
    "features.shell_tool=false",
    "-",
  ],
  claude: [
    "-p",
    "--output-format",
    "text",
    "--tools",
    "",
    "--disable-slash-commands",
    "--strict-mcp-config",
    "--setting-sources",
    "",
    "--no-session-persistence",
  ],
};
export async function askCLI(provider, messages) {
  if (!Object.hasOwn(flags, provider)) throw Error("Unknown provider");
  const cwd = await mkdtemp(join(tmpdir(), "writter-"));
  try {
    return await new Promise((resolve, reject) => {
      const child = execFile(
        provider,
        flags[provider],
        { cwd, windowsHide: true, timeout: 240000, maxBuffer: 3000000 },
        (err, out, stderr) => {
          if (err || !out.trim()) {
            const why =
              err?.code === "ENOENT"
                ? "CLI missing from PATH"
                : err?.killed
                  ? "Request timed out"
                  : /limit|quota|429/i.test(stderr + out)
                    ? "Usage limit reached"
                    : /login|authenticat|sign in/i.test(stderr + out)
                      ? "Sign in from your terminal"
                      : "Check the CLI version and sign-in in your terminal";
            reject(Error(provider + " · " + why));
          } else resolve(out.trim());
        },
      );
      child.stdin.on("error", () => {});
      child.stdin.end(
        "Act only as a literary editor. Do not use tools, access files or run commands. Respond to the final user turn using the editorial guidance and conversation below. Return only your response, as plain text.\n" +
          JSON.stringify(messages),
      );
    });
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
