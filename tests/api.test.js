// Tests with node:test and supertest, against a real MongoDB (a separate test database)
process.env.JWT_SECRET = "test-secret";
process.env.AUTH_RATE_LIMIT = "20";
process.env.NODE_ENV = "test";

const { test, before, after } = require("node:test");
const assert = require("node:assert");
const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../src/app");

const MONGO_URI = process.env.MONGO_URI_TEST || "mongodb://127.0.0.1:27017/task-manager-test";

// returns the "jwt=..." part of the Set-Cookie header
function getCookie(res) {
  const cookie = (res.headers["set-cookie"] || []).find((c) => c.startsWith("jwt="));
  return cookie && cookie.split(";")[0];
}

let aliceCookie;
let bobCookie;
let aliceTaskId;

before(async () => {
  await mongoose.connect(MONGO_URI);
  await mongoose.connection.dropDatabase();
  await mongoose.model("User").syncIndexes();
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("signup creates a user and sets an HTTP-only secure cookie", async () => {
  const res = await request(app)
    .post("/auth/signup")
    .send({ name: "Alice", email: "alice@test.com", password: "password123" });

  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.data.user.email, "alice@test.com");
  assert.strictEqual(res.body.data.user.password, undefined);

  const setCookie = res.headers["set-cookie"][0];
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  aliceCookie = getCookie(res);

  const bob = await request(app)
    .post("/auth/signup")
    .send({ name: "Bob", email: "bob@test.com", password: "password456" });
  bobCookie = getCookie(bob);
});

test("signup with an email already used gives 409", async () => {
  const res = await request(app)
    .post("/auth/signup")
    .send({ name: "Alice 2", email: "alice@test.com", password: "password123" });
  assert.strictEqual(res.status, 409);
  assert.strictEqual(res.body.status, "fail");
});

test("signup with invalid data gives 400", async () => {
  const res = await request(app)
    .post("/auth/signup")
    .send({ name: "Carl", email: "not-an-email", password: "123" });
  assert.strictEqual(res.status, 400);
  assert.match(res.body.message, /email is not valid/);
  assert.match(res.body.message, /at least 8 characters/);
});

test("login works with the right password and fails with a wrong one", async () => {
  const ok = await request(app)
    .post("/auth/login")
    .send({ email: "alice@test.com", password: "password123" });
  assert.strictEqual(ok.status, 200);
  assert.ok(getCookie(ok));

  const wrong = await request(app)
    .post("/auth/login")
    .send({ email: "alice@test.com", password: "wrongpassword" });
  assert.strictEqual(wrong.status, 401);
  assert.strictEqual(wrong.body.message, "Incorrect email or password");
});

test("NoSQL injection in login is blocked", async () => {
  const res = await request(app)
    .post("/auth/login")
    .send({ email: { $gt: "" }, password: { $gt: "" } });
  assert.strictEqual(res.status, 400);
});

test("private routes need a token", async () => {
  const noToken = await request(app).get("/tasks");
  assert.strictEqual(noToken.status, 401);

  const badToken = await request(app).get("/tasks").set("Cookie", "jwt=abc.def.ghi");
  assert.strictEqual(badToken.status, 401);
  assert.strictEqual(badToken.body.message, "Invalid token, please log in again");
});

test("a user can create and list their tasks", async () => {
  const created = await request(app)
    .post("/tasks")
    .set("Cookie", aliceCookie)
    .send({ title: "Buy milk", description: "2 bottles" });
  assert.strictEqual(created.status, 201);
  assert.strictEqual(created.body.data.task.title, "Buy milk");
  aliceTaskId = created.body.data.task._id;

  await request(app).post("/tasks").set("Cookie", bobCookie).send({ title: "Bob's task" });

  const list = await request(app).get("/tasks").set("Cookie", aliceCookie);
  assert.strictEqual(list.status, 200);
  assert.strictEqual(list.body.results, 1);
  assert.strictEqual(list.body.data.tasks[0].title, "Buy milk");
});

test("the owner can't be changed from the body", async () => {
  const bobId = (await request(app).get("/auth/me").set("Cookie", bobCookie)).body.data.user.id;
  const res = await request(app)
    .post("/tasks")
    .set("Cookie", aliceCookie)
    .send({ title: "Sneaky", owner: bobId });
  const aliceId = (await request(app).get("/auth/me").set("Cookie", aliceCookie)).body.data.user.id;
  assert.strictEqual(res.body.data.task.owner, aliceId);
});

test("a task without title gives 400", async () => {
  const res = await request(app).post("/tasks").set("Cookie", aliceCookie).send({});
  assert.strictEqual(res.status, 400);
  assert.match(res.body.message, /title is required/);
});

test("HTML and scripts are cleaned from the input (xss-clean)", async () => {
  const res = await request(app)
    .post("/tasks")
    .set("Cookie", aliceCookie)
    .send({ title: "<script>alert('hi')</script>Clean me" });
  assert.strictEqual(res.status, 201);
  assert.ok(!res.body.data.task.title.includes("<script>"));
});

test("another user can't see or delete the task", async () => {
  const get = await request(app).get(`/tasks/${aliceTaskId}`).set("Cookie", bobCookie);
  assert.strictEqual(get.status, 403);

  const del = await request(app).delete(`/tasks/${aliceTaskId}`).set("Cookie", bobCookie);
  assert.strictEqual(del.status, 403);
});

test("an invalid id gives 400 and an unknown id gives 404", async () => {
  const invalid = await request(app).delete("/tasks/123").set("Cookie", aliceCookie);
  assert.strictEqual(invalid.status, 400);

  const unknown = await request(app)
    .delete("/tasks/507f1f77bcf86cd799439011")
    .set("Cookie", aliceCookie);
  assert.strictEqual(unknown.status, 404);
});

test("the owner can delete the task", async () => {
  const del = await request(app).delete(`/tasks/${aliceTaskId}`).set("Cookie", aliceCookie);
  assert.strictEqual(del.status, 204);

  const again = await request(app).get(`/tasks/${aliceTaskId}`).set("Cookie", aliceCookie);
  assert.strictEqual(again.status, 404);
});

test("logout clears the cookie", async () => {
  const res = await request(app).post("/auth/logout");
  assert.strictEqual(res.status, 200);
  assert.match(res.headers["set-cookie"][0], /jwt=;/);
});

test("helmet adds the security headers", async () => {
  const res = await request(app).get("/");
  assert.strictEqual(res.headers["x-content-type-options"], "nosniff");
  assert.ok(res.headers["content-security-policy"]);
  assert.strictEqual(res.headers["x-powered-by"], undefined);
});

test("unknown routes give 404 and bad JSON gives 400", async () => {
  const notFound = await request(app).get("/nope");
  assert.strictEqual(notFound.status, 404);

  const badJson = await request(app)
    .post("/auth/login")
    .set("Content-Type", "application/json")
    .send('{"email": ');
  assert.strictEqual(badJson.status, 400);
  assert.strictEqual(badJson.body.message, "Invalid JSON in the body");
});

test("Google login answers 503 when it's not configured", async () => {
  const res = await request(app).get("/auth/google");
  assert.strictEqual(res.status, 503);
});

// last test, because it uses all the remaining tries
test("the login route is rate limited", async () => {
  let status;
  for (let i = 0; i < 25 && status !== 429; i++) {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "alice@test.com", password: "wrongpassword" });
    status = res.status;
  }
  assert.strictEqual(status, 429);
});
