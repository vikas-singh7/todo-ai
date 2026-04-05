export interface Todo {
  id: number;
  title: string;
  description: string | null;
  completed: boolean;
  priority: "low" | "medium" | "high";
  category: string;
  parent_id: number | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  subtasks: Todo[];
}

export type Priority = "low" | "medium" | "high";
export type Category = "work" | "personal" | "health" | "learning" | "finance" | "other";

export interface SubtaskSuggestion {
  title: string;
  description: string;
  priority: Priority;
}
