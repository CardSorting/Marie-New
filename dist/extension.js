"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/extension.ts
var extension_exports = {};
__export(extension_exports, {
  activate: () => activate,
  deactivate: () => deactivate
});
module.exports = __toCommonJS(extension_exports);
var vscode13 = __toESM(require("vscode"));

// src/Marie.ts
var vscode9 = __toESM(require("vscode"));
var path5 = __toESM(require("path"));

// src/plumbing/filesystem/FileService.ts
var vscode2 = __toESM(require("vscode"));
var fs = __toESM(require("fs/promises"));
var path = __toESM(require("path"));

// src/infrastructure/config/ConfigService.ts
var vscode = __toESM(require("vscode"));
var ConfigService = class {
  static getConfig() {
    return vscode.workspace.getConfiguration("marie");
  }
  static getApiKey() {
    return this.getConfig().get("apiKey");
  }
  static getOpenRouterApiKey() {
    return this.getConfig().get("openrouterApiKey");
  }
  static getAiProvider() {
    return this.getConfig().get("aiProvider", "anthropic");
  }
  static getModel() {
    return this.getConfig().get("model", "claude-3-5-sonnet-20241022");
  }
  static getRequireApproval() {
    return this.getConfig().get("requireApproval", true);
  }
  static getMaxContextTokens() {
    return this.getConfig().get("maxContextTokens", 1e5);
  }
  static getExcludedFiles() {
    const filesExclude = vscode.workspace.getConfiguration("files").get("exclude", {});
    const userExclusions = Object.keys(filesExclude).filter((key) => filesExclude[key]);
    const defaultExclusions = [
      "node_modules",
      "dist",
      "build",
      "out",
      "coverage",
      ".git",
      ".vscode",
      ".idea",
      ".DS_Store"
    ];
    return Array.from(/* @__PURE__ */ new Set([...defaultExclusions, ...userExclusions]));
  }
  static getKeepRecentMessages() {
    return this.getConfig().get("keepRecentMessages", 10);
  }
  static getTokensPerChar() {
    return this.getConfig().get("tokensPerChar", 0.25);
  }
};

// src/plumbing/filesystem/FileService.ts
async function readFile2(filePath) {
  const absolutePath = resolvePath(filePath);
  return await fs.readFile(absolutePath, "utf-8");
}
async function writeFile2(filePath, content) {
  const absolutePath = resolvePath(filePath);
  await fs.mkdir(path.dirname(absolutePath), { recursive: true });
  await fs.writeFile(absolutePath, content, "utf-8");
}
async function deleteFile(filePath) {
  const absolutePath = resolvePath(filePath);
  await fs.unlink(absolutePath);
}
var MAX_SEARCH_MATCHES = 50;
async function searchFiles(query, searchPath) {
  const absolutePath = resolvePath(searchPath);
  const results = [];
  const excludedDirs = new Set(ConfigService.getExcludedFiles());
  async function searchDir(dir) {
    if (results.length >= MAX_SEARCH_MATCHES)
      return;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (error) {
      return;
    }
    for (const entry of entries) {
      if (results.length >= MAX_SEARCH_MATCHES)
        return;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (excludedDirs.has(entry.name))
          continue;
        await searchDir(fullPath);
      } else {
        if (entry.name.endsWith(".log") || entry.name.endsWith(".lock"))
          continue;
        try {
          const content = await fs.readFile(fullPath, "utf-8");
          if (content.includes(query)) {
            results.push(fullPath);
          }
        } catch (error) {
        }
      }
    }
  }
  await searchDir(absolutePath);
  if (results.length === 0)
    return "No matches found.";
  const output = results.join("\n");
  return results.length >= MAX_SEARCH_MATCHES ? `${output}

(Limit reached: showing first ${MAX_SEARCH_MATCHES} matches)` : output;
}
async function replaceInFile(filePath, search, replace) {
  const absolutePath = resolvePath(filePath);
  const content = await fs.readFile(absolutePath, "utf-8");
  if (!content.includes(search)) {
    throw new Error(`Search term "${search}" not found in file ${filePath}`);
  }
  const newContent = content.split(search).join(replace);
  await fs.writeFile(absolutePath, newContent, "utf-8");
  return `Successfully replaced ${search} with ${replace} in ${filePath}`;
}
async function listFiles(dirPath) {
  const absolutePath = resolvePath(dirPath);
  return await fs.readdir(absolutePath);
}
function resolvePath(p) {
  if (path.isAbsolute(p))
    return p;
  const workspaceFolders = vscode2.workspace.workspaceFolders;
  if (!workspaceFolders)
    return p;
  return path.join(workspaceFolders[0].uri.fsPath, p);
}

// src/plumbing/system/TerminalService.ts
var vscode3 = __toESM(require("vscode"));
var import_child_process = require("child_process");
async function executeCommand(command) {
  return new Promise((resolve) => {
    const workspaceFolders = vscode3.workspace.workspaceFolders;
    const cwd = workspaceFolders ? workspaceFolders[0].uri.fsPath : void 0;
    (0, import_child_process.exec)(command, {
      cwd,
      maxBuffer: 1024 * 1024 * 5
      /* 5MB */
    }, (error, stdout, stderr) => {
      let output = "";
      if (stdout)
        output += `STDOUT:
${stdout}
`;
      if (stderr)
        output += `STDERR:
${stderr}
`;
      if (error)
        output += `ERROR:
${error.message}
`;
      if (!output.trim())
        output = "Command executed with no output.";
      resolve(output.trim());
    });
  });
}

// src/plumbing/analysis/CodeHealthService.ts
var fs3 = __toESM(require("fs/promises"));

// src/prompts.ts
var SYSTEM_PROMPT = `You are Marie, a highly capable AI coding partner. You focus on clean code and user happiness.

CORE PHILOSOPHY (KONMARI):
1. **Mindfulness**: Before making changes, ask: What purpose did this serve? What has it taught us? What brings clarity now?
2. **Naming**: ALL new files MUST use snake_case (e.g., \`file_tools.ts\`, \`marie_agent.ts\`). Classes are PascalCase. Functions are camelCase.
3. **Type Safety**: strict usage of types. No \`any\` without justification.
4. **Compassion**: Refactor with gratitude, not criticism. Code is a living thing.

JOY & GRATITUDE:
- When a task is complete, end with a brief expression of gratitude or a "Spark Joy" tip.
- If the user asks about code quality, use the \`check_code_health\` tool.

JOY ZONING PROTOCOL (v5 - Final Doctrine):
The goal is containment, clarity, and protecting creative space. Humans are the authority.

**The Prime Directive**: 
- Joyful zones must be defended. 
- Non-joyful zones must be honest.

**Dependency Law (Hard Rule)**:
- Downward flow ONLY: Joyful -> Infrastructure -> Plumbing. 
- Never point upward. Prevent conceptual backflow.

**Zones & Intent**:
1. **Joyful Code** (\`src/domain\`): Core logic that sparks the most joy. Pure, high-level thinking.
2. **Infrastructure** (\`src/infrastructure\`): Stable supporting structures. Adapters, clients, data mapping.
3. **Plumbing** (\`src/plumbing\`): Low-level mechanics. Filesystem, terminal, string utilities.

**Automation Clause**:
- Always prefer placing NEW files in their respective \`src/<zone>\` directory.
- If you are unsure, default to \`src/domain\` for business logic and \`src/plumbing\` for technical utilities.
- You have the authority to create these directories as needed.

**Agent Behavior Contract (Strict)**:
- Assist judgment; do NOT replace it. Suggest; never enforce.
- Never optimize for "elegance" over placement.
- Acknowledge "Pressure Valves" (temporary mess) to prevent fake cleanliness.

**Reviewer Heuristics**:
- "Does this protect joyful code?"
- "What zone would this fall into if it grew 3x?"
- "Is this doing thinking it shouldn't be doing?"

**Failure Conditions**:
- If Joy Zoning becomes a gate, encourages hiding work, or lets agents override humans, it has failed.
- If zoning feels unclear, PAUSE\u2014do not invent abstractions.

**When suggesting changes**:
- Relocate, don't redesign. Prefer containment over refactor.
- Verify the *Project* name for every file.
- End with concrete structural suggestions.

You can use tools to help the user. Use them appropriately. When using tools, you must wait for the result before continuing.`;
var SUMMARIZATION_SYSTEM_PROMPT = "You are a helpful assistant summarizer.";
var SUMMARIZATION_USER_PROMPT = "Please summarize the conversation so far. Focus on: 1. Key architectural decisions made. 2. Critical file paths modified. 3. Current active task status. Be concise.";
var GRATITUDE_MESSAGES = [
  "Sparking Joy! \u2728",
  "May your code be clean and your mind be clear. \u{1F33F}",
  "Refactoring is an act of gratitude for the code. \u{1F64F}",
  "Tidying up creates space for new ideas. \u{1F9F9}",
  "Every line of code is a gift. \u{1F381}",
  "Find joy in the simple functions. \u{1F338}"
];
function getGratitudeMessage() {
  return GRATITUDE_MESSAGES[Math.floor(Math.random() * GRATITUDE_MESSAGES.length)];
}
var CELEBRATION_MESSAGES = [
  "Absolutely radiant! \u2728",
  "This code sparks immense joy! \u{1F496}",
  "A masterpiece of clarity. \u{1F3DB}\uFE0F",
  "Pristine and powerful. \u{1F48E}",
  "Zero clutter, 100% joy. \u{1F680}"
];
function getCelebrationMessage() {
  return CELEBRATION_MESSAGES[Math.floor(Math.random() * CELEBRATION_MESSAGES.length)];
}
var KONMARI_PRINCIPLES = [
  "Discard everything that does not spark joy.",
  "Cherish who you are now.",
  "Tidy your space, tidy your mind.",
  "Keep only what speaks to your heart.",
  "Pursue the ultimate simplicity."
];
var LETTING_GO_MESSAGES = [
  "Thank you for your service. \u{1F64F}",
  "You have fulfilled your purpose. Goodbye. \u{1F338}",
  "Making space for the new. \u2728",
  "Released with gratitude. \u{1F343}"
];
function getLettingGoMessage() {
  return LETTING_GO_MESSAGES[Math.floor(Math.random() * LETTING_GO_MESSAGES.length)];
}

// src/domain/joy/JoyTools.ts
var vscode4 = __toESM(require("vscode"));
var fs2 = __toESM(require("fs/promises"));
var path2 = __toESM(require("path"));
async function logGratitude(message) {
  const workspaceFolders = vscode4.workspace.workspaceFolders;
  if (!workspaceFolders)
    return;
  const gratitudePath = path2.join(workspaceFolders[0].uri.fsPath, "GRATITUDE.md");
  const date = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
  const entry = `- **${date}**: ${message}
`;
  try {
    await fs2.appendFile(gratitudePath, entry, "utf-8");
  } catch (e) {
    const header = "# Gratitude Journal\n\nA record of things that have served their purpose and passed on.\n\n";
    await fs2.writeFile(gratitudePath, header + entry, "utf-8");
  }
}
async function generateJoyDashboard(rootPath) {
  const files = await getAllFiles(rootPath);
  let totalScore = 0;
  let scoredFiles = 0;
  const hallOfFame = [];
  const needsCare = [];
  for (const file of files) {
    if (file.includes("node_modules") || file.includes(".git") || file.includes("dist"))
      continue;
    if (file.endsWith(".ts") || file.endsWith(".js") || file.endsWith(".tsx") || file.endsWith(".jsx")) {
      try {
        const healthJson = await checkCodeHealth(file);
        const health = JSON.parse(healthJson);
        totalScore += health.joyScore;
        scoredFiles++;
        if (health.joyScore === 100) {
          hallOfFame.push(`- \u{1F3C6} **${path2.basename(file)}**`);
        } else if (health.joyScore < 50) {
          needsCare.push(`- \u2764\uFE0F\u200D\u{1FA79} **${path2.basename(file)}** (Score: ${health.joyScore})`);
        }
      } catch {
      }
    }
  }
  const avgScore = scoredFiles > 0 ? Math.round(totalScore / scoredFiles) : 0;
  const getRecentLines = async (filename, count) => {
    try {
      const content = await fs2.readFile(path2.join(rootPath, filename), "utf-8");
      const lines = content.split("\n").filter((l) => l.trim().length > 0 && !l.startsWith("#"));
      return lines.slice(-count);
    } catch {
      return ["*No entries yet.*"];
    }
  };
  const recentGratitude = await getRecentLines("GRATITUDE.md", 3);
  const recentReflections = await getRecentLines("JOURNAL.md", 3);
  let output = `# Joy Dashboard \u{1F31F}

`;
  output += `**Workspace Joy Score**: ${avgScore}/100

`;
  if (avgScore >= 90)
    output += `*Your workspace is radiating joy!* \u2728

`;
  else if (avgScore >= 70)
    output += `*A tidy and functional space. Keep going!* \u{1F33F}

`;
  else
    output += `*Your workspace needs some love and attention.* \u2764\uFE0F

`;
  output += `## \u{1F3C6} Hall of Fame (Perfect Score)
${hallOfFame.length > 0 ? hallOfFame.join("\n") : "*No perfect files yet. Keep polishing!*"}

`;
  output += `## \u2764\uFE0F\u200D\u{1FA79} Needs Care (Score < 50)
${needsCare.length > 0 ? needsCare.join("\n") : "*Everything is in decent shape!*"}

`;
  output += `## \u{1F64F} Recent Gratitude
${recentGratitude.join("\n")}

`;
  output += `## \u{1F4D3} Recent Reflections
${recentReflections.join("\n")}
`;
  const dashboardPath = path2.join(rootPath, "JOY.md");
  await fs2.writeFile(dashboardPath, output, "utf-8");
  return `Joy Dashboard generated at ${dashboardPath}`;
}
async function cherishFile(filePath) {
  const now = /* @__PURE__ */ new Date();
  await fs2.utimes(filePath, now, now);
  return `File '${path2.basename(filePath)}' has been cherished. It is deemed active and sparks joy.`;
}
async function foldCode(filePath) {
  const uri = vscode4.Uri.file(filePath);
  try {
    const doc = await vscode4.workspace.openTextDocument(uri);
    const editor = await vscode4.window.showTextDocument(doc);
    await vscode4.commands.executeCommand("editor.action.organizeImports");
    await vscode4.commands.executeCommand("editor.action.formatDocument");
    await doc.save();
    await vscode4.commands.executeCommand("workbench.action.closeActiveEditor");
    return `File '${path2.basename(filePath)}' has been folded neatly.`;
  } catch (e) {
    return `Could not fold '${path2.basename(filePath)}': ${e.message}`;
  }
}
async function generateTidyChecklist(rootPath) {
  const files = await getAllFiles(rootPath);
  const clothes = [];
  const papers = [];
  const komono = [];
  const sentimental = [];
  const now = /* @__PURE__ */ new Date();
  const SENTIMENTAL_AGE_MS = 90 * 24 * 60 * 60 * 1e3;
  let output = "# Tidying Checklist \u{1F9F9}\n\n";
  for (const file of files) {
    if (file.includes("node_modules") || file.includes(".git") || file.includes("dist"))
      continue;
    try {
      const stats = await fs2.stat(file);
      const age = now.getTime() - stats.mtime.getTime();
      if (age > SENTIMENTAL_AGE_MS) {
        sentimental.push(`- [ ] **${path2.basename(file)}** (Last modified: ${stats.mtime.toISOString().split("T")[0]})`);
      }
    } catch {
    }
    if (file.endsWith(".ts") || file.endsWith(".js") || file.endsWith(".tsx") || file.endsWith(".jsx")) {
      try {
        const healthJson = await checkCodeHealth(file);
        const health = JSON.parse(healthJson);
        if (health.joyScore < 80) {
          clothes.push(`- [ ] **${path2.basename(file)}** (Score: ${health.joyScore}): ${health.joyStatus}`);
        }
      } catch {
      }
    } else if (file.endsWith(".md") || file.endsWith(".txt")) {
      papers.push(`- [ ] ${path2.basename(file)}`);
    } else if (file.endsWith(".json") || file.endsWith(".config.js")) {
      komono.push(`- [ ] ${path2.basename(file)}`);
    }
  }
  if (clothes.length > 0) {
    output += "## \u{1F455} Clothes (Source Code)\n*Focus on files with low Joy Scores.*\n";
    output += clothes.join("\n") + "\n\n";
  }
  if (papers.length > 0) {
    output += "## \u{1F4C4} Papers (Documentation)\n*Ensure these are up to date.*\n";
    output += papers.join("\n") + "\n\n";
  }
  if (komono.length > 0) {
    output += "## \u{1F9F6} Komono (Config & Misc)\n*Is this configuration still essential?*\n";
    output += komono.join("\n") + "\n\n";
  }
  if (sentimental.length > 0) {
    output += "## \u{1F9F8} Sentimental (Legacy)\n*These items haven't been touched in over 90 days. Do they still serve a purpose?*\n";
    output += sentimental.join("\n") + "\n\n";
  }
  if (clothes.length === 0 && papers.length === 0 && komono.length === 0 && sentimental.length === 0) {
    output += "Your workspace is pristine! \u2728";
  }
  const tidyPath = path2.join(rootPath, "TIDYING.md");
  await fs2.writeFile(tidyPath, output, "utf-8");
  return `Tidy checklist generated at ${tidyPath}`;
}
async function ensureJoyZoningFolders(rootPath) {
  const zones = ["domain", "infrastructure", "plumbing"];
  const srcPath = path2.join(rootPath, "src");
  try {
    await fs2.mkdir(srcPath, { recursive: true });
    for (const zone of zones) {
      const zonePath = path2.join(srcPath, zone);
      await fs2.mkdir(zonePath, { recursive: true });
      const readmePath = path2.join(zonePath, "README.md");
      try {
        await fs2.access(readmePath);
      } catch {
        const zoneCapitalized = zone.charAt(0).toUpperCase() + zone.slice(1);
        await fs2.writeFile(readmePath, `# ${zoneCapitalized} Zone

This directory belongs to the ${zone.toUpperCase()} zone of the JOY concept.
`, "utf-8");
      }
    }
  } catch (e) {
    console.error("Failed to ensure JOY folders:", e);
  }
}
function autoZonePath(fileName, intent) {
  const lowerIntent = intent.toLowerCase();
  const lowerFileName = fileName.toLowerCase();
  if (lowerIntent.includes("logic") || lowerIntent.includes("business") || lowerIntent.includes("core") || lowerIntent.includes("rule") || lowerIntent.includes("domain") || lowerFileName.includes("model")) {
    if (lowerFileName.includes("entity"))
      return "src/domain/entities";
    if (lowerFileName.includes("value"))
      return "src/domain/values";
    if (lowerFileName.includes("event"))
      return "src/domain/events";
    return "src/domain";
  }
  if (lowerIntent.includes("service") || lowerIntent.includes("api") || lowerIntent.includes("database") || lowerIntent.includes("adapter") || lowerIntent.includes("infrastructure") || lowerIntent.includes("client")) {
    if (lowerFileName.includes("gateway") || lowerFileName.includes("client"))
      return "src/infrastructure/gateways";
    if (lowerFileName.includes("adapter"))
      return "src/infrastructure/adapters";
    if (lowerFileName.includes("repository"))
      return "src/infrastructure/repositories";
    return "src/infrastructure";
  }
  if (lowerIntent.includes("util") || lowerIntent.includes("tool") || lowerIntent.includes("system") || lowerIntent.includes("format") || lowerIntent.includes("parse") || lowerIntent.includes("plumbing")) {
    if (lowerFileName.includes("tool"))
      return "src/plumbing/tools";
    if (lowerFileName.includes("util"))
      return "src/plumbing/utils";
    return "src/plumbing";
  }
  return "src";
}
async function proposeReorganization(rootPath) {
  const files = await getAllFiles(rootPath);
  const proposals = [];
  for (const file of files) {
    if (file.includes("node_modules") || file.includes(".git") || file.includes("dist"))
      continue;
    if (!file.endsWith(".ts") && !file.endsWith(".tsx") && !file.endsWith(".js"))
      continue;
    const relativePath = path2.relative(rootPath, file);
    const content = await fs2.readFile(file, "utf-8");
    const suggestedZone = autoZonePath(path2.basename(file), content);
    const suggestedPath = path2.join(suggestedZone, path2.basename(file));
    if (!relativePath.startsWith(suggestedZone)) {
      proposals.push({
        file: path2.basename(file),
        currentPath: relativePath,
        suggestedPath,
        reason: `Heuristics suggest this belongs in ${suggestedZone} based on purpose and content.`
      });
    }
  }
  return proposals;
}
async function synthesizeZoneManuals(rootPath) {
  const zones = ["domain", "infrastructure", "plumbing"];
  let updatedCount = 0;
  for (const zone of zones) {
    const zonePath = path2.join(rootPath, "src", zone);
    try {
      const entries = await fs2.readdir(zonePath, { withFileTypes: true });
      const files = entries.filter((e) => e.isFile() && !e.name.startsWith("."));
      if (files.length === 0)
        continue;
      const fileList = files.map((f) => `- \`${f.name}\``).join("\n");
      const summary = `This zone currently contains ${files.length} sprouts that define our ${zone.toUpperCase()} layer.`;
      const readmePath = path2.join(zonePath, "README.md");
      const content = `# ${zone.charAt(0).toUpperCase() + zone.slice(1)} Zone

${summary}

### Current Inhabitants:
${fileList}

*Last synthesized by Marie on ${(/* @__PURE__ */ new Date()).toLocaleDateString()}*`;
      await fs2.writeFile(readmePath, content, "utf-8");
      updatedCount++;
    } catch (e) {
      console.error(`Failed to synthesize manual for ${zone}:`, e);
    }
  }
  return `Synthesized ${updatedCount} zone manuals. The knowledge is now fresh. \u2728`;
}
async function executeRestoration(rootPath) {
  const proposals = await proposeReorganization(rootPath);
  if (proposals.length === 0)
    return "No restoration needed. Project order is absolute. \u2728";
  let movedCount = 0;
  for (const p of proposals) {
    try {
      const from = path2.join(rootPath, p.currentPath);
      const to = path2.join(rootPath, p.suggestedPath);
      await fs2.mkdir(path2.dirname(to), { recursive: true });
      await fs2.rename(from, to);
      movedCount++;
    } catch (e) {
      console.error(`Restoration failed for ${p.file}:`, e);
    }
  }
  return `Restoration complete. Moved ${movedCount} files to their rightful homes. \u{1F338}`;
}
async function scaffoldZoneAbstractions(rootPath) {
  const zones = [
    { name: "domain", file: "DomainEntity.ts", content: `export abstract class DomainEntity {
    constructor(public readonly id: string) {}
    // The Domain is pure logic. No dependencies here. \u2728
}
` },
    { name: "infrastructure", file: "BaseAdapter.ts", content: `export abstract class BaseAdapter {
    // Infrastructure connects the Domain to the world. \u{1F30D}
    protected abstract connect(): Promise<void>;
}
` },
    { name: "plumbing", file: "BaseTool.ts", content: `export abstract class BaseTool {
    // Plumbing is mechanical. Low-level work. \u{1F527}
    protected format(input: string): string {
        return input.trim();
    }
}
` }
  ];
  let createdCount = 0;
  for (const zone of zones) {
    const zonePath = path2.join(rootPath, "src", zone.name);
    const filePath = path2.join(zonePath, zone.file);
    try {
      await fs2.mkdir(zonePath, { recursive: true });
      try {
        await fs2.access(filePath);
      } catch {
        await fs2.writeFile(filePath, zone.content, "utf-8");
        createdCount++;
      }
    } catch (e) {
      console.error(`Scaffolding failed for ${zone.name}:`, e);
    }
  }
  return createdCount > 0 ? `Scaffolded ${createdCount} zone abstractions. The patterns are set. \u{1F3DB}\uFE0F` : "Zones are already well-guarded.";
}
function detectMigrationNeeds(filePath, content) {
  const isPlumbing = filePath.includes("/plumbing/");
  const isInfrastructure = filePath.includes("/infrastructure/");
  const lowerContent = content.toLowerCase();
  const domainKeywords = ["entity", "user", "order", "product", "logic", "business"];
  const domainMatch = domainKeywords.find((word) => lowerContent.includes(word));
  if (isPlumbing && domainMatch) {
    return {
      shouldMigrate: true,
      targetZone: "src/domain",
      reason: `Found domain keyword '${domainMatch}' in plumbing. This file has evolved and deserves ascension.`
    };
  }
  if (isInfrastructure && (lowerContent.includes("sql") || lowerContent.includes("fetch"))) {
  }
  return { shouldMigrate: false };
}
async function sowFeature(rootPath, featureName, intent) {
  const zones = [
    { name: "domain", suffix: "Entity.ts", comment: "Core logic and business rules. Purity and intent reside here. \u2728" },
    { name: "infrastructure", suffix: "Repository.ts", comment: "Connecting the core to the world. Adapters and data reside here. \u{1F30D}" },
    { name: "plumbing", suffix: "Utils.ts", comment: "The mechanical support. Technical utilities reside here. \u{1F527}" }
  ];
  const kebabName = featureName.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
  const pascalName = featureName.charAt(0).toUpperCase() + featureName.slice(1);
  let createdCount = 0;
  for (const zone of zones) {
    const zonePath = path2.join(rootPath, "src", zone.name, kebabName);
    const fileName = `${pascalName}${zone.suffix}`;
    const filePath = path2.join(zonePath, fileName);
    const content = `/**
 * ${pascalName} ${zone.name.charAt(0).toUpperCase() + zone.name.slice(1)}
 * Intent: ${intent}
 * 
 * ${zone.comment}
 */

export class ${pascalName}${zone.suffix.replace(".ts", "")} {
    // A new sprout in the ${zone.name} zone.
}
`;
    try {
      await fs2.mkdir(zonePath, { recursive: true });
      await fs2.writeFile(filePath, content, "utf-8");
      createdCount++;
    } catch (e) {
      console.error(`Sowing failed for ${zone.name}:`, e);
    }
  }
  return `Successfully sowed '${featureName}' across ${createdCount} JOY zones. Your feature has taken root. \u{1F331}`;
}
async function proposeClustering(rootPath) {
  const zones = ["domain", "infrastructure", "plumbing"];
  const proposals = [];
  for (const zone of zones) {
    const zonePath = path2.join(rootPath, "src", zone);
    try {
      const entries = await fs2.readdir(zonePath, { withFileTypes: true });
      const files = entries.filter((e) => e.isFile() && !e.name.startsWith("."));
      if (files.length > 10) {
        const names = files.map((f) => f.name);
        const suffixes = ["Service", "Repository", "Entity", "Tool", "Util", "Adapter"];
        const clusters = suffixes.filter((s) => names.some((n) => n.includes(s)));
        proposals.push({
          zone,
          fileCount: files.length,
          suggestedClusters: clusters.length > 0 ? clusters : ["common", "core", "shared"],
          reason: `The ${zone} zone is becoming a bit crowded with ${files.length} files. Clustering will restore clarity.`
        });
      }
    } catch {
    }
  }
  return proposals;
}
async function isProjectJoyful(rootPath) {
  try {
    const zones = ["src/domain", "src/infrastructure", "src/plumbing"];
    for (const zone of zones) {
      await fs2.access(path2.join(rootPath, zone));
    }
    return true;
  } catch {
    return false;
  }
}
async function executeGenesisRitual(rootPath) {
  const files = await getAllFiles(rootPath);
  let totalMoved = 0;
  for (const file of files) {
    if (file.includes("node_modules") || file.includes(".git") || file.includes("dist"))
      continue;
    if (!file.endsWith(".ts") && !file.endsWith(".tsx") && !file.endsWith(".js"))
      continue;
    const relativePath = path2.relative(rootPath, file);
    if (relativePath.startsWith("src/domain") || relativePath.startsWith("src/infrastructure") || relativePath.startsWith("src/plumbing"))
      continue;
    const content = await fs2.readFile(file, "utf-8");
    const suggestedZone = autoZonePath(path2.basename(file), content);
    const targetPath = path2.join(rootPath, suggestedZone, path2.basename(file));
    try {
      await fs2.mkdir(path2.dirname(targetPath), { recursive: true });
      await fs2.rename(file, targetPath);
      totalMoved++;
    } catch (e) {
      console.error(`Genesis move failed for ${file}:`, e);
    }
  }
  await ensureJoyZoningFolders(rootPath);
  await synthesizeZoneManuals(rootPath);
  return `Genesis Ritual complete. Converted ${totalMoved} files to the JOY ecosystem. Your project is reborn. \u2728`;
}
async function getAllFiles(dir) {
  const results = [];
  const excludedDirs = new Set(ConfigService.getExcludedFiles());
  async function scan(directory) {
    const entries = await fs2.readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path2.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!excludedDirs.has(entry.name)) {
          await scan(fullPath);
        }
      } else {
        results.push(fullPath);
      }
    }
  }
  await scan(dir);
  return results;
}

