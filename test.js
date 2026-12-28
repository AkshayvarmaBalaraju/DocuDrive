const test = require("node:test");
const assert = require("node:assert/strict");
const { extract } = require("./dates");
const connect = require("./db");
const createApp = require("./server");
const request = require("supertest");
const fs = require("node:fs/promises");
const PDF = require("pdfkit");
test("Reject invalid dates and recognize holidays and leap days", () => {
  for (const text of [
    "15/00/2023",
    "15//2023",
    "not-a-date",
    "31/02/2026",
    "29/02/2025",
  ])
    assert.deepEqual(extract(text), []);
  assert.deepEqual(
    extract(
      "Christmas 25 December 2026\nBoxing Day December 26, 2026\nExam 29/02/2028 at 2:15 pm",
    ).map((e) => e.stamp),
    ["2026-12-25", "2026-12-26", "2028-02-29T14:15"],
  );
});
test("DocuDrive workflows on temporary MongoDB", async (t) => {
  const { db, close } = await connect(true);
  t.after(close);
  const folder = await fs.mkdtemp("test-pdf-");
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const app = createApp(db, folder);
  const a = request.agent(app),
    b = request.agent(app);
  const post = (agent, route, data = {}) =>
    agent
      .post("/api/" + route)
      .set("X-Drive", "1")
      .send(data);
  const state = async (agent) =>
    (await agent.get("/api/state").expect(200)).body;
  const profile = {
    name: "Demo",
    roll: "CS01",
    semester: "Semester 5",
    branch: "CSE",
    password: "example123",
    email: "a@example.test",
  };
  const pdf = new PDF(),
    chunks = [];
  pdf.on("data", (chunk) => chunks.push(chunk));
  pdf.text("Semester Exam 22/04/2027 at 10:00 AM");
  pdf.end();
  await require("node:events").once(pdf, "end");
  const upload = (agent, room, data = Buffer.concat(chunks)) =>
    agent
      .post("/upload")
      .set("X-Drive", "1")
      .field("name", "Circular.pdf")
      .field("room", String(room))
      .field("scan", "on")
      .attach("file", data, "Circular.pdf");
  await t.test("Registration, logout, login and profile", async () => {
    await a.get("/api/state").expect(401);
    await post(a, "register", profile).expect(200);
    await post(a, "logout").expect(200);
    await post(a, "login", profile).expect(200);
    await post(a, "profile", { ...profile, name: "Student" }).expect(200);
    assert.equal((await state(a)).me.name, "Student");
    await post(b, "register", { ...profile, email: "b@example.test" }).expect(
      200,
    );
  });
  await t.test(
    "Private files, duplicate prevention and invalid input",
    async () => {
      await upload(a, 0, Buffer.from("invalid")).expect(400);
      const { id, count } = (await upload(a, 0).expect(200)).body;
      assert.equal(count, 1);
      await upload(a, 0).expect(409);
      await b.get("/pdf/" + id).expect(403);
      await post(b, "delete", { id }).expect(403);
      assert.equal((await state(b)).docs.length, 0);
    },
  );
  await t.test("Manual event validation and editing", async () => {
    const data = { kind: "Personal", title: "Project", stamp: "2027-02-30" };
    await post(a, "save", data).expect(400);
    data.stamp = "2027-02-28";
    await post(a, "save", data).expect(200);
    const { id } = (await state(a)).events[0];
    await post(a, "save", { ...data, id, title: "New" }).expect(200);
    assert.equal((await state(a)).events[0].title, "New");
    await post(a, "cancel", { id }).expect(200);
  });
  await t.test(
    "Room upload, atomic review, revocation and deletion",
    async () => {
      const room = (await post(a, "create", { name: "Study" }).expect(200))
        .body;
      await post(b, "join", { code: (await state(a)).rooms[0].code }).expect(
        200,
      );
      const { id } = (await upload(b, room).expect(200)).body;
      await upload(a, room).expect(409);
      const events = (await state(a)).docs[0].pending;
      assert.equal(events[0].stamp, "2027-04-22T10:00");
      await post(b, "review", { id, events }).expect(403);
      const responses = await Promise.all(
        [1, 2].map(() => post(a, "review", { id, events })),
      );
      assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
      assert.equal((await state(b)).events.length, 1);
      await b.get("/pdf/" + id + "?download=true").expect(200);
      await post(a, "remove", { room, id: (await state(b)).me.id }).expect(200);
      await b.get("/pdf/" + id).expect(403);
      assert.equal((await state(b)).events.length, 0);
      await post(a, "delete", { id }).expect(200);
      assert.equal((await state(a)).events.length, 0);
      assert.equal((await state(b)).used, 0);
    },
  );
});
