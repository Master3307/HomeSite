const { httpError } = require("./http.cjs");
const { callTool } = require("./mcpClient.cjs");

/*
 * /dash integrations that are connected with "Connect" (OAuth) and talk MCP
 * (mcpClient.cjs): Food Tracker (food) and MasterVault (notes). Same shape as
 * the adapters in dashIntegrations.cjs. Every action calls fixed tools with
 * checked values; what a person can do there is still decided by the service.
 */

const fail = (message) => {
  throw httpError(400, message);
};
const number = (value, min, max, what) => {
  const result = Number(value);
  return Number.isFinite(result) && result >= min && result <= max ? result : fail(`${what} isn't valid.`);
};
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = (value) => (DAY.test(String(value ?? "")) && !Number.isNaN(Date.parse(value)) ? value : fail("That date isn't valid."));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (value) => (UUID.test(String(value ?? "")) ? value : fail("Unknown entry."));
const shift = (date, days) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/* ---------- Food Tracker ---------- */

const MEALS = ["breakfast", "morning_snack", "lunch", "afternoon_snack", "dinner", "evening_snack"];
const meal = (value) => (MEALS.includes(value) ? value : fail("Unknown meal."));
const eatenAt = (value) => (value === undefined || value === null || value === "" ? undefined : Number.isNaN(Date.parse(value)) ? fail("That time isn't valid.") : new Date(value).toISOString());
const foodOut = (food) => ({ id: food.id, names: food.names ?? {}, brand: food.brand ?? null, per100g: food.per100g ?? null, portions: food.portions ?? [], lastGrams: food.lastGrams ?? null });

/* What was eaten lately, for a Food Tracker without the my_foods tool yet: from the last three days. */
async function lately(ctx) {
  const today = await callTool(ctx, "get_day");
  const before = await Promise.all([1, 2].map((days) => callTool(ctx, "get_day", { date: shift(today.day, -days) })));
  const seen = new Map();
  for (const entry of [today, ...before].flatMap((one) => [...(one.entries ?? [])].reverse()))
    if (entry.food && !seen.has(entry.food.id)) seen.set(entry.food.id, foodOut({ ...entry.food, lastGrams: entry.grams, per100g: entry.grams && entry.kcal !== null ? { kcal: Math.round((entry.kcal / entry.grams) * 100) } : null }));
  return [...seen.values()];
}

