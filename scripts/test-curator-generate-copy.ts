/**
 * The "Ask AI to draft this" route for curator-entered events.
 *
 * The one thing worth locking down here isn't the AI output itself (that's
 * lib/summarize.ts's job, already tested) — it's that this route enforces the
 * one real precondition before spending a model call: there has to be source
 * text to ground the copy in. A curator with only a title and no description
 * should get told to paste something in, not a confidently-invented summary.
 */
import { NextRequest } from "next/server";
import { POST } from "../app/api/admin/curator/generate-copy/route";

// Self-contained: never uses a real curator credential or model key.
process.env.CURATOR_PASSWORD = "copy-route-fixture";

let pass = 0, fail = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) pass++; else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  got=${JSON.stringify(actual)} want=${JSON.stringify(expected)}`}`);
}

const AUTH = `Basic ${Buffer.from(`:${process.env.CURATOR_PASSWORD}`).toString("base64")}`;

function post(body: unknown): NextRequest {
  return new NextRequest("https://scene044.in/api/admin/curator/generate-copy", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: AUTH },
    body: JSON.stringify(body),
  });
}

async function main() {
  console.log("--- auth ---");
  check(
    "an unauthenticated request is rejected",
    (await POST(new NextRequest("https://scene044.in/api/admin/curator/generate-copy", {
      method: "POST",
      body: JSON.stringify({ title: "x", sourceText: "y" }),
    }))).status,
    401,
  );

  console.log("\n--- validation, before any model call ---");
  check("missing title is rejected", (await POST(post({ sourceText: "A workshop on RAG." }))).status, 400);
  check(
    "missing source text is rejected — nothing to ground the copy in",
    (await POST(post({ title: "AI Meetup" }))).status,
    400,
  );
  check(
    "an unknown category is rejected before it reaches the model",
    (await POST(post({ title: "AI Meetup", sourceText: "A talk.", category: "not-a-real-category" }))).status,
    400,
  );
  check(
    "an invalid priceType is rejected",
    (await POST(post({ title: "AI Meetup", sourceText: "A talk.", priceType: "expensive" }))).status,
    400,
  );
  check(
    "invalid JSON is rejected, not a 500",
    (await POST(new NextRequest("https://scene044.in/api/admin/curator/generate-copy", {
      method: "POST",
      headers: { authorization: AUTH },
      body: "{not json",
    }))).status,
    400,
  );

  const previousFetch = globalThis.fetch;
  const previousKey = process.env.OPENAI_API_KEY;
  const previousModel = process.env.CURATOR_MODEL;
  let usedModel = "";
  try {
    process.env.OPENAI_API_KEY = "fixture-no-real-key";
    process.env.CURATOR_MODEL = "curator-model-fixture";
    globalThis.fetch = async (input, init) => {
      if (String(input) !== "https://api.openai.com/v1/responses") throw new Error("Unexpected network call");
      const payload = JSON.parse(String(init?.body));
      usedModel = payload.model;
      return Response.json({ output: [{ type: "function_call", name: "write_story", call_id: "fixture", arguments: JSON.stringify({
        event_story: "Curious about how other developers approach everyday engineering problems? This session brings builders together in Chennai to discuss the projects they are working on. Expect conversations about software development, opportunities to share questions, and time to hear how other people think through practical decisions. It is a useful setting for developers who enjoy exchanging ideas with peers and reflecting on their own work. Bring a question from your current project and take part in the discussion.",
        gist: "Builders share their projects, demonstrate progress and exchange feedback.",
        what_you_get: ["Share your project", "Get feedback from fellow builders", "Demo your progress"], registration_note: null,
      }) }] });
    };
    const reply = await POST(post({ title: "Builder Evening", sourceText: "Share your projects, demo your progress and get feedback from fellow builders." }));
    const data = await reply.json();
    check("successful drafting uses the curator model override", usedModel, "curator-model-fixture");
    check("successful route returns all three perks with the gist", data.result.whyAttend.length, 3);
    check("successful route returns a gist", !!data.result.gist, true);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.CURATOR_MODEL; else process.env.CURATOR_MODEL = previousModel;
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
