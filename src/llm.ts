import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export type Message = { role: "user" | "assistant"; content: string };
export type Usage = {
  total_input_tokens?: number;
  total_output_tokens?: number;
  total_thought_tokens?: number;
  total_tokens?: number;
};

function buildRequest(messages: Message[]) {
  return {
    model: process.env.GEMINI_MODEL!,
    store: false,
    input: messages.map((m) => ({
      type: m.role === "user" ? ("user_input" as const) : ("model_output" as const),
      content: [{ type: "text" as const, text: m.content }],
    })),
  };
}

export async function askModel(messages: Message[]) {
  const result = await ai.interactions.create(buildRequest(messages), { timeout: 30_000 });
  return { reply: result.output_text ?? "", usage: result.usage as Usage | undefined };
}

export async function* streamModel(messages: Message[], onUsage: (usage?: Usage) => void) {
  const stream = await ai.interactions.create({ ...buildRequest(messages), stream: true });

  for await (const event of stream) {
    if (event.event_type === "step.delta" && event.delta.type === "text") {
      yield event.delta.text;
    }
    if (event.event_type === "interaction.completed") onUsage(event.interaction.usage);
    if (event.event_type === "error") throw new Error("Model stream failed");
  }
}