const foodtracker = {
  test: async (ctx) => {
    const today = await callTool(ctx, "get_day");
    return `${Math.round(today.totals?.kcal ?? 0)} kcal`;
  },
  actions: {
    day: (ctx, query) => callTool(ctx, "get_day", query.date ? { date: day(query.date) } : {}),
    search: async (ctx, query) => {
      const words = String(query.q ?? "").trim().slice(0, 100);
      if (words.length < 2) return { foods: [] };
      const found = await callTool(ctx, "search_foods", { query: words, limit: 20 });
      // A barcode that isn't saved there yet is looked up online by the Food Tracker (values only, it can't be logged before it's added there).
      if (!found.foods.length && /^\d{8,14}$/.test(words)) {
        const online = await callTool(ctx, "lookup_barcode", { code: words }).catch(() => null);
        return { foods: (online?.foods ?? []).map(foodOut), notSaved: Boolean(online && !online.foods) };
      }
      return { foods: found.foods.map(foodOut) };
    },
    foods: async (ctx, query) => {
      const list = ["latest", "usual", "favourites"].includes(query.list) ? query.list : "latest";
      try {
        const answer = await callTool(ctx, "my_foods", { list, meal: query.meal && list !== "favourites" ? meal(query.meal) : undefined, limit: 20 });
        return { foods: answer.foods.map(foodOut), lists: true };
      } catch (error) {
        if (!/unknown tool/i.test(error.message)) throw error;
        return { foods: await lately(ctx), lists: false };
      }
    },
    food: async (ctx, query) => foodOut(await callTool(ctx, "get_food", { id: number(query.id, 1, 1e12, "The food") })),
    stats: async (ctx, query) => {
      const to = day(query.to);
      const from = shift(to, -(number(query.days ?? 7, 1, 92, "The time span") - 1));
      const stats = await callTool(ctx, "get_stats", { from, to });
      return {
        from,
        to,
        loggedDays: stats.loggedDays,
        days: (stats.days ?? []).map((one) => ({ day: one.day, kcal: one.values?.energyKcal ?? null, carbsG: one.values?.carbsG ?? null, proteinG: one.values?.proteinG ?? null, fatG: one.values?.fatG ?? null, waterMl: one.waterMl ?? null })),
        top: (stats.topFoods ?? []).slice(0, 8).map((one) => ({ id: one.food.id, names: one.food.names, count: one.count, kcal: one.kcal })),
      };
    },
    setMeals: async (ctx) => {
      const [sets, recipes] = await Promise.all([callTool(ctx, "list_set_meals"), callTool(ctx, "list_recipes").catch(() => ({ recipes: [] }))]);
      return { setMeals: sets.setMeals ?? [], recipes: recipes.recipes ?? [] };
    },
  },
  mutations: {
    log: (ctx, body) => {
      const portion = body.portionId !== undefined && body.portionId !== null;
      return callTool(ctx, "log_food", {
        foodId: number(body.foodId, 1, 1e12, "The food"),
        meal: meal(body.meal),
        ...(portion ? { portionId: number(body.portionId, 1, 1e12, "The portion"), count: number(body.count ?? 1, 0.01, 100, "The amount") } : { grams: number(body.grams, 0.1, 10_000, "The amount") }),
        eatenAt: eatenAt(body.eatenAt),
      });
    },
    setMeal: async (ctx, body) => {
      const { setMeals } = await callTool(ctx, "list_set_meals");
      const set = setMeals.find((one) => one.id === body.id) ?? fail("Unknown set meal.");
      const logged = [];
      // One after the other: if one fails, the answer still says what was logged.
      try {
        for (const item of set.items) logged.push((await callTool(ctx, "log_food", { foodId: item.foodId, grams: item.grams, meal: meal(body.meal), eatenAt: eatenAt(body.eatenAt) })).logged);
      } catch (error) {
        if (!logged.length) throw error;
        return { logged, missing: set.items.length - logged.length };
      }
      return { logged, missing: 0 };
    },
    quick: (ctx, body) => callTool(ctx, "log_quick_kcal", { kcal: number(body.kcal, 1, 20_000, "The calories"), meal: meal(body.meal), name: String(body.name ?? "").trim().slice(0, 80) || undefined, eatenAt: eatenAt(body.eatenAt) }),
    water: (ctx, body) => callTool(ctx, "log_water", { ml: number(body.ml, 1, 5000, "The amount") }),
    unwater: (ctx, body) => callTool(ctx, "delete_water", { id: uuid(body.id) }),
    remove: (ctx, body) => callTool(ctx, "delete_entry", { id: uuid(body.id) }),
    restore: (ctx, body) => callTool(ctx, "restore_entry", { id: uuid(body.id) }),
  },
};

/* ---------- MasterVault ---------- */

const MAX_NOTE = 1024 * 1024;
const MAX_FILE = 10 * 1024 * 1024;
const MISSING = /no such|not found|doesn't exist|does not exist/i;

/* A path inside the vault; the vault itself keeps private folders shut. */
function vaultPath(value) {
  const path = String(value ?? "").trim().replace(/^\/+|\/+$/g, "");
  // eslint-disable-next-line no-control-regex -- control characters never belong in a path
  if (!path || path.length > 400 || /[\u0000-\u001f\\]/.test(path) || path.split("/").some((part) => !part || part.startsWith("."))) throw httpError(400, "That path isn't allowed.");
  return path;
}
const notePath = (value) => {
  const path = vaultPath(value);
  return /\.md$/i.test(path) ? path : `${path}.md`;
};
const dailyPath = (ctx, date) => {
  const [year, month, dayOfMonth] = day(date).split("-");
  return `${vaultPath(ctx.config.dailyFolder || "Daily")}/${dayOfMonth}.${month}.${year}.md`;
};

/* The whole note with its version, from the numbered view (that one carries both; long notes come in parts). */
async function readNote(ctx, path) {
  const lines = [];
  let version = null;
  let total = 1;
  while (lines.length < total) {
    const answer = String(await callTool(ctx, "read_note", { path, offset: lines.length + 1, limit: 1_000_000 }));
    const end = answer.indexOf("\n");
    const head = /: lines (\d+)-(\d+) of (\d+), version (\S+?)\.(?: Read on|$)/.exec(answer.slice(0, end));
    if (!head) throw httpError(502, "The vault answered something unexpected.");
    if (version && version !== head[4]) throw httpError(409, "The note is being changed right now. Try again.");
    version = head[4];
    total = Number(head[3]);
    const part = answer.slice(end + 1).replace(/\n$/, "").split("\n").map((line) => line.replace(/^ *\d+\t/, ""));
    if (Number(head[2]) !== lines.length + part.length) throw httpError(502, "The vault answered something unexpected.");
    lines.push(...part);
  }
  return { path, exists: true, content: lines.join("\n"), version, lines: total };
}
async function readOrMissing(ctx, path) {
  try {
    return await readNote(ctx, path);
  } catch (error) {
    if (error.status === 400 && MISSING.test(error.message)) return { path, exists: false, content: "", version: null, lines: 0 };
    throw error;
  }
}

