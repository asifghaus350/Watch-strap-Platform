const { api } = require("./helpers");

const allowOrigin = async (origin) =>
  (await api().options("/api/auth/login").set("Origin", origin).set("Access-Control-Request-Method", "POST")).headers[
    "access-control-allow-origin"
  ];

describe("CORS", () => {
  const saved = { NODE_ENV: process.env.NODE_ENV, CLIENT_URL: process.env.CLIENT_URL };
  afterEach(() => Object.assign(process.env, saved));

  it("allows only CLIENT_URL outside development", async () => {
    process.env.NODE_ENV = "production";
    process.env.CLIENT_URL = "http://localhost:5173";

    expect(await allowOrigin("http://localhost:5173")).toBe("http://localhost:5173");
    expect(await allowOrigin("http://localhost:5174")).toBeUndefined();
    expect(await allowOrigin("https://evil.example")).toBeUndefined();
  });

  it("accepts several comma-separated client URLs", async () => {
    process.env.NODE_ENV = "production";
    process.env.CLIENT_URL = "https://watchstrap.in, https://www.watchstrap.in/";

    expect(await allowOrigin("https://www.watchstrap.in")).toBe("https://www.watchstrap.in");
    expect(await allowOrigin("https://watchstrap.in")).toBe("https://watchstrap.in");
  });

  it("allows any localhost port in development, when Vite moves off 5173", async () => {
    process.env.NODE_ENV = "development";
    process.env.CLIENT_URL = "http://localhost:5173";

    expect(await allowOrigin("http://localhost:5174")).toBe("http://localhost:5174");
    expect(await allowOrigin("http://127.0.0.1:5180")).toBe("http://127.0.0.1:5180");
    expect(await allowOrigin("http://192.168.1.20:5173")).toBeUndefined();
    expect(await allowOrigin("https://evil.example")).toBeUndefined();
  });
});