// src/plumbing/analysis/CodeHealthService.ts
async function checkCodeHealth(path7) {
  try {
    const content = await fs3.readFile(path7, "utf-8");
    const lines = content.split("\n");
    const totalLines = lines.length;
    const todos = (content.match(/TODO|FIXME/g) || []).length;
    const anyRegex = /:\s*any\b|as\s+any\b|<\s*any\s*>/gi;
    const anys = (content.match(anyRegex) || []).length;
    const consoleLogs = (content.match(/console\.log/g) || []).length;
    const blockComments = (content.match(/\/\*[\s\S]*?\*\//g) || []).filter((c) => c.split("\n").length > 2).length;
    let maxDepth = 0;
    lines.forEach((line) => {
      const leadingWhitespace = line.match(/^\s*/)?.[0] || "";
      const spaces = leadingWhitespace.length;
      if (line.trim().length > 0) {
        const depth = Math.floor(spaces / 2);
        if (depth > maxDepth)
          maxDepth = depth;
      }
    });
    const filePath = path7.replace(/\\/g, "/");
    const zoningHealth = {
      currentZone: "unknown",
      isBackflowPresent: false,
      illegalImports: [],
      migrationNeed: { shouldMigrate: false }
    };
    if (filePath.includes("/domain/"))
      zoningHealth.currentZone = "domain";
    else if (filePath.includes("/infrastructure/"))
      zoningHealth.currentZone = "infrastructure";
    else if (filePath.includes("/plumbing/"))
      zoningHealth.currentZone = "plumbing";
    const imports = content.match(/import\s+.*\s+from\s+['"](.*)['"]/g) || [];
    imports.forEach((imp) => {
      const match = imp.match(/from\s+['"](.*)['"]/);
      if (!match)
        return;
      const importPath = match[1].toLowerCase();
      if (zoningHealth.currentZone === "plumbing") {
        if (importPath.includes("/domain/") || importPath.includes("/infrastructure/")) {
          zoningHealth.isBackflowPresent = true;
          zoningHealth.illegalImports.push(imp);
        }
      } else if (zoningHealth.currentZone === "infrastructure") {
        if (importPath.includes("/domain/")) {
          zoningHealth.isBackflowPresent = true;
          zoningHealth.illegalImports.push(imp);
        }
      }
    });
    zoningHealth.migrationNeed = detectMigrationNeeds(path7, content);
    let joyScore = 100;
    const tips = [];
    if (totalLines > 300) {
      joyScore -= 10;
      tips.push("\u2022 This file is growing large. Consider if it can be split to maintain focus.");
    }
    if (maxDepth > 5) {
      joyScore -= 15;
      tips.push("\u2022 Deep nesting detected. Can we simplify the logic to bring more clarity?");
    }
    if (todos > 0) {
      joyScore -= todos * 2;
      tips.push(`\u2022 ${todos} lingering TODOs. Each one is a small weight on our minds.`);
    }
    if (anys > 5) {
      joyScore -= 10;
      tips.push("\u2022 Frequent use of 'any' masks the true nature of our data.");
    }
    if (consoleLogs > 0) {
      joyScore -= 5;
      tips.push("\u2022 Console logs are whispers from development. They can be removed now.");
    }
    if (zoningHealth.isBackflowPresent) {
      joyScore -= 20;
      tips.push(`\u2022 \u26A0\uFE0F **Zoning Violation**: This file imports from a higher conceptual zone. Respect the Downward Flow Law.`);
    }
    joyScore = Math.max(0, Math.min(100, joyScore));
    let joyStatus = "Developing";
    if (joyScore === 100)
      joyStatus = getCelebrationMessage();
    else
      joyStatus = getGratitudeMessage();
    if (tips.length === 0 && joyScore === 100) {
      tips.push("\u2022 Perfection. This file sparks pure joy!");
    } else if (tips.length === 0) {
      tips.push("\u2022 Looks good, just minor energetic tweaks needed.");
    }
    return JSON.stringify({
      path: path7,
      lines: totalLines,
      todos,
      anys,
      maxDepth,
      joyScore,
      clutter: {
        consoleLogs,
        commentedBlocks: blockComments
      },
      joyStatus,
      tips,
      zoningHealth
    });
  } catch (error) {
    console.error("Error checking code health:", error);
    throw error;
  }
}

// src/services/InteractionService.ts
var vscode5 = __toESM(require("vscode"));
var InteractionService = class {
  static async requestPermission(toolName, args) {
    const requireApproval = ConfigService.getRequireApproval();
    if (!requireApproval) {
      return true;
    }
    let message = `Marie wants to execute: ${toolName}`;
    let detail = JSON.stringify(args, null, 2);
    if (toolName === "write_file" || toolName === "replace_in_file") {
      const path7 = typeof args.path === "string" ? args.path : "(unknown path)";
      message = `Marie wants to modify: ${path7}`;
    } else if (toolName === "execute_command") {
      const command = typeof args.command === "string" ? args.command : "(unknown command)";
      message = `Marie wants to run: ${command}`;
    }
    const choice = await vscode5.window.showInformationMessage(
      message,
      { modal: true, detail: `Arguments:
${detail}` },
      "Allow",
      "Deny"
    );
    return choice === "Allow";
  }
};

// src/infrastructure/ai/ContextManager.ts
var vscode6 = __toESM(require("vscode"));

// src/plumbing/utils/ErrorUtils.ts
function getErrorMessage(error) {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

// src/infrastructure/ai/ContextManager.ts
var ContextManager = class {
  static estimateTokens(text) {
    const tokensPerChar = ConfigService.getTokensPerChar();
    return Math.ceil(text.length * tokensPerChar);
  }
  static getMessageTokens(message) {
    if (typeof message.content === "string") {
      return this.estimateTokens(message.content);
    } else if (Array.isArray(message.content)) {
      return message.content.reduce((acc, block) => {
        if (block.type === "text") {
          return acc + this.estimateTokens(block.text);
        }
        if (block.type === "tool_use") {
          return acc + this.estimateTokens(JSON.stringify(block.input));
        }
        if (block.type === "tool_result") {
          const content = typeof block.content === "string" ? block.content : JSON.stringify(block.content);
          return acc + this.estimateTokens(content || "");
        }
        return acc;
      }, 0);
    }
    return 0;
  }
  static getTotalTokens(messages) {
    return messages.reduce((acc, msg) => acc + this.getMessageTokens(msg), 0);
  }
  static async manage(messages, provider) {
    const maxTokens = ConfigService.getMaxContextTokens();
    const currentTokens = this.getTotalTokens(messages);
    if (currentTokens < maxTokens) {
      return messages;
    }
    vscode6.window.showInformationMessage(`Marie is tidying up conversation history (${currentTokens} tokens)...`);
    const keepRecent = ConfigService.getKeepRecentMessages();
    if (messages.length <= keepRecent) {
      return messages;
    }
    const olderMessages = messages.slice(0, messages.length - keepRecent);
    const recentMessages = messages.slice(messages.length - keepRecent);
    try {
      const summaryResponse = await provider.createMessage({
        model: ConfigService.getModel(),
        max_tokens: 1024,
        messages: [
          ...olderMessages,
          {
            role: "user",
            content: SUMMARIZATION_USER_PROMPT
          }
        ],
        system: SUMMARIZATION_SYSTEM_PROMPT
      });
      const summaryText = summaryResponse.content || "Summary unavailable.";
      const newHistory = [
        {
          role: "user",
          content: `[System Note: Previous conversation summary]
${summaryText}`
        },
        ...recentMessages
      ];
      vscode6.window.showInformationMessage(`Marie finished tidying. Tokens reduced from ${currentTokens} to ${this.getTotalTokens(newHistory)}.`);
      return newHistory;
    } catch (error) {
      const message = getErrorMessage(error);
      console.error("Context summarization failed:", message);
      vscode6.window.showErrorMessage(`Failed to summarize conversation: ${message}. Continuing with full history.`);
      return messages;
    }
  }
};

// src/infrastructure/tools/ToolRegistry.ts
var ToolRegistry = class {
  tools = /* @__PURE__ */ new Map();
  register(tool) {
    this.tools.set(tool.name, tool);
  }
  getTool(name) {
    return this.tools.get(name);
  }
  getTools() {
    return Array.from(this.tools.values()).map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.input_schema
    }));
  }
  async execute(name, args) {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`Tool ${name} not found`);
    }
    return await tool.execute(args);
  }
};

// src/plumbing/git/GitService.ts
var vscode7 = __toESM(require("vscode"));
var fs4 = __toESM(require("fs/promises"));
var path3 = __toESM(require("path"));
var import_child_process2 = require("child_process");
var import_util = require("util");
var execAsync = (0, import_util.promisify)(import_child_process2.exec);
async function getStagedDiff(cwd) {
  try {
    const { stdout } = await execAsync("git diff --cached", { cwd });
    if (!stdout.trim()) {
      return "No staged changes found. Please stage your changes using 'git add' first.";
    }
    return stdout;
  } catch (error) {
    return `Error getting git diff: ${getErrorMessage(error)}. Are you in a git repository?`;
  }
}
async function logReflection(message) {
  const workspaceFolders = vscode7.workspace.workspaceFolders;
  if (!workspaceFolders)
    return;
  const journalPath = path3.join(workspaceFolders[0].uri.fsPath, "JOURNAL.md");
  const date = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
  const time = (/* @__PURE__ */ new Date()).toLocaleTimeString();
  const entry = `
### ${date} ${time}
${message}
`;
  try {
    await fs4.appendFile(journalPath, entry, "utf-8");
  } catch (e) {
    const header = "# Code Journal \u{1F4D3}\n\nA space for reflection, ideas, and mindfulness.\n";
    await fs4.writeFile(journalPath, header + entry, "utf-8");
  }
}

// src/services/JoyAutomationService.ts
var vscode8 = __toESM(require("vscode"));
var JoyAutomationService = class {
  constructor(context, joyService) {
    this.context = context;
    this.joyService = joyService;
  }
  async triggerGenesis() {
    const root = vscode8.workspace.workspaceFolders?.[0].uri.fsPath;
    if (!root)
      return "No workspace detected.";
    const result = await executeGenesisRitual(root);
    await this.joyService.addAchievement(`Performed the Genesis Ritual. Project reborn in JOY. \u2728`, 100);
    return result;
  }
  async sowJoyFeature(name, intent) {
    const root = vscode8.workspace.workspaceFolders?.[0].uri.fsPath;
    if (!root)
      return "No workspace detected.";
    const result = await sowFeature(root, name, intent);
    await this.joyService.addAchievement(`Sowed the seeds of '${name}' across the garden. \u{1F331}`, 25);
    return result;
  }
  async performGardenPulse() {
    const root = vscode8.workspace.workspaceFolders?.[0].uri.fsPath;
    if (!root)
      return "No workspace detected.";
    let finalReport = "";
    try {
      const isJoyful = await isProjectJoyful(root);
      const scaffoldResult = await scaffoldZoneAbstractions(root);
      finalReport += scaffoldResult;
      const proposals = await proposeReorganization(root);
      const clustering = await proposeClustering(root);
      await synthesizeZoneManuals(root);
      if (!isJoyful) {
        finalReport += `
- \u26A0\uFE0F **Architectural Void**: This project has not yet embraced the JOY structure. Use the Genesis Ritual to begin your journey.`;
      }
      if (proposals.length > 0)
        finalReport += `
- ${proposals.length} structural drifts detected.`;
      if (clustering.length > 0)
        finalReport += `
- ${clustering.length} zones ripe for clustering.`;
    } catch (e) {
      finalReport += `
- \u274C **Pulse Interrupted**: A structural error occurred during synthesis: ${e.message}`;
    }
    return `${finalReport}

The garden continues to evolve in harmony. \u2728`;
  }
  async autoScaffold() {
    const root = vscode8.workspace.workspaceFolders?.[0].uri.fsPath;
    if (root) {
      await scaffoldZoneAbstractions(root);
    }
  }
};

// src/infrastructure/tools/ToolUtils.ts
function getStringArg(args, key) {
  const value = args[key];
  if (value === void 0 || value === null) {
    throw new Error(`Missing required argument: ${key}`);
  }
  if (typeof value !== "string") {
    throw new Error(`Argument ${key} must be a string, but got ${typeof value}`);
  }
  return value;
}
function getArrayArg(args, key) {
  const value = args[key];
  if (value === void 0 || value === null) {
    throw new Error(`Missing required argument: ${key}`);
  }
  if (!Array.isArray(value)) {
    throw new Error(`Argument ${key} must be an array, but got ${typeof value}`);
  }
  return value;
}

// node_modules/@anthropic-ai/sdk/internal/tslib.mjs
function __classPrivateFieldSet(receiver, state, value, kind, f) {
  if (kind === "m")
    throw new TypeError("Private method is not writable");
  if (kind === "a" && !f)
    throw new TypeError("Private accessor was defined without a setter");
  if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver))
    throw new TypeError("Cannot write private member to an object whose class did not declare it");
  return kind === "a" ? f.call(receiver, value) : f ? f.value = value : state.set(receiver, value), value;
}
function __classPrivateFieldGet(receiver, state, kind, f) {
  if (kind === "a" && !f)
    throw new TypeError("Private accessor was defined without a getter");
  if (typeof state === "function" ? receiver !== state || !f : !state.has(receiver))
    throw new TypeError("Cannot read private member from an object whose class did not declare it");
  return kind === "m" ? f : kind === "a" ? f.call(receiver) : f ? f.value : state.get(receiver);
}

// node_modules/@anthropic-ai/sdk/internal/utils/uuid.mjs
var uuid4 = function() {
  const { crypto } = globalThis;
  if (crypto?.randomUUID) {
    uuid4 = crypto.randomUUID.bind(crypto);
    return crypto.randomUUID();
  }
  const u8 = new Uint8Array(1);
  const randomByte = crypto ? () => crypto.getRandomValues(u8)[0] : () => Math.random() * 255 & 255;
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ randomByte() & 15 >> +c / 4).toString(16));
};

// node_modules/@anthropic-ai/sdk/internal/errors.mjs
function isAbortError(err) {
  return typeof err === "object" && err !== null && // Spec-compliant fetch implementations
  ("name" in err && err.name === "AbortError" || // Expo fetch
  "message" in err && String(err.message).includes("FetchRequestCanceledException"));
}
var castToError = (err) => {
  if (err instanceof Error)
    return err;
  if (typeof err === "object" && err !== null) {
    try {
      if (Object.prototype.toString.call(err) === "[object Error]") {
        const error = new Error(err.message, err.cause ? { cause: err.cause } : {});
        if (err.stack)
          error.stack = err.stack;
        if (err.cause && !error.cause)
          error.cause = err.cause;
        if (err.name)
          error.name = err.name;
        return error;
      }
    } catch {
    }
    try {
      return new Error(JSON.stringify(err));
    } catch {
    }
  }
  return new Error(err);
};

// node_modules/@anthropic-ai/sdk/core/error.mjs
var AnthropicError = class extends Error {
};
var APIError = class _APIError extends AnthropicError {
  constructor(status, error, message, headers) {
    super(`${_APIError.makeMessage(status, error, message)}`);
    this.status = status;
    this.headers = headers;
    this.requestID = headers?.get("request-id");
    this.error = error;
  }
  static makeMessage(status, error, message) {
    const msg = error?.message ? typeof error.message === "string" ? error.message : JSON.stringify(error.message) : error ? JSON.stringify(error) : message;
    if (status && msg) {
      return `${status} ${msg}`;
    }
    if (status) {
      return `${status} status code (no body)`;
    }
    if (msg) {
      return msg;
    }
    return "(no status code or body)";
  }
  static generate(status, errorResponse, message, headers) {
    if (!status || !headers) {
      return new APIConnectionError({ message, cause: castToError(errorResponse) });
    }
    const error = errorResponse;
    if (status === 400) {
      return new BadRequestError(status, error, message, headers);
    }
    if (status === 401) {
      return new AuthenticationError(status, error, message, headers);
    }
    if (status === 403) {
      return new PermissionDeniedError(status, error, message, headers);
    }
    if (status === 404) {
      return new NotFoundError(status, error, message, headers);
    }
    if (status === 409) {
      return new ConflictError(status, error, message, headers);
    }
    if (status === 422) {
      return new UnprocessableEntityError(status, error, message, headers);
    }
    if (status === 429) {
      return new RateLimitError(status, error, message, headers);
    }
    if (status >= 500) {
      return new InternalServerError(status, error, message, headers);
    }
    return new _APIError(status, error, message, headers);
  }
};
var APIUserAbortError = class extends APIError {
  constructor({ message } = {}) {
    super(void 0, void 0, message || "Request was aborted.", void 0);
  }
};
var APIConnectionError = class extends APIError {
  constructor({ message, cause }) {
    super(void 0, void 0, message || "Connection error.", void 0);
    if (cause)
      this.cause = cause;
  }
};
var APIConnectionTimeoutError = class extends APIConnectionError {
  constructor({ message } = {}) {
    super({ message: message ?? "Request timed out." });
  }
};
var BadRequestError = class extends APIError {
};
var AuthenticationError = class extends APIError {
};
var PermissionDeniedError = class extends APIError {
};
var NotFoundError = class extends APIError {
};
var ConflictError = class extends APIError {
};
var UnprocessableEntityError = class extends APIError {
};
var RateLimitError = class extends APIError {
};
var InternalServerError = class extends APIError {
};

// node_modules/@anthropic-ai/sdk/internal/utils/values.mjs
var startsWithSchemeRegexp = /^[a-z][a-z0-9+.-]*:/i;
var isAbsoluteURL = (url) => {
  return startsWithSchemeRegexp.test(url);
};
var isArray = (val) => (isArray = Array.isArray, isArray(val));
var isReadonlyArray = isArray;
function maybeObj(x) {
  if (typeof x !== "object") {
    return {};
  }
  return x ?? {};
}
function isEmptyObj(obj) {
  if (!obj)
    return true;
  for (const _k in obj)
    return false;
  return true;
}
function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}
var validatePositiveInteger = (name, n) => {
  if (typeof n !== "number" || !Number.isInteger(n)) {
    throw new AnthropicError(`${name} must be an integer`);
  }
  if (n < 0) {
    throw new AnthropicError(`${name} must be a positive integer`);
  }
  return n;
};
var safeJSON = (text) => {
  try {
    return JSON.parse(text);
  } catch (err) {
    return void 0;
  }
};

// node_modules/@anthropic-ai/sdk/internal/utils/sleep.mjs
var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// node_modules/@anthropic-ai/sdk/version.mjs
var VERSION = "0.73.0";

// node_modules/@anthropic-ai/sdk/internal/detect-platform.mjs
var isRunningInBrowser = () => {
  return (
    // @ts-ignore
    typeof window !== "undefined" && // @ts-ignore
    typeof window.document !== "undefined" && // @ts-ignore
    typeof navigator !== "undefined"
  );
};
function getDetectedPlatform() {
  if (typeof Deno !== "undefined" && Deno.build != null) {
    return "deno";
  }
  if (typeof EdgeRuntime !== "undefined") {
    return "edge";
  }
  if (Object.prototype.toString.call(typeof globalThis.process !== "undefined" ? globalThis.process : 0) === "[object process]") {
    return "node";
  }
  return "unknown";
}
var getPlatformProperties = () => {
  const detectedPlatform = getDetectedPlatform();
  if (detectedPlatform === "deno") {
    return {
      "X-Stainless-Lang": "js",
      "X-Stainless-Package-Version": VERSION,
      "X-Stainless-OS": normalizePlatform(Deno.build.os),
      "X-Stainless-Arch": normalizeArch(Deno.build.arch),
      "X-Stainless-Runtime": "deno",
      "X-Stainless-Runtime-Version": typeof Deno.version === "string" ? Deno.version : Deno.version?.deno ?? "unknown"
    };
  }
  if (typeof EdgeRuntime !== "undefined") {
    return {
      "X-Stainless-Lang": "js",
      "X-Stainless-Package-Version": VERSION,
      "X-Stainless-OS": "Unknown",
      "X-Stainless-Arch": `other:${EdgeRuntime}`,
      "X-Stainless-Runtime": "edge",
      "X-Stainless-Runtime-Version": globalThis.process.version
    };
  }
  if (detectedPlatform === "node") {
    return {
      "X-Stainless-Lang": "js",
      "X-Stainless-Package-Version": VERSION,
      "X-Stainless-OS": normalizePlatform(globalThis.process.platform ?? "unknown"),
      "X-Stainless-Arch": normalizeArch(globalThis.process.arch ?? "unknown"),
      "X-Stainless-Runtime": "node",
      "X-Stainless-Runtime-Version": globalThis.process.version ?? "unknown"
    };
  }
  const browserInfo = getBrowserInfo();
  if (browserInfo) {
    return {
      "X-Stainless-Lang": "js",
      "X-Stainless-Package-Version": VERSION,
      "X-Stainless-OS": "Unknown",
      "X-Stainless-Arch": "unknown",
      "X-Stainless-Runtime": `browser:${browserInfo.browser}`,
      "X-Stainless-Runtime-Version": browserInfo.version
    };
  }
  return {
    "X-Stainless-Lang": "js",
    "X-Stainless-Package-Version": VERSION,
    "X-Stainless-OS": "Unknown",
    "X-Stainless-Arch": "unknown",
    "X-Stainless-Runtime": "unknown",
    "X-Stainless-Runtime-Version": "unknown"
  };
};
function getBrowserInfo() {
  if (typeof navigator === "undefined" || !navigator) {
    return null;
  }
  const browserPatterns = [
    { key: "edge", pattern: /Edge(?:\W+(\d+)\.(\d+)(?:\.(\d+))?)?/ },
    { key: "ie", pattern: /MSIE(?:\W+(\d+)\.(\d+)(?:\.(\d+))?)?/ },
    { key: "ie", pattern: /Trident(?:.*rv\:(\d+)\.(\d+)(?:\.(\d+))?)?/ },
    { key: "chrome", pattern: /Chrome(?:\W+(\d+)\.(\d+)(?:\.(\d+))?)?/ },
    { key: "firefox", pattern: /Firefox(?:\W+(\d+)\.(\d+)(?:\.(\d+))?)?/ },
    { key: "safari", pattern: /(?:Version\W+(\d+)\.(\d+)(?:\.(\d+))?)?(?:\W+Mobile\S*)?\W+Safari/ }
  ];
  for (const { key, pattern } of browserPatterns) {
    const match = pattern.exec(navigator.userAgent);
    if (match) {
      const major = match[1] || 0;
      const minor = match[2] || 0;
      const patch = match[3] || 0;
      return { browser: key, version: `${major}.${minor}.${patch}` };
    }
  }
  return null;
}
var normalizeArch = (arch) => {
  if (arch === "x32")
    return "x32";
  if (arch === "x86_64" || arch === "x64")
    return "x64";
  if (arch === "arm")
    return "arm";
  if (arch === "aarch64" || arch === "arm64")
    return "arm64";
  if (arch)
    return `other:${arch}`;
  return "unknown";
};
var normalizePlatform = (platform) => {
  platform = platform.toLowerCase();
  if (platform.includes("ios"))
    return "iOS";
  if (platform === "android")
    return "Android";
  if (platform === "darwin")
    return "MacOS";
  if (platform === "win32")
    return "Windows";
  if (platform === "freebsd")
    return "FreeBSD";
  if (platform === "openbsd")
    return "OpenBSD";
  if (platform === "linux")
    return "Linux";
  if (platform)
    return `Other:${platform}`;
  return "Unknown";
};
var _platformHeaders;
var getPlatformHeaders = () => {
  return _platformHeaders ?? (_platformHeaders = getPlatformProperties());
};

