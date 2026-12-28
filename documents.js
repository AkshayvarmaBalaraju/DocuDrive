const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const multer = require("multer");
const { check, field, event, scan } = require("./dates");
module.exports = function documents(app, db, nextId, folder) {
  const docs = db.collection("docs"),
    rooms = db.collection("rooms"),
    manual = db.collection("events"),
    users = db.collection("users");
  const location = (d) => path.resolve(folder, d.file);
  async function access(uid, room, admin = false) {
    if (room === 0) return;
    check(
      await rooms.findOne({
        _id: room,
        ...(admin ? { admin: uid } : { "members.id": uid }),
      }),
      "Workspace access denied",
      403,
    );
  }
  async function get(uid, id, admin = false) {
    const doc = await docs.findOne({ _id: Number(id) });
    check(doc && (doc.room || doc.owner === uid), "Document unavailable", 403);
    await access(uid, doc.room, admin);
    return doc;
  }
  const upload = multer({
    limits: { fileSize: 100000000, files: 1, fields: 8 },
  });
  app.post("/upload", upload.single("file"), async (req, res) => {
    const owner = req.uid,
      room = Number(req.body.room || 0),
      data = req.file?.buffer;
    await access(owner, room);
    check(data?.subarray(0, 5).toString() === "%PDF-", "Choose a PDF");
    let name = field(req.body.name);
    check(!/[/\\\x00-\x1f]/.test(name), "Invalid filename");
    if (!/\.pdf$/i.test(name)) name += ".pdf";
    const category = field(req.body.category || "Other");
    const digest = crypto.createHash("sha256").update(data).digest("hex");
    const scope = room ? "room:" + room : "user:" + owner;
    check(
      !(await docs.findOne({ scope, digest })),
      "This PDF already exists here",
      409,
    );
    const pending = await scan(
      data,
      ["on", "true", "1"].includes(req.body.scan),
    );
    const id = await nextId(),
      size = data.length;
    const user = await users.findOneAndUpdate(
      {
        _id: owner,
        $or: [{ bytes: { $exists: false } }, { bytes: { $lte: 1e9 - size } }],
      },
      { $inc: { bytes: size } },
    );
    check(user, "1 GB quota exceeded");
    const doc = {
      _id: id,
      id,
      owner,
      room,
      name,
      author: user.name,
      category,
      digest,
      scope,
      size,
      created: Math.floor(Date.now() / 1000),
      pending,
      events: [],
      file: crypto.randomUUID() + ".pdf",
    };
    try {
      await access(owner, room);
      await fs.mkdir(folder, { recursive: true });
      await fs.writeFile(location(doc), data, { flag: "wx" });
      await docs.insertOne(doc);
    } catch (error) {
      await users.updateOne({ _id: owner }, { $inc: { bytes: -size } });
      await fs.rm(location(doc), { force: true });
      throw error;
    }
    res.json({ id, count: pending.length });
  });
  app.get("/pdf/:id", async (req, res) => {
    const d = await get(req.uid, req.params.id);
    res.set("X-Content-Type-Options", "nosniff");
    res.attachment(d.name);
    if (req.query.download !== "true")
      res.set(
        "Content-Disposition",
        res.get("Content-Disposition").replace("attachment", "inline"),
      );
    res.sendFile(location(d), { cacheControl: false });
  });
  app.post("/api/delete", async (req, res) => {
    const d = await get(req.uid, req.body.id);
    await access(req.uid, d.room, d.owner !== req.uid);
    if ((await docs.deleteOne({ _id: d.id })).deletedCount) {
      await users.updateOne({ _id: d.owner }, { $inc: { bytes: -d.size } });
      await fs.rm(location(d), { force: true });
    }
    res.json(true);
  });
  app.post("/api/documents/rescan", async (req, res) => {
    const d = await get(req.uid, req.body.id, true);
    const pending = (await scan(await fs.readFile(location(d)))).filter(
      (p) => !d.events.some((e) => e.stamp === p.stamp),
    );
    const result = await docs.updateOne(
      { _id: d.id, events: d.events },
      { $set: { pending } },
    );
    check(result.matchedCount, "Document changed, refresh first", 409);
    res.json({ id: d.id, count: pending.length });
  });
  app.post("/api/review", async (req, res) => {
    const d = await get(req.uid, req.body.id, true);
    check(d.pending.length, "Already reviewed", 409);
    const selected = req.body.events;
    check(
      Array.isArray(selected) && selected.length <= d.pending.length,
      "Check selected events",
    );
    const events = [];
    for (const item of selected)
      events.push({
        ...event(item),
        id: await nextId(),
        owner: req.uid,
        room: d.room,
        doc: d.id,
      });
    const result = await docs.updateOne(
      { _id: d.id, pending: d.pending },
      { $push: { events: { $each: events } }, $set: { pending: [] } },
    );
    check(result.matchedCount, "Already reviewed", 409);
    res.json(true);
  });
  app.post(["/api/save", "/api/cancel"], async (req, res) => {
    const owner = req.uid,
      remove = req.path === "/api/cancel";
    const value = remove ? null : event(req.body);
    if (!req.body.id && !remove) {
      const id = await nextId();
      await manual.insertOne({ _id: id, id, room: 0, owner, ...value });
    } else {
      const id = Number(req.body.id);
      const doc = await docs.findOne({ "events.id": id });
      if (doc) {
        await get(owner, doc.id, true);
        const prior = doc.events.find((e) => e.id === id);
        await docs.updateOne(
          { _id: doc.id, "events.id": id },
          remove
            ? { $pull: { events: { id } } }
            : { $set: { "events.$": { ...prior, ...value } } },
        );
      } else {
        const result = remove
          ? await manual.deleteOne({ _id: id, owner })
          : await manual.updateOne({ _id: id, owner }, { $set: value });
        check(
          result.deletedCount || result.matchedCount,
          "Event unavailable",
          403,
        );
      }
    }
    res.json(true);
  });
};
