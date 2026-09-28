const { db, api } = require("./helpers");

beforeAll(db.connect);
afterAll(db.disconnect);

describe("error handling", () => {
  it("returns 404 in the standard envelope for an unknown route", async () => {
    const res = await api().get("/api/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it("returns 400 for a malformed JSON body", async () => {
    const res = await api()
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send('{"email": ');

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Request body is not valid JSON");
  });

  it("reports the health check", async () => {
    const res = await api().get("/api/health");
    expect(res.status).toBe(200);
  });
});