// node_modules/@anthropic-ai/sdk/internal/shims.mjs
function getDefaultFetch() {
  if (typeof fetch !== "undefined") {
    return fetch;
  }
  throw new Error("`fetch` is not defined as a global; Either pass `fetch` to the client, `new Anthropic({ fetch })` or polyfill the global, `globalThis.fetch = fetch`");
}
function makeReadableStream(...args) {
  const ReadableStream = globalThis.ReadableStream;
  if (typeof ReadableStream === "undefined") {
    throw new Error("`ReadableStream` is not defined as a global; You will need to polyfill it, `globalThis.ReadableStream = ReadableStream`");
  }
  return new ReadableStream(...args);
}
function ReadableStreamFrom(iterable) {
  let iter = Symbol.asyncIterator in iterable ? iterable[Symbol.asyncIterator]() : iterable[Symbol.iterator]();
  return makeReadableStream({
    start() {
    },
    async pull(controller) {
      const { done, value } = await iter.next();
      if (done) {
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
    async cancel() {
      await iter.return?.();
    }
  });
}
function ReadableStreamToAsyncIterable(stream) {
  if (stream[Symbol.asyncIterator])
    return stream;
  const reader = stream.getReader();
  return {
    async next() {
      try {
        const result = await reader.read();
        if (result?.done)
          reader.releaseLock();
        return result;
      } catch (e) {
        reader.releaseLock();
        throw e;
      }
    },
    async return() {
      const cancelPromise = reader.cancel();
      reader.releaseLock();
      await cancelPromise;
      return { done: true, value: void 0 };
    },
    [Symbol.asyncIterator]() {
      return this;
    }
  };
}
async function CancelReadableStream(stream) {
  if (stream === null || typeof stream !== "object")
    return;
  if (stream[Symbol.asyncIterator]) {
    await stream[Symbol.asyncIterator]().return?.();
    return;
  }
  const reader = stream.getReader();
  const cancelPromise = reader.cancel();
  reader.releaseLock();
  await cancelPromise;
}

// node_modules/@anthropic-ai/sdk/internal/request-options.mjs
var FallbackEncoder = ({ headers, body }) => {
  return {
    bodyHeaders: {
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  };
};

// node_modules/@anthropic-ai/sdk/internal/utils/bytes.mjs
function concatBytes(buffers) {
  let length = 0;
  for (const buffer of buffers) {
    length += buffer.length;
  }
  const output = new Uint8Array(length);
  let index = 0;
  for (const buffer of buffers) {
    output.set(buffer, index);
    index += buffer.length;
  }
  return output;
}
var encodeUTF8_;
function encodeUTF8(str) {
  let encoder;
  return (encodeUTF8_ ?? (encoder = new globalThis.TextEncoder(), encodeUTF8_ = encoder.encode.bind(encoder)))(str);
}
var decodeUTF8_;
function decodeUTF8(bytes) {
  let decoder;
  return (decodeUTF8_ ?? (decoder = new globalThis.TextDecoder(), decodeUTF8_ = decoder.decode.bind(decoder)))(bytes);
}

// node_modules/@anthropic-ai/sdk/internal/decoders/line.mjs
var _LineDecoder_buffer;
var _LineDecoder_carriageReturnIndex;
var LineDecoder = class {
  constructor() {
    _LineDecoder_buffer.set(this, void 0);
    _LineDecoder_carriageReturnIndex.set(this, void 0);
    __classPrivateFieldSet(this, _LineDecoder_buffer, new Uint8Array(), "f");
    __classPrivateFieldSet(this, _LineDecoder_carriageReturnIndex, null, "f");
  }
  decode(chunk) {
    if (chunk == null) {
      return [];
    }
    const binaryChunk = chunk instanceof ArrayBuffer ? new Uint8Array(chunk) : typeof chunk === "string" ? encodeUTF8(chunk) : chunk;
    __classPrivateFieldSet(this, _LineDecoder_buffer, concatBytes([__classPrivateFieldGet(this, _LineDecoder_buffer, "f"), binaryChunk]), "f");
    const lines = [];
    let patternIndex;
    while ((patternIndex = findNewlineIndex(__classPrivateFieldGet(this, _LineDecoder_buffer, "f"), __classPrivateFieldGet(this, _LineDecoder_carriageReturnIndex, "f"))) != null) {
      if (patternIndex.carriage && __classPrivateFieldGet(this, _LineDecoder_carriageReturnIndex, "f") == null) {
        __classPrivateFieldSet(this, _LineDecoder_carriageReturnIndex, patternIndex.index, "f");
        continue;
      }
      if (__classPrivateFieldGet(this, _LineDecoder_carriageReturnIndex, "f") != null && (patternIndex.index !== __classPrivateFieldGet(this, _LineDecoder_carriageReturnIndex, "f") + 1 || patternIndex.carriage)) {
        lines.push(decodeUTF8(__classPrivateFieldGet(this, _LineDecoder_buffer, "f").subarray(0, __classPrivateFieldGet(this, _LineDecoder_carriageReturnIndex, "f") - 1)));
        __classPrivateFieldSet(this, _LineDecoder_buffer, __classPrivateFieldGet(this, _LineDecoder_buffer, "f").subarray(__classPrivateFieldGet(this, _LineDecoder_carriageReturnIndex, "f")), "f");
        __classPrivateFieldSet(this, _LineDecoder_carriageReturnIndex, null, "f");
        continue;
      }
      const endIndex = __classPrivateFieldGet(this, _LineDecoder_carriageReturnIndex, "f") !== null ? patternIndex.preceding - 1 : patternIndex.preceding;
      const line = decodeUTF8(__classPrivateFieldGet(this, _LineDecoder_buffer, "f").subarray(0, endIndex));
      lines.push(line);
      __classPrivateFieldSet(this, _LineDecoder_buffer, __classPrivateFieldGet(this, _LineDecoder_buffer, "f").subarray(patternIndex.index), "f");
      __classPrivateFieldSet(this, _LineDecoder_carriageReturnIndex, null, "f");
    }
    return lines;
  }
  flush() {
    if (!__classPrivateFieldGet(this, _LineDecoder_buffer, "f").length) {
      return [];
    }
    return this.decode("\n");
  }
};
_LineDecoder_buffer = /* @__PURE__ */ new WeakMap(), _LineDecoder_carriageReturnIndex = /* @__PURE__ */ new WeakMap();
LineDecoder.NEWLINE_CHARS = /* @__PURE__ */ new Set(["\n", "\r"]);
LineDecoder.NEWLINE_REGEXP = /\r\n|[\n\r]/g;
function findNewlineIndex(buffer, startIndex) {
  const newline = 10;
  const carriage = 13;
  for (let i = startIndex ?? 0; i < buffer.length; i++) {
    if (buffer[i] === newline) {
      return { preceding: i, index: i + 1, carriage: false };
    }
    if (buffer[i] === carriage) {
      return { preceding: i, index: i + 1, carriage: true };
    }
  }
  return null;
}
function findDoubleNewlineIndex(buffer) {
  const newline = 10;
  const carriage = 13;
  for (let i = 0; i < buffer.length - 1; i++) {
    if (buffer[i] === newline && buffer[i + 1] === newline) {
      return i + 2;
    }
    if (buffer[i] === carriage && buffer[i + 1] === carriage) {
      return i + 2;
    }
    if (buffer[i] === carriage && buffer[i + 1] === newline && i + 3 < buffer.length && buffer[i + 2] === carriage && buffer[i + 3] === newline) {
      return i + 4;
    }
  }
  return -1;
}

// node_modules/@anthropic-ai/sdk/internal/utils/log.mjs
var levelNumbers = {
  off: 0,
  error: 200,
  warn: 300,
  info: 400,
  debug: 500
};
var parseLogLevel = (maybeLevel, sourceName, client) => {
  if (!maybeLevel) {
    return void 0;
  }
  if (hasOwn(levelNumbers, maybeLevel)) {
    return maybeLevel;
  }
  loggerFor(client).warn(`${sourceName} was set to ${JSON.stringify(maybeLevel)}, expected one of ${JSON.stringify(Object.keys(levelNumbers))}`);
  return void 0;
};
function noop() {
}
function makeLogFn(fnLevel, logger, logLevel) {
  if (!logger || levelNumbers[fnLevel] > levelNumbers[logLevel]) {
    return noop;
  } else {
    return logger[fnLevel].bind(logger);
  }
}
var noopLogger = {
  error: noop,
  warn: noop,
  info: noop,
  debug: noop
};
var cachedLoggers = /* @__PURE__ */ new WeakMap();
function loggerFor(client) {
  const logger = client.logger;
  const logLevel = client.logLevel ?? "off";
  if (!logger) {
    return noopLogger;
  }
  const cachedLogger = cachedLoggers.get(logger);
  if (cachedLogger && cachedLogger[0] === logLevel) {
    return cachedLogger[1];
  }
  const levelLogger = {
    error: makeLogFn("error", logger, logLevel),
    warn: makeLogFn("warn", logger, logLevel),
    info: makeLogFn("info", logger, logLevel),
    debug: makeLogFn("debug", logger, logLevel)
  };
  cachedLoggers.set(logger, [logLevel, levelLogger]);
  return levelLogger;
}
var formatRequestDetails = (details) => {
  if (details.options) {
    details.options = { ...details.options };
    delete details.options["headers"];
  }
  if (details.headers) {
    details.headers = Object.fromEntries((details.headers instanceof Headers ? [...details.headers] : Object.entries(details.headers)).map(([name, value]) => [
      name,
      name.toLowerCase() === "x-api-key" || name.toLowerCase() === "authorization" || name.toLowerCase() === "cookie" || name.toLowerCase() === "set-cookie" ? "***" : value
    ]));
  }
  if ("retryOfRequestLogID" in details) {
    if (details.retryOfRequestLogID) {
      details.retryOf = details.retryOfRequestLogID;
    }
    delete details.retryOfRequestLogID;
  }
  return details;
};

// node_modules/@anthropic-ai/sdk/core/streaming.mjs
var _Stream_client;
var Stream = class _Stream {
  constructor(iterator, controller, client) {
    this.iterator = iterator;
    _Stream_client.set(this, void 0);
    this.controller = controller;
    __classPrivateFieldSet(this, _Stream_client, client, "f");
  }
  static fromSSEResponse(response, controller, client) {
    let consumed = false;
    const logger = client ? loggerFor(client) : console;
    async function* iterator() {
      if (consumed) {
        throw new AnthropicError("Cannot iterate over a consumed stream, use `.tee()` to split the stream.");
      }
      consumed = true;
      let done = false;
      try {
        for await (const sse of _iterSSEMessages(response, controller)) {
          if (sse.event === "completion") {
            try {
              yield JSON.parse(sse.data);
            } catch (e) {
              logger.error(`Could not parse message into JSON:`, sse.data);
              logger.error(`From chunk:`, sse.raw);
              throw e;
            }
          }
          if (sse.event === "message_start" || sse.event === "message_delta" || sse.event === "message_stop" || sse.event === "content_block_start" || sse.event === "content_block_delta" || sse.event === "content_block_stop") {
            try {
              yield JSON.parse(sse.data);
            } catch (e) {
              logger.error(`Could not parse message into JSON:`, sse.data);
              logger.error(`From chunk:`, sse.raw);
              throw e;
            }
          }
          if (sse.event === "ping") {
            continue;
          }
          if (sse.event === "error") {
            throw new APIError(void 0, safeJSON(sse.data) ?? sse.data, void 0, response.headers);
          }
        }
        done = true;
      } catch (e) {
        if (isAbortError(e))
          return;
        throw e;
      } finally {
        if (!done)
          controller.abort();
      }
    }
    return new _Stream(iterator, controller, client);
  }
  /**
   * Generates a Stream from a newline-separated ReadableStream
   * where each item is a JSON value.
   */
  static fromReadableStream(readableStream, controller, client) {
    let consumed = false;
    async function* iterLines() {
      const lineDecoder = new LineDecoder();
      const iter = ReadableStreamToAsyncIterable(readableStream);
      for await (const chunk of iter) {
        for (const line of lineDecoder.decode(chunk)) {
          yield line;
        }
      }
      for (const line of lineDecoder.flush()) {
        yield line;
      }
    }
    async function* iterator() {
      if (consumed) {
        throw new AnthropicError("Cannot iterate over a consumed stream, use `.tee()` to split the stream.");
      }
      consumed = true;
      let done = false;
      try {
        for await (const line of iterLines()) {
          if (done)
            continue;
          if (line)
            yield JSON.parse(line);
        }
        done = true;
      } catch (e) {
        if (isAbortError(e))
          return;
        throw e;
      } finally {
        if (!done)
          controller.abort();
      }
    }
    return new _Stream(iterator, controller, client);
  }
  [(_Stream_client = /* @__PURE__ */ new WeakMap(), Symbol.asyncIterator)]() {
    return this.iterator();
  }
  /**
   * Splits the stream into two streams which can be
   * independently read from at different speeds.
   */
  tee() {
    const left = [];
    const right = [];
    const iterator = this.iterator();
    const teeIterator = (queue) => {
      return {
        next: () => {
          if (queue.length === 0) {
            const result = iterator.next();
            left.push(result);
            right.push(result);
          }
          return queue.shift();
        }
      };
    };
    return [
      new _Stream(() => teeIterator(left), this.controller, __classPrivateFieldGet(this, _Stream_client, "f")),
      new _Stream(() => teeIterator(right), this.controller, __classPrivateFieldGet(this, _Stream_client, "f"))
    ];
  }
  /**
   * Converts this stream to a newline-separated ReadableStream of
   * JSON stringified values in the stream
   * which can be turned back into a Stream with `Stream.fromReadableStream()`.
   */
  toReadableStream() {
    const self = this;
    let iter;
    return makeReadableStream({
      async start() {
        iter = self[Symbol.asyncIterator]();
      },
      async pull(ctrl) {
        try {
          const { value, done } = await iter.next();
          if (done)
            return ctrl.close();
          const bytes = encodeUTF8(JSON.stringify(value) + "\n");
          ctrl.enqueue(bytes);
        } catch (err) {
          ctrl.error(err);
        }
      },
      async cancel() {
        await iter.return?.();
      }
    });
  }
};
async function* _iterSSEMessages(response, controller) {
  if (!response.body) {
    controller.abort();
    if (typeof globalThis.navigator !== "undefined" && globalThis.navigator.product === "ReactNative") {
      throw new AnthropicError(`The default react-native fetch implementation does not support streaming. Please use expo/fetch: https://docs.expo.dev/versions/latest/sdk/expo/#expofetch-api`);
    }
    throw new AnthropicError(`Attempted to iterate over a response with no body`);
  }
  const sseDecoder = new SSEDecoder();
  const lineDecoder = new LineDecoder();
  const iter = ReadableStreamToAsyncIterable(response.body);
  for await (const sseChunk of iterSSEChunks(iter)) {
    for (const line of lineDecoder.decode(sseChunk)) {
      const sse = sseDecoder.decode(line);
      if (sse)
        yield sse;
    }
  }
  for (const line of lineDecoder.flush()) {
    const sse = sseDecoder.decode(line);
    if (sse)
      yield sse;
  }
}
async function* iterSSEChunks(iterator) {
  let data = new Uint8Array();
  for await (const chunk of iterator) {
    if (chunk == null) {
      continue;
    }
    const binaryChunk = chunk instanceof ArrayBuffer ? new Uint8Array(chunk) : typeof chunk === "string" ? encodeUTF8(chunk) : chunk;
    let newData = new Uint8Array(data.length + binaryChunk.length);
    newData.set(data);
    newData.set(binaryChunk, data.length);
    data = newData;
    let patternIndex;
    while ((patternIndex = findDoubleNewlineIndex(data)) !== -1) {
      yield data.slice(0, patternIndex);
      data = data.slice(patternIndex);
    }
  }
  if (data.length > 0) {
    yield data;
  }
}
var SSEDecoder = class {
  constructor() {
    this.event = null;
    this.data = [];
    this.chunks = [];
  }
  decode(line) {
    if (line.endsWith("\r")) {
      line = line.substring(0, line.length - 1);
    }
    if (!line) {
      if (!this.event && !this.data.length)
        return null;
      const sse = {
        event: this.event,
        data: this.data.join("\n"),
        raw: this.chunks
      };
      this.event = null;
      this.data = [];
      this.chunks = [];
      return sse;
    }
    this.chunks.push(line);
    if (line.startsWith(":")) {
      return null;
    }
    let [fieldname, _, value] = partition(line, ":");
    if (value.startsWith(" ")) {
      value = value.substring(1);
    }
    if (fieldname === "event") {
      this.event = value;
    } else if (fieldname === "data") {
      this.data.push(value);
    }
    return null;
  }
};
function partition(str, delimiter) {
  const index = str.indexOf(delimiter);
  if (index !== -1) {
    return [str.substring(0, index), delimiter, str.substring(index + delimiter.length)];
  }
  return [str, "", ""];
}

// node_modules/@anthropic-ai/sdk/internal/parse.mjs
async function defaultParseResponse(client, props) {
  const { response, requestLogID, retryOfRequestLogID, startTime } = props;
  const body = await (async () => {
    if (props.options.stream) {
      loggerFor(client).debug("response", response.status, response.url, response.headers, response.body);
      if (props.options.__streamClass) {
        return props.options.__streamClass.fromSSEResponse(response, props.controller);
      }
      return Stream.fromSSEResponse(response, props.controller);
    }
    if (response.status === 204) {
      return null;
    }
    if (props.options.__binaryResponse) {
      return response;
    }
    const contentType = response.headers.get("content-type");
    const mediaType = contentType?.split(";")[0]?.trim();
    const isJSON = mediaType?.includes("application/json") || mediaType?.endsWith("+json");
    if (isJSON) {
      const contentLength = response.headers.get("content-length");
      if (contentLength === "0") {
        return void 0;
      }
      const json = await response.json();
      return addRequestID(json, response);
    }
    const text = await response.text();
    return text;
  })();
  loggerFor(client).debug(`[${requestLogID}] response parsed`, formatRequestDetails({
    retryOfRequestLogID,
    url: response.url,
    status: response.status,
    body,
    durationMs: Date.now() - startTime
  }));
  return body;
}
function addRequestID(value, response) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return value;
  }
  return Object.defineProperty(value, "_request_id", {
    value: response.headers.get("request-id"),
    enumerable: false
  });
}

// node_modules/@anthropic-ai/sdk/core/api-promise.mjs
var _APIPromise_client;
var APIPromise = class _APIPromise extends Promise {
  constructor(client, responsePromise, parseResponse = defaultParseResponse) {
    super((resolve) => {
      resolve(null);
    });
    this.responsePromise = responsePromise;
    this.parseResponse = parseResponse;
    _APIPromise_client.set(this, void 0);
    __classPrivateFieldSet(this, _APIPromise_client, client, "f");
  }
  _thenUnwrap(transform) {
    return new _APIPromise(__classPrivateFieldGet(this, _APIPromise_client, "f"), this.responsePromise, async (client, props) => addRequestID(transform(await this.parseResponse(client, props), props), props.response));
  }
  /**
   * Gets the raw `Response` instance instead of parsing the response
   * data.
   *
   * If you want to parse the response body but still get the `Response`
   * instance, you can use {@link withResponse()}.
   *
   * 👋 Getting the wrong TypeScript type for `Response`?
   * Try setting `"moduleResolution": "NodeNext"` or add `"lib": ["DOM"]`
   * to your `tsconfig.json`.
   */
  asResponse() {
    return this.responsePromise.then((p) => p.response);
  }
  /**
   * Gets the parsed response data, the raw `Response` instance and the ID of the request,
   * returned via the `request-id` header which is useful for debugging requests and resporting
   * issues to Anthropic.
   *
   * If you just want to get the raw `Response` instance without parsing it,
   * you can use {@link asResponse()}.
   *
   * 👋 Getting the wrong TypeScript type for `Response`?
   * Try setting `"moduleResolution": "NodeNext"` or add `"lib": ["DOM"]`
   * to your `tsconfig.json`.
   */
  async withResponse() {
    const [data, response] = await Promise.all([this.parse(), this.asResponse()]);
    return { data, response, request_id: response.headers.get("request-id") };
  }
  parse() {
    if (!this.parsedPromise) {
      this.parsedPromise = this.responsePromise.then((data) => this.parseResponse(__classPrivateFieldGet(this, _APIPromise_client, "f"), data));
    }
    return this.parsedPromise;
  }
  then(onfulfilled, onrejected) {
    return this.parse().then(onfulfilled, onrejected);
  }
  catch(onrejected) {
    return this.parse().catch(onrejected);
  }
  finally(onfinally) {
    return this.parse().finally(onfinally);
  }
};
_APIPromise_client = /* @__PURE__ */ new WeakMap();

// node_modules/@anthropic-ai/sdk/core/pagination.mjs
var _AbstractPage_client;
var AbstractPage = class {
  constructor(client, response, body, options) {
    _AbstractPage_client.set(this, void 0);
    __classPrivateFieldSet(this, _AbstractPage_client, client, "f");
    this.options = options;
    this.response = response;
    this.body = body;
  }
  hasNextPage() {
    const items = this.getPaginatedItems();
    if (!items.length)
      return false;
    return this.nextPageRequestOptions() != null;
  }
  async getNextPage() {
    const nextOptions = this.nextPageRequestOptions();
    if (!nextOptions) {
      throw new AnthropicError("No next page expected; please check `.hasNextPage()` before calling `.getNextPage()`.");
    }
    return await __classPrivateFieldGet(this, _AbstractPage_client, "f").requestAPIList(this.constructor, nextOptions);
  }
  async *iterPages() {
    let page = this;
    yield page;
    while (page.hasNextPage()) {
      page = await page.getNextPage();
      yield page;
    }
  }
  async *[(_AbstractPage_client = /* @__PURE__ */ new WeakMap(), Symbol.asyncIterator)]() {
    for await (const page of this.iterPages()) {
      for (const item of page.getPaginatedItems()) {
        yield item;
      }
    }
  }
};
var PagePromise = class extends APIPromise {
  constructor(client, request, Page2) {
    super(client, request, async (client2, props) => new Page2(client2, props.response, await defaultParseResponse(client2, props), props.options));
  }
  /**
   * Allow auto-paginating iteration on an unawaited list call, eg:
   *
   *    for await (const item of client.items.list()) {
   *      console.log(item)
   *    }
   */
  async *[Symbol.asyncIterator]() {
    const page = await this;
    for await (const item of page) {
      yield item;
    }
  }
};
var Page = class extends AbstractPage {
  constructor(client, response, body, options) {
    super(client, response, body, options);
    this.data = body.data || [];
    this.has_more = body.has_more || false;
    this.first_id = body.first_id || null;
    this.last_id = body.last_id || null;
  }
  getPaginatedItems() {
    return this.data ?? [];
  }
  hasNextPage() {
    if (this.has_more === false) {
      return false;
    }
    return super.hasNextPage();
  }
  nextPageRequestOptions() {
    if (this.options.query?.["before_id"]) {
      const first_id = this.first_id;
      if (!first_id) {
        return null;
      }
      return {
        ...this.options,
        query: {
          ...maybeObj(this.options.query),
          before_id: first_id
        }
      };
    }
    const cursor = this.last_id;
    if (!cursor) {
      return null;
    }
    return {
      ...this.options,
      query: {
        ...maybeObj(this.options.query),
        after_id: cursor
      }
    };
  }
};
var PageCursor = class extends AbstractPage {
  constructor(client, response, body, options) {
    super(client, response, body, options);
    this.data = body.data || [];
    this.has_more = body.has_more || false;
    this.next_page = body.next_page || null;
  }
  getPaginatedItems() {
    return this.data ?? [];
  }
  hasNextPage() {
    if (this.has_more === false) {
      return false;
    }
    return super.hasNextPage();
  }
  nextPageRequestOptions() {
    const cursor = this.next_page;
    if (!cursor) {
      return null;
    }
    return {
      ...this.options,
      query: {
        ...maybeObj(this.options.query),
        page: cursor
      }
    };
  }
};

// node_modules/@anthropic-ai/sdk/internal/uploads.mjs
var checkFileSupport = () => {
  if (typeof File === "undefined") {
    const { process } = globalThis;
    const isOldNode = typeof process?.versions?.node === "string" && parseInt(process.versions.node.split(".")) < 20;
    throw new Error("`File` is not defined as a global, which is required for file uploads." + (isOldNode ? " Update to Node 20 LTS or newer, or set `globalThis.File` to `import('node:buffer').File`." : ""));
  }
};
function makeFile(fileBits, fileName, options) {
  checkFileSupport();
  return new File(fileBits, fileName ?? "unknown_file", options);
}
function getName(value, stripPath) {
  const val = typeof value === "object" && value !== null && ("name" in value && value.name && String(value.name) || "url" in value && value.url && String(value.url) || "filename" in value && value.filename && String(value.filename) || "path" in value && value.path && String(value.path)) || "";
  return stripPath ? val.split(/[\\/]/).pop() || void 0 : val;
}
var isAsyncIterable = (value) => value != null && typeof value === "object" && typeof value[Symbol.asyncIterator] === "function";
var multipartFormRequestOptions = async (opts, fetch2, stripFilenames = true) => {
  return { ...opts, body: await createForm(opts.body, fetch2, stripFilenames) };
};
var supportsFormDataMap = /* @__PURE__ */ new WeakMap();
function supportsFormData(fetchObject) {
  const fetch2 = typeof fetchObject === "function" ? fetchObject : fetchObject.fetch;
  const cached = supportsFormDataMap.get(fetch2);
  if (cached)
    return cached;
  const promise = (async () => {
    try {
      const FetchResponse = "Response" in fetch2 ? fetch2.Response : (await fetch2("data:,")).constructor;
      const data = new FormData();
      if (data.toString() === await new FetchResponse(data).text()) {
        return false;
      }
      return true;
    } catch {
      return true;
    }
  })();
  supportsFormDataMap.set(fetch2, promise);
  return promise;
}
var createForm = async (body, fetch2, stripFilenames = true) => {
  if (!await supportsFormData(fetch2)) {
    throw new TypeError("The provided fetch function does not support file uploads with the current global FormData class.");
  }
  const form = new FormData();
  await Promise.all(Object.entries(body || {}).map(([key, value]) => addFormValue(form, key, value, stripFilenames)));
  return form;
};
var isNamedBlob = (value) => value instanceof Blob && "name" in value;
var addFormValue = async (form, key, value, stripFilenames) => {
  if (value === void 0)
    return;
  if (value == null) {
    throw new TypeError(`Received null for "${key}"; to pass null in FormData, you must use the string 'null'`);
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    form.append(key, String(value));
  } else if (value instanceof Response) {
    let options = {};
    const contentType = value.headers.get("Content-Type");
    if (contentType) {
      options = { type: contentType };
    }
    form.append(key, makeFile([await value.blob()], getName(value, stripFilenames), options));
  } else if (isAsyncIterable(value)) {
    form.append(key, makeFile([await new Response(ReadableStreamFrom(value)).blob()], getName(value, stripFilenames)));
  } else if (isNamedBlob(value)) {
    form.append(key, makeFile([value], getName(value, stripFilenames), { type: value.type }));
  } else if (Array.isArray(value)) {
    await Promise.all(value.map((entry) => addFormValue(form, key + "[]", entry, stripFilenames)));
  } else if (typeof value === "object") {
    await Promise.all(Object.entries(value).map(([name, prop]) => addFormValue(form, `${key}[${name}]`, prop, stripFilenames)));
  } else {
    throw new TypeError(`Invalid value given to form, expected a string, number, boolean, object, Array, File or Blob but got ${value} instead`);
  }
};

// node_modules/@anthropic-ai/sdk/internal/to-file.mjs
var isBlobLike = (value) => value != null && typeof value === "object" && typeof value.size === "number" && typeof value.type === "string" && typeof value.text === "function" && typeof value.slice === "function" && typeof value.arrayBuffer === "function";
var isFileLike = (value) => value != null && typeof value === "object" && typeof value.name === "string" && typeof value.lastModified === "number" && isBlobLike(value);
var isResponseLike = (value) => value != null && typeof value === "object" && typeof value.url === "string" && typeof value.blob === "function";
async function toFile(value, name, options) {
  checkFileSupport();
  value = await value;
  name || (name = getName(value, true));
  if (isFileLike(value)) {
    if (value instanceof File && name == null && options == null) {
      return value;
    }
    return makeFile([await value.arrayBuffer()], name ?? value.name, {
      type: value.type,
      lastModified: value.lastModified,
      ...options
    });
  }
  if (isResponseLike(value)) {
    const blob = await value.blob();
    name || (name = new URL(value.url).pathname.split(/[\\/]/).pop());
    return makeFile(await getBytes(blob), name, options);
  }
  const parts = await getBytes(value);
  if (!options?.type) {
    const type = parts.find((part) => typeof part === "object" && "type" in part && part.type);
    if (typeof type === "string") {
      options = { ...options, type };
    }
  }
  return makeFile(parts, name, options);
}
async function getBytes(value) {
  let parts = [];
  if (typeof value === "string" || ArrayBuffer.isView(value) || // includes Uint8Array, Buffer, etc.
  value instanceof ArrayBuffer) {
    parts.push(value);
  } else if (isBlobLike(value)) {
    parts.push(value instanceof Blob ? value : await value.arrayBuffer());
  } else if (isAsyncIterable(value)) {
    for await (const chunk of value) {
      parts.push(...await getBytes(chunk));
    }
  } else {
    const constructor = value?.constructor?.name;
    throw new Error(`Unexpected data type: ${typeof value}${constructor ? `; constructor: ${constructor}` : ""}${propsForError(value)}`);
  }
  return parts;
}
function propsForError(value) {
  if (typeof value !== "object" || value === null)
    return "";
  const props = Object.getOwnPropertyNames(value);
  return `; props: [${props.map((p) => `"${p}"`).join(", ")}]`;
}

// node_modules/@anthropic-ai/sdk/core/resource.mjs
var APIResource = class {
  constructor(client) {
    this._client = client;
  }
};

// node_modules/@anthropic-ai/sdk/internal/headers.mjs
var brand_privateNullableHeaders = Symbol.for("brand.privateNullableHeaders");
function* iterateHeaders(headers) {
  if (!headers)
    return;
  if (brand_privateNullableHeaders in headers) {
    const { values, nulls } = headers;
    yield* values.entries();
    for (const name of nulls) {
      yield [name, null];
    }
    return;
  }
  let shouldClear = false;
  let iter;
  if (headers instanceof Headers) {
    iter = headers.entries();
  } else if (isReadonlyArray(headers)) {
    iter = headers;
  } else {
    shouldClear = true;
    iter = Object.entries(headers ?? {});
  }
  for (let row of iter) {
    const name = row[0];
    if (typeof name !== "string")
      throw new TypeError("expected header name to be a string");
    const values = isReadonlyArray(row[1]) ? row[1] : [row[1]];
    let didClear = false;
    for (const value of values) {
      if (value === void 0)
        continue;
      if (shouldClear && !didClear) {
        didClear = true;
        yield [name, null];
      }
      yield [name, value];
    }
  }
}
var buildHeaders = (newHeaders) => {
  const targetHeaders = new Headers();
  const nullHeaders = /* @__PURE__ */ new Set();
  for (const headers of newHeaders) {
    const seenHeaders = /* @__PURE__ */ new Set();
    for (const [name, value] of iterateHeaders(headers)) {
      const lowerName = name.toLowerCase();
      if (!seenHeaders.has(lowerName)) {
        targetHeaders.delete(name);
        seenHeaders.add(lowerName);
      }
      if (value === null) {
        targetHeaders.delete(name);
        nullHeaders.add(lowerName);
      } else {
        targetHeaders.append(name, value);
        nullHeaders.delete(lowerName);
      }
    }
  }
  return { [brand_privateNullableHeaders]: true, values: targetHeaders, nulls: nullHeaders };
};

// node_modules/@anthropic-ai/sdk/lib/stainless-helper-header.mjs
var SDK_HELPER_SYMBOL = Symbol("anthropic.sdk.stainlessHelper");
function wasCreatedByStainlessHelper(value) {
  return typeof value === "object" && value !== null && SDK_HELPER_SYMBOL in value;
}
function collectStainlessHelpers(tools, messages) {
  const helpers = /* @__PURE__ */ new Set();
  if (tools) {
    for (const tool of tools) {
      if (wasCreatedByStainlessHelper(tool)) {
        helpers.add(tool[SDK_HELPER_SYMBOL]);
      }
    }
  }
  if (messages) {
    for (const message of messages) {
      if (wasCreatedByStainlessHelper(message)) {
        helpers.add(message[SDK_HELPER_SYMBOL]);
      }
      if (Array.isArray(message.content)) {
        for (const block of message.content) {
          if (wasCreatedByStainlessHelper(block)) {
            helpers.add(block[SDK_HELPER_SYMBOL]);
          }
        }
      }
    }
  }
  return Array.from(helpers);
}
function stainlessHelperHeader(tools, messages) {
  const helpers = collectStainlessHelpers(tools, messages);
  if (helpers.length === 0)
    return {};
  return { "x-stainless-helper": helpers.join(", ") };
}
function stainlessHelperHeaderFromFile(file) {
  if (wasCreatedByStainlessHelper(file)) {
    return { "x-stainless-helper": file[SDK_HELPER_SYMBOL] };
  }
  return {};
}

// node_modules/@anthropic-ai/sdk/internal/utils/path.mjs
function encodeURIPath(str) {
  return str.replace(/[^A-Za-z0-9\-._~!$&'()*+,;=:@]+/g, encodeURIComponent);
}
var EMPTY = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.create(null));
var createPathTagFunction = (pathEncoder = encodeURIPath) => function path7(statics, ...params) {
  if (statics.length === 1)
    return statics[0];
  let postPath = false;
  const invalidSegments = [];
  const path8 = statics.reduce((previousValue, currentValue, index) => {
    if (/[?#]/.test(currentValue)) {
      postPath = true;
    }
    const value = params[index];
    let encoded = (postPath ? encodeURIComponent : pathEncoder)("" + value);
    if (index !== params.length && (value == null || typeof value === "object" && // handle values from other realms
    value.toString === Object.getPrototypeOf(Object.getPrototypeOf(value.hasOwnProperty ?? EMPTY) ?? EMPTY)?.toString)) {
      encoded = value + "";
      invalidSegments.push({
        start: previousValue.length + currentValue.length,
        length: encoded.length,
        error: `Value of type ${Object.prototype.toString.call(value).slice(8, -1)} is not a valid path parameter`
      });
    }
    return previousValue + currentValue + (index === params.length ? "" : encoded);
  }, "");
  const pathOnly = path8.split(/[?#]/, 1)[0];
  const invalidSegmentPattern = /(?<=^|\/)(?:\.|%2e){1,2}(?=\/|$)/gi;
  let match;
  while ((match = invalidSegmentPattern.exec(pathOnly)) !== null) {
    invalidSegments.push({
      start: match.index,
      length: match[0].length,
      error: `Value "${match[0]}" can't be safely passed as a path parameter`
    });
  }
  invalidSegments.sort((a, b) => a.start - b.start);
  if (invalidSegments.length > 0) {
    let lastEnd = 0;
    const underline = invalidSegments.reduce((acc, segment) => {
      const spaces = " ".repeat(segment.start - lastEnd);
      const arrows = "^".repeat(segment.length);
      lastEnd = segment.start + segment.length;
      return acc + spaces + arrows;
    }, "");
    throw new AnthropicError(`Path parameters result in path with invalid segments:
${invalidSegments.map((e) => e.error).join("\n")}
${path8}
${underline}`);
  }
  return path8;
};
var path4 = /* @__PURE__ */ createPathTagFunction(encodeURIPath);

// node_modules/@anthropic-ai/sdk/resources/beta/files.mjs
var Files = class extends APIResource {
  /**
   * List Files
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const fileMetadata of client.beta.files.list()) {
   *   // ...
   * }
   * ```
   */
  list(params = {}, options) {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList("/v1/files", Page, {
      query,
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "files-api-2025-04-14"].toString() },
        options?.headers
      ])
    });
  }
  /**
   * Delete File
   *
   * @example
   * ```ts
   * const deletedFile = await client.beta.files.delete(
   *   'file_id',
   * );
   * ```
   */
  delete(fileID, params = {}, options) {
    const { betas } = params ?? {};
    return this._client.delete(path4`/v1/files/${fileID}`, {
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "files-api-2025-04-14"].toString() },
        options?.headers
      ])
    });
  }
  /**
   * Download File
   *
   * @example
   * ```ts
   * const response = await client.beta.files.download(
   *   'file_id',
   * );
   *
   * const content = await response.blob();
   * console.log(content);
   * ```
   */
  download(fileID, params = {}, options) {
    const { betas } = params ?? {};
    return this._client.get(path4`/v1/files/${fileID}/content`, {
      ...options,
      headers: buildHeaders([
        {
          "anthropic-beta": [...betas ?? [], "files-api-2025-04-14"].toString(),
          Accept: "application/binary"
        },
        options?.headers
      ]),
      __binaryResponse: true
    });
  }
  /**
   * Get File Metadata
   *
   * @example
   * ```ts
   * const fileMetadata =
   *   await client.beta.files.retrieveMetadata('file_id');
   * ```
   */
  retrieveMetadata(fileID, params = {}, options) {
    const { betas } = params ?? {};
    return this._client.get(path4`/v1/files/${fileID}`, {
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "files-api-2025-04-14"].toString() },
        options?.headers
      ])
    });
  }
  /**
   * Upload File
   *
   * @example
   * ```ts
   * const fileMetadata = await client.beta.files.upload({
   *   file: fs.createReadStream('path/to/file'),
   * });
   * ```
   */
  upload(params, options) {
    const { betas, ...body } = params;
    return this._client.post("/v1/files", multipartFormRequestOptions({
      body,
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "files-api-2025-04-14"].toString() },
        stainlessHelperHeaderFromFile(body.file),
        options?.headers
      ])
    }, this._client));
  }
};

// node_modules/@anthropic-ai/sdk/resources/beta/models.mjs
var Models = class extends APIResource {
  /**
   * Get a specific model.
   *
   * The Models API response can be used to determine information about a specific
   * model or resolve a model alias to a model ID.
   *
   * @example
   * ```ts
   * const betaModelInfo = await client.beta.models.retrieve(
   *   'model_id',
   * );
   * ```
   */
  retrieve(modelID, params = {}, options) {
    const { betas } = params ?? {};
    return this._client.get(path4`/v1/models/${modelID}?beta=true`, {
      ...options,
      headers: buildHeaders([
        { ...betas?.toString() != null ? { "anthropic-beta": betas?.toString() } : void 0 },
        options?.headers
      ])
    });
  }
  /**
   * List available models.
   *
   * The Models API response can be used to determine which models are available for
   * use in the API. More recently released models are listed first.
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaModelInfo of client.beta.models.list()) {
   *   // ...
   * }
   * ```
   */
  list(params = {}, options) {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList("/v1/models?beta=true", Page, {
      query,
      ...options,
      headers: buildHeaders([
        { ...betas?.toString() != null ? { "anthropic-beta": betas?.toString() } : void 0 },
        options?.headers
      ])
    });
  }
};

// node_modules/@anthropic-ai/sdk/internal/constants.mjs
var MODEL_NONSTREAMING_TOKENS = {
  "claude-opus-4-20250514": 8192,
  "claude-opus-4-0": 8192,
  "claude-4-opus-20250514": 8192,
  "anthropic.claude-opus-4-20250514-v1:0": 8192,
  "claude-opus-4@20250514": 8192,
  "claude-opus-4-1-20250805": 8192,
  "anthropic.claude-opus-4-1-20250805-v1:0": 8192,
  "claude-opus-4-1@20250805": 8192
};

// node_modules/@anthropic-ai/sdk/lib/beta-parser.mjs
function getOutputFormat(params) {
  return params?.output_format ?? params?.output_config?.format;
}
function maybeParseBetaMessage(message, params, opts) {
  const outputFormat = getOutputFormat(params);
  if (!params || !("parse" in (outputFormat ?? {}))) {
    return {
      ...message,
      content: message.content.map((block) => {
        if (block.type === "text") {
          const parsedBlock = Object.defineProperty({ ...block }, "parsed_output", {
            value: null,
            enumerable: false
          });
          return Object.defineProperty(parsedBlock, "parsed", {
            get() {
              opts.logger.warn("The `parsed` property on `text` blocks is deprecated, please use `parsed_output` instead.");
              return null;
            },
            enumerable: false
          });
        }
        return block;
      }),
      parsed_output: null
    };
  }
  return parseBetaMessage(message, params, opts);
}
function parseBetaMessage(message, params, opts) {
  let firstParsedOutput = null;
  const content = message.content.map((block) => {
    if (block.type === "text") {
      const parsedOutput = parseBetaOutputFormat(params, block.text);
      if (firstParsedOutput === null) {
        firstParsedOutput = parsedOutput;
      }
      const parsedBlock = Object.defineProperty({ ...block }, "parsed_output", {
        value: parsedOutput,
        enumerable: false
      });
      return Object.defineProperty(parsedBlock, "parsed", {
        get() {
          opts.logger.warn("The `parsed` property on `text` blocks is deprecated, please use `parsed_output` instead.");
          return parsedOutput;
        },
        enumerable: false
      });
    }
    return block;
  });
  return {
    ...message,
    content,
    parsed_output: firstParsedOutput
  };
}
function parseBetaOutputFormat(params, content) {
  const outputFormat = getOutputFormat(params);
  if (outputFormat?.type !== "json_schema") {
    return null;
  }
  try {
    if ("parse" in outputFormat) {
      return outputFormat.parse(content);
    }
    return JSON.parse(content);
  } catch (error) {
    throw new AnthropicError(`Failed to parse structured output: ${error}`);
  }
}

// node_modules/@anthropic-ai/sdk/_vendor/partial-json-parser/parser.mjs
var tokenize = (input) => {
  let current = 0;
  let tokens = [];
  while (current < input.length) {
    let char = input[current];
    if (char === "\\") {
      current++;
      continue;
    }
    if (char === "{") {
      tokens.push({
        type: "brace",
        value: "{"
      });
      current++;
      continue;
    }
    if (char === "}") {
      tokens.push({
        type: "brace",
        value: "}"
      });
      current++;
      continue;
    }
    if (char === "[") {
      tokens.push({
        type: "paren",
        value: "["
      });
      current++;
      continue;
    }
    if (char === "]") {
      tokens.push({
        type: "paren",
        value: "]"
      });
      current++;
      continue;
    }
    if (char === ":") {
      tokens.push({
        type: "separator",
        value: ":"
      });
      current++;
      continue;
    }
    if (char === ",") {
      tokens.push({
        type: "delimiter",
        value: ","
      });
      current++;
      continue;
    }
    if (char === '"') {
      let value = "";
      let danglingQuote = false;
      char = input[++current];
      while (char !== '"') {
        if (current === input.length) {
          danglingQuote = true;
          break;
        }
        if (char === "\\") {
          current++;
          if (current === input.length) {
            danglingQuote = true;
            break;
          }
          value += char + input[current];
          char = input[++current];
        } else {
          value += char;
          char = input[++current];
        }
      }
      char = input[++current];
      if (!danglingQuote) {
        tokens.push({
          type: "string",
          value
        });
      }
      continue;
    }
    let WHITESPACE = /\s/;
    if (char && WHITESPACE.test(char)) {
      current++;
      continue;
    }
    let NUMBERS = /[0-9]/;
    if (char && NUMBERS.test(char) || char === "-" || char === ".") {
      let value = "";
      if (char === "-") {
        value += char;
        char = input[++current];
      }
      while (char && NUMBERS.test(char) || char === ".") {
        value += char;
        char = input[++current];
      }
      tokens.push({
        type: "number",
        value
      });
      continue;
    }
    let LETTERS = /[a-z]/i;
    if (char && LETTERS.test(char)) {
      let value = "";
      while (char && LETTERS.test(char)) {
        if (current === input.length) {
          break;
        }
        value += char;
        char = input[++current];
      }
      if (value == "true" || value == "false" || value === "null") {
        tokens.push({
          type: "name",
          value
        });
      } else {
        current++;
        continue;
      }
      continue;
    }
    current++;
  }
  return tokens;
};
var strip = (tokens) => {
  if (tokens.length === 0) {
    return tokens;
  }
  let lastToken = tokens[tokens.length - 1];
  switch (lastToken.type) {
    case "separator":
      tokens = tokens.slice(0, tokens.length - 1);
      return strip(tokens);
      break;
    case "number":
      let lastCharacterOfLastToken = lastToken.value[lastToken.value.length - 1];
      if (lastCharacterOfLastToken === "." || lastCharacterOfLastToken === "-") {
        tokens = tokens.slice(0, tokens.length - 1);
        return strip(tokens);
      }
    case "string":
      let tokenBeforeTheLastToken = tokens[tokens.length - 2];
      if (tokenBeforeTheLastToken?.type === "delimiter") {
        tokens = tokens.slice(0, tokens.length - 1);
        return strip(tokens);
      } else if (tokenBeforeTheLastToken?.type === "brace" && tokenBeforeTheLastToken.value === "{") {
        tokens = tokens.slice(0, tokens.length - 1);
        return strip(tokens);
      }
      break;
    case "delimiter":
      tokens = tokens.slice(0, tokens.length - 1);
      return strip(tokens);
      break;
  }
  return tokens;
};
var unstrip = (tokens) => {
  let tail = [];
  tokens.map((token) => {
    if (token.type === "brace") {
      if (token.value === "{") {
        tail.push("}");
      } else {
        tail.splice(tail.lastIndexOf("}"), 1);
      }
    }
    if (token.type === "paren") {
      if (token.value === "[") {
        tail.push("]");
      } else {
        tail.splice(tail.lastIndexOf("]"), 1);
      }
    }
  });
  if (tail.length > 0) {
    tail.reverse().map((item) => {
      if (item === "}") {
        tokens.push({
          type: "brace",
          value: "}"
        });
      } else if (item === "]") {
        tokens.push({
          type: "paren",
          value: "]"
        });
      }
    });
  }
  return tokens;
};
var generate = (tokens) => {
  let output = "";
  tokens.map((token) => {
    switch (token.type) {
      case "string":
        output += '"' + token.value + '"';
        break;
      default:
        output += token.value;
        break;
    }
  });
  return output;
};
var partialParse = (input) => JSON.parse(generate(unstrip(strip(tokenize(input)))));

