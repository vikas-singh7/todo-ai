import { getProvider } from "../providers/factory";

export interface SubtaskSuggestion {
  title: string;
  description: string;
  priority: "low" | "medium" | "high";
}

/** Strip markdown code fences if the model wraps JSON in ```json ... ``` */
function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  return fenced ? fenced[1].trim() : text.trim();
}

export async function breakGoalIntoSubtasks(goal: string): Promise<SubtaskSuggestion[]> {
  const text = await getProvider().complete({
    maxTokens: 1024,
    system:
      "You are a project planning assistant. Break goals into 3-6 clear, actionable subtasks.\n" +
      'Respond with a JSON array ONLY — no markdown, no explanation. Each item: { "title": "string", "description": "string", "priority": "low|medium|high" }',
    messages: [
      {
        role: "user",
        content: `Example input: "Build a personal website"
Example output: [
  {"title":"Choose a tech stack","description":"Decide between React or plain HTML","priority":"high"},
  {"title":"Design the layout","description":"Sketch wireframes for key pages","priority":"medium"}
]

Now break down: "${goal}"`,
      },
    ],
  });

  try {
    const parsed = JSON.parse(extractJson(text));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    console.error("subtaskBreaker: failed to parse response:", text);
    return [];
  }
}
