import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export type Message = { role: "user" | "assistant"; content: string };

export async function askModel(messages: Message[]) {
  const result = await ai.interactions.create(
    {
      model: process.env.GEMINI_MODEL!,
      store: false, // we keep the history ourselves
      input: messages.map((m) => ({
        type: m.role === "user" ? ("user_input" as const) : ("model_output" as const),
        content: [{ type: "text" as const, text: m.content }],
      })),
    },
    { timeout: 30_000 },
  );
  return result.output_text ?? "";
}

export async function* streamModel(messages: Message[]) {
  const stream = await ai.interactions.create({
    model: process.env.GEMINI_MODEL!,
    store: false,
    stream: true,
    input: messages.map((m) => ({
      type: m.role === "user" ? ("user_input" as const) : ("model_output" as const),
      content: [{ type: "text" as const, text: m.content }],
    })),
  });

  for await (const event of stream) {
    if (event.event_type === "step.delta" && event.delta.type === "text") {
      yield event.delta.text;
    }
    if (event.event_type === "error") throw new Error("Model stream failed");
  }
}