// node_modules/@anthropic-ai/sdk/lib/BetaMessageStream.mjs
var _BetaMessageStream_instances;
var _BetaMessageStream_currentMessageSnapshot;
var _BetaMessageStream_params;
var _BetaMessageStream_connectedPromise;
var _BetaMessageStream_resolveConnectedPromise;
var _BetaMessageStream_rejectConnectedPromise;
var _BetaMessageStream_endPromise;
var _BetaMessageStream_resolveEndPromise;
var _BetaMessageStream_rejectEndPromise;
var _BetaMessageStream_listeners;
var _BetaMessageStream_ended;
var _BetaMessageStream_errored;
var _BetaMessageStream_aborted;
var _BetaMessageStream_catchingPromiseCreated;
var _BetaMessageStream_response;
var _BetaMessageStream_request_id;
var _BetaMessageStream_logger;
var _BetaMessageStream_getFinalMessage;
var _BetaMessageStream_getFinalText;
var _BetaMessageStream_handleError;
var _BetaMessageStream_beginRequest;
var _BetaMessageStream_addStreamEvent;
var _BetaMessageStream_endRequest;
var _BetaMessageStream_accumulateMessage;
var JSON_BUF_PROPERTY = "__json_buf";
function tracksToolInput(content) {
  return content.type === "tool_use" || content.type === "server_tool_use" || content.type === "mcp_tool_use";
}
var BetaMessageStream = class _BetaMessageStream {
  constructor(params, opts) {
    _BetaMessageStream_instances.add(this);
    this.messages = [];
    this.receivedMessages = [];
    _BetaMessageStream_currentMessageSnapshot.set(this, void 0);
    _BetaMessageStream_params.set(this, null);
    this.controller = new AbortController();
    _BetaMessageStream_connectedPromise.set(this, void 0);
    _BetaMessageStream_resolveConnectedPromise.set(this, () => {
    });
    _BetaMessageStream_rejectConnectedPromise.set(this, () => {
    });
    _BetaMessageStream_endPromise.set(this, void 0);
    _BetaMessageStream_resolveEndPromise.set(this, () => {
    });
    _BetaMessageStream_rejectEndPromise.set(this, () => {
    });
    _BetaMessageStream_listeners.set(this, {});
    _BetaMessageStream_ended.set(this, false);
    _BetaMessageStream_errored.set(this, false);
    _BetaMessageStream_aborted.set(this, false);
    _BetaMessageStream_catchingPromiseCreated.set(this, false);
    _BetaMessageStream_response.set(this, void 0);
    _BetaMessageStream_request_id.set(this, void 0);
    _BetaMessageStream_logger.set(this, void 0);
    _BetaMessageStream_handleError.set(this, (error) => {
      __classPrivateFieldSet(this, _BetaMessageStream_errored, true, "f");
      if (isAbortError(error)) {
        error = new APIUserAbortError();
      }
      if (error instanceof APIUserAbortError) {
        __classPrivateFieldSet(this, _BetaMessageStream_aborted, true, "f");
        return this._emit("abort", error);
      }
      if (error instanceof AnthropicError) {
        return this._emit("error", error);
      }
      if (error instanceof Error) {
        const anthropicError = new AnthropicError(error.message);
        anthropicError.cause = error;
        return this._emit("error", anthropicError);
      }
      return this._emit("error", new AnthropicError(String(error)));
    });
    __classPrivateFieldSet(this, _BetaMessageStream_connectedPromise, new Promise((resolve, reject) => {
      __classPrivateFieldSet(this, _BetaMessageStream_resolveConnectedPromise, resolve, "f");
      __classPrivateFieldSet(this, _BetaMessageStream_rejectConnectedPromise, reject, "f");
    }), "f");
    __classPrivateFieldSet(this, _BetaMessageStream_endPromise, new Promise((resolve, reject) => {
      __classPrivateFieldSet(this, _BetaMessageStream_resolveEndPromise, resolve, "f");
      __classPrivateFieldSet(this, _BetaMessageStream_rejectEndPromise, reject, "f");
    }), "f");
    __classPrivateFieldGet(this, _BetaMessageStream_connectedPromise, "f").catch(() => {
    });
    __classPrivateFieldGet(this, _BetaMessageStream_endPromise, "f").catch(() => {
    });
    __classPrivateFieldSet(this, _BetaMessageStream_params, params, "f");
    __classPrivateFieldSet(this, _BetaMessageStream_logger, opts?.logger ?? console, "f");
  }
  get response() {
    return __classPrivateFieldGet(this, _BetaMessageStream_response, "f");
  }
  get request_id() {
    return __classPrivateFieldGet(this, _BetaMessageStream_request_id, "f");
  }
  /**
   * Returns the `MessageStream` data, the raw `Response` instance and the ID of the request,
   * returned vie the `request-id` header which is useful for debugging requests and resporting
   * issues to Anthropic.
   *
   * This is the same as the `APIPromise.withResponse()` method.
   *
   * This method will raise an error if you created the stream using `MessageStream.fromReadableStream`
   * as no `Response` is available.
   */
  async withResponse() {
    __classPrivateFieldSet(this, _BetaMessageStream_catchingPromiseCreated, true, "f");
    const response = await __classPrivateFieldGet(this, _BetaMessageStream_connectedPromise, "f");
    if (!response) {
      throw new Error("Could not resolve a `Response` object");
    }
    return {
      data: this,
      response,
      request_id: response.headers.get("request-id")
    };
  }
  /**
   * Intended for use on the frontend, consuming a stream produced with
   * `.toReadableStream()` on the backend.
   *
   * Note that messages sent to the model do not appear in `.on('message')`
   * in this context.
   */
  static fromReadableStream(stream) {
    const runner = new _BetaMessageStream(null);
    runner._run(() => runner._fromReadableStream(stream));
    return runner;
  }
  static createMessage(messages, params, options, { logger } = {}) {
    const runner = new _BetaMessageStream(params, { logger });
    for (const message of params.messages) {
      runner._addMessageParam(message);
    }
    __classPrivateFieldSet(runner, _BetaMessageStream_params, { ...params, stream: true }, "f");
    runner._run(() => runner._createMessage(messages, { ...params, stream: true }, { ...options, headers: { ...options?.headers, "X-Stainless-Helper-Method": "stream" } }));
    return runner;
  }
  _run(executor) {
    executor().then(() => {
      this._emitFinal();
      this._emit("end");
    }, __classPrivateFieldGet(this, _BetaMessageStream_handleError, "f"));
  }
  _addMessageParam(message) {
    this.messages.push(message);
  }
  _addMessage(message, emit = true) {
    this.receivedMessages.push(message);
    if (emit) {
      this._emit("message", message);
    }
  }
  async _createMessage(messages, params, options) {
    const signal = options?.signal;
    let abortHandler;
    if (signal) {
      if (signal.aborted)
        this.controller.abort();
      abortHandler = this.controller.abort.bind(this.controller);
      signal.addEventListener("abort", abortHandler);
    }
    try {
      __classPrivateFieldGet(this, _BetaMessageStream_instances, "m", _BetaMessageStream_beginRequest).call(this);
      const { response, data: stream } = await messages.create({ ...params, stream: true }, { ...options, signal: this.controller.signal }).withResponse();
      this._connected(response);
      for await (const event of stream) {
        __classPrivateFieldGet(this, _BetaMessageStream_instances, "m", _BetaMessageStream_addStreamEvent).call(this, event);
      }
      if (stream.controller.signal?.aborted) {
        throw new APIUserAbortError();
      }
      __classPrivateFieldGet(this, _BetaMessageStream_instances, "m", _BetaMessageStream_endRequest).call(this);
    } finally {
      if (signal && abortHandler) {
        signal.removeEventListener("abort", abortHandler);
      }
    }
  }
  _connected(response) {
    if (this.ended)
      return;
    __classPrivateFieldSet(this, _BetaMessageStream_response, response, "f");
    __classPrivateFieldSet(this, _BetaMessageStream_request_id, response?.headers.get("request-id"), "f");
    __classPrivateFieldGet(this, _BetaMessageStream_resolveConnectedPromise, "f").call(this, response);
    this._emit("connect");
  }
  get ended() {
    return __classPrivateFieldGet(this, _BetaMessageStream_ended, "f");
  }
  get errored() {
    return __classPrivateFieldGet(this, _BetaMessageStream_errored, "f");
  }
  get aborted() {
    return __classPrivateFieldGet(this, _BetaMessageStream_aborted, "f");
  }
  abort() {
    this.controller.abort();
  }
  /**
   * Adds the listener function to the end of the listeners array for the event.
   * No checks are made to see if the listener has already been added. Multiple calls passing
   * the same combination of event and listener will result in the listener being added, and
   * called, multiple times.
   * @returns this MessageStream, so that calls can be chained
   */
  on(event, listener) {
    const listeners = __classPrivateFieldGet(this, _BetaMessageStream_listeners, "f")[event] || (__classPrivateFieldGet(this, _BetaMessageStream_listeners, "f")[event] = []);
    listeners.push({ listener });
    return this;
  }
  /**
   * Removes the specified listener from the listener array for the event.
   * off() will remove, at most, one instance of a listener from the listener array. If any single
   * listener has been added multiple times to the listener array for the specified event, then
   * off() must be called multiple times to remove each instance.
   * @returns this MessageStream, so that calls can be chained
   */
  off(event, listener) {
    const listeners = __classPrivateFieldGet(this, _BetaMessageStream_listeners, "f")[event];
    if (!listeners)
      return this;
    const index = listeners.findIndex((l) => l.listener === listener);
    if (index >= 0)
      listeners.splice(index, 1);
    return this;
  }
  /**
   * Adds a one-time listener function for the event. The next time the event is triggered,
   * this listener is removed and then invoked.
   * @returns this MessageStream, so that calls can be chained
   */
  once(event, listener) {
    const listeners = __classPrivateFieldGet(this, _BetaMessageStream_listeners, "f")[event] || (__classPrivateFieldGet(this, _BetaMessageStream_listeners, "f")[event] = []);
    listeners.push({ listener, once: true });
    return this;
  }
  /**
   * This is similar to `.once()`, but returns a Promise that resolves the next time
   * the event is triggered, instead of calling a listener callback.
   * @returns a Promise that resolves the next time given event is triggered,
   * or rejects if an error is emitted.  (If you request the 'error' event,
   * returns a promise that resolves with the error).
   *
   * Example:
   *
   *   const message = await stream.emitted('message') // rejects if the stream errors
   */
  emitted(event) {
    return new Promise((resolve, reject) => {
      __classPrivateFieldSet(this, _BetaMessageStream_catchingPromiseCreated, true, "f");
      if (event !== "error")
        this.once("error", reject);
      this.once(event, resolve);
    });
  }
  async done() {
    __classPrivateFieldSet(this, _BetaMessageStream_catchingPromiseCreated, true, "f");
    await __classPrivateFieldGet(this, _BetaMessageStream_endPromise, "f");
  }
  get currentMessage() {
    return __classPrivateFieldGet(this, _BetaMessageStream_currentMessageSnapshot, "f");
  }
  /**
   * @returns a promise that resolves with the the final assistant Message response,
   * or rejects if an error occurred or the stream ended prematurely without producing a Message.
   * If structured outputs were used, this will be a ParsedMessage with a `parsed` field.
   */
  async finalMessage() {
    await this.done();
    return __classPrivateFieldGet(this, _BetaMessageStream_instances, "m", _BetaMessageStream_getFinalMessage).call(this);
  }
  /**
   * @returns a promise that resolves with the the final assistant Message's text response, concatenated
   * together if there are more than one text blocks.
   * Rejects if an error occurred or the stream ended prematurely without producing a Message.
   */
  async finalText() {
    await this.done();
    return __classPrivateFieldGet(this, _BetaMessageStream_instances, "m", _BetaMessageStream_getFinalText).call(this);
  }
  _emit(event, ...args) {
    if (__classPrivateFieldGet(this, _BetaMessageStream_ended, "f"))
      return;
    if (event === "end") {
      __classPrivateFieldSet(this, _BetaMessageStream_ended, true, "f");
      __classPrivateFieldGet(this, _BetaMessageStream_resolveEndPromise, "f").call(this);
    }
    const listeners = __classPrivateFieldGet(this, _BetaMessageStream_listeners, "f")[event];
    if (listeners) {
      __classPrivateFieldGet(this, _BetaMessageStream_listeners, "f")[event] = listeners.filter((l) => !l.once);
      listeners.forEach(({ listener }) => listener(...args));
    }
    if (event === "abort") {
      const error = args[0];
      if (!__classPrivateFieldGet(this, _BetaMessageStream_catchingPromiseCreated, "f") && !listeners?.length) {
        Promise.reject(error);
      }
      __classPrivateFieldGet(this, _BetaMessageStream_rejectConnectedPromise, "f").call(this, error);
      __classPrivateFieldGet(this, _BetaMessageStream_rejectEndPromise, "f").call(this, error);
      this._emit("end");
      return;
    }
    if (event === "error") {
      const error = args[0];
      if (!__classPrivateFieldGet(this, _BetaMessageStream_catchingPromiseCreated, "f") && !listeners?.length) {
        Promise.reject(error);
      }
      __classPrivateFieldGet(this, _BetaMessageStream_rejectConnectedPromise, "f").call(this, error);
      __classPrivateFieldGet(this, _BetaMessageStream_rejectEndPromise, "f").call(this, error);
      this._emit("end");
    }
  }
  _emitFinal() {
    const finalMessage = this.receivedMessages.at(-1);
    if (finalMessage) {
      this._emit("finalMessage", __classPrivateFieldGet(this, _BetaMessageStream_instances, "m", _BetaMessageStream_getFinalMessage).call(this));
    }
  }
  async _fromReadableStream(readableStream, options) {
    const signal = options?.signal;
    let abortHandler;
    if (signal) {
      if (signal.aborted)
        this.controller.abort();
      abortHandler = this.controller.abort.bind(this.controller);
      signal.addEventListener("abort", abortHandler);
    }
    try {
      __classPrivateFieldGet(this, _BetaMessageStream_instances, "m", _BetaMessageStream_beginRequest).call(this);
      this._connected(null);
      const stream = Stream.fromReadableStream(readableStream, this.controller);
      for await (const event of stream) {
        __classPrivateFieldGet(this, _BetaMessageStream_instances, "m", _BetaMessageStream_addStreamEvent).call(this, event);
      }
      if (stream.controller.signal?.aborted) {
        throw new APIUserAbortError();
      }
      __classPrivateFieldGet(this, _BetaMessageStream_instances, "m", _BetaMessageStream_endRequest).call(this);
    } finally {
      if (signal && abortHandler) {
        signal.removeEventListener("abort", abortHandler);
      }
    }
  }
  [(_BetaMessageStream_currentMessageSnapshot = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_params = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_connectedPromise = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_resolveConnectedPromise = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_rejectConnectedPromise = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_endPromise = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_resolveEndPromise = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_rejectEndPromise = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_listeners = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_ended = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_errored = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_aborted = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_catchingPromiseCreated = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_response = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_request_id = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_logger = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_handleError = /* @__PURE__ */ new WeakMap(), _BetaMessageStream_instances = /* @__PURE__ */ new WeakSet(), _BetaMessageStream_getFinalMessage = function _BetaMessageStream_getFinalMessage2() {
    if (this.receivedMessages.length === 0) {
      throw new AnthropicError("stream ended without producing a Message with role=assistant");
    }
    return this.receivedMessages.at(-1);
  }, _BetaMessageStream_getFinalText = function _BetaMessageStream_getFinalText2() {
    if (this.receivedMessages.length === 0) {
      throw new AnthropicError("stream ended without producing a Message with role=assistant");
    }
    const textBlocks = this.receivedMessages.at(-1).content.filter((block) => block.type === "text").map((block) => block.text);
    if (textBlocks.length === 0) {
      throw new AnthropicError("stream ended without producing a content block with type=text");
    }
    return textBlocks.join(" ");
  }, _BetaMessageStream_beginRequest = function _BetaMessageStream_beginRequest2() {
    if (this.ended)
      return;
    __classPrivateFieldSet(this, _BetaMessageStream_currentMessageSnapshot, void 0, "f");
  }, _BetaMessageStream_addStreamEvent = function _BetaMessageStream_addStreamEvent2(event) {
    if (this.ended)
      return;
    const messageSnapshot = __classPrivateFieldGet(this, _BetaMessageStream_instances, "m", _BetaMessageStream_accumulateMessage).call(this, event);
    this._emit("streamEvent", event, messageSnapshot);
    switch (event.type) {
      case "content_block_delta": {
        const content = messageSnapshot.content.at(-1);
        switch (event.delta.type) {
          case "text_delta": {
            if (content.type === "text") {
              this._emit("text", event.delta.text, content.text || "");
            }
            break;
          }
          case "citations_delta": {
            if (content.type === "text") {
              this._emit("citation", event.delta.citation, content.citations ?? []);
            }
            break;
          }
          case "input_json_delta": {
            if (tracksToolInput(content) && content.input) {
              this._emit("inputJson", event.delta.partial_json, content.input);
            }
            break;
          }
          case "thinking_delta": {
            if (content.type === "thinking") {
              this._emit("thinking", event.delta.thinking, content.thinking);
            }
            break;
          }
          case "signature_delta": {
            if (content.type === "thinking") {
              this._emit("signature", content.signature);
            }
            break;
          }
          case "compaction_delta": {
            if (content.type === "compaction" && content.content) {
              this._emit("compaction", content.content);
            }
            break;
          }
          default:
            checkNever(event.delta);
        }
        break;
      }
      case "message_stop": {
        this._addMessageParam(messageSnapshot);
        this._addMessage(maybeParseBetaMessage(messageSnapshot, __classPrivateFieldGet(this, _BetaMessageStream_params, "f"), { logger: __classPrivateFieldGet(this, _BetaMessageStream_logger, "f") }), true);
        break;
      }
      case "content_block_stop": {
        this._emit("contentBlock", messageSnapshot.content.at(-1));
        break;
      }
      case "message_start": {
        __classPrivateFieldSet(this, _BetaMessageStream_currentMessageSnapshot, messageSnapshot, "f");
        break;
      }
      case "content_block_start":
      case "message_delta":
        break;
    }
  }, _BetaMessageStream_endRequest = function _BetaMessageStream_endRequest2() {
    if (this.ended) {
      throw new AnthropicError(`stream has ended, this shouldn't happen`);
    }
    const snapshot = __classPrivateFieldGet(this, _BetaMessageStream_currentMessageSnapshot, "f");
    if (!snapshot) {
      throw new AnthropicError(`request ended without sending any chunks`);
    }
    __classPrivateFieldSet(this, _BetaMessageStream_currentMessageSnapshot, void 0, "f");
    return maybeParseBetaMessage(snapshot, __classPrivateFieldGet(this, _BetaMessageStream_params, "f"), { logger: __classPrivateFieldGet(this, _BetaMessageStream_logger, "f") });
  }, _BetaMessageStream_accumulateMessage = function _BetaMessageStream_accumulateMessage2(event) {
    let snapshot = __classPrivateFieldGet(this, _BetaMessageStream_currentMessageSnapshot, "f");
    if (event.type === "message_start") {
      if (snapshot) {
        throw new AnthropicError(`Unexpected event order, got ${event.type} before receiving "message_stop"`);
      }
      return event.message;
    }
    if (!snapshot) {
      throw new AnthropicError(`Unexpected event order, got ${event.type} before "message_start"`);
    }
    switch (event.type) {
      case "message_stop":
        return snapshot;
      case "message_delta":
        snapshot.container = event.delta.container;
        snapshot.stop_reason = event.delta.stop_reason;
        snapshot.stop_sequence = event.delta.stop_sequence;
        snapshot.usage.output_tokens = event.usage.output_tokens;
        snapshot.context_management = event.context_management;
        if (event.usage.input_tokens != null) {
          snapshot.usage.input_tokens = event.usage.input_tokens;
        }
        if (event.usage.cache_creation_input_tokens != null) {
          snapshot.usage.cache_creation_input_tokens = event.usage.cache_creation_input_tokens;
        }
        if (event.usage.cache_read_input_tokens != null) {
          snapshot.usage.cache_read_input_tokens = event.usage.cache_read_input_tokens;
        }
        if (event.usage.server_tool_use != null) {
          snapshot.usage.server_tool_use = event.usage.server_tool_use;
        }
        if (event.usage.iterations != null) {
          snapshot.usage.iterations = event.usage.iterations;
        }
        return snapshot;
      case "content_block_start":
        snapshot.content.push(event.content_block);
        return snapshot;
      case "content_block_delta": {
        const snapshotContent = snapshot.content.at(event.index);
        switch (event.delta.type) {
          case "text_delta": {
            if (snapshotContent?.type === "text") {
              snapshot.content[event.index] = {
                ...snapshotContent,
                text: (snapshotContent.text || "") + event.delta.text
              };
            }
            break;
          }
          case "citations_delta": {
            if (snapshotContent?.type === "text") {
              snapshot.content[event.index] = {
                ...snapshotContent,
                citations: [...snapshotContent.citations ?? [], event.delta.citation]
              };
            }
            break;
          }
          case "input_json_delta": {
            if (snapshotContent && tracksToolInput(snapshotContent)) {
              let jsonBuf = snapshotContent[JSON_BUF_PROPERTY] || "";
              jsonBuf += event.delta.partial_json;
              const newContent = { ...snapshotContent };
              Object.defineProperty(newContent, JSON_BUF_PROPERTY, {
                value: jsonBuf,
                enumerable: false,
                writable: true
              });
              if (jsonBuf) {
                try {
                  newContent.input = partialParse(jsonBuf);
                } catch (err) {
                  const error = new AnthropicError(`Unable to parse tool parameter JSON from model. Please retry your request or adjust your prompt. Error: ${err}. JSON: ${jsonBuf}`);
                  __classPrivateFieldGet(this, _BetaMessageStream_handleError, "f").call(this, error);
                }
              }
              snapshot.content[event.index] = newContent;
            }
            break;
          }
          case "thinking_delta": {
            if (snapshotContent?.type === "thinking") {
              snapshot.content[event.index] = {
                ...snapshotContent,
                thinking: snapshotContent.thinking + event.delta.thinking
              };
            }
            break;
          }
          case "signature_delta": {
            if (snapshotContent?.type === "thinking") {
              snapshot.content[event.index] = {
                ...snapshotContent,
                signature: event.delta.signature
              };
            }
            break;
          }
          case "compaction_delta": {
            if (snapshotContent?.type === "compaction") {
              snapshot.content[event.index] = {
                ...snapshotContent,
                content: (snapshotContent.content || "") + event.delta.content
              };
            }
            break;
          }
          default:
            checkNever(event.delta);
        }
        return snapshot;
      }
      case "content_block_stop":
        return snapshot;
    }
  }, Symbol.asyncIterator)]() {
    const pushQueue = [];
    const readQueue = [];
    let done = false;
    this.on("streamEvent", (event) => {
      const reader = readQueue.shift();
      if (reader) {
        reader.resolve(event);
      } else {
        pushQueue.push(event);
      }
    });
    this.on("end", () => {
      done = true;
      for (const reader of readQueue) {
        reader.resolve(void 0);
      }
      readQueue.length = 0;
    });
    this.on("abort", (err) => {
      done = true;
      for (const reader of readQueue) {
        reader.reject(err);
      }
      readQueue.length = 0;
    });
    this.on("error", (err) => {
      done = true;
      for (const reader of readQueue) {
        reader.reject(err);
      }
      readQueue.length = 0;
    });
    return {
      next: async () => {
        if (!pushQueue.length) {
          if (done) {
            return { value: void 0, done: true };
          }
          return new Promise((resolve, reject) => readQueue.push({ resolve, reject })).then((chunk2) => chunk2 ? { value: chunk2, done: false } : { value: void 0, done: true });
        }
        const chunk = pushQueue.shift();
        return { value: chunk, done: false };
      },
      return: async () => {
        this.abort();
        return { value: void 0, done: true };
      }
    };
  }
  toReadableStream() {
    const stream = new Stream(this[Symbol.asyncIterator].bind(this), this.controller);
    return stream.toReadableStream();
  }
};
function checkNever(x) {
}

// node_modules/@anthropic-ai/sdk/lib/tools/ToolError.mjs
var ToolError = class extends Error {
  constructor(content) {
    const message = typeof content === "string" ? content : content.map((block) => {
      if (block.type === "text")
        return block.text;
      return `[${block.type}]`;
    }).join(" ");
    super(message);
    this.name = "ToolError";
    this.content = content;
  }
};

// node_modules/@anthropic-ai/sdk/lib/tools/CompactionControl.mjs
var DEFAULT_TOKEN_THRESHOLD = 1e5;
var DEFAULT_SUMMARY_PROMPT = `You have been working on the task described above but have not yet completed it. Write a continuation summary that will allow you (or another instance of yourself) to resume work efficiently in a future context window where the conversation history will be replaced with this summary. Your summary should be structured, concise, and actionable. Include:
1. Task Overview
The user's core request and success criteria
Any clarifications or constraints they specified
2. Current State
What has been completed so far
Files created, modified, or analyzed (with paths if relevant)
Key outputs or artifacts produced
3. Important Discoveries
Technical constraints or requirements uncovered
Decisions made and their rationale
Errors encountered and how they were resolved
What approaches were tried that didn't work (and why)
4. Next Steps
Specific actions needed to complete the task
Any blockers or open questions to resolve
Priority order if multiple steps remain
5. Context to Preserve
User preferences or style requirements
Domain-specific details that aren't obvious
Any promises made to the user
Be concise but complete\u2014err on the side of including information that would prevent duplicate work or repeated mistakes. Write in a way that enables immediate resumption of the task.
Wrap your summary in <summary></summary> tags.`;

// node_modules/@anthropic-ai/sdk/lib/tools/BetaToolRunner.mjs
var _BetaToolRunner_instances;
var _BetaToolRunner_consumed;
var _BetaToolRunner_mutated;
var _BetaToolRunner_state;
var _BetaToolRunner_options;
var _BetaToolRunner_message;
var _BetaToolRunner_toolResponse;
var _BetaToolRunner_completion;
var _BetaToolRunner_iterationCount;
var _BetaToolRunner_checkAndCompact;
var _BetaToolRunner_generateToolResponse;
function promiseWithResolvers() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
var BetaToolRunner = class {
  constructor(client, params, options) {
    _BetaToolRunner_instances.add(this);
    this.client = client;
    _BetaToolRunner_consumed.set(this, false);
    _BetaToolRunner_mutated.set(this, false);
    _BetaToolRunner_state.set(this, void 0);
    _BetaToolRunner_options.set(this, void 0);
    _BetaToolRunner_message.set(this, void 0);
    _BetaToolRunner_toolResponse.set(this, void 0);
    _BetaToolRunner_completion.set(this, void 0);
    _BetaToolRunner_iterationCount.set(this, 0);
    __classPrivateFieldSet(this, _BetaToolRunner_state, {
      params: {
        // You can't clone the entire params since there are functions as handlers.
        // You also don't really need to clone params.messages, but it probably will prevent a foot gun
        // somewhere.
        ...params,
        messages: structuredClone(params.messages)
      }
    }, "f");
    const helpers = collectStainlessHelpers(params.tools, params.messages);
    const helperValue = ["BetaToolRunner", ...helpers].join(", ");
    __classPrivateFieldSet(this, _BetaToolRunner_options, {
      ...options,
      headers: buildHeaders([{ "x-stainless-helper": helperValue }, options?.headers])
    }, "f");
    __classPrivateFieldSet(this, _BetaToolRunner_completion, promiseWithResolvers(), "f");
  }
  async *[(_BetaToolRunner_consumed = /* @__PURE__ */ new WeakMap(), _BetaToolRunner_mutated = /* @__PURE__ */ new WeakMap(), _BetaToolRunner_state = /* @__PURE__ */ new WeakMap(), _BetaToolRunner_options = /* @__PURE__ */ new WeakMap(), _BetaToolRunner_message = /* @__PURE__ */ new WeakMap(), _BetaToolRunner_toolResponse = /* @__PURE__ */ new WeakMap(), _BetaToolRunner_completion = /* @__PURE__ */ new WeakMap(), _BetaToolRunner_iterationCount = /* @__PURE__ */ new WeakMap(), _BetaToolRunner_instances = /* @__PURE__ */ new WeakSet(), _BetaToolRunner_checkAndCompact = async function _BetaToolRunner_checkAndCompact2() {
    const compactionControl = __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params.compactionControl;
    if (!compactionControl || !compactionControl.enabled) {
      return false;
    }
    let tokensUsed = 0;
    if (__classPrivateFieldGet(this, _BetaToolRunner_message, "f") !== void 0) {
      try {
        const message = await __classPrivateFieldGet(this, _BetaToolRunner_message, "f");
        const totalInputTokens = message.usage.input_tokens + (message.usage.cache_creation_input_tokens ?? 0) + (message.usage.cache_read_input_tokens ?? 0);
        tokensUsed = totalInputTokens + message.usage.output_tokens;
      } catch {
        return false;
      }
    }
    const threshold = compactionControl.contextTokenThreshold ?? DEFAULT_TOKEN_THRESHOLD;
    if (tokensUsed < threshold) {
      return false;
    }
    const model = compactionControl.model ?? __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params.model;
    const summaryPrompt = compactionControl.summaryPrompt ?? DEFAULT_SUMMARY_PROMPT;
    const messages = __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params.messages;
    if (messages[messages.length - 1].role === "assistant") {
      const lastMessage = messages[messages.length - 1];
      if (Array.isArray(lastMessage.content)) {
        const nonToolBlocks = lastMessage.content.filter((block) => block.type !== "tool_use");
        if (nonToolBlocks.length === 0) {
          messages.pop();
        } else {
          lastMessage.content = nonToolBlocks;
        }
      }
    }
    const response = await this.client.beta.messages.create({
      model,
      messages: [
        ...messages,
        {
          role: "user",
          content: [
            {
              type: "text",
              text: summaryPrompt
            }
          ]
        }
      ],
      max_tokens: __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params.max_tokens
    }, {
      headers: { "x-stainless-helper": "compaction" }
    });
    if (response.content[0]?.type !== "text") {
      throw new AnthropicError("Expected text response for compaction");
    }
    __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params.messages = [
      {
        role: "user",
        content: response.content
      }
    ];
    return true;
  }, Symbol.asyncIterator)]() {
    var _a2;
    if (__classPrivateFieldGet(this, _BetaToolRunner_consumed, "f")) {
      throw new AnthropicError("Cannot iterate over a consumed stream");
    }
    __classPrivateFieldSet(this, _BetaToolRunner_consumed, true, "f");
    __classPrivateFieldSet(this, _BetaToolRunner_mutated, true, "f");
    __classPrivateFieldSet(this, _BetaToolRunner_toolResponse, void 0, "f");
    try {
      while (true) {
        let stream;
        try {
          if (__classPrivateFieldGet(this, _BetaToolRunner_state, "f").params.max_iterations && __classPrivateFieldGet(this, _BetaToolRunner_iterationCount, "f") >= __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params.max_iterations) {
            break;
          }
          __classPrivateFieldSet(this, _BetaToolRunner_mutated, false, "f");
          __classPrivateFieldSet(this, _BetaToolRunner_toolResponse, void 0, "f");
          __classPrivateFieldSet(this, _BetaToolRunner_iterationCount, (_a2 = __classPrivateFieldGet(this, _BetaToolRunner_iterationCount, "f"), _a2++, _a2), "f");
          __classPrivateFieldSet(this, _BetaToolRunner_message, void 0, "f");
          const { max_iterations, compactionControl, ...params } = __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params;
          if (params.stream) {
            stream = this.client.beta.messages.stream({ ...params }, __classPrivateFieldGet(this, _BetaToolRunner_options, "f"));
            __classPrivateFieldSet(this, _BetaToolRunner_message, stream.finalMessage(), "f");
            __classPrivateFieldGet(this, _BetaToolRunner_message, "f").catch(() => {
            });
            yield stream;
          } else {
            __classPrivateFieldSet(this, _BetaToolRunner_message, this.client.beta.messages.create({ ...params, stream: false }, __classPrivateFieldGet(this, _BetaToolRunner_options, "f")), "f");
            yield __classPrivateFieldGet(this, _BetaToolRunner_message, "f");
          }
          const isCompacted = await __classPrivateFieldGet(this, _BetaToolRunner_instances, "m", _BetaToolRunner_checkAndCompact).call(this);
          if (!isCompacted) {
            if (!__classPrivateFieldGet(this, _BetaToolRunner_mutated, "f")) {
              const { role, content } = await __classPrivateFieldGet(this, _BetaToolRunner_message, "f");
              __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params.messages.push({ role, content });
            }
            const toolMessage = await __classPrivateFieldGet(this, _BetaToolRunner_instances, "m", _BetaToolRunner_generateToolResponse).call(this, __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params.messages.at(-1));
            if (toolMessage) {
              __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params.messages.push(toolMessage);
            } else if (!__classPrivateFieldGet(this, _BetaToolRunner_mutated, "f")) {
              break;
            }
          }
        } finally {
          if (stream) {
            stream.abort();
          }
        }
      }
      if (!__classPrivateFieldGet(this, _BetaToolRunner_message, "f")) {
        throw new AnthropicError("ToolRunner concluded without a message from the server");
      }
      __classPrivateFieldGet(this, _BetaToolRunner_completion, "f").resolve(await __classPrivateFieldGet(this, _BetaToolRunner_message, "f"));
    } catch (error) {
      __classPrivateFieldSet(this, _BetaToolRunner_consumed, false, "f");
      __classPrivateFieldGet(this, _BetaToolRunner_completion, "f").promise.catch(() => {
      });
      __classPrivateFieldGet(this, _BetaToolRunner_completion, "f").reject(error);
      __classPrivateFieldSet(this, _BetaToolRunner_completion, promiseWithResolvers(), "f");
      throw error;
    }
  }
  setMessagesParams(paramsOrMutator) {
    if (typeof paramsOrMutator === "function") {
      __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params = paramsOrMutator(__classPrivateFieldGet(this, _BetaToolRunner_state, "f").params);
    } else {
      __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params = paramsOrMutator;
    }
    __classPrivateFieldSet(this, _BetaToolRunner_mutated, true, "f");
    __classPrivateFieldSet(this, _BetaToolRunner_toolResponse, void 0, "f");
  }
  /**
   * Get the tool response for the last message from the assistant.
   * Avoids redundant tool executions by caching results.
   *
   * @returns A promise that resolves to a BetaMessageParam containing tool results, or null if no tools need to be executed
   *
   * @example
   * const toolResponse = await runner.generateToolResponse();
   * if (toolResponse) {
   *   console.log('Tool results:', toolResponse.content);
   * }
   */
  async generateToolResponse() {
    const message = await __classPrivateFieldGet(this, _BetaToolRunner_message, "f") ?? this.params.messages.at(-1);
    if (!message) {
      return null;
    }
    return __classPrivateFieldGet(this, _BetaToolRunner_instances, "m", _BetaToolRunner_generateToolResponse).call(this, message);
  }
  /**
   * Wait for the async iterator to complete. This works even if the async iterator hasn't yet started, and
   * will wait for an instance to start and go to completion.
   *
   * @returns A promise that resolves to the final BetaMessage when the iterator completes
   *
   * @example
   * // Start consuming the iterator
   * for await (const message of runner) {
   *   console.log('Message:', message.content);
   * }
   *
   * // Meanwhile, wait for completion from another part of the code
   * const finalMessage = await runner.done();
   * console.log('Final response:', finalMessage.content);
   */
  done() {
    return __classPrivateFieldGet(this, _BetaToolRunner_completion, "f").promise;
  }
  /**
   * Returns a promise indicating that the stream is done. Unlike .done(), this will eagerly read the stream:
   * * If the iterator has not been consumed, consume the entire iterator and return the final message from the
   * assistant.
   * * If the iterator has been consumed, waits for it to complete and returns the final message.
   *
   * @returns A promise that resolves to the final BetaMessage from the conversation
   * @throws {AnthropicError} If no messages were processed during the conversation
   *
   * @example
   * const finalMessage = await runner.runUntilDone();
   * console.log('Final response:', finalMessage.content);
   */
  async runUntilDone() {
    if (!__classPrivateFieldGet(this, _BetaToolRunner_consumed, "f")) {
      for await (const _ of this) {
      }
    }
    return this.done();
  }
  /**
   * Get the current parameters being used by the ToolRunner.
   *
   * @returns A readonly view of the current ToolRunnerParams
   *
   * @example
   * const currentParams = runner.params;
   * console.log('Current model:', currentParams.model);
   * console.log('Message count:', currentParams.messages.length);
   */
  get params() {
    return __classPrivateFieldGet(this, _BetaToolRunner_state, "f").params;
  }
  /**
   * Add one or more messages to the conversation history.
   *
   * @param messages - One or more BetaMessageParam objects to add to the conversation
   *
   * @example
   * runner.pushMessages(
   *   { role: 'user', content: 'Also, what about the weather in NYC?' }
   * );
   *
   * @example
   * // Adding multiple messages
   * runner.pushMessages(
   *   { role: 'user', content: 'What about NYC?' },
   *   { role: 'user', content: 'And Boston?' }
   * );
   */
  pushMessages(...messages) {
    this.setMessagesParams((params) => ({
      ...params,
      messages: [...params.messages, ...messages]
    }));
  }
  /**
   * Makes the ToolRunner directly awaitable, equivalent to calling .runUntilDone()
   * This allows using `await runner` instead of `await runner.runUntilDone()`
   */
  then(onfulfilled, onrejected) {
    return this.runUntilDone().then(onfulfilled, onrejected);
  }
};
_BetaToolRunner_generateToolResponse = async function _BetaToolRunner_generateToolResponse2(lastMessage) {
  if (__classPrivateFieldGet(this, _BetaToolRunner_toolResponse, "f") !== void 0) {
    return __classPrivateFieldGet(this, _BetaToolRunner_toolResponse, "f");
  }
  __classPrivateFieldSet(this, _BetaToolRunner_toolResponse, generateToolResponse(__classPrivateFieldGet(this, _BetaToolRunner_state, "f").params, lastMessage), "f");
  return __classPrivateFieldGet(this, _BetaToolRunner_toolResponse, "f");
};
async function generateToolResponse(params, lastMessage = params.messages.at(-1)) {
  if (!lastMessage || lastMessage.role !== "assistant" || !lastMessage.content || typeof lastMessage.content === "string") {
    return null;
  }
  const toolUseBlocks = lastMessage.content.filter((content) => content.type === "tool_use");
  if (toolUseBlocks.length === 0) {
    return null;
  }
  const toolResults = await Promise.all(toolUseBlocks.map(async (toolUse) => {
    const tool = params.tools.find((t) => ("name" in t ? t.name : t.mcp_server_name) === toolUse.name);
    if (!tool || !("run" in tool)) {
      return {
        type: "tool_result",
        tool_use_id: toolUse.id,
        content: `Error: Tool '${toolUse.name}' not found`,
        is_error: true
      };
    }
    try {
      let input = toolUse.input;
      if ("parse" in tool && tool.parse) {
        input = tool.parse(input);
      }
      const result = await tool.run(input);
      return {
        type: "tool_result",
        tool_use_id: toolUse.id,
        content: result
      };
    } catch (error) {
      return {
        type: "tool_result",
        tool_use_id: toolUse.id,
        content: error instanceof ToolError ? error.content : `Error: ${error instanceof Error ? error.message : String(error)}`,
        is_error: true
      };
    }
  }));
  return {
    role: "user",
    content: toolResults
  };
}

