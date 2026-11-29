import test from "node:test";
import assert from "node:assert/strict";
import { createAutoTextQueue } from "../src/autoText.ts";
import {
  createRecognitionService,
  selectLocalVisionModel,
} from "../server/recognition.mjs";

function harness(recognize) {
  const nodes = new Map(),
    states = [],
    tasks = new Map();
  let clock = 0;
  const queue = createAutoTextQueue({
    lookup: (id) => nodes.get(id),
    recognize,
    onState: (state) => states.push(state),
    schedule: (callback) => {
      tasks.set(++clock, callback);
      return clock;
    },
    cancel: (id) => tasks.delete(id),
  });
  queue.setEnabled(true);
  const add = (id, x = 10) => {
    const node = { id, type: "stroke", x, y: 10, w: 20, h: 40 };
    nodes.set(id, node);
    queue.begin();
    queue.add(node);
  };
  const tick = async () => {
    const callbacks = [...tasks.values()];
    tasks.clear();
    callbacks.forEach((cb) => cb());
    for (let i = 0; i < 8; i++) await Promise.resolve();
  };
  return { queue, nodes, states, tasks, add, tick };
}
test("automatic text retains failed partial letters until nearby writing is completed", async () => {
  const batches = [];
  const h = harness(async (ids) => {
    batches.push(ids);
    return ids.length > 1;
  });
  h.add("first");
  await h.tick();
  assert.equal(h.states.at(-1), "unrecognized");
  h.add("next", 35);
  await h.tick();
  assert.deepEqual(batches, [["first"], ["first", "next"]]);
  assert.equal(h.states.at(-1), "converted");
  h.add("another", 60);
  await h.tick();
  assert.deepEqual(batches.at(-1), ["another"]);
  h.queue.dispose();
});
test("a failed word is not mixed with a new drawing elsewhere on the board", async () => {
  const batches = [];
  const h = harness(async (ids) => {
    batches.push(ids);
    return false;
  });
  h.add("first");
  await h.tick();
  h.add("distant", 800);
  await h.tick();
  assert.deepEqual(batches.at(-1), ["distant"]);
  h.queue.dispose();
});
test("continuing to write invalidates a delayed recognition result and retries the full word", async () => {
  let complete, current;
  const batches = [];
  const h = harness((ids, guard) => {
    batches.push(ids);
    if (batches.length > 1) return Promise.resolve(true);
    current = guard;
    return new Promise((resolve) => {
      complete = resolve;
    });
  });
  h.add("first");
  await h.tick();
  assert.equal(current(), true);
  h.add("second", 35);
  assert.equal(current(), false);
  complete(false);
  await h.tick();
  await h.tick();
  assert.deepEqual(batches, [["first"], ["first", "second"]]);
  assert.equal(h.states.at(-1), "converted");
  h.queue.dispose();
});
test("errors are visible and retries retain ink; disabling cancels pending work", async () => {
  let attempts = 0;
  const h = harness(async () => {
    if (++attempts === 1) throw new Error("offline");
    return true;
  });
  h.add("ink");
  await h.tick();
  assert.equal(h.states.at(-1), "error");
  h.queue.retry();
  await h.tick();
  assert.equal(h.states.at(-1), "converted");
  h.add("next");
  h.queue.setEnabled(false);
  await h.tick();
  assert.equal(attempts, 2);
  assert.equal(h.tasks.size, 0);
  h.queue.dispose();
});
test("handwriting fallback selects an installed local vision model and excludes cloud models", () => {
  const models = [
    { name: "fast:cloud", capabilities: ["vision"], size: 1 },
    {
      name: "remote",
      remote_model: "vision",
      capabilities: ["vision"],
      size: 1,
    },
    { name: "text-only", capabilities: ["completion"], size: 1 },
    { name: "qwen3.5:4b", capabilities: ["vision"], size: 4 },
    { name: "qwen3.5:9b", capabilities: ["vision"], size: 9 },
  ];
  assert.equal(selectLocalVisionModel(models), "qwen3.5:9b");
  assert.equal(selectLocalVisionModel(models, "fast:cloud"), null);
  assert.equal(selectLocalVisionModel(models, "qwen3.5:4b"), "qwen3.5:4b");
});
test("when Apple Vision cannot read ink, the local fallback receives the image and returns plain text", async () => {
  const requests = [];
  const service = createRecognitionService({
    binary: "test-recognizer",
    appleAvailable: () => true,
    execute: async () => ({ stdout: "[]" }),
    fetcher: async (url, options) => {
      if (url.endsWith("/api/tags"))
        return {
          ok: true,
          json: async () => ({
            models: [{ name: "qwen3.5:9b", capabilities: ["vision"] }],
          }),
        };
      requests.push({ url, body: JSON.parse(options.body) });
      return {
        ok: true,
        json: async () => ({ message: { content: '{"text":"Hi"}' } }),
      };
    },
  });
  const result = await service.recognize(
    Buffer.from("png-fixture"),
    "fixture.png",
  );
  assert.equal(result.text, "Hi");
  assert.equal(result.engine, "ollama");
  assert.equal(requests[0].url, "http://127.0.0.1:11434/api/chat");
  assert.equal(
    requests[0].body.messages.at(-1).images[0],
    Buffer.from("png-fixture").toString("base64"),
  );
});
test("clear Apple results avoid model inference, and missing local models leave unrecognized ink alone", async () => {
  let inference = false;
  const options = {
    binary: "test",
    appleAvailable: () => true,
    fetcher: async (url) => {
      if (!url.endsWith("/api/tags")) inference = true;
      return { ok: true, json: async () => ({ models: [] }) };
    },
  };
  const clear = createRecognitionService({
    ...options,
    execute: async () => ({ stdout: '[{"text":"Hello","confidence":1}]' }),
  });
  assert.equal(
    (await clear.recognize(Buffer.from("png"), "file")).engine,
    "apple",
  );
  assert.equal(inference, false);
  const unclear = createRecognitionService({
    ...options,
    execute: async () => ({ stdout: "[]" }),
  });
  assert.deepEqual(
    (await unclear.recognize(Buffer.from("png"), "file")).lines,
    [],
  );
});
