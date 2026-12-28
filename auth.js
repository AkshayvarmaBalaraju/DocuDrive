const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const derive = require("node:util").promisify(scrypt);
const { check, field } = require("./dates");
const token = () => randomBytes(32).toString("hex");
async function hash(password, salt = token()) {
  check(
    typeof password === "string" &&
      password.length >= 8 &&
      password.length <= 256,
    "Use 8 to 256 characters",
  );
  return { salt, key: (await derive(password, salt, 64)).toString("hex") };
}
async function verify(user, value) {
  check(
    user &&
      timingSafeEqual(
        Buffer.from(user.key),
        Buffer.from((await hash(value, user.salt)).key),
      ),
    "Invalid email or password",
  );
}
function emailOf(p) {
  const email = field(p.email).toLowerCase();
  check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Invalid email");
  return email;
}
function profile(p) {
  return {
    email: emailOf(p),
    name: field(p.name),
    roll: field(p.roll),
    branch: field(p.branch),
    semester: field(String(p.semester ?? "")),
  };
}
module.exports = function auth(app, db, nextId) {
  const users = db.collection("users"),
    sessions = db.collection("sessions");
  app.post(["/api/register", "/api/login"], async (req, res) => {
    const p = req.body;
    let uid;
    if (req.path === "/api/register") {
      uid = await nextId();
      await users.insertOne({
        _id: uid,
        ...profile(p),
        ...(await hash(p.password)),
      });
    } else {
      const account = await users.findOne({ email: emailOf(p) });
      await verify(account, p.password);
      uid = account._id;
    }
    const id = token(),
      ttl = (p.remember ? 720 : 12) * 3600000;
    await sessions.insertOne({
      _id: id,
      uid,
      expires: new Date(Date.now() + ttl),
    });
    res
      .cookie("ddsession", id, {
        httpOnly: true,
        sameSite: "strict",
        maxAge: p.remember ? ttl : undefined,
      })
      .json(true);
  });
  app.use(async (req, res, next) => {
    const id = req.headers.cookie?.match(
      /(?:^|;\s*)ddsession=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    const session =
      id && (await sessions.findOne({ _id: id, expires: { $gt: new Date() } }));
    check(session, "Sign in first", 401);
    req.uid = session.uid;
    req.sid = id;
    next();
  });
  app.post("/api/logout", async (req, res) => {
    await sessions.deleteOne({ _id: req.sid });
    res.clearCookie("ddsession").json(true);
  });
  app.post("/api/profile", async (req, res) => {
    await users.updateOne({ _id: req.uid }, { $set: profile(req.body) });
    res.json(true);
  });
  app.post("/api/password", async (req, res) => {
    const user = await users.findOne({ _id: req.uid });
    await verify(user, req.body.current);
    await users.updateOne(
      { _id: req.uid },
      { $set: await hash(req.body.password) },
    );
    await sessions.deleteMany({ uid: req.uid, _id: { $ne: req.sid } });
    res.json(true);
  });
};