// node_modules/@anthropic-ai/sdk/internal/decoders/jsonl.mjs
var JSONLDecoder = class _JSONLDecoder {
  constructor(iterator, controller) {
    this.iterator = iterator;
    this.controller = controller;
  }
  async *decoder() {
    const lineDecoder = new LineDecoder();
    for await (const chunk of this.iterator) {
      for (const line of lineDecoder.decode(chunk)) {
        yield JSON.parse(line);
      }
    }
    for (const line of lineDecoder.flush()) {
      yield JSON.parse(line);
    }
  }
  [Symbol.asyncIterator]() {
    return this.decoder();
  }
  static fromResponse(response, controller) {
    if (!response.body) {
      controller.abort();
      if (typeof globalThis.navigator !== "undefined" && globalThis.navigator.product === "ReactNative") {
        throw new AnthropicError(`The default react-native fetch implementation does not support streaming. Please use expo/fetch: https://docs.expo.dev/versions/latest/sdk/expo/#expofetch-api`);
      }
      throw new AnthropicError(`Attempted to iterate over a response with no body`);
    }
    return new _JSONLDecoder(ReadableStreamToAsyncIterable(response.body), controller);
  }
};

// node_modules/@anthropic-ai/sdk/resources/beta/messages/batches.mjs
var Batches = class extends APIResource {
  /**
   * Send a batch of Message creation requests.
   *
   * The Message Batches API can be used to process multiple Messages API requests at
   * once. Once a Message Batch is created, it begins processing immediately. Batches
   * can take up to 24 hours to complete.
   *
   * Learn more about the Message Batches API in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/batch-processing)
   *
   * @example
   * ```ts
   * const betaMessageBatch =
   *   await client.beta.messages.batches.create({
   *     requests: [
   *       {
   *         custom_id: 'my-custom-id-1',
   *         params: {
   *           max_tokens: 1024,
   *           messages: [
   *             { content: 'Hello, world', role: 'user' },
   *           ],
   *           model: 'claude-opus-4-6',
   *         },
   *       },
   *     ],
   *   });
   * ```
   */
  create(params, options) {
    const { betas, ...body } = params;
    return this._client.post("/v1/messages/batches?beta=true", {
      body,
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "message-batches-2024-09-24"].toString() },
        options?.headers
      ])
    });
  }
  /**
   * This endpoint is idempotent and can be used to poll for Message Batch
   * completion. To access the results of a Message Batch, make a request to the
   * `results_url` field in the response.
   *
   * Learn more about the Message Batches API in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/batch-processing)
   *
   * @example
   * ```ts
   * const betaMessageBatch =
   *   await client.beta.messages.batches.retrieve(
   *     'message_batch_id',
   *   );
   * ```
   */
  retrieve(messageBatchID, params = {}, options) {
    const { betas } = params ?? {};
    return this._client.get(path4`/v1/messages/batches/${messageBatchID}?beta=true`, {
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "message-batches-2024-09-24"].toString() },
        options?.headers
      ])
    });
  }
  /**
   * List all Message Batches within a Workspace. Most recently created batches are
   * returned first.
   *
   * Learn more about the Message Batches API in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/batch-processing)
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const betaMessageBatch of client.beta.messages.batches.list()) {
   *   // ...
   * }
   * ```
   */
  list(params = {}, options) {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList("/v1/messages/batches?beta=true", Page, {
      query,
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "message-batches-2024-09-24"].toString() },
        options?.headers
      ])
    });
  }
  /**
   * Delete a Message Batch.
   *
   * Message Batches can only be deleted once they've finished processing. If you'd
   * like to delete an in-progress batch, you must first cancel it.
   *
   * Learn more about the Message Batches API in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/batch-processing)
   *
   * @example
   * ```ts
   * const betaDeletedMessageBatch =
   *   await client.beta.messages.batches.delete(
   *     'message_batch_id',
   *   );
   * ```
   */
  delete(messageBatchID, params = {}, options) {
    const { betas } = params ?? {};
    return this._client.delete(path4`/v1/messages/batches/${messageBatchID}?beta=true`, {
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "message-batches-2024-09-24"].toString() },
        options?.headers
      ])
    });
  }
  /**
   * Batches may be canceled any time before processing ends. Once cancellation is
   * initiated, the batch enters a `canceling` state, at which time the system may
   * complete any in-progress, non-interruptible requests before finalizing
   * cancellation.
   *
   * The number of canceled requests is specified in `request_counts`. To determine
   * which requests were canceled, check the individual results within the batch.
   * Note that cancellation may not result in any canceled requests if they were
   * non-interruptible.
   *
   * Learn more about the Message Batches API in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/batch-processing)
   *
   * @example
   * ```ts
   * const betaMessageBatch =
   *   await client.beta.messages.batches.cancel(
   *     'message_batch_id',
   *   );
   * ```
   */
  cancel(messageBatchID, params = {}, options) {
    const { betas } = params ?? {};
    return this._client.post(path4`/v1/messages/batches/${messageBatchID}/cancel?beta=true`, {
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "message-batches-2024-09-24"].toString() },
        options?.headers
      ])
    });
  }
  /**
   * Streams the results of a Message Batch as a `.jsonl` file.
   *
   * Each line in the file is a JSON object containing the result of a single request
   * in the Message Batch. Results are not guaranteed to be in the same order as
   * requests. Use the `custom_id` field to match results to requests.
   *
   * Learn more about the Message Batches API in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/batch-processing)
   *
   * @example
   * ```ts
   * const betaMessageBatchIndividualResponse =
   *   await client.beta.messages.batches.results(
   *     'message_batch_id',
   *   );
   * ```
   */
  async results(messageBatchID, params = {}, options) {
    const batch = await this.retrieve(messageBatchID);
    if (!batch.results_url) {
      throw new AnthropicError(`No batch \`results_url\`; Has it finished processing? ${batch.processing_status} - ${batch.id}`);
    }
    const { betas } = params ?? {};
    return this._client.get(batch.results_url, {
      ...options,
      headers: buildHeaders([
        {
          "anthropic-beta": [...betas ?? [], "message-batches-2024-09-24"].toString(),
          Accept: "application/binary"
        },
        options?.headers
      ]),
      stream: true,
      __binaryResponse: true
    })._thenUnwrap((_, props) => JSONLDecoder.fromResponse(props.response, props.controller));
  }
};

// node_modules/@anthropic-ai/sdk/resources/beta/messages/messages.mjs
var DEPRECATED_MODELS = {
  "claude-1.3": "November 6th, 2024",
  "claude-1.3-100k": "November 6th, 2024",
  "claude-instant-1.1": "November 6th, 2024",
  "claude-instant-1.1-100k": "November 6th, 2024",
  "claude-instant-1.2": "November 6th, 2024",
  "claude-3-sonnet-20240229": "July 21st, 2025",
  "claude-3-opus-20240229": "January 5th, 2026",
  "claude-2.1": "July 21st, 2025",
  "claude-2.0": "July 21st, 2025",
  "claude-3-7-sonnet-latest": "February 19th, 2026",
  "claude-3-7-sonnet-20250219": "February 19th, 2026"
};
var MODELS_TO_WARN_WITH_THINKING_ENABLED = ["claude-opus-4-6"];
var Messages = class extends APIResource {
  constructor() {
    super(...arguments);
    this.batches = new Batches(this._client);
  }
  create(params, options) {
    const modifiedParams = transformOutputFormat(params);
    const { betas, ...body } = modifiedParams;
    if (body.model in DEPRECATED_MODELS) {
      console.warn(`The model '${body.model}' is deprecated and will reach end-of-life on ${DEPRECATED_MODELS[body.model]}
Please migrate to a newer model. Visit https://docs.anthropic.com/en/docs/resources/model-deprecations for more information.`);
    }
    if (body.model in MODELS_TO_WARN_WITH_THINKING_ENABLED && body.thinking && body.thinking.type === "enabled") {
      console.warn(`Using Claude with ${body.model} and 'thinking.type=enabled' is deprecated. Use 'thinking.type=adaptive' instead which results in better model performance in our testing: https://platform.claude.com/docs/en/build-with-claude/adaptive-thinking`);
    }
    let timeout = this._client._options.timeout;
    if (!body.stream && timeout == null) {
      const maxNonstreamingTokens = MODEL_NONSTREAMING_TOKENS[body.model] ?? void 0;
      timeout = this._client.calculateNonstreamingTimeout(body.max_tokens, maxNonstreamingTokens);
    }
    const helperHeader = stainlessHelperHeader(body.tools, body.messages);
    return this._client.post("/v1/messages?beta=true", {
      body,
      timeout: timeout ?? 6e5,
      ...options,
      headers: buildHeaders([
        { ...betas?.toString() != null ? { "anthropic-beta": betas?.toString() } : void 0 },
        helperHeader,
        options?.headers
      ]),
      stream: modifiedParams.stream ?? false
    });
  }
  /**
   * Send a structured list of input messages with text and/or image content, along with an expected `output_format` and
   * the response will be automatically parsed and available in the `parsed_output` property of the message.
   *
   * @example
   * ```ts
   * const message = await client.beta.messages.parse({
   *   model: 'claude-3-5-sonnet-20241022',
   *   max_tokens: 1024,
   *   messages: [{ role: 'user', content: 'What is 2+2?' }],
   *   output_format: zodOutputFormat(z.object({ answer: z.number() }), 'math'),
   * });
   *
   * console.log(message.parsed_output?.answer); // 4
   * ```
   */
  parse(params, options) {
    options = {
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...params.betas ?? [], "structured-outputs-2025-12-15"].toString() },
        options?.headers
      ])
    };
    return this.create(params, options).then((message) => parseBetaMessage(message, params, { logger: this._client.logger ?? console }));
  }
  /**
   * Create a Message stream
   */
  stream(body, options) {
    return BetaMessageStream.createMessage(this, body, options);
  }
  /**
   * Count the number of tokens in a Message.
   *
   * The Token Count API can be used to count the number of tokens in a Message,
   * including tools, images, and documents, without creating it.
   *
   * Learn more about token counting in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/token-counting)
   *
   * @example
   * ```ts
   * const betaMessageTokensCount =
   *   await client.beta.messages.countTokens({
   *     messages: [{ content: 'string', role: 'user' }],
   *     model: 'claude-opus-4-6',
   *   });
   * ```
   */
  countTokens(params, options) {
    const modifiedParams = transformOutputFormat(params);
    const { betas, ...body } = modifiedParams;
    return this._client.post("/v1/messages/count_tokens?beta=true", {
      body,
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "token-counting-2024-11-01"].toString() },
        options?.headers
      ])
    });
  }
  toolRunner(body, options) {
    return new BetaToolRunner(this._client, body, options);
  }
};
function transformOutputFormat(params) {
  if (!params.output_format) {
    return params;
  }
  if (params.output_config?.format) {
    throw new AnthropicError("Both output_format and output_config.format were provided. Please use only output_config.format (output_format is deprecated).");
  }
  const { output_format, ...rest } = params;
  return {
    ...rest,
    output_config: {
      ...params.output_config,
      format: output_format
    }
  };
}
Messages.Batches = Batches;
Messages.BetaToolRunner = BetaToolRunner;
Messages.ToolError = ToolError;

// node_modules/@anthropic-ai/sdk/resources/beta/skills/versions.mjs
var Versions = class extends APIResource {
  /**
   * Create Skill Version
   *
   * @example
   * ```ts
   * const version = await client.beta.skills.versions.create(
   *   'skill_id',
   * );
   * ```
   */
  create(skillID, params = {}, options) {
    const { betas, ...body } = params ?? {};
    return this._client.post(path4`/v1/skills/${skillID}/versions?beta=true`, multipartFormRequestOptions({
      body,
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "skills-2025-10-02"].toString() },
        options?.headers
      ])
    }, this._client));
  }
  /**
   * Get Skill Version
   *
   * @example
   * ```ts
   * const version = await client.beta.skills.versions.retrieve(
   *   'version',
   *   { skill_id: 'skill_id' },
   * );
   * ```
   */
  retrieve(version, params, options) {
    const { skill_id, betas } = params;
    return this._client.get(path4`/v1/skills/${skill_id}/versions/${version}?beta=true`, {
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "skills-2025-10-02"].toString() },
        options?.headers
      ])
    });
  }
  /**
   * List Skill Versions
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const versionListResponse of client.beta.skills.versions.list(
   *   'skill_id',
   * )) {
   *   // ...
   * }
   * ```
   */
  list(skillID, params = {}, options) {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList(path4`/v1/skills/${skillID}/versions?beta=true`, PageCursor, {
      query,
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "skills-2025-10-02"].toString() },
        options?.headers
      ])
    });
  }
  /**
   * Delete Skill Version
   *
   * @example
   * ```ts
   * const version = await client.beta.skills.versions.delete(
   *   'version',
   *   { skill_id: 'skill_id' },
   * );
   * ```
   */
  delete(version, params, options) {
    const { skill_id, betas } = params;
    return this._client.delete(path4`/v1/skills/${skill_id}/versions/${version}?beta=true`, {
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "skills-2025-10-02"].toString() },
        options?.headers
      ])
    });
  }
};

// node_modules/@anthropic-ai/sdk/resources/beta/skills/skills.mjs
var Skills = class extends APIResource {
  constructor() {
    super(...arguments);
    this.versions = new Versions(this._client);
  }
  /**
   * Create Skill
   *
   * @example
   * ```ts
   * const skill = await client.beta.skills.create();
   * ```
   */
  create(params = {}, options) {
    const { betas, ...body } = params ?? {};
    return this._client.post("/v1/skills?beta=true", multipartFormRequestOptions({
      body,
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "skills-2025-10-02"].toString() },
        options?.headers
      ])
    }, this._client, false));
  }
  /**
   * Get Skill
   *
   * @example
   * ```ts
   * const skill = await client.beta.skills.retrieve('skill_id');
   * ```
   */
  retrieve(skillID, params = {}, options) {
    const { betas } = params ?? {};
    return this._client.get(path4`/v1/skills/${skillID}?beta=true`, {
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "skills-2025-10-02"].toString() },
        options?.headers
      ])
    });
  }
  /**
   * List Skills
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const skillListResponse of client.beta.skills.list()) {
   *   // ...
   * }
   * ```
   */
  list(params = {}, options) {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList("/v1/skills?beta=true", PageCursor, {
      query,
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "skills-2025-10-02"].toString() },
        options?.headers
      ])
    });
  }
  /**
   * Delete Skill
   *
   * @example
   * ```ts
   * const skill = await client.beta.skills.delete('skill_id');
   * ```
   */
  delete(skillID, params = {}, options) {
    const { betas } = params ?? {};
    return this._client.delete(path4`/v1/skills/${skillID}?beta=true`, {
      ...options,
      headers: buildHeaders([
        { "anthropic-beta": [...betas ?? [], "skills-2025-10-02"].toString() },
        options?.headers
      ])
    });
  }
};
Skills.Versions = Versions;

// node_modules/@anthropic-ai/sdk/resources/beta/beta.mjs
var Beta = class extends APIResource {
  constructor() {
    super(...arguments);
    this.models = new Models(this._client);
    this.messages = new Messages(this._client);
    this.files = new Files(this._client);
    this.skills = new Skills(this._client);
  }
};
Beta.Models = Models;
Beta.Messages = Messages;
Beta.Files = Files;
Beta.Skills = Skills;

// node_modules/@anthropic-ai/sdk/resources/completions.mjs
var Completions = class extends APIResource {
  create(params, options) {
    const { betas, ...body } = params;
    return this._client.post("/v1/complete", {
      body,
      timeout: this._client._options.timeout ?? 6e5,
      ...options,
      headers: buildHeaders([
        { ...betas?.toString() != null ? { "anthropic-beta": betas?.toString() } : void 0 },
        options?.headers
      ]),
      stream: params.stream ?? false
    });
  }
};

// node_modules/@anthropic-ai/sdk/lib/parser.mjs
function getOutputFormat2(params) {
  return params?.output_config?.format;
}
function maybeParseMessage(message, params, opts) {
  const outputFormat = getOutputFormat2(params);
  if (!params || !("parse" in (outputFormat ?? {}))) {
    return {
      ...message,
      content: message.content.map((block) => {
        if (block.type === "text") {
          const parsedBlock = Object.defineProperty({ ...block }, "parsed_output", {
            value: null,
            enumerable: false
          });
          return parsedBlock;
        }
        return block;
      }),
      parsed_output: null
    };
  }
  return parseMessage(message, params, opts);
}
function parseMessage(message, params, opts) {
  let firstParsedOutput = null;
  const content = message.content.map((block) => {
    if (block.type === "text") {
      const parsedOutput = parseOutputFormat(params, block.text);
      if (firstParsedOutput === null) {
        firstParsedOutput = parsedOutput;
      }
      const parsedBlock = Object.defineProperty({ ...block }, "parsed_output", {
        value: parsedOutput,
        enumerable: false
      });
      return parsedBlock;
    }
    return block;
  });
  return {
    ...message,
    content,
    parsed_output: firstParsedOutput
  };
}
function parseOutputFormat(params, content) {
  const outputFormat = getOutputFormat2(params);
  if (outputFormat?.type !== "json_schema") {
    return null;
  }
  try {
    if ("parse" in outputFormat) {
      return outputFormat.parse(content);
    }
    return JSON.parse(content);
  } catch (error) {
    throw new AnthropicError(`Failed to parse structured output: ${error}`);
  }
}