const TYPES = [
  [/^\x89PNG/, "image/png"],
  [/^\xff\xd8\xff/, "image/jpeg"],
  [/^GIF8/, "image/gif"],
  [/^RIFF[\s\S]{4}WEBP/, "image/webp"],
  [/^[\s\S]{4}ftypavi[fs]/, "image/avif"],
];

async function download(ctx, path) {
  const parts = [];
  let offset = 0;
  let size = 0;
  for (;;) {
    const answer = String(await callTool(ctx, "download_file", { path, offset, length: 1024 * 1024 }));
    const head = /^size=(\d+) offset=\d+ next_offset=(\d+|done)\n/.exec(answer);
    if (!head) throw httpError(502, "The vault answered something unexpected.");
    if (Number(head[1]) > MAX_FILE) throw httpError(413, "That file is too big to show here.");
    const part = Buffer.from(answer.slice(head[0].length), "base64");
    parts.push(part);
    size += part.length;
    if (head[2] === "done" || !part.length) return Buffer.concat(parts, size);
    offset = Number(head[2]);
  }
}

const mastervault = {
  test: async (ctx) => {
    await callTool(ctx, "find_files", { text: "", limit: 1 });
    return "OK";
  },
  actions: {
    daily: (ctx, query) => readOrMissing(ctx, dailyPath(ctx, query.date)),
    note: (ctx, query) => readNote(ctx, notePath(query.path)),
    search: async (ctx, query) => {
      const words = String(query.q ?? "").trim().slice(0, 200);
      if (words.length < 2) return [];
      const [names, texts] = await Promise.all([callTool(ctx, "find_files", { text: words, limit: 40 }), callTool(ctx, "search", { query: words, limit: 30 })]);
      const found = new Map();
      for (const line of String(names).split("\n")) if (/\.md$/i.test(line)) found.set(line, "");
      let path = null;
      for (const line of String(texts).split("\n")) {
        if (/^ {2}/.test(line)) {
          if (path) found.set(path, line.trim().slice(0, 200));
        } else if (/\.md$/i.test(line)) found.set((path = line), found.get(line) ?? "");
        else path = null;
      }
      return [...found].slice(0, 40).map(([file, snippet]) => ({ path: file, title: file.split("/").pop().replace(/\.md$/i, ""), folder: file.split("/").slice(0, -1).join("/"), snippet }));
    },
    tasks: async (ctx) => {
      const folder = ctx.config.tasksFolder ? vaultPath(ctx.config.tasksFolder) : undefined;
      const text = String(await callTool(ctx, "list_tasks", { folder }));
      return text
        .split("\n")
        .map((line) => /^(.+?\.md):(\d+): \[( |x)\] (.*)$/.exec(line))
        .filter(Boolean)
        .slice(0, 200)
        .map(([, path, line, done, task]) => ({ path, line: Number(line), done: done === "x", text: task }));
    },
  },
  mutations: {
    createDaily: async (ctx, body) => {
      const [year, month, dayOfMonth] = day(body.date).split("-");
      const answer = String(await callTool(ctx, "daily_note", { date: `${dayOfMonth}.${month}.${year}` }));
      return readNote(ctx, notePath(answer.split("\n")[0]));
    },
    // Version and line count are the ones that were read: the vault refuses when the note changed meanwhile.
    save: async (ctx, body) => {
      const content = String(body.content ?? "");
      if (Buffer.byteLength(content) > MAX_NOTE) throw httpError(413, "That note is too long to be saved from here.");
      if (!body.version) fail("The note has to be opened first.");
      let answer;
      try {
        // One closing newline is dropped there, so one is added.
        answer = String(await callTool(ctx, "edit_lines", { path: notePath(body.path), start_line: 1, end_line: number(body.lines, 1, 1e7, "The note"), new_text: `${content}\n`, version: String(body.version) }));
      } catch (error) {
        if (/changed since you read/i.test(error.message)) throw httpError(409, "The note was changed somewhere else.");
        throw error;
      }
      const version = /New version (\S+?)\.(?:\n|$)/.exec(answer)?.[1];
      if (!version) throw httpError(502, "The vault answered something unexpected.");
      return { version, lines: content.split("\n").length };
    },
    create: async (ctx, body) => {
      const path = notePath(body.path);
      await callTool(ctx, "write_note", { path, content: "", overwrite: false });
      return readNote(ctx, path);
    },
    // A quick thought onto the end of the day's note (made when it isn't there yet).
    append: async (ctx, body) => {
      const text = String(body.text ?? "").trim().slice(0, 10_000);
      if (!text) fail("There's nothing to add.");
      const [year, month, dayOfMonth] = day(body.date).split("-");
      const path = notePath(String(await callTool(ctx, "daily_note", { date: `${dayOfMonth}.${month}.${year}` })).split("\n")[0]);
      await callTool(ctx, "append_to_note", { path, text });
      return { path };
    },
    // A new line in the note for tasks, right under its "New:" heading when there is one (as `mvault task add` does).
    addTask: async (ctx, body) => {
      if (!ctx.config.tasksFile) fail("Set the note for new tasks in this integration's settings first.");
      const text = String(body.text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
      if (!text) fail("There's nothing to add.");
      const due = body.due ? `${day(body.due)}${/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time ?? "") ? `T${body.time}` : ""}` : "";
      const prio = ["low", "high", "urgent"].includes(body.prio) ? body.prio : "";
      const subject = String(body.subject ?? "").replace(/[[\]()\n]/g, "").trim().slice(0, 40);
      const line = `- [ ] ${text}${due && ` [due:: ${due}]`}${prio && ` [prio:: ${prio}]`}${subject && ` [subject:: ${subject}]`}`;
      const path = notePath(ctx.config.tasksFile);
      const note = await readNote(ctx, path);
      const lines = note.content.split("\n");
      const heading = lines.findIndex((entry) => /^New:\s*$/.test(entry));
      if (heading === -1) await callTool(ctx, "append_to_note", { path, text: `${note.content && !note.content.endsWith("\n") ? "\n" : ""}${line}\n` });
      else await callTool(ctx, "edit_lines", { path, start_line: heading + 1, end_line: heading + 1, new_text: `${lines[heading]}\n${line}\n`, version: note.version });
      return { ok: true };
    },
    // Lines may have moved since the list was loaded: only the very task that was clicked is ticked.
    task: async (ctx, body) => {
      const path = notePath(body.path);
      const line = number(body.line, 1, 1e7, "The task");
      const now = String(await callTool(ctx, "read_note", { path, offset: line, limit: 1 }));
      if (!body.text || !now.includes(String(body.text))) throw httpError(409, "That note changed. Load the tasks again.");
      await callTool(ctx, "set_task", { path, line, done: body.done !== false });
      return { ok: true };
    },
  },
  // `item`: the picture's path in the vault, base64url (paths have slashes and spaces).
  image: async (ctx, item) => {
    const path = vaultPath(Buffer.from(item, "base64url").toString("utf8"));
    const buffer = await download(ctx, path).catch(async (error) => {
      if (path.includes("/") || !MISSING.test(error.message)) throw error;
      // Notes often name a picture without its folder: the one with that name.
      const names = String(await callTool(ctx, "find_files", { text: path, limit: 20 })).split("\n");
      return download(ctx, vaultPath(names.find((name) => name.split("/").pop() === path) ?? path));
    });
    const start = buffer.subarray(0, 16).toString("latin1");
    return { status: 200, type: TYPES.find(([magic]) => magic.test(start))?.[1] ?? "", buffer };
  },
  files: {
    file: async (ctx, path) => {
      const clean = vaultPath(path);
      return { name: clean.split("/").pop(), buffer: await download(ctx, clean) };
    },
    upload: async (ctx, _path, name, body) => {
      if (!Buffer.isBuffer(body) || body.length > MAX_FILE) throw httpError(413, "Files for a note can be 10 MB at most.");
      // eslint-disable-next-line no-control-regex -- control characters never belong in a file name
      const clean = String(name ?? "").replace(/[\u0000-\u001f\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").replace(/^[. ]+/, "").trim().slice(-120) || "file";
      const answer = String(await callTool(ctx, "write_file", { path: `${vaultPath(ctx.config.attachments || "Assets")}/${clean}`, data_base64: body.toString("base64") }));
      const path = /^Saved (.+)\.$/m.exec(answer)?.[1];
      if (!path) throw httpError(502, "The vault answered something unexpected.");
      return { path };
    },
  },
};

module.exports = { foodtracker, mastervault };
