const mongoose = require("mongoose");

// Inside connection.transaction(), every Mongoose operation picks up the
// transaction's session automatically, so services never pass it around.
mongoose.set("transactionAsyncLocalStorage", true);

const support = new WeakMap();

/**
 * Multi-document transactions need a replica set (MongoDB Atlas, the test
 * database). A plain local mongod is standalone and rejects them.
 */
const supportsTransactions = async () => {
  const client = mongoose.connection.getClient();

  if (!support.has(client)) {
    support.set(
      client,
      mongoose.connection.db
        .admin()
        .command({ hello: 1 })
        .then((hello) => Boolean(hello.setName) || hello.msg === "isdbgrid")
    );
  }

  return support.get(client);
};

const undo = async (steps) => {
  for (const step of steps.reverse()) {
    try {
      await step();
    } catch (error) {
      console.error("Rollback step failed:", error);
    }
  }
};

/**
 * Runs `work` so that its writes all happen or none do.
 *
 * With a replica set it runs in a real transaction. On a standalone server
 * it runs directly, and if it throws, the undo steps it registered with
 * `onRollback` run in reverse order. Every step in `work` must therefore
 * register how to reverse itself.
 *
 * @param {(ctx: { onRollback: (step: () => Promise<unknown>) => void }) => Promise<T>} work
 * @returns {Promise<T>}
 * @template T
 */
const runAtomic = async (work) => {
  if (await supportsTransactions()) {
    // The transaction undoes everything itself; rollback steps are ignored.
    return mongoose.connection.transaction(() => work({ onRollback: () => {} }));
  }

  const steps = [];

  try {
    return await work({ onRollback: (step) => steps.push(step) });
  } catch (error) {
    await undo(steps);
    throw error;
  }
};

module.exports = { runAtomic, supportsTransactions };