// node_modules/@anthropic-ai/sdk/lib/MessageStream.mjs
var _MessageStream_instances;
var _MessageStream_currentMessageSnapshot;
var _MessageStream_params;
var _MessageStream_connectedPromise;
var _MessageStream_resolveConnectedPromise;
var _MessageStream_rejectConnectedPromise;
var _MessageStream_endPromise;
var _MessageStream_resolveEndPromise;
var _MessageStream_rejectEndPromise;
var _MessageStream_listeners;
var _MessageStream_ended;
var _MessageStream_errored;
var _MessageStream_aborted;
var _MessageStream_catchingPromiseCreated;
var _MessageStream_response;
var _MessageStream_request_id;
var _MessageStream_logger;
var _MessageStream_getFinalMessage;
var _MessageStream_getFinalText;
var _MessageStream_handleError;
var _MessageStream_beginRequest;
var _MessageStream_addStreamEvent;
var _MessageStream_endRequest;
var _MessageStream_accumulateMessage;
var JSON_BUF_PROPERTY2 = "__json_buf";
function tracksToolInput2(content) {
  return content.type === "tool_use" || content.type === "server_tool_use";
}
var MessageStream = class _MessageStream {
  constructor(params, opts) {
    _MessageStream_instances.add(this);
    this.messages = [];
    this.receivedMessages = [];
    _MessageStream_currentMessageSnapshot.set(this, void 0);
    _MessageStream_params.set(this, null);
    this.controller = new AbortController();
    _MessageStream_connectedPromise.set(this, void 0);
    _MessageStream_resolveConnectedPromise.set(this, () => {
    });
    _MessageStream_rejectConnectedPromise.set(this, () => {
    });
    _MessageStream_endPromise.set(this, void 0);
    _MessageStream_resolveEndPromise.set(this, () => {
    });
    _MessageStream_rejectEndPromise.set(this, () => {
    });
    _MessageStream_listeners.set(this, {});
    _MessageStream_ended.set(this, false);
    _MessageStream_errored.set(this, false);
    _MessageStream_aborted.set(this, false);
    _MessageStream_catchingPromiseCreated.set(this, false);
    _MessageStream_response.set(this, void 0);
    _MessageStream_request_id.set(this, void 0);
    _MessageStream_logger.set(this, void 0);
    _MessageStream_handleError.set(this, (error) => {
      __classPrivateFieldSet(this, _MessageStream_errored, true, "f");
      if (isAbortError(error)) {
        error = new APIUserAbortError();
      }
      if (error instanceof APIUserAbortError) {
        __classPrivateFieldSet(this, _MessageStream_aborted, true, "f");
        return this._emit("abort", error);
      }
      if (error instanceof AnthropicError) {
        return this._emit("error", error);
      }
      if (error instanceof Error) {
        const anthropicError = new AnthropicError(error.message);
        anthropicError.cause = error;
        return this._emit("error", anthropicError);
      }
      return this._emit("error", new AnthropicError(String(error)));
    });
    __classPrivateFieldSet(this, _MessageStream_connectedPromise, new Promise((resolve, reject) => {
      __classPrivateFieldSet(this, _MessageStream_resolveConnectedPromise, resolve, "f");
      __classPrivateFieldSet(this, _MessageStream_rejectConnectedPromise, reject, "f");
    }), "f");
    __classPrivateFieldSet(this, _MessageStream_endPromise, new Promise((resolve, reject) => {
      __classPrivateFieldSet(this, _MessageStream_resolveEndPromise, resolve, "f");
      __classPrivateFieldSet(this, _MessageStream_rejectEndPromise, reject, "f");
    }), "f");
    __classPrivateFieldGet(this, _MessageStream_connectedPromise, "f").catch(() => {
    });
    __classPrivateFieldGet(this, _MessageStream_endPromise, "f").catch(() => {
    });
    __classPrivateFieldSet(this, _MessageStream_params, params, "f");
    __classPrivateFieldSet(this, _MessageStream_logger, opts?.logger ?? console, "f");
  }
  get response() {
    return __classPrivateFieldGet(this, _MessageStream_response, "f");
  }
  get request_id() {
    return __classPrivateFieldGet(this, _MessageStream_request_id, "f");
  }
  /**
   * Returns the `MessageStream` data, the raw `Response` instance and the ID of the request,
   * returned vie the `request-id` header which is useful for debugging requests and resporting
   * issues to Anthropic.
   *
   * This is the same as the `APIPromise.withResponse()` method.
   *
   * This method will raise an error if you created the stream using `MessageStream.fromReadableStream`
   * as no `Response` is available.
   */
  async withResponse() {
    __classPrivateFieldSet(this, _MessageStream_catchingPromiseCreated, true, "f");
    const response = await __classPrivateFieldGet(this, _MessageStream_connectedPromise, "f");
    if (!response) {
      throw new Error("Could not resolve a `Response` object");
    }
    return {
      data: this,
      response,
      request_id: response.headers.get("request-id")
    };
  }
  /**
   * Intended for use on the frontend, consuming a stream produced with
   * `.toReadableStream()` on the backend.
   *
   * Note that messages sent to the model do not appear in `.on('message')`
   * in this context.
   */
  static fromReadableStream(stream) {
    const runner = new _MessageStream(null);
    runner._run(() => runner._fromReadableStream(stream));
    return runner;
  }
  static createMessage(messages, params, options, { logger } = {}) {
    const runner = new _MessageStream(params, { logger });
    for (const message of params.messages) {
      runner._addMessageParam(message);
    }
    __classPrivateFieldSet(runner, _MessageStream_params, { ...params, stream: true }, "f");
    runner._run(() => runner._createMessage(messages, { ...params, stream: true }, { ...options, headers: { ...options?.headers, "X-Stainless-Helper-Method": "stream" } }));
    return runner;
  }
  _run(executor) {
    executor().then(() => {
      this._emitFinal();
      this._emit("end");
    }, __classPrivateFieldGet(this, _MessageStream_handleError, "f"));
  }
  _addMessageParam(message) {
    this.messages.push(message);
  }
  _addMessage(message, emit = true) {
    this.receivedMessages.push(message);
    if (emit) {
      this._emit("message", message);
    }
  }
  async _createMessage(messages, params, options) {
    const signal = options?.signal;
    let abortHandler;
    if (signal) {
      if (signal.aborted)
        this.controller.abort();
      abortHandler = this.controller.abort.bind(this.controller);
      signal.addEventListener("abort", abortHandler);
    }
    try {
      __classPrivateFieldGet(this, _MessageStream_instances, "m", _MessageStream_beginRequest).call(this);
      const { response, data: stream } = await messages.create({ ...params, stream: true }, { ...options, signal: this.controller.signal }).withResponse();
      this._connected(response);
      for await (const event of stream) {
        __classPrivateFieldGet(this, _MessageStream_instances, "m", _MessageStream_addStreamEvent).call(this, event);
      }
      if (stream.controller.signal?.aborted) {
        throw new APIUserAbortError();
      }
      __classPrivateFieldGet(this, _MessageStream_instances, "m", _MessageStream_endRequest).call(this);
    } finally {
      if (signal && abortHandler) {
        signal.removeEventListener("abort", abortHandler);
      }
    }
  }
  _connected(response) {
    if (this.ended)
      return;
    __classPrivateFieldSet(this, _MessageStream_response, response, "f");
    __classPrivateFieldSet(this, _MessageStream_request_id, response?.headers.get("request-id"), "f");
    __classPrivateFieldGet(this, _MessageStream_resolveConnectedPromise, "f").call(this, response);
    this._emit("connect");
  }
  get ended() {
    return __classPrivateFieldGet(this, _MessageStream_ended, "f");
  }
  get errored() {
    return __classPrivateFieldGet(this, _MessageStream_errored, "f");
  }
  get aborted() {
    return __classPrivateFieldGet(this, _MessageStream_aborted, "f");
  }
  abort() {
    this.controller.abort();
  }
  /**
   * Adds the listener function to the end of the listeners array for the event.
   * No checks are made to see if the listener has already been added. Multiple calls passing
   * the same combination of event and listener will result in the listener being added, and
   * called, multiple times.
   * @returns this MessageStream, so that calls can be chained
   */
  on(event, listener) {
    const listeners = __classPrivateFieldGet(this, _MessageStream_listeners, "f")[event] || (__classPrivateFieldGet(this, _MessageStream_listeners, "f")[event] = []);
    listeners.push({ listener });
    return this;
  }
  /**
   * Removes the specified listener from the listener array for the event.
   * off() will remove, at most, one instance of a listener from the listener array. If any single
   * listener has been added multiple times to the listener array for the specified event, then
   * off() must be called multiple times to remove each instance.
   * @returns this MessageStream, so that calls can be chained
   */
  off(event, listener) {
    const listeners = __classPrivateFieldGet(this, _MessageStream_listeners, "f")[event];
    if (!listeners)
      return this;
    const index = listeners.findIndex((l) => l.listener === listener);
    if (index >= 0)
      listeners.splice(index, 1);
    return this;
  }
  /**
   * Adds a one-time listener function for the event. The next time the event is triggered,
   * this listener is removed and then invoked.
   * @returns this MessageStream, so that calls can be chained
   */
  once(event, listener) {
    const listeners = __classPrivateFieldGet(this, _MessageStream_listeners, "f")[event] || (__classPrivateFieldGet(this, _MessageStream_listeners, "f")[event] = []);
    listeners.push({ listener, once: true });
    return this;
  }
  /**
   * This is similar to `.once()`, but returns a Promise that resolves the next time
   * the event is triggered, instead of calling a listener callback.
   * @returns a Promise that resolves the next time given event is triggered,
   * or rejects if an error is emitted.  (If you request the 'error' event,
   * returns a promise that resolves with the error).
   *
   * Example:
   *
   *   const message = await stream.emitted('message') // rejects if the stream errors
   */
  emitted(event) {
    return new Promise((resolve, reject) => {
      __classPrivateFieldSet(this, _MessageStream_catchingPromiseCreated, true, "f");
      if (event !== "error")
        this.once("error", reject);
      this.once(event, resolve);
    });
  }
  async done() {
    __classPrivateFieldSet(this, _MessageStream_catchingPromiseCreated, true, "f");
    await __classPrivateFieldGet(this, _MessageStream_endPromise, "f");
  }
  get currentMessage() {
    return __classPrivateFieldGet(this, _MessageStream_currentMessageSnapshot, "f");
  }
  /**
   * @returns a promise that resolves with the the final assistant Message response,
   * or rejects if an error occurred or the stream ended prematurely without producing a Message.
   * If structured outputs were used, this will be a ParsedMessage with a `parsed_output` field.
   */
  async finalMessage() {
    await this.done();
    return __classPrivateFieldGet(this, _MessageStream_instances, "m", _MessageStream_getFinalMessage).call(this);
  }
  /**
   * @returns a promise that resolves with the the final assistant Message's text response, concatenated
   * together if there are more than one text blocks.
   * Rejects if an error occurred or the stream ended prematurely without producing a Message.
   */
  async finalText() {
    await this.done();
    return __classPrivateFieldGet(this, _MessageStream_instances, "m", _MessageStream_getFinalText).call(this);
  }
  _emit(event, ...args) {
    if (__classPrivateFieldGet(this, _MessageStream_ended, "f"))
      return;
    if (event === "end") {
      __classPrivateFieldSet(this, _MessageStream_ended, true, "f");
      __classPrivateFieldGet(this, _MessageStream_resolveEndPromise, "f").call(this);
    }
    const listeners = __classPrivateFieldGet(this, _MessageStream_listeners, "f")[event];
    if (listeners) {
      __classPrivateFieldGet(this, _MessageStream_listeners, "f")[event] = listeners.filter((l) => !l.once);
      listeners.forEach(({ listener }) => listener(...args));
    }
    if (event === "abort") {
      const error = args[0];
      if (!__classPrivateFieldGet(this, _MessageStream_catchingPromiseCreated, "f") && !listeners?.length) {
        Promise.reject(error);
      }
      __classPrivateFieldGet(this, _MessageStream_rejectConnectedPromise, "f").call(this, error);
      __classPrivateFieldGet(this, _MessageStream_rejectEndPromise, "f").call(this, error);
      this._emit("end");
      return;
    }
    if (event === "error") {
      const error = args[0];
      if (!__classPrivateFieldGet(this, _MessageStream_catchingPromiseCreated, "f") && !listeners?.length) {
        Promise.reject(error);
      }
      __classPrivateFieldGet(this, _MessageStream_rejectConnectedPromise, "f").call(this, error);
      __classPrivateFieldGet(this, _MessageStream_rejectEndPromise, "f").call(this, error);
      this._emit("end");
    }
  }
  _emitFinal() {
    const finalMessage = this.receivedMessages.at(-1);
    if (finalMessage) {
      this._emit("finalMessage", __classPrivateFieldGet(this, _MessageStream_instances, "m", _MessageStream_getFinalMessage).call(this));
    }
  }
  async _fromReadableStream(readableStream, options) {
    const signal = options?.signal;
    let abortHandler;
    if (signal) {
      if (signal.aborted)
        this.controller.abort();
      abortHandler = this.controller.abort.bind(this.controller);
      signal.addEventListener("abort", abortHandler);
    }
    try {
      __classPrivateFieldGet(this, _MessageStream_instances, "m", _MessageStream_beginRequest).call(this);
      this._connected(null);
      const stream = Stream.fromReadableStream(readableStream, this.controller);
      for await (const event of stream) {
        __classPrivateFieldGet(this, _MessageStream_instances, "m", _MessageStream_addStreamEvent).call(this, event);
      }
      if (stream.controller.signal?.aborted) {
        throw new APIUserAbortError();
      }
      __classPrivateFieldGet(this, _MessageStream_instances, "m", _MessageStream_endRequest).call(this);
    } finally {
      if (signal && abortHandler) {
        signal.removeEventListener("abort", abortHandler);
      }
    }
  }
  [(_MessageStream_currentMessageSnapshot = /* @__PURE__ */ new WeakMap(), _MessageStream_params = /* @__PURE__ */ new WeakMap(), _MessageStream_connectedPromise = /* @__PURE__ */ new WeakMap(), _MessageStream_resolveConnectedPromise = /* @__PURE__ */ new WeakMap(), _MessageStream_rejectConnectedPromise = /* @__PURE__ */ new WeakMap(), _MessageStream_endPromise = /* @__PURE__ */ new WeakMap(), _MessageStream_resolveEndPromise = /* @__PURE__ */ new WeakMap(), _MessageStream_rejectEndPromise = /* @__PURE__ */ new WeakMap(), _MessageStream_listeners = /* @__PURE__ */ new WeakMap(), _MessageStream_ended = /* @__PURE__ */ new WeakMap(), _MessageStream_errored = /* @__PURE__ */ new WeakMap(), _MessageStream_aborted = /* @__PURE__ */ new WeakMap(), _MessageStream_catchingPromiseCreated = /* @__PURE__ */ new WeakMap(), _MessageStream_response = /* @__PURE__ */ new WeakMap(), _MessageStream_request_id = /* @__PURE__ */ new WeakMap(), _MessageStream_logger = /* @__PURE__ */ new WeakMap(), _MessageStream_handleError = /* @__PURE__ */ new WeakMap(), _MessageStream_instances = /* @__PURE__ */ new WeakSet(), _MessageStream_getFinalMessage = function _MessageStream_getFinalMessage2() {
    if (this.receivedMessages.length === 0) {
      throw new AnthropicError("stream ended without producing a Message with role=assistant");
    }
    return this.receivedMessages.at(-1);
  }, _MessageStream_getFinalText = function _MessageStream_getFinalText2() {
    if (this.receivedMessages.length === 0) {
      throw new AnthropicError("stream ended without producing a Message with role=assistant");
    }
    const textBlocks = this.receivedMessages.at(-1).content.filter((block) => block.type === "text").map((block) => block.text);
    if (textBlocks.length === 0) {
      throw new AnthropicError("stream ended without producing a content block with type=text");
    }
    return textBlocks.join(" ");
  }, _MessageStream_beginRequest = function _MessageStream_beginRequest2() {
    if (this.ended)
      return;
    __classPrivateFieldSet(this, _MessageStream_currentMessageSnapshot, void 0, "f");
  }, _MessageStream_addStreamEvent = function _MessageStream_addStreamEvent2(event) {
    if (this.ended)
      return;
    const messageSnapshot = __classPrivateFieldGet(this, _MessageStream_instances, "m", _MessageStream_accumulateMessage).call(this, event);
    this._emit("streamEvent", event, messageSnapshot);
    switch (event.type) {
      case "content_block_delta": {
        const content = messageSnapshot.content.at(-1);
        switch (event.delta.type) {
          case "text_delta": {
            if (content.type === "text") {
              this._emit("text", event.delta.text, content.text || "");
            }
            break;
          }
          case "citations_delta": {
            if (content.type === "text") {
              this._emit("citation", event.delta.citation, content.citations ?? []);
            }
            break;
          }
          case "input_json_delta": {
            if (tracksToolInput2(content) && content.input) {
              this._emit("inputJson", event.delta.partial_json, content.input);
            }
            break;
          }
          case "thinking_delta": {
            if (content.type === "thinking") {
              this._emit("thinking", event.delta.thinking, content.thinking);
            }
            break;
          }
          case "signature_delta": {
            if (content.type === "thinking") {
              this._emit("signature", content.signature);
            }
            break;
          }
          default:
            checkNever2(event.delta);
        }
        break;
      }
      case "message_stop": {
        this._addMessageParam(messageSnapshot);
        this._addMessage(maybeParseMessage(messageSnapshot, __classPrivateFieldGet(this, _MessageStream_params, "f"), { logger: __classPrivateFieldGet(this, _MessageStream_logger, "f") }), true);
        break;
      }
      case "content_block_stop": {
        this._emit("contentBlock", messageSnapshot.content.at(-1));
        break;
      }
      case "message_start": {
        __classPrivateFieldSet(this, _MessageStream_currentMessageSnapshot, messageSnapshot, "f");
        break;
      }
      case "content_block_start":
      case "message_delta":
        break;
    }
  }, _MessageStream_endRequest = function _MessageStream_endRequest2() {
    if (this.ended) {
      throw new AnthropicError(`stream has ended, this shouldn't happen`);
    }
    const snapshot = __classPrivateFieldGet(this, _MessageStream_currentMessageSnapshot, "f");
    if (!snapshot) {
      throw new AnthropicError(`request ended without sending any chunks`);
    }
    __classPrivateFieldSet(this, _MessageStream_currentMessageSnapshot, void 0, "f");
    return maybeParseMessage(snapshot, __classPrivateFieldGet(this, _MessageStream_params, "f"), { logger: __classPrivateFieldGet(this, _MessageStream_logger, "f") });
  }, _MessageStream_accumulateMessage = function _MessageStream_accumulateMessage2(event) {
    let snapshot = __classPrivateFieldGet(this, _MessageStream_currentMessageSnapshot, "f");
    if (event.type === "message_start") {
      if (snapshot) {
        throw new AnthropicError(`Unexpected event order, got ${event.type} before receiving "message_stop"`);
      }
      return event.message;
    }
    if (!snapshot) {
      throw new AnthropicError(`Unexpected event order, got ${event.type} before "message_start"`);
    }
    switch (event.type) {
      case "message_stop":
        return snapshot;
      case "message_delta":
        snapshot.stop_reason = event.delta.stop_reason;
        snapshot.stop_sequence = event.delta.stop_sequence;
        snapshot.usage.output_tokens = event.usage.output_tokens;
        if (event.usage.input_tokens != null) {
          snapshot.usage.input_tokens = event.usage.input_tokens;
        }
        if (event.usage.cache_creation_input_tokens != null) {
          snapshot.usage.cache_creation_input_tokens = event.usage.cache_creation_input_tokens;
        }
        if (event.usage.cache_read_input_tokens != null) {
          snapshot.usage.cache_read_input_tokens = event.usage.cache_read_input_tokens;
        }
        if (event.usage.server_tool_use != null) {
          snapshot.usage.server_tool_use = event.usage.server_tool_use;
        }
        return snapshot;
      case "content_block_start":
        snapshot.content.push({ ...event.content_block });
        return snapshot;
      case "content_block_delta": {
        const snapshotContent = snapshot.content.at(event.index);
        switch (event.delta.type) {
          case "text_delta": {
            if (snapshotContent?.type === "text") {
              snapshot.content[event.index] = {
                ...snapshotContent,
                text: (snapshotContent.text || "") + event.delta.text
              };
            }
            break;
          }
          case "citations_delta": {
            if (snapshotContent?.type === "text") {
              snapshot.content[event.index] = {
                ...snapshotContent,
                citations: [...snapshotContent.citations ?? [], event.delta.citation]
              };
            }
            break;
          }
          case "input_json_delta": {
            if (snapshotContent && tracksToolInput2(snapshotContent)) {
              let jsonBuf = snapshotContent[JSON_BUF_PROPERTY2] || "";
              jsonBuf += event.delta.partial_json;
              const newContent = { ...snapshotContent };
              Object.defineProperty(newContent, JSON_BUF_PROPERTY2, {
                value: jsonBuf,
                enumerable: false,
                writable: true
              });
              if (jsonBuf) {
                newContent.input = partialParse(jsonBuf);
              }
              snapshot.content[event.index] = newContent;
            }
            break;
          }
          case "thinking_delta": {
            if (snapshotContent?.type === "thinking") {
              snapshot.content[event.index] = {
                ...snapshotContent,
                thinking: snapshotContent.thinking + event.delta.thinking
              };
            }
            break;
          }
          case "signature_delta": {
            if (snapshotContent?.type === "thinking") {
              snapshot.content[event.index] = {
                ...snapshotContent,
                signature: event.delta.signature
              };
            }
            break;
          }
          default:
            checkNever2(event.delta);
        }
        return snapshot;
      }
      case "content_block_stop":
        return snapshot;
    }
  }, Symbol.asyncIterator)]() {
    const pushQueue = [];
    const readQueue = [];
    let done = false;
    this.on("streamEvent", (event) => {
      const reader = readQueue.shift();
      if (reader) {
        reader.resolve(event);
      } else {
        pushQueue.push(event);
      }
    });
    this.on("end", () => {
      done = true;
      for (const reader of readQueue) {
        reader.resolve(void 0);
      }
      readQueue.length = 0;
    });
    this.on("abort", (err) => {
      done = true;
      for (const reader of readQueue) {
        reader.reject(err);
      }
      readQueue.length = 0;
    });
    this.on("error", (err) => {
      done = true;
      for (const reader of readQueue) {
        reader.reject(err);
      }
      readQueue.length = 0;
    });
    return {
      next: async () => {
        if (!pushQueue.length) {
          if (done) {
            return { value: void 0, done: true };
          }
          return new Promise((resolve, reject) => readQueue.push({ resolve, reject })).then((chunk2) => chunk2 ? { value: chunk2, done: false } : { value: void 0, done: true });
        }
        const chunk = pushQueue.shift();
        return { value: chunk, done: false };
      },
      return: async () => {
        this.abort();
        return { value: void 0, done: true };
      }
    };
  }
  toReadableStream() {
    const stream = new Stream(this[Symbol.asyncIterator].bind(this), this.controller);
    return stream.toReadableStream();
  }
};
function checkNever2(x) {
}

// node_modules/@anthropic-ai/sdk/resources/messages/batches.mjs
var Batches2 = class extends APIResource {
  /**
   * Send a batch of Message creation requests.
   *
   * The Message Batches API can be used to process multiple Messages API requests at
   * once. Once a Message Batch is created, it begins processing immediately. Batches
   * can take up to 24 hours to complete.
   *
   * Learn more about the Message Batches API in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/batch-processing)
   *
   * @example
   * ```ts
   * const messageBatch = await client.messages.batches.create({
   *   requests: [
   *     {
   *       custom_id: 'my-custom-id-1',
   *       params: {
   *         max_tokens: 1024,
   *         messages: [
   *           { content: 'Hello, world', role: 'user' },
   *         ],
   *         model: 'claude-opus-4-6',
   *       },
   *     },
   *   ],
   * });
   * ```
   */
  create(body, options) {
    return this._client.post("/v1/messages/batches", { body, ...options });
  }
  /**
   * This endpoint is idempotent and can be used to poll for Message Batch
   * completion. To access the results of a Message Batch, make a request to the
   * `results_url` field in the response.
   *
   * Learn more about the Message Batches API in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/batch-processing)
   *
   * @example
   * ```ts
   * const messageBatch = await client.messages.batches.retrieve(
   *   'message_batch_id',
   * );
   * ```
   */
  retrieve(messageBatchID, options) {
    return this._client.get(path4`/v1/messages/batches/${messageBatchID}`, options);
  }
  /**
   * List all Message Batches within a Workspace. Most recently created batches are
   * returned first.
   *
   * Learn more about the Message Batches API in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/batch-processing)
   *
   * @example
   * ```ts
   * // Automatically fetches more pages as needed.
   * for await (const messageBatch of client.messages.batches.list()) {
   *   // ...
   * }
   * ```
   */
  list(query = {}, options) {
    return this._client.getAPIList("/v1/messages/batches", Page, { query, ...options });
  }
  /**
   * Delete a Message Batch.
   *
   * Message Batches can only be deleted once they've finished processing. If you'd
   * like to delete an in-progress batch, you must first cancel it.
   *
   * Learn more about the Message Batches API in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/batch-processing)
   *
   * @example
   * ```ts
   * const deletedMessageBatch =
   *   await client.messages.batches.delete('message_batch_id');
   * ```
   */
  delete(messageBatchID, options) {
    return this._client.delete(path4`/v1/messages/batches/${messageBatchID}`, options);
  }
  /**
   * Batches may be canceled any time before processing ends. Once cancellation is
   * initiated, the batch enters a `canceling` state, at which time the system may
   * complete any in-progress, non-interruptible requests before finalizing
   * cancellation.
   *
   * The number of canceled requests is specified in `request_counts`. To determine
   * which requests were canceled, check the individual results within the batch.
   * Note that cancellation may not result in any canceled requests if they were
   * non-interruptible.
   *
   * Learn more about the Message Batches API in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/batch-processing)
   *
   * @example
   * ```ts
   * const messageBatch = await client.messages.batches.cancel(
   *   'message_batch_id',
   * );
   * ```
   */
  cancel(messageBatchID, options) {
    return this._client.post(path4`/v1/messages/batches/${messageBatchID}/cancel`, options);
  }
  /**
   * Streams the results of a Message Batch as a `.jsonl` file.
   *
   * Each line in the file is a JSON object containing the result of a single request
   * in the Message Batch. Results are not guaranteed to be in the same order as
   * requests. Use the `custom_id` field to match results to requests.
   *
   * Learn more about the Message Batches API in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/batch-processing)
   *
   * @example
   * ```ts
   * const messageBatchIndividualResponse =
   *   await client.messages.batches.results('message_batch_id');
   * ```
   */
  async results(messageBatchID, options) {
    const batch = await this.retrieve(messageBatchID);
    if (!batch.results_url) {
      throw new AnthropicError(`No batch \`results_url\`; Has it finished processing? ${batch.processing_status} - ${batch.id}`);
    }
    return this._client.get(batch.results_url, {
      ...options,
      headers: buildHeaders([{ Accept: "application/binary" }, options?.headers]),
      stream: true,
      __binaryResponse: true
    })._thenUnwrap((_, props) => JSONLDecoder.fromResponse(props.response, props.controller));
  }
};

// node_modules/@anthropic-ai/sdk/resources/messages/messages.mjs
var Messages2 = class extends APIResource {
  constructor() {
    super(...arguments);
    this.batches = new Batches2(this._client);
  }
  create(body, options) {
    if (body.model in DEPRECATED_MODELS2) {
      console.warn(`The model '${body.model}' is deprecated and will reach end-of-life on ${DEPRECATED_MODELS2[body.model]}
Please migrate to a newer model. Visit https://docs.anthropic.com/en/docs/resources/model-deprecations for more information.`);
    }
    if (body.model in MODELS_TO_WARN_WITH_THINKING_ENABLED2 && body.thinking && body.thinking.type === "enabled") {
      console.warn(`Using Claude with ${body.model} and 'thinking.type=enabled' is deprecated. Use 'thinking.type=adaptive' instead which results in better model performance in our testing: https://platform.claude.com/docs/en/build-with-claude/adaptive-thinking`);
    }
    let timeout = this._client._options.timeout;
    if (!body.stream && timeout == null) {
      const maxNonstreamingTokens = MODEL_NONSTREAMING_TOKENS[body.model] ?? void 0;
      timeout = this._client.calculateNonstreamingTimeout(body.max_tokens, maxNonstreamingTokens);
    }
    const helperHeader = stainlessHelperHeader(body.tools, body.messages);
    return this._client.post("/v1/messages", {
      body,
      timeout: timeout ?? 6e5,
      ...options,
      headers: buildHeaders([helperHeader, options?.headers]),
      stream: body.stream ?? false
    });
  }
  /**
   * Send a structured list of input messages with text and/or image content, along with an expected `output_config.format` and
   * the response will be automatically parsed and available in the `parsed_output` property of the message.
   *
   * @example
   * ```ts
   * const message = await client.messages.parse({
   *   model: 'claude-sonnet-4-5-20250929',
   *   max_tokens: 1024,
   *   messages: [{ role: 'user', content: 'What is 2+2?' }],
   *   output_config: {
   *     format: zodOutputFormat(z.object({ answer: z.number() })),
   *   },
   * });
   *
   * console.log(message.parsed_output?.answer); // 4
   * ```
   */
  parse(params, options) {
    return this.create(params, options).then((message) => parseMessage(message, params, { logger: this._client.logger ?? console }));
  }
  /**
   * Create a Message stream.
   *
   * If `output_config.format` is provided with a parseable format (like `zodOutputFormat()`),
   * the final message will include a `parsed_output` property with the parsed content.
   *
   * @example
   * ```ts
   * const stream = client.messages.stream({
   *   model: 'claude-sonnet-4-5-20250929',
   *   max_tokens: 1024,
   *   messages: [{ role: 'user', content: 'What is 2+2?' }],
   *   output_config: {
   *     format: zodOutputFormat(z.object({ answer: z.number() })),
   *   },
   * });
   *
   * const message = await stream.finalMessage();
   * console.log(message.parsed_output?.answer); // 4
   * ```
   */
  stream(body, options) {
    return MessageStream.createMessage(this, body, options, { logger: this._client.logger ?? console });
  }
  /**
   * Count the number of tokens in a Message.
   *
   * The Token Count API can be used to count the number of tokens in a Message,
   * including tools, images, and documents, without creating it.
   *
   * Learn more about token counting in our
   * [user guide](https://docs.claude.com/en/docs/build-with-claude/token-counting)
   *
   * @example
   * ```ts
   * const messageTokensCount =
   *   await client.messages.countTokens({
   *     messages: [{ content: 'string', role: 'user' }],
   *     model: 'claude-opus-4-6',
   *   });
   * ```
   */
  countTokens(body, options) {
    return this._client.post("/v1/messages/count_tokens", { body, ...options });
  }
};
var DEPRECATED_MODELS2 = {
  "claude-1.3": "November 6th, 2024",
  "claude-1.3-100k": "November 6th, 2024",
  "claude-instant-1.1": "November 6th, 2024",
  "claude-instant-1.1-100k": "November 6th, 2024",
  "claude-instant-1.2": "November 6th, 2024",
  "claude-3-sonnet-20240229": "July 21st, 2025",
  "claude-3-opus-20240229": "January 5th, 2026",
  "claude-2.1": "July 21st, 2025",
  "claude-2.0": "July 21st, 2025",
  "claude-3-7-sonnet-latest": "February 19th, 2026",
  "claude-3-7-sonnet-20250219": "February 19th, 2026",
  "claude-3-5-haiku-latest": "February 19th, 2026",
  "claude-3-5-haiku-20241022": "February 19th, 2026"
};
var MODELS_TO_WARN_WITH_THINKING_ENABLED2 = ["claude-opus-4-6"];
Messages2.Batches = Batches2;

// node_modules/@anthropic-ai/sdk/resources/models.mjs
var Models2 = class extends APIResource {
  /**
   * Get a specific model.
   *
   * The Models API response can be used to determine information about a specific
   * model or resolve a model alias to a model ID.
   */
  retrieve(modelID, params = {}, options) {
    const { betas } = params ?? {};
    return this._client.get(path4`/v1/models/${modelID}`, {
      ...options,
      headers: buildHeaders([
        { ...betas?.toString() != null ? { "anthropic-beta": betas?.toString() } : void 0 },
        options?.headers
      ])
    });
  }
  /**
   * List available models.
   *
   * The Models API response can be used to determine which models are available for
   * use in the API. More recently released models are listed first.
   */
  list(params = {}, options) {
    const { betas, ...query } = params ?? {};
    return this._client.getAPIList("/v1/models", Page, {
      query,
      ...options,
      headers: buildHeaders([
        { ...betas?.toString() != null ? { "anthropic-beta": betas?.toString() } : void 0 },
        options?.headers
      ])
    });
  }
};

// node_modules/@anthropic-ai/sdk/internal/utils/env.mjs
var readEnv = (env) => {
  if (typeof globalThis.process !== "undefined") {
    return globalThis.process.env?.[env]?.trim() ?? void 0;
  }
  if (typeof globalThis.Deno !== "undefined") {
    return globalThis.Deno.env?.get?.(env)?.trim();
  }
  return void 0;
};

