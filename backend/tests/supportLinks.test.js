const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const mailer = require("../src/modules/email/mailer");

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.disconnect);
beforeEach(() => {
  mailer.outbox.length = 0;
});

const MESSAGE = "Does the 20mm tan strap fit a Seiko 5 with curved lugs?";

const askAsGuest = (fields = {}) =>
  api()
    .post("/api/support")
    .send({ name: "Kavya Menon", email: "kavya@example.com", subject: "Fit question", message: MESSAGE, ...fields });

describe("guest support conversations", () => {
  it("gives a guest a private link, emails it, and lets them read and answer staff replies there", async () => {
    const created = (await askAsGuest()).body.data;
    expect(created.followPath).toMatch(/^\/support\/requests\/SR-\d{6}-\d{4}\?key=[a-f0-9]{32}$/);
    const [, number, key] = created.followPath.match(/requests\/(.+)\?key=(.+)$/);

    expect(mailer.outbox).toHaveLength(1);
    expect(mailer.outbox[0]).toMatchObject({ to: "kavya@example.com", subject: `We have your message (${number}) · Watch Strap Co.` });
    expect(mailer.outbox[0].text).toContain(`http://localhost:5173${created.followPath}`);

    const { token } = await createAdmin({ name: "Neha Singh" });
    await api().post(`/api/support/${created._id}/replies`).set(bearer(token)).send({ message: "Yes, it fits: Seiko 5 lugs are 20mm." });
    const reply = mailer.outbox.at(-1);
    expect(reply.subject).toBe(`New reply to your request ${number} · Watch Strap Co.`);
    expect(reply.text).toContain("Yes, it fits: Seiko 5 lugs are 20mm.");
    expect(reply.text).toContain(created.followPath);

    const seen = await api().get(`/api/support/requests/${number.toLowerCase()}`).query({ key });
    expect(seen.status).toBe(200);
    expect(seen.body.data.messages.map((item) => item.from)).toEqual(["customer", "staff"]);
    expect(seen.body.data.messages[1].authorId).toBeUndefined();

    const answered = await api().post(`/api/support/requests/${number}/replies`).send({ key, message: "Thank you, ordering it now!" });
    expect(answered.status).toBe(201);
    expect(answered.body.data).toMatchObject({ lastMessageFrom: "customer" });
  });

  it("refuses a wrong key like an unknown request, and keeps account requests out of it", async () => {
    const created = (await askAsGuest()).body.data;
    const number = created.requestNumber;
    expect((await api().get(`/api/support/requests/${number}`).query({ key: "0".repeat(32) })).status).toBe(404);
    expect((await api().get(`/api/support/requests/${number}`)).status).toBe(404);
    expect((await api().post(`/api/support/requests/${number}/replies`).send({ key: "nope", message: "Hello there, anyone?" })).status).toBe(404);

    const { token } = await createUser({ name: "Asha Rao" });
    const mine = (await api().post("/api/support").set(bearer(token)).send({ subject: "Account question", message: MESSAGE })).body.data;
    expect(mine.followPath).toBeUndefined();
    expect(mailer.outbox.at(-1).text).toContain(`/account/support/${mine._id}`);
  });

  it("sends nothing to a guest who left only a phone number", async () => {
    const created = (await askAsGuest({ email: "", phone: "9845012345" })).body.data;
    expect(created.followPath).toBeDefined();
    expect(mailer.outbox).toEqual([]);
  });
});
