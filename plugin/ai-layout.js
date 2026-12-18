/**
 * NeonResize Pro — IA (BYOK) em MODO SEGURO
 *
 * A IA NÃO posiciona camadas livremente (era isso que deixava o layout "muito diferente").
 * Ela apenas:
 *   1. Indica quais camadas são FUNDO (devem cobrir a tela toda).
 *   2. Sugere o quanto os elementos podem ser ampliados (maxBoost 1.0–1.5).
 * O posicionamento final é sempre feito pelo Layout Planner, que garante:
 * nada cortado, nada sobreposto e a mesma hierarquia da arte original.
 */

async function callProvider(provider, apiKey, prompt) {
  if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error?.message || "Erro na API da OpenAI.");
    return json.choices?.[0]?.message?.content || "";
  }

  if (provider === "claude") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: "claude-3-5-sonnet-latest",
        max_tokens: 800,
        temperature: 0,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error?.message || "Erro na API da Anthropic (Claude).");
    return json.content?.[0]?.text || "";
  }

  if (provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" },
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error?.message || "Erro na API do Gemini.");
    return json.candidates?.[0]?.content?.parts?.[0]?.text || "";
  }

  throw new Error("Provedor de IA desconhecido.");
}

async function requestAIHints({ provider, apiKey, sourceWidth, sourceHeight, targetWidth, targetHeight, units }) {
  if (!apiKey) {
    throw new Error("Configure sua API Key na aba IA (BYOK) antes de usar o modo IA.");
  }

  const prompt = `Você é um diretor de arte. Uma arte PSD de ${sourceWidth}x${sourceHeight}px será adaptada para ${targetWidth}x${targetHeight}px.
Camadas (index, nome, tipo, caixa em px, palpite de fundo):
${JSON.stringify(units)}

Responda APENAS um JSON:
{"backgrounds":[indices das camadas que são FUNDO/textura/foto de fundo que deve cobrir a tela inteira],"maxBoost":<número entre 1.0 e 1.5 indicando o quanto os elementos (textos, logos, pessoas) podem ser ampliados sem prejudicar a composição>}
Não inclua textos, logos ou pessoas recortadas em "backgrounds".`;

  const raw = await callProvider(provider, apiKey, prompt);
  const cleaned = String(raw)
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    return {
      backgrounds: Array.isArray(parsed.backgrounds) ? parsed.backgrounds : [],
      maxBoost: typeof parsed.maxBoost === "number" ? parsed.maxBoost : 1.3,
    };
  } catch (e) {
    // Se a IA responder algo inválido, segue no modo inteligente padrão
    return { backgrounds: [], maxBoost: 1.3 };
  }
}

window.NeonAILayout = { requestAIHints };