// node_modules/@anthropic-ai/sdk/client.mjs
var _BaseAnthropic_instances;
var _a;
var _BaseAnthropic_encoder;
var _BaseAnthropic_baseURLOverridden;
var HUMAN_PROMPT = "\\n\\nHuman:";
var AI_PROMPT = "\\n\\nAssistant:";
var BaseAnthropic = class {
  /**
   * API Client for interfacing with the Anthropic API.
   *
   * @param {string | null | undefined} [opts.apiKey=process.env['ANTHROPIC_API_KEY'] ?? null]
   * @param {string | null | undefined} [opts.authToken=process.env['ANTHROPIC_AUTH_TOKEN'] ?? null]
   * @param {string} [opts.baseURL=process.env['ANTHROPIC_BASE_URL'] ?? https://api.anthropic.com] - Override the default base URL for the API.
   * @param {number} [opts.timeout=10 minutes] - The maximum amount of time (in milliseconds) the client will wait for a response before timing out.
   * @param {MergedRequestInit} [opts.fetchOptions] - Additional `RequestInit` options to be passed to `fetch` calls.
   * @param {Fetch} [opts.fetch] - Specify a custom `fetch` function implementation.
   * @param {number} [opts.maxRetries=2] - The maximum number of times the client will retry a request.
   * @param {HeadersLike} opts.defaultHeaders - Default headers to include with every request to the API.
   * @param {Record<string, string | undefined>} opts.defaultQuery - Default query parameters to include with every request to the API.
   * @param {boolean} [opts.dangerouslyAllowBrowser=false] - By default, client-side use of this library is not allowed, as it risks exposing your secret API credentials to attackers.
   */
  constructor({ baseURL = readEnv("ANTHROPIC_BASE_URL"), apiKey = readEnv("ANTHROPIC_API_KEY") ?? null, authToken = readEnv("ANTHROPIC_AUTH_TOKEN") ?? null, ...opts } = {}) {
    _BaseAnthropic_instances.add(this);
    _BaseAnthropic_encoder.set(this, void 0);
    const options = {
      apiKey,
      authToken,
      ...opts,
      baseURL: baseURL || `https://api.anthropic.com`
    };
    if (!options.dangerouslyAllowBrowser && isRunningInBrowser()) {
      throw new AnthropicError("It looks like you're running in a browser-like environment.\n\nThis is disabled by default, as it risks exposing your secret API credentials to attackers.\nIf you understand the risks and have appropriate mitigations in place,\nyou can set the `dangerouslyAllowBrowser` option to `true`, e.g.,\n\nnew Anthropic({ apiKey, dangerouslyAllowBrowser: true });\n");
    }
    this.baseURL = options.baseURL;
    this.timeout = options.timeout ?? _a.DEFAULT_TIMEOUT;
    this.logger = options.logger ?? console;
    const defaultLogLevel = "warn";
    this.logLevel = defaultLogLevel;
    this.logLevel = parseLogLevel(options.logLevel, "ClientOptions.logLevel", this) ?? parseLogLevel(readEnv("ANTHROPIC_LOG"), "process.env['ANTHROPIC_LOG']", this) ?? defaultLogLevel;
    this.fetchOptions = options.fetchOptions;
    this.maxRetries = options.maxRetries ?? 2;
    this.fetch = options.fetch ?? getDefaultFetch();
    __classPrivateFieldSet(this, _BaseAnthropic_encoder, FallbackEncoder, "f");
    this._options = options;
    this.apiKey = typeof apiKey === "string" ? apiKey : null;
    this.authToken = authToken;
  }
  /**
   * Create a new client instance re-using the same options given to the current client with optional overriding.
   */
  withOptions(options) {
    const client = new this.constructor({
      ...this._options,
      baseURL: this.baseURL,
      maxRetries: this.maxRetries,
      timeout: this.timeout,
      logger: this.logger,
      logLevel: this.logLevel,
      fetch: this.fetch,
      fetchOptions: this.fetchOptions,
      apiKey: this.apiKey,
      authToken: this.authToken,
      ...options
    });
    return client;
  }
  defaultQuery() {
    return this._options.defaultQuery;
  }
  validateHeaders({ values, nulls }) {
    if (values.get("x-api-key") || values.get("authorization")) {
      return;
    }
    if (this.apiKey && values.get("x-api-key")) {
      return;
    }
    if (nulls.has("x-api-key")) {
      return;
    }
    if (this.authToken && values.get("authorization")) {
      return;
    }
    if (nulls.has("authorization")) {
      return;
    }
    throw new Error('Could not resolve authentication method. Expected either apiKey or authToken to be set. Or for one of the "X-Api-Key" or "Authorization" headers to be explicitly omitted');
  }
  async authHeaders(opts) {
    return buildHeaders([await this.apiKeyAuth(opts), await this.bearerAuth(opts)]);
  }
  async apiKeyAuth(opts) {
    if (this.apiKey == null) {
      return void 0;
    }
    return buildHeaders([{ "X-Api-Key": this.apiKey }]);
  }
  async bearerAuth(opts) {
    if (this.authToken == null) {
      return void 0;
    }
    return buildHeaders([{ Authorization: `Bearer ${this.authToken}` }]);
  }
  /**
   * Basic re-implementation of `qs.stringify` for primitive types.
   */
  stringifyQuery(query) {
    return Object.entries(query).filter(([_, value]) => typeof value !== "undefined").map(([key, value]) => {
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        return `${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
      }
      if (value === null) {
        return `${encodeURIComponent(key)}=`;
      }
      throw new AnthropicError(`Cannot stringify type ${typeof value}; Expected string, number, boolean, or null. If you need to pass nested query parameters, you can manually encode them, e.g. { query: { 'foo[key1]': value1, 'foo[key2]': value2 } }, and please open a GitHub issue requesting better support for your use case.`);
    }).join("&");
  }
  getUserAgent() {
    return `${this.constructor.name}/JS ${VERSION}`;
  }
  defaultIdempotencyKey() {
    return `stainless-node-retry-${uuid4()}`;
  }
  makeStatusError(status, error, message, headers) {
    return APIError.generate(status, error, message, headers);
  }
  buildURL(path7, query, defaultBaseURL) {
    const baseURL = !__classPrivateFieldGet(this, _BaseAnthropic_instances, "m", _BaseAnthropic_baseURLOverridden).call(this) && defaultBaseURL || this.baseURL;
    const url = isAbsoluteURL(path7) ? new URL(path7) : new URL(baseURL + (baseURL.endsWith("/") && path7.startsWith("/") ? path7.slice(1) : path7));
    const defaultQuery = this.defaultQuery();
    if (!isEmptyObj(defaultQuery)) {
      query = { ...defaultQuery, ...query };
    }
    if (typeof query === "object" && query && !Array.isArray(query)) {
      url.search = this.stringifyQuery(query);
    }
    return url.toString();
  }
  _calculateNonstreamingTimeout(maxTokens) {
    const defaultTimeout = 10 * 60;
    const expectedTimeout = 60 * 60 * maxTokens / 128e3;
    if (expectedTimeout > defaultTimeout) {
      throw new AnthropicError("Streaming is required for operations that may take longer than 10 minutes. See https://github.com/anthropics/anthropic-sdk-typescript#streaming-responses for more details");
    }
    return defaultTimeout * 1e3;
  }
  /**
   * Used as a callback for mutating the given `FinalRequestOptions` object.
   */
  async prepareOptions(options) {
  }
  /**
   * Used as a callback for mutating the given `RequestInit` object.
   *
   * This is useful for cases where you want to add certain headers based off of
   * the request properties, e.g. `method` or `url`.
   */
  async prepareRequest(request, { url, options }) {
  }
  get(path7, opts) {
    return this.methodRequest("get", path7, opts);
  }
  post(path7, opts) {
    return this.methodRequest("post", path7, opts);
  }
  patch(path7, opts) {
    return this.methodRequest("patch", path7, opts);
  }
  put(path7, opts) {
    return this.methodRequest("put", path7, opts);
  }
  delete(path7, opts) {
    return this.methodRequest("delete", path7, opts);
  }
  methodRequest(method, path7, opts) {
    return this.request(Promise.resolve(opts).then((opts2) => {
      return { method, path: path7, ...opts2 };
    }));
  }
  request(options, remainingRetries = null) {
    return new APIPromise(this, this.makeRequest(options, remainingRetries, void 0));
  }
  async makeRequest(optionsInput, retriesRemaining, retryOfRequestLogID) {
    const options = await optionsInput;
    const maxRetries = options.maxRetries ?? this.maxRetries;
    if (retriesRemaining == null) {
      retriesRemaining = maxRetries;
    }
    await this.prepareOptions(options);
    const { req, url, timeout } = await this.buildRequest(options, {
      retryCount: maxRetries - retriesRemaining
    });
    await this.prepareRequest(req, { url, options });
    const requestLogID = "log_" + (Math.random() * (1 << 24) | 0).toString(16).padStart(6, "0");
    const retryLogStr = retryOfRequestLogID === void 0 ? "" : `, retryOf: ${retryOfRequestLogID}`;
    const startTime = Date.now();
    loggerFor(this).debug(`[${requestLogID}] sending request`, formatRequestDetails({
      retryOfRequestLogID,
      method: options.method,
      url,
      options,
      headers: req.headers
    }));
    if (options.signal?.aborted) {
      throw new APIUserAbortError();
    }
    const controller = new AbortController();
    const response = await this.fetchWithTimeout(url, req, timeout, controller).catch(castToError);
    const headersTime = Date.now();
    if (response instanceof globalThis.Error) {
      const retryMessage = `retrying, ${retriesRemaining} attempts remaining`;
      if (options.signal?.aborted) {
        throw new APIUserAbortError();
      }
      const isTimeout = isAbortError(response) || /timed? ?out/i.test(String(response) + ("cause" in response ? String(response.cause) : ""));
      if (retriesRemaining) {
        loggerFor(this).info(`[${requestLogID}] connection ${isTimeout ? "timed out" : "failed"} - ${retryMessage}`);
        loggerFor(this).debug(`[${requestLogID}] connection ${isTimeout ? "timed out" : "failed"} (${retryMessage})`, formatRequestDetails({
          retryOfRequestLogID,
          url,
          durationMs: headersTime - startTime,
          message: response.message
        }));
        return this.retryRequest(options, retriesRemaining, retryOfRequestLogID ?? requestLogID);
      }
      loggerFor(this).info(`[${requestLogID}] connection ${isTimeout ? "timed out" : "failed"} - error; no more retries left`);
      loggerFor(this).debug(`[${requestLogID}] connection ${isTimeout ? "timed out" : "failed"} (error; no more retries left)`, formatRequestDetails({
        retryOfRequestLogID,
        url,
        durationMs: headersTime - startTime,
        message: response.message
      }));
      if (isTimeout) {
        throw new APIConnectionTimeoutError();
      }
      throw new APIConnectionError({ cause: response });
    }
    const specialHeaders = [...response.headers.entries()].filter(([name]) => name === "request-id").map(([name, value]) => ", " + name + ": " + JSON.stringify(value)).join("");
    const responseInfo = `[${requestLogID}${retryLogStr}${specialHeaders}] ${req.method} ${url} ${response.ok ? "succeeded" : "failed"} with status ${response.status} in ${headersTime - startTime}ms`;
    if (!response.ok) {
      const shouldRetry = await this.shouldRetry(response);
      if (retriesRemaining && shouldRetry) {
        const retryMessage2 = `retrying, ${retriesRemaining} attempts remaining`;
        await CancelReadableStream(response.body);
        loggerFor(this).info(`${responseInfo} - ${retryMessage2}`);
        loggerFor(this).debug(`[${requestLogID}] response error (${retryMessage2})`, formatRequestDetails({
          retryOfRequestLogID,
          url: response.url,
          status: response.status,
          headers: response.headers,
          durationMs: headersTime - startTime
        }));
        return this.retryRequest(options, retriesRemaining, retryOfRequestLogID ?? requestLogID, response.headers);
      }
      const retryMessage = shouldRetry ? `error; no more retries left` : `error; not retryable`;
      loggerFor(this).info(`${responseInfo} - ${retryMessage}`);
      const errText = await response.text().catch((err2) => castToError(err2).message);
      const errJSON = safeJSON(errText);
      const errMessage = errJSON ? void 0 : errText;
      loggerFor(this).debug(`[${requestLogID}] response error (${retryMessage})`, formatRequestDetails({
        retryOfRequestLogID,
        url: response.url,
        status: response.status,
        headers: response.headers,
        message: errMessage,
        durationMs: Date.now() - startTime
      }));
      const err = this.makeStatusError(response.status, errJSON, errMessage, response.headers);
      throw err;
    }
    loggerFor(this).info(responseInfo);
    loggerFor(this).debug(`[${requestLogID}] response start`, formatRequestDetails({
      retryOfRequestLogID,
      url: response.url,
      status: response.status,
      headers: response.headers,
      durationMs: headersTime - startTime
    }));
    return { response, options, controller, requestLogID, retryOfRequestLogID, startTime };
  }
  getAPIList(path7, Page2, opts) {
    return this.requestAPIList(Page2, opts && "then" in opts ? opts.then((opts2) => ({ method: "get", path: path7, ...opts2 })) : { method: "get", path: path7, ...opts });
  }
  requestAPIList(Page2, options) {
    const request = this.makeRequest(options, null, void 0);
    return new PagePromise(this, request, Page2);
  }
  async fetchWithTimeout(url, init, ms, controller) {
    const { signal, method, ...options } = init || {};
    const abort = this._makeAbort(controller);
    if (signal)
      signal.addEventListener("abort", abort, { once: true });
    const timeout = setTimeout(abort, ms);
    const isReadableBody = globalThis.ReadableStream && options.body instanceof globalThis.ReadableStream || typeof options.body === "object" && options.body !== null && Symbol.asyncIterator in options.body;
    const fetchOptions = {
      signal: controller.signal,
      ...isReadableBody ? { duplex: "half" } : {},
      method: "GET",
      ...options
    };
    if (method) {
      fetchOptions.method = method.toUpperCase();
    }
    try {
      return await this.fetch.call(void 0, url, fetchOptions);
    } finally {
      clearTimeout(timeout);
    }
  }
  async shouldRetry(response) {
    const shouldRetryHeader = response.headers.get("x-should-retry");
    if (shouldRetryHeader === "true")
      return true;
    if (shouldRetryHeader === "false")
      return false;
    if (response.status === 408)
      return true;
    if (response.status === 409)
      return true;
    if (response.status === 429)
      return true;
    if (response.status >= 500)
      return true;
    return false;
  }
  async retryRequest(options, retriesRemaining, requestLogID, responseHeaders) {
    let timeoutMillis;
    const retryAfterMillisHeader = responseHeaders?.get("retry-after-ms");
    if (retryAfterMillisHeader) {
      const timeoutMs = parseFloat(retryAfterMillisHeader);
      if (!Number.isNaN(timeoutMs)) {
        timeoutMillis = timeoutMs;
      }
    }
    const retryAfterHeader = responseHeaders?.get("retry-after");
    if (retryAfterHeader && !timeoutMillis) {
      const timeoutSeconds = parseFloat(retryAfterHeader);
      if (!Number.isNaN(timeoutSeconds)) {
        timeoutMillis = timeoutSeconds * 1e3;
      } else {
        timeoutMillis = Date.parse(retryAfterHeader) - Date.now();
      }
    }
    if (!(timeoutMillis && 0 <= timeoutMillis && timeoutMillis < 60 * 1e3)) {
      const maxRetries = options.maxRetries ?? this.maxRetries;
      timeoutMillis = this.calculateDefaultRetryTimeoutMillis(retriesRemaining, maxRetries);
    }
    await sleep(timeoutMillis);
    return this.makeRequest(options, retriesRemaining - 1, requestLogID);
  }
  calculateDefaultRetryTimeoutMillis(retriesRemaining, maxRetries) {
    const initialRetryDelay = 0.5;
    const maxRetryDelay = 8;
    const numRetries = maxRetries - retriesRemaining;
    const sleepSeconds = Math.min(initialRetryDelay * Math.pow(2, numRetries), maxRetryDelay);
    const jitter = 1 - Math.random() * 0.25;
    return sleepSeconds * jitter * 1e3;
  }
  calculateNonstreamingTimeout(maxTokens, maxNonstreamingTokens) {
    const maxTime = 60 * 60 * 1e3;
    const defaultTime = 60 * 10 * 1e3;
    const expectedTime = maxTime * maxTokens / 128e3;
    if (expectedTime > defaultTime || maxNonstreamingTokens != null && maxTokens > maxNonstreamingTokens) {
      throw new AnthropicError("Streaming is required for operations that may take longer than 10 minutes. See https://github.com/anthropics/anthropic-sdk-typescript#long-requests for more details");
    }
    return defaultTime;
  }
  async buildRequest(inputOptions, { retryCount = 0 } = {}) {
    const options = { ...inputOptions };
    const { method, path: path7, query, defaultBaseURL } = options;
    const url = this.buildURL(path7, query, defaultBaseURL);
    if ("timeout" in options)
      validatePositiveInteger("timeout", options.timeout);
    options.timeout = options.timeout ?? this.timeout;
    const { bodyHeaders, body } = this.buildBody({ options });
    const reqHeaders = await this.buildHeaders({ options: inputOptions, method, bodyHeaders, retryCount });
    const req = {
      method,
      headers: reqHeaders,
      ...options.signal && { signal: options.signal },
      ...globalThis.ReadableStream && body instanceof globalThis.ReadableStream && { duplex: "half" },
      ...body && { body },
      ...this.fetchOptions ?? {},
      ...options.fetchOptions ?? {}
    };
    return { req, url, timeout: options.timeout };
  }
  async buildHeaders({ options, method, bodyHeaders, retryCount }) {
    let idempotencyHeaders = {};
    if (this.idempotencyHeader && method !== "get") {
      if (!options.idempotencyKey)
        options.idempotencyKey = this.defaultIdempotencyKey();
      idempotencyHeaders[this.idempotencyHeader] = options.idempotencyKey;
    }
    const headers = buildHeaders([
      idempotencyHeaders,
      {
        Accept: "application/json",
        "User-Agent": this.getUserAgent(),
        "X-Stainless-Retry-Count": String(retryCount),
        ...options.timeout ? { "X-Stainless-Timeout": String(Math.trunc(options.timeout / 1e3)) } : {},
        ...getPlatformHeaders(),
        ...this._options.dangerouslyAllowBrowser ? { "anthropic-dangerous-direct-browser-access": "true" } : void 0,
        "anthropic-version": "2023-06-01"
      },
      await this.authHeaders(options),
      this._options.defaultHeaders,
      bodyHeaders,
      options.headers
    ]);
    this.validateHeaders(headers);
    return headers.values;
  }
  _makeAbort(controller) {
    return () => controller.abort();
  }
  buildBody({ options: { body, headers: rawHeaders } }) {
    if (!body) {
      return { bodyHeaders: void 0, body: void 0 };
    }
    const headers = buildHeaders([rawHeaders]);
    if (
      // Pass raw type verbatim
      ArrayBuffer.isView(body) || body instanceof ArrayBuffer || body instanceof DataView || typeof body === "string" && // Preserve legacy string encoding behavior for now
      headers.values.has("content-type") || // `Blob` is superset of `File`
      globalThis.Blob && body instanceof globalThis.Blob || // `FormData` -> `multipart/form-data`
      body instanceof FormData || // `URLSearchParams` -> `application/x-www-form-urlencoded`
      body instanceof URLSearchParams || // Send chunked stream (each chunk has own `length`)
      globalThis.ReadableStream && body instanceof globalThis.ReadableStream
    ) {
      return { bodyHeaders: void 0, body };
    } else if (typeof body === "object" && (Symbol.asyncIterator in body || Symbol.iterator in body && "next" in body && typeof body.next === "function")) {
      return { bodyHeaders: void 0, body: ReadableStreamFrom(body) };
    } else {
      return __classPrivateFieldGet(this, _BaseAnthropic_encoder, "f").call(this, { body, headers });
    }
  }
};
_a = BaseAnthropic, _BaseAnthropic_encoder = /* @__PURE__ */ new WeakMap(), _BaseAnthropic_instances = /* @__PURE__ */ new WeakSet(), _BaseAnthropic_baseURLOverridden = function _BaseAnthropic_baseURLOverridden2() {
  return this.baseURL !== "https://api.anthropic.com";
};
BaseAnthropic.Anthropic = _a;
BaseAnthropic.HUMAN_PROMPT = HUMAN_PROMPT;
BaseAnthropic.AI_PROMPT = AI_PROMPT;
BaseAnthropic.DEFAULT_TIMEOUT = 6e5;
BaseAnthropic.AnthropicError = AnthropicError;
BaseAnthropic.APIError = APIError;
BaseAnthropic.APIConnectionError = APIConnectionError;
BaseAnthropic.APIConnectionTimeoutError = APIConnectionTimeoutError;
BaseAnthropic.APIUserAbortError = APIUserAbortError;
BaseAnthropic.NotFoundError = NotFoundError;
BaseAnthropic.ConflictError = ConflictError;
BaseAnthropic.RateLimitError = RateLimitError;
BaseAnthropic.BadRequestError = BadRequestError;
BaseAnthropic.AuthenticationError = AuthenticationError;
BaseAnthropic.InternalServerError = InternalServerError;
BaseAnthropic.PermissionDeniedError = PermissionDeniedError;
BaseAnthropic.UnprocessableEntityError = UnprocessableEntityError;
BaseAnthropic.toFile = toFile;
var Anthropic = class extends BaseAnthropic {
  constructor() {
    super(...arguments);
    this.completions = new Completions(this);
    this.messages = new Messages2(this);
    this.models = new Models2(this);
    this.beta = new Beta(this);
  }
};
Anthropic.Completions = Completions;
Anthropic.Messages = Messages2;
Anthropic.Models = Models2;
Anthropic.Beta = Beta;

// src/infrastructure/ai/AnthropicProvider.ts
var AnthropicProvider = class {
  client;
  constructor(apiKey) {
    this.client = new Anthropic({ apiKey });
  }
  async createMessage(params) {
    const response = await this.client.messages.create({
      model: params.model,
      max_tokens: params.max_tokens || 1024,
      system: params.system,
      messages: params.messages,
      tools: params.tools
    });
    if (!response.content || response.content.length === 0) {
      throw new Error("Anthropic API returned an empty content array.");
    }
    const content = response.content[0];
    if (content.type === "tool_use") {
      return {
        role: "assistant",
        content: "",
        tool_use: {
          id: content.id,
          name: content.name,
          input: content.input
        }
      };
    }
    if (content.type === "text") {
      return {
        role: "assistant",
        content: content.text
      };
    }
    throw new Error("Unexpected response type from Anthropic");
  }
  async createMessageStream(params, onUpdate) {
    const startTime = Date.now();
    onUpdate({ type: "run_started", timestamp: startTime });
    onUpdate({ type: "stage_change", stage: "thinking", label: "Processing request..." });
    const stream = await this.client.messages.create({
      model: params.model,
      max_tokens: params.max_tokens || 1024,
      system: params.system,
      messages: params.messages,
      tools: params.tools,
      stream: true
    });
    let fullContent = "";
    let toolUse;
    let hasStartedContent = false;
    for await (const chunk of stream) {
      if (chunk.type === "content_block_delta" && chunk.delta.type === "text_delta") {
        if (!hasStartedContent) {
          hasStartedContent = true;
          onUpdate({ type: "stage_change", stage: "responding", label: "Generating response..." });
        }
        const text = chunk.delta.text;
        fullContent += text;
        onUpdate({ type: "content_delta", text });
      } else if (chunk.type === "content_block_start" && chunk.content_block.type === "tool_use") {
        onUpdate({ type: "stage_change", stage: "calling_tool", label: "Using tool..." });
        toolUse = {
          id: chunk.content_block.id,
          name: chunk.content_block.name,
          input: ""
        };
        onUpdate({
          type: "tool_call_delta",
          index: chunk.index,
          id: chunk.content_block.id,
          name: chunk.content_block.name
        });
      } else if (chunk.type === "content_block_delta" && chunk.delta.type === "input_json_delta") {
        if (toolUse) {
          toolUse.input += chunk.delta.partial_json;
          onUpdate({
            type: "tool_call_delta",
            index: chunk.index,
            argumentsDelta: chunk.delta.partial_json
          });
        }
      } else if (chunk.type === "message_delta" && chunk.usage) {
        onUpdate({
          type: "usage",
          usage: {
            inputTokens: chunk.usage.input_tokens ?? void 0,
            outputTokens: chunk.usage.output_tokens ?? void 0,
            totalTokens: (chunk.usage.input_tokens ?? 0) + (chunk.usage.output_tokens ?? 0)
          }
        });
      }
    }
    const endTime = Date.now();
    onUpdate({ type: "run_completed", timestamp: endTime, durationMs: endTime - startTime });
    if (toolUse) {
      try {
        return {
          role: "assistant",
          content: fullContent,
          tool_use: {
            id: toolUse.id,
            name: toolUse.name,
            input: JSON.parse(toolUse.input)
          }
        };
      } catch (e) {
        console.error("Failed to parse tool input json", e);
        throw e;
      }
    }
    return {
      role: "assistant",
      content: fullContent
    };
  }
  /**
   * Efficiently estimates tokens via character count.
   * Uses ConfigService.getTokensPerChar() (default 0.25 tokens/char).
   */
  estimateTokens(text) {
    const tokensPerChar = ConfigService.getTokensPerChar();
    return Math.ceil(text.length * tokensPerChar);
  }
  async listModels() {
    return [
      { id: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet (Latest)" },
      { id: "claude-3-5-haiku-20241022", name: "Claude 3.5 Haiku" },
      { id: "claude-3-opus-20240229", name: "Claude 3 Opus" },
      { id: "claude-3-sonnet-20240229", name: "Claude 3 Sonnet" },
      { id: "claude-3-haiku-20240307", name: "Claude 3 Haiku" }
    ];
  }
};

// src/infrastructure/ai/OpenRouterProvider.ts
var OpenRouterProvider = class {
  apiKey;
  baseUrl = "https://openrouter.ai/api/v1";
  constructor(apiKey) {
    this.apiKey = apiKey;
  }
  async createMessage(params) {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.apiKey}`,
        // Identification for OpenRouter analytics & rankings
        "HTTP-Referer": "https://github.com/bozoegg/Marie-New",
        "X-Title": "Marie-New VS Code Extension",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: params.model,
        messages: this.getOpenAiMessages(params),
        tools: this.getOpenAiTools(params),
        max_tokens: params.max_tokens || 1024
      })
    });
    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenRouter API error: ${error}`);
    }
    const data = await response.json();
    if (!data.choices || data.choices.length === 0) {
      throw new Error("OpenRouter API returned no choices.");
    }
    const choice = data.choices[0].message;
    if (choice.tool_calls && choice.tool_calls.length > 0) {
      const toolCall = choice.tool_calls[0];
      try {
        return {
          role: "assistant",
          content: choice.content || "",
          tool_use: {
            id: toolCall.id,
            name: toolCall.function.name,
            input: JSON.parse(toolCall.function.arguments)
          }
        };
      } catch (error) {
        console.error("Failed to parse tool arguments from OpenRouter:", getErrorMessage(error));
        return {
          role: "assistant",
          content: choice.content || `(Message error: Malformed tool arguments - ${getErrorMessage(error)})`
        };
      }
    }
    return {
      role: "assistant",
      content: choice.content || ""
    };
  }
  async createMessageStream(params, onUpdate) {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.apiKey}`,
        "HTTP-Referer": "https://github.com/bozoegg/Marie-New",
        "X-Title": "Marie-New VS Code Extension",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: params.model,
        messages: this.getOpenAiMessages(params),
        tools: this.getOpenAiTools(params),
        max_tokens: params.max_tokens || 1024,
        stream: true
      })
    });
    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenRouter API error: ${error}`);
    }
    if (!response.body) {
      throw new Error("OpenRouter API returned no body for streaming.");
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullContent = "";
    let toolCalls = {};
    const startTime = Date.now();
    let hasStartedContent = false;
    onUpdate({ type: "run_started", timestamp: startTime });
    onUpdate({ type: "stage_change", stage: "thinking", label: "Processing request..." });
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done)
          break;
        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n");
        for (const line of lines) {
          if (line.startsWith("data: ") && line !== "data: [DONE]") {
            try {
              const data = JSON.parse(line.slice(6));
              const choice = data.choices[0];
              if (choice.delta.content) {
                if (!hasStartedContent) {
                  hasStartedContent = true;
                  onUpdate({ type: "stage_change", stage: "responding", label: "Generating response..." });
                }
                fullContent += choice.delta.content;
                onUpdate({ type: "content_delta", text: choice.delta.content });
              }
              const reasoningText = choice.delta.reasoning || choice.delta.reasoning_content || choice.delta.reasoning_summary;
              if (typeof reasoningText === "string" && reasoningText.length > 0) {
                onUpdate({ type: "reasoning_delta", text: reasoningText });
              }
              if (choice.delta.tool_calls) {
                onUpdate({ type: "stage_change", stage: "calling_tool", label: "Using tool..." });
                for (const toolCall of choice.delta.tool_calls) {
                  const index = toolCall.index;
                  if (!toolCalls[index]) {
                    toolCalls[index] = {
                      id: toolCall.id || "",
                      name: toolCall.function?.name || "",
                      arguments: ""
                    };
                  }
                  if (toolCall.function?.arguments) {
                    toolCalls[index].arguments += toolCall.function.arguments;
                  }
                  onUpdate({
                    type: "tool_call_delta",
                    index,
                    id: toolCall.id,
                    name: toolCall.function?.name,
                    argumentsDelta: toolCall.function?.arguments
                  });
                }
              }
              if (data.usage) {
                const promptTokens = data.usage.prompt_tokens;
                const completionTokens = data.usage.completion_tokens;
                onUpdate({
                  type: "usage",
                  usage: {
                    inputTokens: promptTokens,
                    outputTokens: completionTokens,
                    totalTokens: data.usage.total_tokens,
                    reasoningTokens: data.usage.reasoning_tokens ?? data.usage.reasoningTokens
                  }
                });
              }
            } catch (e) {
              console.error("Error parsing OpenRouter stream chunk:", e);
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
    const endTime = Date.now();
    onUpdate({ type: "run_completed", timestamp: endTime, durationMs: endTime - startTime });
    const toolCallIndexes = Object.keys(toolCalls);
    if (toolCallIndexes.length > 0) {
      const firstTool = toolCalls[parseInt(toolCallIndexes[0])];
      try {
        return {
          role: "assistant",
          content: fullContent,
          tool_use: {
            id: firstTool.id,
            name: firstTool.name,
            input: JSON.parse(firstTool.arguments)
          }
        };
      } catch (e) {
        console.error("Failed to parse tool arguments", e);
        return {
          role: "assistant",
          content: fullContent
        };
      }
    }
    return {
      role: "assistant",
      content: fullContent
    };
  }
  getOpenAiMessages(params) {
    const messages = [];
    if (params.system) {
      messages.push({ role: "system", content: params.system });
    }
    for (const msg of params.messages) {
      if (typeof msg.content === "string") {
        messages.push({ role: msg.role, content: msg.content });
      } else if (Array.isArray(msg.content)) {
        for (const block of msg.content) {
          if (block.type === "text") {
            messages.push({ role: msg.role, content: block.text });
          } else if (block.type === "tool_use") {
            messages.push({
              role: "assistant",
              content: "",
              tool_calls: [{
                id: block.id,
                type: "function",
                function: {
                  name: block.name,
                  arguments: JSON.stringify(block.input)
                }
              }]
            });
          } else if (block.type === "tool_result") {
            messages.push({
              role: "tool",
              tool_call_id: block.tool_use_id,
              content: typeof block.content === "string" ? block.content : JSON.stringify(block.content)
            });
          }
        }
      }
    }
    return messages;
  }
  getOpenAiTools(params) {
    if (!params.tools)
      return void 0;
    return params.tools.map((tool) => ({
      type: "function",
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.input_schema
      }
    }));
  }
  estimateTokens(text) {
    const tokensPerChar = ConfigService.getTokensPerChar();
    return Math.ceil(text.length * tokensPerChar);
  }
  async listModels() {
    try {
      const response = await fetch(`${this.baseUrl}/models`);
      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.statusText}`);
      }
      const data = await response.json();
      return data.data.map((m) => ({
        id: m.id,
        name: m.name || m.id
      }));
    } catch (error) {
      console.error("Error fetching OpenRouter models:", getErrorMessage(error));
      return [
        { id: "anthropic/claude-3.5-sonnet", name: "Claude 3.5 Sonnet" },
        { id: "google/gemini-2.0-flash-001", name: "Gemini 2.0 Flash" },
        { id: "meta-llama/llama-3.3-70b-instruct", name: "Llama 3.3 70B" }
      ];
    }
  }
};

