const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer, MongoMemoryReplSet } = require("mongodb-memory-server");

const app = require("../src/app");
const User = require("../src/models/User");
const { generateToken } = require("../src/utils/jwt");

let mongo;

/**
 * Call from beforeAll / afterAll / afterEach in each test file.
 * db.connect() starts a standalone server (like a plain local mongod);
 * db.connectReplSet() starts a one-node replica set (like Atlas), which
 * supports transactions.
 */
const db = {
  async connect() {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    // Build unique indexes before tests rely on them.
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  },

  async connectReplSet() {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
    await mongoose.connect(mongo.getUri());
    // Build unique indexes before tests rely on them.
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  },

  async clear() {
    const collections = await mongoose.connection.db.collections();
    await Promise.all(collections.map((collection) => collection.deleteMany({})));
  },

  async disconnect() {
    await mongoose.disconnect();
    await mongo.stop();
  },
};

let userCounter = 0;

/** Creates a user directly in the database and returns it with a valid token. */
const createUser = async (overrides = {}) => {
  userCounter += 1;

  const user = await User.create({
    name: "Test User",
    email: `user${userCounter}@example.com`,
    password: "Password123",
    role: "customer",
    ...overrides,
  });

  return { user, token: generateToken(user) };
};

const createAdmin = (overrides = {}) => createUser({ role: "admin", ...overrides });

const api = () => request(app);

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = {
  db,
  api,
  bearer,
  createUser,
  createAdmin,
};
