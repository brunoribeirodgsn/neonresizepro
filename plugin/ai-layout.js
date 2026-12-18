/**
 * NeonResize Pro — Integração BYOK com ChatGPT (OpenAI), Claude (Anthropic) e Gemini (Google)
 * Recebe a árvore de camadas em JSON + dimensões origem/destino e retorna um plano não-destrutivo
 * de reposicionamento e escala para cada camada (sem rasterizar nada).
 */

async function requestAILayoutPlan({ provider, apiKey, sourceWidth, sourceHeight, targetWidth, targetHeight, layers }) {
  if (!apiKey) {
    throw new Error("Configure sua API Key na aba IA (BYOK) antes de usar o Modo IA.");
  }

  const prompt = `Você é um diretor de arte especialista em Adobe Photoshop.
Preciso adaptar um layout PSD de ${sourceWidth}x${sourceHeight}px para ${targetWidth}x${targetHeight}px mantendo TODAS as camadas editáveis (sem rasterizar).

Aqui estão as camadas de topo do PSD original (em pixels):
${JSON.stringify(layers, null, 2)}

Retorne APENAS um JSON válido (sem markdown, sem explicações) no seguinte formato:
{
  "transforms": [
    {
      "id": <number: id exato da camada>,
      "scalePercent": <number: escala uniforme em porcentagem, ex: 85 para 85%, 120 para 120%>,
      "targetCenterX": <number: nova posição X do centro da camada no canvas destino>,
      "targetCenterY": <number: nova posição Y do centro da camada no canvas destino>
    }
  ]
}

Regras de ouro:
1. Camadas de fundo (isBackground=true ou nome contendo "bg", "fundo", "background") devem preencher 100% do canvas destino sem sobrar bordas vazias.
2. Textos, logos e elementos principais não podem ser cortados; mantenha margens seguras de pelo menos 6% nas bordas.
3. Reorganize verticalmente se o destino for 9:16 ou 4:5, e horizontalmente se for 16:9 ou 4:3.
4. Inclua TODOS os ids fornecidos.`;

  let rawText = "";

  if (provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error?.message || "Erro na API da OpenAI.");
    rawText = json.choices?.[0]?.message?.content || "";
  } else if (provider === "claude") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-3-5-sonnet-latest",
        max_tokens: 2048,
        temperature: 0.2,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error?.message || "Erro na API da Anthropic (Claude).");
    rawText = json.content?.[0]?.text || "";
  } else if (provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error?.message || "Erro na API do Gemini.");
    rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
  } else {
    throw new Error("Provedor de IA desconhecido.");
  }

  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  const parsed = JSON.parse(cleaned);
  if (!parsed || !Array.isArray(parsed.transforms)) {
    throw new Error("A IA não retornou um plano de layout válido.");
  }
  return parsed.transforms;
}

window.NeonAILayout = { requestAILayoutPlan };
