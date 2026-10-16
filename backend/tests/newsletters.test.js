const { db, api, bearer, createUser, createAdmin } = require("./helpers");
const Subscriber = require("../src/models/Subscriber");
const Newsletter = require("../src/models/Newsletter");
const mailer = require("../src/modules/email/mailer");
const { settleNewsletters, resumeNewsletters } = require("../src/modules/newsletter/campaign.service");

beforeAll(db.connect);
afterEach(async () => {
  await settleNewsletters();
  await db.clear();
});
afterAll(db.disconnect);
beforeEach(() => {
  mailer.outbox.length = 0;
});

const BODY = "## The Diwali edit\n\nNew **leather** straps, free delivery over {freeShipping}. [Shop leather](/shop?category=leather)\n\n- Tan\n- Black\n\n<script>alert(1)</script>";

const draft = (token, fields = {}) => api().post("/api/newsletters").set(bearer(token)).send({ subject: "New straps for Diwali", body: BODY, ...fields });

describe("newsletters", () => {
  it("saves a draft, sends a test to the admin, then sends once to every subscriber with their own unsubscribe link", async () => {
    const { token } = await createAdmin({ email: "owner@watchstrap.local" });
    await Subscriber.create([{ email: "kavya@example.com" }, { email: "ravi@example.com" }, { email: "gone@example.com", status: "unsubscribed" }]);

    const created = await draft(token);
    expect(created.status).toBe(201);
    const id = created.body.data._id;
    expect((await api().put(`/api/newsletters/${id}`).set(bearer(token)).send({ subject: "Diwali straps are here" })).body.data.subject).toBe("Diwali straps are here");

    const test = await api().post(`/api/newsletters/${id}/test`).set(bearer(token)).send({});
    expect(test.body.message).toBe("Test sent to owner@watchstrap.local");
    expect(mailer.outbox[0].subject).toBe("[Test] Diwali straps are here");
    expect(mailer.outbox[0].html).toContain("<strong>leather</strong>");
    expect(mailer.outbox[0].html).toContain('href="http://localhost:5173/shop?category=leather"');
    expect(mailer.outbox[0].html).not.toContain("<script>");
    expect(mailer.outbox[0].text).toContain("free delivery over ₹1,999.");

    const list = await api().get("/api/newsletters").set(bearer(token));
    expect(list.body.meta.subscribers).toBe(2);

    const sent = await api().post(`/api/newsletters/${id}/send`).set(bearer(token));
    expect(sent.body).toMatchObject({ message: "Sending to 2 subscribers", data: { status: "sending", recipientCount: 2 } });
    await settleNewsletters();

    const emails = mailer.outbox.slice(1);
    expect(emails.map((email) => email.to).sort()).toEqual(["kavya@example.com", "ravi@example.com"]);
    const kavya = await Subscriber.findOne({ email: "kavya@example.com" }).select("+unsubscribeToken").lean();
    const toKavya = emails.find((email) => email.to === "kavya@example.com");
    expect(toKavya.text).toContain(`Unsubscribe: http://localhost:5173/newsletter/unsubscribe?token=${kavya.unsubscribeToken}`);
    expect(toKavya.headers).toEqual({ "List-Unsubscribe": `<http://localhost:5173/newsletter/unsubscribe?token=${kavya.unsubscribeToken}>` });

    expect(await Newsletter.findById(id).lean()).toMatchObject({ status: "sent", sentCount: 2, failedCount: 0 });

    // Once only, and no more changes.
    expect((await api().post(`/api/newsletters/${id}/send`).set(bearer(token))).status).toBe(409);
    expect((await api().put(`/api/newsletters/${id}`).set(bearer(token)).send({ subject: "Changed" })).status).toBe(400);
    expect((await api().delete(`/api/newsletters/${id}`).set(bearer(token))).status).toBe(400);
  });

  it("checks the fields, needs subscribers and deletes drafts", async () => {
    const { token } = await createAdmin();
    expect((await draft(token, { subject: "", body: "short" })).status).toBe(400);

    const { _id } = (await draft(token)).body.data;
    const nobody = await api().post(`/api/newsletters/${_id}/send`).set(bearer(token));
    expect(nobody.status).toBe(400);
    expect(nobody.body.message).toBe("There are no subscribers to send to");

    expect((await api().delete(`/api/newsletters/${_id}`).set(bearer(token))).status).toBe(200);
    expect(await Newsletter.countDocuments()).toBe(0);
  });

  it("carries on after a restart from the last subscriber reached, without sending twice", async () => {
    const [first, second, third] = await Subscriber.create([{ email: "a@example.com" }, { email: "b@example.com" }, { email: "c@example.com" }]);
    // The server stopped after the first email: status still "sending".
    const newsletter = await Newsletter.create({
      subject: "Festive edit",
      body: "## New straps for the season",
      status: "sending",
      sendingAt: new Date(),
      recipientCount: 3,
      sentCount: 1,
      resumeAfter: first._id,
    });

    expect(await resumeNewsletters()).toBe(1);
    await settleNewsletters();

    expect(mailer.outbox.map((email) => email.to)).toEqual([second.email, third.email]);
    expect(await Newsletter.findById(newsletter._id).lean()).toMatchObject({ status: "sent", sentCount: 3, failedCount: 0, resumeAfter: third._id });
    expect(await resumeNewsletters()).toBe(0);
  });

  it("is for admins only", async () => {
    const support = await createUser({ role: "support" });
    expect((await api().get("/api/newsletters").set(bearer(support.token))).status).toBe(403);
    expect((await api().get("/api/newsletters")).status).toBe(401);
  });
});
