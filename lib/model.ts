const DEFAULT_MODEL = "claude-sonnet-5-5";

export function modelConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

export function modelName() {
  return process.env.PANI_MODEL_NAME?.trim() || DEFAULT_MODEL;
}

export async function completeText(system: string, user: string) {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) return null;
  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: modelName(),
        max_tokens: 4096,
        system,
        messages: [{ role: "user", content: user }],
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { content?: { type?: string; text?: string }[] };
    const text = (body.content ?? [])
      .filter((part) => part.type === "text")
      .map((part) => part.text ?? "")
      .join("\n")
      .trim();
    return text || null;
  } catch {
    return null;
  }
}
