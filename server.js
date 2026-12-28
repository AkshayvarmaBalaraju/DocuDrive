const express = require("express");
const crypto = require("node:crypto");
const { check, field } = require("./dates");
const connect = require("./db");
function createApp(db, folder = "data/uploads") {
  const app = express();
  const users = db.collection("users"),
    rooms = db.collection("rooms"),
    docs = db.collection("docs");
  const nextId = async () =>
    (
      await db
        .collection("counters")
        .findOneAndUpdate(
          { _id: "id" },
          { $inc: { value: 1 } },
          { upsert: true, returnDocument: "after" },
        )
    ).value;
  app.use(express.static("public"));
  app.use(express.json({ limit: "128kb" }));
  app.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    check(
      req.method !== "POST" || req.get("X-Drive") === "1",
      "Request rejected",
      403,
    );
    next();
  });
  require("./auth")(app, db, nextId);
  app.get("/api/state", async (req, res) => {
    const uid = req.uid;
    const { _id, name, email, branch, roll, semester } = await users.findOne({
      _id: uid,
    });
    const groups = await rooms.find({ "members.id": uid }).toArray();
    const members = await users
      .find(
        { _id: { $in: groups.flatMap((g) => g.members.map((m) => m.id)) } },
        { projection: { name: 1 } },
      )
      .toArray();
    const names = new Map(members.map((m) => [m._id, m.name]));
    const admins = new Set([0]);
    for (const g of groups) {
      if (g.admin !== uid) delete g.code;
      else admins.add(g.id);
      g.members.forEach((m) => (m.name = names.get(m.id)));
    }
    const visible = await docs
      .find(
        {
          $or: [
            { owner: uid, room: 0 },
            { room: { $in: groups.map((g) => g.id) } },
          ],
        },
        { projection: { file: 0, digest: 0, scope: 0 } },
      )
      .sort({ id: -1 })
      .toArray();
    const events = await db.collection("events").find({ owner: uid }).toArray();
    for (const d of visible) {
      if (!admins.has(d.room)) d.pending = [];
      events.push(...d.events);
      delete d.events;
    }
    events.sort((a, b) => a.stamp.localeCompare(b.stamp));
    const [sum] = await docs
      .aggregate([
        { $match: { owner: uid } },
        { $group: { _id: null, total: { $sum: "$size" } } },
      ])
      .toArray();
    res.json({
      me: { id: _id, name, email, branch, roll, semester },
      rooms: groups,
      docs: visible,
      events,
      used: sum?.total || 0,
    });
  });
  app.post(["/api/create", "/api/join"], async (req, res) => {
    const member = {
      id: req.uid,
      joined: new Date().toISOString().slice(0, 10),
    };
    if (req.path === "/api/create") {
      const id = await nextId();
      await rooms.insertOne({
        _id: id,
        id,
        admin: req.uid,
        name: field(req.body.name),
        code: crypto.randomBytes(6).toString("hex").toUpperCase(),
        members: [member],
      });
      return res.json(id);
    }
    const room = await rooms.findOne({
      code: field(req.body.code).toUpperCase(),
    });
    check(room, "Invalid joining code");
    await rooms.updateOne(
      { _id: room.id, "members.id": { $ne: req.uid } },
      { $push: { members: member } },
    );
    res.json(room.id);
  });
  app.post("/api/remove", async (req, res) => {
    const id = Number(req.body.id);
    check(id !== req.uid, "Cannot remove the administrator");
    const result = await rooms.updateOne(
      { _id: Number(req.body.room), admin: req.uid },
      { $pull: { members: { id } } },
    );
    check(result.modifiedCount, "Member unavailable", 403);
    res.json(true);
  });
  require("./documents")(app, db, nextId, folder);
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.code === 11000)
      return res.status(409).json({
        detail: err.keyPattern?.digest
          ? "This PDF already exists here"
          : "Already registered",
      });
    if (err.code === "LIMIT_FILE_SIZE")
      return res.status(413).json({ detail: "Maximum 100 MB" });
    if (err.type === "entity.parse.failed")
      return res.status(400).json({ detail: "Invalid JSON" });
    if (!err.status) console.error(err.message);
    res
      .status(err.status || 500)
      .json({ detail: err.status ? err.message : "Unable to process request" });
  });
  return app;
}
module.exports = createApp;
if (require.main === module)
  connect()
    .then(({ db, close }) => {
      const port = Number(process.env.PORT || 3100);
      const server = createApp(db).listen(port, "127.0.0.1", () =>
        console.log("Open http://127.0.0.1:" + port),
      );
      for (const signal of ["SIGINT", "SIGTERM"])
        process.once(signal, () => server.close(close));
    })
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
