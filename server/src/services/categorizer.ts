import { getProvider } from "../providers/factory";

function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  return fenced ? fenced[1].trim() : text.trim();
}

interface CategorizerResult {
  category: "work" | "personal" | "health" | "learning" | "finance" | "other";
  priority: "low" | "medium" | "high";
  reasoning: string;
}

export async function categorizeTodo(
  title: string,
  description?: string | null
): Promise<CategorizerResult> {
  const text = await getProvider().complete({
    maxTokens: 256,
    system:
      "You are a task classifier. Respond with a JSON object ONLY — no markdown, no explanation.\n" +
      'Shape: { "category": "work|personal|health|learning|finance|other", "priority": "low|medium|high", "reasoning": "one sentence" }',
    messages: [
      {
        role: "user",
        content: `Classify this task:\nTitle: ${title}${description ? `\nDetails: ${description}` : ""}`,
      },
    ],
  });

  try {
    return JSON.parse(extractJson(text)) as CategorizerResult;
  } catch {
    console.error("categorizer: failed to parse response:", text);
    return { category: "other", priority: "medium", reasoning: "Could not classify" };
  }
}
