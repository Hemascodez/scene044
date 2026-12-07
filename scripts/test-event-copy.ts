import assert from "node:assert/strict";
import { summarizeEvent } from "../lib/summarize";

const story = "Curious about how other developers approach everyday engineering problems? This session brings builders together in Chennai to discuss the projects they are working on. Expect conversations about software development, opportunities to share questions, and time to hear how other people think through practical decisions. It is a useful setting for developers who enjoy exchanging ideas with peers and reflecting on their own work. Bring a question from your current project and take part in the discussion.";
const gist = "Builders work on their projects, share demos and exchange feedback.";
const source = "Build your AI app or side project. Two hours of focused building. Share demos, get feedback and connect with fellow builders. Pitch your startup to investors in the room. Refreshments provided.";
const response = (what_you_get: string[], changes = {}) => ({ event_story: story, gist, what_you_get, registration_note: null, ...changes });
const originalFetch = globalThis.fetch;
const originalKey = process.env.OPENAI_API_KEY;
process.env.OPENAI_API_KEY = "fixture-no-real-key";

async function run(outputs: (object | Error)[]) {
  let calls = 0;
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), "https://api.openai.com/v1/responses", "all network is mocked; no production API or DB access");
    const payload = JSON.parse(String(init?.body));
    assert.equal(payload.tool_choice.name, "write_story");
    const output = outputs[calls++];
    if (output instanceof Error) throw output;
    assert.ok(output, "at most the planned number of calls");
    return Response.json({ id: "resp_fixture", output: [{ type: "function_call", name: "write_story", call_id: "fixture", arguments: JSON.stringify(output) }] });
  };
  const result = await summarizeEvent({ title: "Builder Evening", rawSummary: source, model: "fixture" });
  return { result, calls };
}

async function main() {
  try {
    const verbs = ["Pitch your startup to investors in the room", "Share demos and get feedback", "Connect with fellow builders"];
    assert.deepEqual((await run([response(verbs)])).result.whyAttend, verbs, "natural action verbs must not discard good perks");
    const repaired = await run([response([]), response(["Build your AI app or side project", "Get feedback from other builders"])]);
    assert.equal(repaired.calls, 2, "a story with missing perks gets one bounded repair attempt");
    assert.equal(repaired.result.whyAttend.length, 2);
    const partial = await run([response(["Build your AI app", "Get a certificate", "Get feedback from other builders"]), response([])]);
    assert.deepEqual(partial.result.whyAttend, ["Build your AI app", "Get feedback from other builders"], "one unsupported claim and an empty retry cannot erase the valid perks");
    const retryFailure = await run([response(["Build your AI app", "Get a certificate"]), new Error("fixture provider failure")]);
    assert.ok(retryFailure.result.eventIntro, "a repair outage must preserve a validated story");
    assert.deepEqual(retryFailure.result.whyAttend, ["Build your AI app"]);
    const sparse = await run([response([], { event_story: null, gist: null })]);
    assert.equal(sparse.calls, 1, "insufficient source is never padded with invented perks");
    assert.equal(sparse.result.generationStatus, "insufficient");
    assert.deepEqual(sparse.result.whyAttend, []);
    const empty = await run([response([]), response([])]);
    assert.equal(empty.calls, 2, "repair is bounded even if the source supports no perks");
    assert.deepEqual(empty.result.whyAttend, []);
    console.log("PASS editorial regressions: missing perks, natural verbs, individual validation, bounded repairs and provider failure");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = originalKey;
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