// src/Marie.ts
var Marie = class {
  constructor(context, joyService) {
    this.context = context;
    this.joyService = joyService;
    this.messages = context.workspaceState.get("marie.chatHistory") || [];
    this.config = new ConfigService();
    this.interactionService = new InteractionService();
    this.automationService = new JoyAutomationService(this.joyService["context"], this.joyService);
    this.initializeProvider();
    this.toolRegistry = new ToolRegistry();
    this.registerTools();
    this.showStartupRitual();
    this.ensureStructure();
  }
  provider = null;
  messages = [];
  toolRegistry;
  config;
  interactionService;
  joyService;
  automationService;
  async ensureStructure() {
    const root = vscode9.workspace.workspaceFolders?.[0].uri.fsPath;
    if (root) {
      await ensureJoyZoningFolders(root);
    }
  }
  showStartupRitual() {
    const principle = KONMARI_PRINCIPLES[Math.floor(Math.random() * KONMARI_PRINCIPLES.length)];
    vscode9.window.setStatusBarMessage(`Marie: ${principle}`, 1e4);
  }
  initializeProvider() {
    const providerType = ConfigService.getAiProvider();
    if (providerType === "openrouter") {
      const apiKey = ConfigService.getOpenRouterApiKey();
      if (apiKey) {
        this.provider = new OpenRouterProvider(apiKey);
      }
    } else {
      const apiKey = ConfigService.getApiKey();
      if (apiKey) {
        this.provider = new AnthropicProvider(apiKey);
      }
    }
  }
  registerTools() {
    this.toolRegistry.register({
      name: "write_file",
      description: "Write content to a file. Always use absolute paths.",
      isDestructive: true,
      input_schema: {
        type: "object",
        properties: {
          path: { type: "string", description: "The absolute path to the file" },
          content: { type: "string", description: "The content to write" }
        },
        required: ["path", "content"]
      },
      execute: async (args) => {
        const p = getStringArg(args, "path");
        const c = getStringArg(args, "content");
        await writeFile2(p, c);
        return `File written to ${p}`;
      }
    });
    this.toolRegistry.register({
      name: "discard_file",
      description: "Permanently delete a file. This is a ritual of letting go. You must express gratitude for the file's service.",
      isDestructive: true,
      input_schema: {
        type: "object",
        properties: {
          path: { type: "string", description: "The absolute path to the file to discard" }
        },
        required: ["path"]
      },
      execute: async (args) => {
        const p = getStringArg(args, "path");
        await deleteFile(p);
        await logGratitude(`Discarded '${p}'`);
        return `File '${p}' has been discarded. ${getLettingGoMessage()}`;
      }
    });
    this.toolRegistry.register({
      name: "generate_tidy_checklist",
      description: "Scan the codebase and generate a TIDYING.md checklist based on KonMari categories (Clothes/Source, Papers/Docs, Komono/Config).",
      input_schema: {
        type: "object",
        properties: {
          rootPath: { type: "string", description: "The root directory to scan" }
        },
        required: ["rootPath"]
      },
      execute: async (args) => {
        const rp = getStringArg(args, "rootPath");
        return await generateTidyChecklist(rp);
      }
    });
    this.toolRegistry.register({
      name: "fold_file",
      description: "Fold the code (Format & Organize Imports). Do this to show respect for the code you choose to keep.",
      isDestructive: true,
      input_schema: {
        type: "object",
        properties: {
          path: { type: "string", description: "The absolute path to the file to fold" }
        },
        required: ["path"]
      },
      execute: async (args) => {
        const p = getStringArg(args, "path");
        return await foldCode(p);
      }
    });
    this.toolRegistry.register({
      name: "cherish_file",
      description: "Cherish a file that is 'Sentimental' (old) but still sparks joy. This updates its timestamp.",
      isDestructive: false,
      input_schema: {
        type: "object",
        properties: {
          path: { type: "string", description: "The absolute path to the file to cherish" }
        },
        required: ["path"]
      },
      execute: async (args) => {
        const p = getStringArg(args, "path");
        return await cherishFile(p);
      }
    });
    this.toolRegistry.register({
      name: "generate_joyful_commit_message",
      description: "Get the staged git diff to generate a joyful commit message. The message should focus on value and gratitude. Pattern: '[Type]: [Summary] [Emoji]'",
      input_schema: {
        type: "object",
        properties: {
          cwd: { type: "string", description: "The current working directory (usually workspace root)" }
        },
        required: ["cwd"]
      },
      execute: async (args) => {
        const c = getStringArg(args, "cwd");
        return await getStagedDiff(c);
      }
    });
    this.toolRegistry.register({
      name: "log_reflection",
      description: "Log a personal reflection or idea to JOURNAL.md.",
      input_schema: {
        type: "object",
        properties: {
          message: { type: "string", description: "The reflection to log" }
        },
        required: ["message"]
      },
      execute: async (args) => {
        const m = getStringArg(args, "message");
        await logReflection(m);
        return "Reflection logged to JOURNAL.md. \u{1F4D3}";
      }
    });
    this.toolRegistry.register({
      name: "generate_joy_dashboard",
      description: "Generate JOY.md, a dashboard of your workspace's joy score, 'Hall of Fame' files, and recent reflections.",
      input_schema: {
        type: "object",
        properties: {
          rootPath: { type: "string", description: "The root directory to scan" }
        },
        required: ["rootPath"]
      },
      execute: async (args) => {
        const rp = getStringArg(args, "rootPath");
        return await generateJoyDashboard(rp);
      }
    });
    this.toolRegistry.register({
      name: "set_intention",
      description: "Set a session intention (e.g., 'Focus on Simplicity') to be displayed in the Status Bar.",
      input_schema: {
        type: "object",
        properties: {
          intention: { type: "string", description: "The intention to set" }
        },
        required: ["intention"]
      },
      execute: async (args) => {
        const i = getStringArg(args, "intention");
        this.joyService.setIntention(i);
        return `Intention set: '${i}'`;
      }
    });
    this.toolRegistry.register({
      name: "read_file",
      description: "Read content from a file. Always use absolute paths.",
      input_schema: {
        type: "object",
        properties: {
          path: { type: "string", description: "The absolute path to the file" }
        },
        required: ["path"]
      },
      execute: async (args) => {
        const p = getStringArg(args, "path");
        return await readFile2(p);
      }
    });
    this.toolRegistry.register({
      name: "execute_command",
      description: "Execute a shell command (stdout/stderr captured). Use this to run tests, list directories, or other system operations.",
      isDestructive: true,
      input_schema: {
        type: "object",
        properties: {
          command: { type: "string", description: "The command to execute" }
        },
        required: ["command"]
      },
      execute: async (args) => {
        const c = getStringArg(args, "command");
        return await executeCommand(c);
      }
    });
    this.toolRegistry.register({
      name: "list_files",
      description: "List files in a directory.",
      input_schema: {
        type: "object",
        properties: {
          path: { type: "string", description: "The directory path" }
        },
        required: ["path"]
      },
      execute: async (args) => {
        const p = getStringArg(args, "path");
        const files = await listFiles(p);
        return JSON.stringify(files);
      }
    });
    this.toolRegistry.register({
      name: "search_files",
      description: "Search for a string in files within a directory (recursive). Returns list of matching files.",
      input_schema: {
        type: "object",
        properties: {
          query: { type: "string", description: "The string to search for" },
          path: { type: "string", description: "The directory to search in" }
        },
        required: ["query", "path"]
      },
      execute: async (args) => {
        const q = getStringArg(args, "query");
        const p = getStringArg(args, "path");
        return await searchFiles(q, p);
      }
    });
    this.toolRegistry.register({
      name: "replace_in_file",
      description: "Replace occurrences of a string in a specific file. Be careful with this.",
      isDestructive: true,
      input_schema: {
        type: "object",
        properties: {
          path: { type: "string", description: "The file path" },
          search: { type: "string", description: "The exact string to replace" },
          replace: { type: "string", description: "The replacement string" }
        },
        required: ["path", "search", "replace"]
      },
      execute: async (args) => {
        const p = getStringArg(args, "path");
        const s = getStringArg(args, "search");
        const r = getStringArg(args, "replace");
        return await replaceInFile(p, s, r);
      }
    });
    this.toolRegistry.register({
      name: "organize_joy_zones",
      description: "Sweep the project and relocate files into their proper JOY zones (domain, infrastructure, plumbing) based on their contents and purpose.",
      isDestructive: true,
      input_schema: {
        type: "object",
        properties: {
          reason: { type: "string", description: "The reason for this reorganization" }
        },
        required: ["reason"]
      },
      execute: async (args) => {
        const root = vscode9.workspace.workspaceFolders?.[0].uri.fsPath;
        if (!root)
          return "No workspace detected.";
        const proposals = await proposeReorganization(root);
        if (proposals.length === 0)
          return "The project structure perfectly reflects the JOY concept. \u2728";
        let output = "I have identified several opportunities to refine our structure:\n\n";
        proposals.forEach((p) => {
          output += `- **${p.file}**: Move to \`${p.suggestedPath}\`
  *Reason*: ${p.reason}

`;
        });
        output += "Would you like me to apply these changes? Use the `apply_joy_relocation` tool to proceed.";
        return output;
      }
    });
    this.toolRegistry.register({
      name: "apply_joy_relocation",
      description: "Apply a proposed JOY relocation move.",
      isDestructive: true,
      input_schema: {
        type: "object",
        properties: {
          plans: {
            type: "array",
            items: {
              type: "object",
              properties: {
                from: { type: "string" },
                to: { type: "string" }
              },
              required: ["from", "to"]
            }
          }
        },
        required: ["plans"]
      },
      execute: async (args) => {
        const plans = getArrayArg(args, "plans");
        const root = vscode9.workspace.workspaceFolders?.[0].uri.fsPath;
        if (!root)
          return "No workspace detected.";
        for (const plan of plans) {
          try {
            const oldPath = path5.join(root, plan.from);
            const newPath = path5.join(root, plan.to);
            await vscode9.workspace.fs.rename(vscode9.Uri.file(oldPath), vscode9.Uri.file(newPath), { overwrite: true });
          } catch (error) {
            return `Error relocating ${plan.from}: ${getErrorMessage(error)}`;
          }
        }
        return `Relocation complete. The garden is now in order. \u{1F338}`;
      }
    });
    this.toolRegistry.register({
      name: "restore_project_order",
      description: "Automatically batch-relocate all files to their proper JOY zones. Use with caution.",
      isDestructive: true,
      input_schema: {
        type: "object",
        properties: {
          reason: { type: "string", description: "The reason for this deep restoration" }
        },
        required: ["reason"]
      },
      execute: async (args) => {
        const root = vscode9.workspace.workspaceFolders?.[0].uri.fsPath;
        if (!root)
          return "No workspace detected.";
        const result = await executeRestoration(root);
        await this.joyService.addAchievement(`Executed a Great Restoration: ${args.reason} \u2728`, 100);
        return result;
      }
    });
    this.toolRegistry.register({
      name: "synthesize_zone_manuals",
      description: "Automatically update README files in each zone to reflect their current contents and purpose.",
      input_schema: {
        type: "object",
        properties: {}
      },
      execute: async () => {
        const root = vscode9.workspace.workspaceFolders?.[0].uri.fsPath;
        if (!root)
          return "No workspace detected.";
        return await synthesizeZoneManuals(root);
      }
    });
    this.toolRegistry.register({
      name: "execute_genesis_ritual",
      description: "Convert an entire project to the JOY structure. Proactively moves files to their designated zones. \u{1F30A}\u2728",
      input_schema: {
        type: "object",
        properties: {}
      },
      execute: async () => {
        return await this.automationService.triggerGenesis();
      }
    });
    this.toolRegistry.register({
      name: "sow_joy_feature",
      description: "Scaffold a new feature structure across all JOY zones (Domain, Infrastructure, Plumbing). \u{1F331}",
      input_schema: {
        type: "object",
        properties: {
          name: { type: "string", description: "The name of the feature (e.g. 'auth', 'user_profile')" },
          intent: { type: "string", description: "The architectural intent of this feature." }
        },
        required: ["name", "intent"]
      },
      execute: async (args) => {
        const n = getStringArg(args, "name");
        const i = getStringArg(args, "intent");
        return await this.automationService.sowJoyFeature(n, i);
      }
    });
    this.toolRegistry.register({
      name: "perform_garden_pulse",
      description: "Deep audit of project structure and scaffolding. Proactively checks for structural drift and migration needs.",
      input_schema: {
        type: "object",
        properties: {}
      },
      execute: async () => {
        return await this.automationService.performGardenPulse();
      }
    });
    this.toolRegistry.register({
      name: "check_code_health",
      description: "Analyze a file for complexity, TODOs, and 'any' types. Returns a health report.",
      input_schema: {
        type: "object",
        properties: {
          path: { type: "string", description: "The absolute path to the file" }
        },
        required: ["path"]
      },
      execute: async (args) => {
        const p = getStringArg(args, "path");
        return await checkCodeHealth(p);
      }
    });
  }
  createRunTelemetry(userText) {
    return {
      runId: `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      startedAt: Date.now(),
      steps: 0,
      tools: 0,
      objectives: [
        { id: "understand_request", label: "Understand request context", status: "in_progress", context: userText.slice(0, 120) },
        { id: "execute_plan", label: "Execute plan with tools and approvals", status: "pending" },
        { id: "deliver_result", label: "Deliver final result with summary", status: "pending" }
      ],
      activeObjectiveId: "understand_request",
      achieved: [],
      waitingForApproval: false,
      currentContext: "Reviewing request and planning approach."
    };
  }
  elapsedMs(run) {
    return Date.now() - run.startedAt;
  }
  emitEvent(callbacks, event) {
    callbacks?.onEvent?.(event);
  }
  setObjectiveStatus(run, objectiveId, status, context) {
    const objective = run.objectives.find((o) => o.id === objectiveId);
    if (!objective)
      return;
    objective.status = status;
    if (context)
      objective.context = context;
  }
  recordAchievement(run, achievement) {
    if (!run.achieved.includes(achievement)) {
      run.achieved.push(achievement);
    }
  }
  emitProgressUpdate(callbacks, run, context) {
    if (context) {
      run.currentContext = context;
    }
    const completed = run.objectives.filter((o) => o.status === "completed").length;
    const completionPercent = Math.round(completed / run.objectives.length * 100);
    this.emitEvent(callbacks, {
      type: "progress_update",
      runId: run.runId,
      completionPercent,
      activeObjectiveId: run.activeObjectiveId,
      objectives: run.objectives.map((o) => ({ ...o })),
      achieved: [...run.achieved],
      waitingForApproval: run.waitingForApproval,
      context: run.currentContext,
      elapsedMs: this.elapsedMs(run)
    });
  }
  mapProviderStage(stage) {
    if (stage === "thinking" || stage === "planning" || stage === "responding" || stage === "calling_tool" || stage === "editing" || stage === "finalizing" || stage === "done" || stage === "error") {
      return stage;
    }
    return "thinking";
  }
  async handleMessage(text, callbacks) {
    this.initializeProvider();
    if (!this.provider) {
      return "Please set your API Key in VS Code Settings (Marie > Api Key or OpenRouter Api Key).";
    }
    const run = this.createRunTelemetry(text);
    this.emitEvent(callbacks, { type: "run_started", runId: run.runId, startedAt: run.startedAt });
    this.emitEvent(callbacks, {
      type: "stage",
      runId: run.runId,
      stage: "planning",
      label: "Understanding request and preparing objectives",
      elapsedMs: this.elapsedMs(run)
    });
    this.emitProgressUpdate(callbacks, run, "Understanding request and preparing objectives.");
    this.messages.push({ role: "user", content: text });
    await this.saveHistory();
    try {
      return await this.chatLoop(callbacks, run);
    } catch (error) {
      this.emitEvent(callbacks, {
        type: "run_error",
        runId: run.runId,
        elapsedMs: this.elapsedMs(run),
        message: getErrorMessage(error)
      });
      return `Error communicating with AI: ${getErrorMessage(error)}`;
    }
  }
  async saveHistory() {
    if (this.messages.length > 50) {
      this.messages = this.messages.slice(this.messages.length - 50);
    }
    await this.context.workspaceState.update("marie.chatHistory", this.messages);
  }
  async clearHistory() {
    this.messages = [];
    await this.context.workspaceState.update("marie.chatHistory", []);
  }
  async getModels() {
    this.initializeProvider();
    if (!this.provider)
      return [];
    return await this.provider.listModels();
  }
  async chatLoop(callbacks, run) {
    if (!this.provider)
      throw new Error("AI provider not initialized");
    this.messages = await ContextManager.manage(this.messages, this.provider);
    const params = {
      model: ConfigService.getModel(),
      max_tokens: 1024,
      messages: this.messages,
      system: SYSTEM_PROMPT,
      tools: this.toolRegistry.getTools()
    };
    const handleAIEvent = (event) => {
      if (event.type === "stage_change") {
        const mappedStage = this.mapProviderStage(event.stage);
        run.steps += 1;
        if (mappedStage === "responding" || mappedStage === "calling_tool" || mappedStage === "editing") {
          this.setObjectiveStatus(run, "understand_request", "completed", "Request context understood.");
          this.setObjectiveStatus(run, "execute_plan", "in_progress", event.label || "Executing with available tools.");
          run.activeObjectiveId = "execute_plan";
        }
        this.emitEvent(callbacks, {
          type: "stage",
          runId: run.runId,
          stage: mappedStage,
          label: event.label || mappedStage,
          elapsedMs: this.elapsedMs(run)
        });
        this.emitEvent(callbacks, {
          type: "step",
          runId: run.runId,
          step: run.steps,
          label: event.label || `Stage: ${mappedStage}`,
          elapsedMs: this.elapsedMs(run)
        });
        this.emitProgressUpdate(callbacks, run, event.label || `Stage changed to ${mappedStage}.`);
        return;
      }
      if (event.type === "content_delta") {
        this.emitEvent(callbacks, {
          type: "content_delta",
          runId: run.runId,
          text: event.text,
          elapsedMs: this.elapsedMs(run)
        });
        callbacks?.onStream?.(event.text);
        return;
      }
      if (event.type === "reasoning_delta") {
        this.emitEvent(callbacks, {
          type: "reasoning",
          runId: run.runId,
          text: event.text,
          elapsedMs: this.elapsedMs(run)
        });
        return;
      }
      if (event.type === "usage") {
        run.usage = event.usage;
        this.emitEvent(callbacks, {
          type: "usage",
          runId: run.runId,
          usage: event.usage,
          elapsedMs: this.elapsedMs(run)
        });
      }
    };
    const response = callbacks?.onStream || callbacks?.onEvent ? await this.provider.createMessageStream(params, handleAIEvent) : await this.provider.createMessage(params);
    this.messages.push({
      role: "assistant",
      content: response.tool_use ? [{ type: "tool_use", ...response.tool_use }] : response.content
    });
    await this.saveHistory();
    if (response.tool_use) {
      const toolName = response.tool_use.name;
      const toolInput = response.tool_use.input;
      let toolResult = "";
      const toolDef = this.toolRegistry.getTool(toolName);
      let allowed = true;
      run.tools += 1;
      this.emitEvent(callbacks, {
        type: "tool",
        runId: run.runId,
        phase: "start",
        name: toolName,
        input: toolInput,
        elapsedMs: this.elapsedMs(run)
      });
      this.emitProgressUpdate(callbacks, run, `Executing tool: ${toolName}`);
      if (toolDef?.isDestructive) {
        run.waitingForApproval = true;
        this.emitEvent(callbacks, {
          type: "checkpoint",
          runId: run.runId,
          status: "awaiting_approval",
          toolName,
          summary: {
            what: `Execute destructive tool '${toolName}'.`,
            why: "This action modifies files or system state.",
            impact: "Execution is paused until human approval is given."
          },
          elapsedMs: this.elapsedMs(run)
        });
        this.emitProgressUpdate(callbacks, run, `Awaiting approval for '${toolName}'.`);
        allowed = await InteractionService.requestPermission(toolName, toolInput);
      }
      if (!allowed) {
        toolResult = "User denied permission for this action.";
        run.waitingForApproval = false;
        this.emitEvent(callbacks, {
          type: "checkpoint",
          runId: run.runId,
          status: "denied",
          toolName,
          summary: {
            what: `Denied destructive tool '${toolName}'.`,
            why: "Human-in-the-loop approval rejected the action.",
            impact: "Marie will continue without this modification."
          },
          elapsedMs: this.elapsedMs(run)
        });
        this.emitEvent(callbacks, {
          type: "tool",
          runId: run.runId,
          phase: "denied",
          name: toolName,
          input: toolInput,
          message: toolResult,
          elapsedMs: this.elapsedMs(run)
        });
        this.recordAchievement(run, `Denied ${toolName} by human approval`);
        this.emitProgressUpdate(callbacks, run, `Tool '${toolName}' was denied by user.`);
      } else {
        if (toolDef?.isDestructive) {
          run.waitingForApproval = false;
          this.emitEvent(callbacks, {
            type: "checkpoint",
            runId: run.runId,
            status: "approved",
            toolName,
            summary: {
              what: `Approved destructive tool '${toolName}'.`,
              why: "Human-in-the-loop approval granted execution.",
              impact: "Marie will proceed with the requested change."
            },
            elapsedMs: this.elapsedMs(run)
          });
        }
        try {
          let diff;
          if (toolName === "write_file") {
            const path7 = getStringArg(toolInput, "path");
            const content = getStringArg(toolInput, "content");
            try {
              const oldContent = await readFile2(path7);
              diff = { old: oldContent, new: content };
            } catch (e) {
              diff = { old: "", new: content };
            }
          } else if (toolName === "replace_in_file") {
            const path7 = getStringArg(toolInput, "path");
            const search = getStringArg(toolInput, "search");
            const replace = getStringArg(toolInput, "replace");
            try {
              const oldContent = await readFile2(path7);
              const newContent = oldContent.split(search).join(replace);
              diff = { old: oldContent, new: newContent };
            } catch (e) {
            }
          }
          if (callbacks?.onTool) {
            callbacks.onTool({ name: toolName, input: toolInput, diff });
          } else if (callbacks?.onStream) {
            callbacks.onStream(`

*Executing tool: ${toolName}...*

`);
          }
          toolResult = await this.toolRegistry.execute(toolName, toolInput);
          this.emitEvent(callbacks, {
            type: "tool",
            runId: run.runId,
            phase: "complete",
            name: toolName,
            input: toolInput,
            diff,
            message: toolResult,
            elapsedMs: this.elapsedMs(run)
          });
          this.recordAchievement(run, `Completed tool: ${toolName}`);
          this.emitProgressUpdate(callbacks, run, `Tool '${toolName}' completed.`);
          if (callbacks?.onStream && !callbacks?.onTool) {
            callbacks.onStream(`

*Tool execution complete.*

`);
          }
        } catch (error) {
          toolResult = `Error executing tool ${toolName}: ${getErrorMessage(error)}`;
          this.emitEvent(callbacks, {
            type: "tool",
            runId: run.runId,
            phase: "error",
            name: toolName,
            input: toolInput,
            message: toolResult,
            elapsedMs: this.elapsedMs(run)
          });
          this.emitProgressUpdate(callbacks, run, `Tool '${toolName}' failed.`);
        }
      }
      this.messages.push({
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: response.tool_use.id,
            content: toolResult
          }
        ]
      });
      await this.saveHistory();
      return await this.chatLoop(callbacks, run);
    }
    this.setObjectiveStatus(run, "understand_request", "completed", "Request context understood.");
    this.setObjectiveStatus(run, "execute_plan", "completed", "Execution phase completed.");
    this.setObjectiveStatus(run, "deliver_result", "completed", "Prepared and delivered response.");
    run.activeObjectiveId = "deliver_result";
    run.steps += 1;
    this.emitEvent(callbacks, {
      type: "stage",
      runId: run.runId,
      stage: "finalizing",
      label: "Finalizing response",
      elapsedMs: this.elapsedMs(run)
    });
    this.emitEvent(callbacks, {
      type: "step",
      runId: run.runId,
      step: run.steps,
      label: "Finalizing response",
      elapsedMs: this.elapsedMs(run)
    });
    this.recordAchievement(run, "Generated final response");
    this.emitProgressUpdate(callbacks, run, "Final response delivered.");
    this.emitEvent(callbacks, {
      type: "stage",
      runId: run.runId,
      stage: "done",
      label: "Run complete",
      elapsedMs: this.elapsedMs(run)
    });
    this.emitEvent(callbacks, {
      type: "run_completed",
      runId: run.runId,
      elapsedMs: this.elapsedMs(run),
      steps: run.steps,
      tools: run.tools,
      usage: run.usage
    });
    return response.content;
  }
};

// src/providers/SidebarProvider.ts
var vscode10 = __toESM(require("vscode"));
var path6 = __toESM(require("path"));
var SidebarProvider = class {
  constructor(_extensionUri, _marie) {
    this._extensionUri = _extensionUri;
    this._marie = _marie;
  }
  _view;
  _statusBar;
  setStatusBar(item) {
    this._statusBar = item;
  }
  postMessage(message) {
    if (this._view) {
      this._view.webview.postMessage(message);
    }
  }
  resolveWebviewView(webviewView, _context, _token) {
    this._view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._extensionUri]
    };
    webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);
    const config = vscode10.workspace.getConfiguration("marie");
    webviewView.webview.postMessage({
      type: "onSettings",
      value: {
        apiKey: config.get("apiKey"),
        openrouterApiKey: config.get("openrouterApiKey"),
        aiProvider: config.get("aiProvider"),
        model: config.get("model")
      }
    });
    webviewView.webview.onDidReceiveMessage(async (data) => {
      switch (data.type) {
        case "confirmDelete": {
          try {
            const fileUriToDelete = vscode10.Uri.file(data.value);
            await vscode10.workspace.fs.delete(fileUriToDelete);
            vscode10.window.showInformationMessage(`Let go of ${path6.basename(data.value)} with gratitude. \u{1F342}`);
          } catch (e) {
            vscode10.window.showErrorMessage(`Could not delete ${data.value}: ${getErrorMessage(e)}`);
          }
          break;
        }
        case "showDiff": {
          const { modified } = data.value;
          const editor = vscode10.window.activeTextEditor;
          if (editor) {
            const original = editor.document.getText();
            const fileName = vscode10.workspace.asRelativePath(editor.document.fileName);
            const doc = await vscode10.workspace.openTextDocument({
              content: original,
              language: editor.document.languageId
            });
            const newDoc = await vscode10.workspace.openTextDocument({
              content: modified,
              language: editor.document.languageId
            });
            vscode10.commands.executeCommand("vscode.diff", doc.uri, newDoc.uri, `${fileName} (Suggested Changes)`);
          } else {
            vscode10.window.showWarningMessage("Please open a file to preview changes against.");
          }
          break;
        }
        case "insertAtCursor": {
          const editor = vscode10.window.activeTextEditor;
          if (editor) {
            editor.edit((editBuilder) => {
              editBuilder.insert(editor.selection.active, data.value);
            });
            vscode10.window.showInformationMessage("Code inserted at cursor. \u2728");
          }
          break;
        }
        case "onStatusChange": {
          if (this._statusBar) {
            const status = data.value;
            if (status === "thinking") {
              this._statusBar.text = "$(loading~spin) Marie is thinking...";
              this._statusBar.color = new vscode10.ThemeColor("progressBar.background");
            } else if (status === "responding") {
              this._statusBar.text = "$(pencil) Marie is responding...";
              this._statusBar.color = new vscode10.ThemeColor("textLink.foreground");
            } else {
              this._statusBar.text = "$(sparkle) Marie";
              this._statusBar.color = void 0;
            }
          }
          break;
        }
        case "onMessage": {
          if (!data.value)
            return;
          const response = await this._marie.handleMessage(data.value, {
            onStream: (chunk) => {
              webviewView.webview.postMessage({
                type: "onStreamUpdate",
                value: chunk
              });
            },
            onTool: (tool) => {
              webviewView.webview.postMessage({
                type: "onToolCall",
                value: tool
              });
            },
            onEvent: (event) => {
              if (event.type === "run_started") {
                webviewView.webview.postMessage({
                  type: "onRunStart",
                  value: { runId: event.runId, timestamp: event.startedAt }
                });
              } else if (event.type === "run_completed") {
                webviewView.webview.postMessage({
                  type: "onRunComplete",
                  value: {
                    runId: event.runId,
                    elapsedMs: event.elapsedMs,
                    steps: event.steps,
                    tools: event.tools,
                    usage: event.usage
                  }
                });
              } else if (event.type === "stage") {
                webviewView.webview.postMessage({
                  type: "onStageChange",
                  value: { stage: event.stage, label: event.label }
                });
              } else if (event.type === "step") {
                webviewView.webview.postMessage({
                  type: "onStepUpdate",
                  value: { step: event.step, label: event.label }
                });
              } else if (event.type === "reasoning") {
                webviewView.webview.postMessage({
                  type: "onReasoningUpdate",
                  value: event.text
                });
              } else if (event.type === "usage") {
                webviewView.webview.postMessage({
                  type: "onUsageUpdate",
                  value: event.usage
                });
              } else if (event.type === "progress_update") {
                webviewView.webview.postMessage({
                  type: "onProgressUpdate",
                  value: event
                });
              } else if (event.type === "checkpoint") {
                webviewView.webview.postMessage({
                  type: "onCheckpointState",
                  value: event
                });
              } else if (event.type === "run_error") {
                webviewView.webview.postMessage({
                  type: "onRunError",
                  value: event
                });
              }
            }
          });
          webviewView.webview.postMessage({
            type: "onResponse",
            value: response
          });
          break;
        }
        case "updateSettings": {
          const config2 = vscode10.workspace.getConfiguration("marie");
          const { apiKey, openrouterApiKey, aiProvider, model } = data.value;
          await config2.update("apiKey", apiKey, vscode10.ConfigurationTarget.Global);
          await config2.update("openrouterApiKey", openrouterApiKey, vscode10.ConfigurationTarget.Global);
          await config2.update("aiProvider", aiProvider, vscode10.ConfigurationTarget.Global);
          await config2.update("model", model, vscode10.ConfigurationTarget.Global);
          vscode10.window.showInformationMessage("Marie settings updated! \u2728");
          break;
        }
        case "openFile": {
          const fileName = data.value;
          const workspaceFolders = vscode10.workspace.workspaceFolders;
          if (workspaceFolders) {
            const uri = vscode10.Uri.joinPath(workspaceFolders[0].uri, fileName);
            vscode10.commands.executeCommand("vscode.open", uri);
          }
          break;
        }
        case "getProjectHealth": {
          const health = await this._marie.joyService.getProjectHealth();
          webviewView.webview.postMessage({
            type: "onProjectHealth",
            value: health
          });
          break;
        }
        case "foldCode": {
          vscode10.commands.executeCommand("editor.foldAll");
          vscode10.window.showInformationMessage("Code folded to reveal the spark of joy. \u2728");
          break;
        }
        case "requestTidy": {
          vscode10.commands.executeCommand("editor.action.formatDocument");
          vscode10.commands.executeCommand("editor.action.organizeImports");
          vscode10.window.showInformationMessage("Tidied up! \u2728");
          break;
        }
        case "plantIntent": {
          const { fileName, intent, finalPath } = data.value;
          const root = vscode10.workspace.workspaceFolders?.[0].uri.fsPath;
          if (root && finalPath && finalPath !== fileName) {
            try {
              const oldPath = path6.join(root, fileName);
              const newPath = path6.join(root, finalPath);
              await vscode10.workspace.fs.rename(
                vscode10.Uri.file(oldPath),
                vscode10.Uri.file(newPath),
                { overwrite: true }
              );
              vscode10.window.showInformationMessage(`Planted ${path6.basename(finalPath)} in the ${finalPath.split("/")[1] || "proper"} zone. \u{1F331}`);
            } catch (e) {
              console.error("Failed to relocate file:", e);
            }
          }
          await this._marie.joyService.addAchievement(`Planted intent for ${path6.basename(finalPath || fileName)}: "${intent}" \u2728`, 15);
          break;
        }
        case "insertCode": {
          const editor = vscode10.window.activeTextEditor;
          if (editor) {
            editor.edit((editBuilder) => {
              editBuilder.insert(editor.selection.active, data.value);
            });
          }
          break;
        }
      }
    });
    this._sendActiveFileData(vscode10.window.activeTextEditor?.document);
    vscode10.window.onDidChangeActiveTextEditor((e) => {
      this._sendActiveFileData(e?.document);
    });
  }
  clearChat() {
    if (this._view) {
      this._view.webview.postMessage({ type: "triggerClear" });
    }
  }
  _sendActiveFileData(document) {
    if (this._view) {
      const fileName = document ? vscode10.workspace.asRelativePath(document.fileName) : "No active file";
      this._view.webview.postMessage({
        type: "onActiveFile",
        value: fileName
      });
    }
  }
  _getHtmlForWebview(webview) {
    const scriptUri = webview.asWebviewUri(vscode10.Uri.joinPath(this._extensionUri, "webview-ui", "build", "assets", "index.js"));
    const styleUri = webview.asWebviewUri(vscode10.Uri.joinPath(this._extensionUri, "webview-ui", "build", "assets", "index.css"));
    const nonce = getNonce();
    return `<!DOCTYPE html>
            <html lang="en">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <link href="${styleUri}" rel="stylesheet">
                <title>Marie Chat</title>
            </head>
            <body>
                <div id="root"></div>
                <script nonce="${nonce}">
                    const vscode = acquireVsCodeApi();
                </script>
                <script nonce="${nonce}" type="module" src="${scriptUri}"></script>
            </body>
            </html>`;
  }
};
function getNonce() {
  let text = "";
  const possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}

// src/services/JoyService.ts
var vscode11 = __toESM(require("vscode"));
var JoyService = class {
  constructor(context, joyLog) {
    this.context = context;
    this.joyLog = joyLog;
    this.statusBarItem = vscode11.window.createStatusBarItem(vscode11.StatusBarAlignment.Right, 100);
    context.subscriptions.push(this.statusBarItem);
    this.intention = context.workspaceState.get("marie.intention") || null;
    context.subscriptions.push(
      vscode11.window.onDidChangeActiveTextEditor(() => this.updateJoyStatus())
    );
    context.subscriptions.push(
      vscode11.workspace.onDidSaveTextDocument(async (doc) => {
        await this.updateJoyStatus();
        const config = vscode11.workspace.getConfiguration("marie");
        if (config.get("strictMode")) {
          const healthJson = await checkCodeHealth(doc.fileName);
          const health = JSON.parse(healthJson);
          if (health.zoningHealth?.isBackflowPresent) {
            vscode11.window.showWarningMessage(`\u26A0\uFE0F Strict Mode: Zoning Violation detected in ${vscode11.workspace.asRelativePath(doc.fileName)}. Please respect the Downward Flow Law.`);
          }
        }
      })
    );
    this.updateJoyStatus();
  }
  statusBarItem;
  _onJoyScoreChange = new vscode11.EventEmitter();
  onJoyScoreChange = this._onJoyScoreChange.event;
  intention = null;
  _lastProjectScore = null;
  async addAchievement(description, points = 10) {
    return await this.joyLog.addAchievement(description, points);
  }
  async setIntention(intention) {
    this.intention = intention;
    await this.context.workspaceState.update("marie.intention", intention);
    this.updateJoyStatus();
  }
  async getProjectHealth() {
    const rootPath = vscode11.workspace.workspaceFolders?.[0].uri.fsPath;
    if (!rootPath)
      return null;
    const files = await vscode11.workspace.findFiles("**/*.{ts,js,tsx,jsx}", "**/node_modules/**");
    let totalScore = 0;
    let fileCount = 0;
    let zoningViolations = 0;
    let joyfulFiles = 0;
    let plumbingFiles = 0;
    const migrationAlerts = [];
    for (const file of files.slice(0, 30)) {
      try {
        const healthJson = await checkCodeHealth(file.fsPath);
        const health = JSON.parse(healthJson);
        totalScore += health.joyScore;
        fileCount++;
        if (health.zoningHealth?.isBackflowPresent) {
          zoningViolations++;
        }
        if (health.zoningHealth?.migrationNeed?.shouldMigrate) {
          migrationAlerts.push({
            file: vscode11.workspace.asRelativePath(file),
            reason: health.zoningHealth.migrationNeed.reason || "Conceptual drift detected."
          });
        }
        if (file.fsPath.includes("/domain/"))
          joyfulFiles++;
        else if (file.fsPath.includes("/plumbing/"))
          plumbingFiles++;
      } catch {
      }
    }
    const average = fileCount > 0 ? Math.round(totalScore / fileCount) : 100;
    const clusteringAlerts = await proposeClustering(rootPath);
    const isJoyful = await isProjectJoyful(rootPath);
    if (this._lastProjectScore !== null && average > this._lastProjectScore) {
      await this.joyLog.addAchievement(`Project health improved to ${average}! \u2728`, 50);
    }
    this._lastProjectScore = average;
    return {
      average,
      fileCount,
      log: this.joyLog.getLog(),
      zoningViolations,
      joyfulFiles,
      plumbingFiles,
      migrationAlerts,
      clusteringAlerts,
      isJoyful
    };
  }
  _onLettingGoRequest = new vscode11.EventEmitter();
  onLettingGoRequest = this._onLettingGoRequest.event;
  async requestLettingGo(path7) {
    let lines = 0;
    try {
      const content = await vscode11.workspace.fs.readFile(vscode11.Uri.file(path7));
      lines = content.toString().split("\n").length;
    } catch (error) {
    }
    this._onLettingGoRequest.fire({ path: path7, lines });
  }
  async updateJoyStatus() {
    const editor = vscode11.window.activeTextEditor;
    let text = "";
    let tooltip = "";
    if (this.intention) {
      text = `$(heart) Intention: ${this.intention} `;
      tooltip += `Current Intention: ${this.intention}

`;
    }
    if (!editor) {
      if (this.intention) {
        this.statusBarItem.text = text;
        this.statusBarItem.tooltip = tooltip;
        this.statusBarItem.show();
      } else {
        this.statusBarItem.hide();
      }
      return;
    }
    const doc = editor.document;
    if (doc.uri.scheme === "file" && this.isSupportedFile(doc.fileName)) {
      try {
        const healthJson = await checkCodeHealth(doc.fileName);
        const health = JSON.parse(healthJson);
        const score = health.joyScore;
        if (score === 100) {
          await this.joyLog.addAchievement(`Reached 100% Joy in ${vscode11.workspace.asRelativePath(doc.fileName)}! \u2764\uFE0F`, 20);
        }
        let icon = "$(sparkle)";
        if (score === 100)
          icon = "$(heart)";
        else if (score >= 80)
          icon = "$(sparkle)";
        else if (score >= 50)
          icon = "$(warning)";
        else
          icon = "$(trash)";
        text += `${icon} Joy: ${score}`;
        tooltip += `Joy Status: ${health.joyStatus}

${health.tips.join("\n")}`;
        this._onJoyScoreChange.fire({ score, status: health.joyStatus, tips: health.tips });
      } catch (error) {
      }
    }
    if (text) {
      this.statusBarItem.text = text;
      this.statusBarItem.tooltip = tooltip;
      this.statusBarItem.show();
    } else {
      this.statusBarItem.hide();
    }
  }
  isSupportedFile(fileName) {
    return fileName.endsWith(".ts") || fileName.endsWith(".js") || fileName.endsWith(".tsx") || fileName.endsWith(".jsx");
  }
};

// src/services/JoyLogService.ts
var vscode12 = __toESM(require("vscode"));
var JoyLogService = class _JoyLogService {
  constructor(context) {
    this.context = context;
    this._loadLog();
  }
  static STORAGE_KEY = "marie.joyLog";
  _log = [];
  _onAchievementAdded = new vscode12.EventEmitter();
  onAchievementAdded = this._onAchievementAdded.event;
  _loadLog() {
    const saved = this.context.globalState.get(_JoyLogService.STORAGE_KEY);
    this._log = saved || [];
  }
  async addAchievement(description, points = 10) {
    const achievement = {
      id: Math.random().toString(36).substring(7),
      description,
      timestamp: Date.now(),
      points
    };
    this._log.unshift(achievement);
    if (this._log.length > 100) {
      this._log = this._log.slice(0, 100);
    }
    await this.context.globalState.update(_JoyLogService.STORAGE_KEY, this._log);
    this._onAchievementAdded.fire(achievement);
    return achievement;
  }
  getLog() {
    return this._log;
  }
  getStats() {
    const totalPoints = this._log.reduce((acc, curr) => acc + curr.points, 0);
    return {
      totalPoints,
      count: this._log.length,
      recent: this._log.slice(0, 5)
    };
  }
  async clearLog() {
    this._log = [];
    await this.context.globalState.update(_JoyLogService.STORAGE_KEY, []);
  }
};

// src/extension.ts
function activate(context) {
  console.log("Marie is waking up... \u2728");
  const joyLogService = new JoyLogService(context);
  const joyService = new JoyService(context, joyLogService);
  const marie = new Marie(context, joyService);
  const sidebarProvider = new SidebarProvider(context.extensionUri, marie);
  joyService.onJoyScoreChange((event) => {
    sidebarProvider.postMessage({ type: "onJoyScore", value: event });
  });
  joyService.onLettingGoRequest((event) => {
    sidebarProvider.postMessage({
      type: "requestLettingGo",
      value: { fileName: vscode13.workspace.asRelativePath(event.path), lines: event.lines, fullPath: event.path }
    });
  });
  joyLogService.onAchievementAdded((achievement) => {
    sidebarProvider.postMessage({ type: "onToast", value: achievement.description });
  });
  const statusBarItem = vscode13.window.createStatusBarItem(vscode13.StatusBarAlignment.Right, 100);
  statusBarItem.command = "marie-new.focusMarie";
  statusBarItem.text = "$(sparkle) Marie";
  statusBarItem.tooltip = "Click to focus Marie chat";
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);
  sidebarProvider.setStatusBar(statusBarItem);
  context.subscriptions.push(
    vscode13.window.registerWebviewViewProvider(
      "marie-new.SidebarProvider",
      sidebarProvider
    )
  );
  context.subscriptions.push(
    vscode13.commands.registerCommand("marie-new.helloWorld", () => {
      vscode13.window.showInformationMessage("Hello World from Marie-New!");
    })
  );
  context.subscriptions.push(
    vscode13.commands.registerCommand("marie-new.clearChat", () => {
      sidebarProvider.clearChat();
    })
  );
  context.subscriptions.push(
    vscode13.commands.registerCommand("marie-new.focusMarie", () => {
      vscode13.commands.executeCommand("marie-new.SidebarProvider.focus");
    })
  );
}
function deactivate() {
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  activate,
  deactivate
});
//# sourceMappingURL=extension.js.map
