import type { AISettings, ExtractedKeyword, ResumeData, TailorSuggestion } from '../types';

export async function generateAISuggestions(
  resume: ResumeData,
  jobDescription: string,
  missingKeywords: ExtractedKeyword[],
  settings: AISettings
): Promise<TailorSuggestion[]> {
  if (settings.provider !== 'ollama' && !settings.apiKey.trim()) {
    throw new Error('Please enter an API key in AI Settings first (or select Local Ollama for key-free Llama).');
  }

  const topMissing = missingKeywords.slice(0, 10).map((k) => k.term);
  if (topMissing.length === 0) return [];

  const prompt = `You are an expert ATS resume writer. Given the job description, the candidate's current resume JSON, and the missing keywords below, generate 3 to 5 surgical, truthful improvements (either rewriting an existing experience bullet to naturally include missing keywords/impact, or enhancing the summary).

Missing keywords to target: ${topMissing.join(', ')}

Job Description:
${jobDescription.slice(0, 3000)}

Current Resume Summary:
${resume.summary}

Current Experience Bullets:
${resume.experience
  .map((exp) =>
    exp.bullets
      .map((b) => `[expId=${exp.id}, bulletId=${b.id}, label="${exp.role} @ ${exp.company}"] ${b.text}`)
      .join('\n')
  )
  .join('\n')}

Return ONLY valid JSON array with objects of shape:
{
  "type": "rewrite_bullet" | "enhance_summary",
  "keyword": "string",
  "targetExperienceId": "string or null",
  "targetBulletId": "string or null",
  "targetLabel": "string",
  "beforeText": "exact original text",
  "afterText": "improved text",
  "reason": "1-sentence explanation"
}`;

  let rawText = '';

  if (settings.provider === 'gemini') {
    const model = settings.model || 'gemini-2.5-flash';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        settings.apiKey.trim()
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
  } else {
    const endpointMap: Record<string, string> = {
      groq: 'https://api.groq.com/openai/v1/chat/completions',
      openrouter: 'https://openrouter.ai/api/v1/chat/completions',
      ollama: 'http://localhost:11434/v1/chat/completions',
      openai: 'https://api.openai.com/v1/chat/completions',
    };
    const defaultModelMap: Record<string, string> = {
      groq: 'llama-3.3-70b-versatile',
      openrouter: 'meta-llama/llama-3.3-70b-instruct:free',
      ollama: 'llama3.2',
      openai: 'gpt-4o-mini',
    };
    const endpoint = endpointMap[settings.provider] || endpointMap.openai;
    const model = settings.model || defaultModelMap[settings.provider] || 'llama-3.3-70b-versatile';

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (settings.provider !== 'ollama' && settings.apiKey.trim()) {
      headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
      }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`${settings.provider.toUpperCase()} API error (${res.status}): ${errText.slice(0, 200)}`);
    }
    const data = await res.json();
    rawText = data?.choices?.[0]?.message?.content || '[]';
  }

  const jsonMatch = rawText.match(/\[[\s\S]*\]/);
  const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawText) as Array<{
    type: 'rewrite_bullet' | 'enhance_summary';
    keyword: string;
    targetExperienceId?: string | null;
    targetBulletId?: string | null;
    targetLabel: string;
    beforeText: string;
    afterText: string;
    reason: string;
  }>;

  return parsed.map((item, i) => ({
    id: `ai-sug-${Date.now()}-${i}`,
    type: item.type === 'enhance_summary' ? 'enhance_summary' : 'rewrite_bullet',
    keyword: item.keyword,
    category: 'technical',
    importance: 'required',
    impactScore: 6,
    reason: `✨ AI Tailored: ${item.reason}`,
    contextSnippet: '',
    targetLabel: item.targetLabel || 'Experience Bullet',
    targetExperienceId: item.targetExperienceId || undefined,
    targetBulletId: item.targetBulletId || undefined,
    beforeText: item.beforeText,
    afterText: item.afterText,
    status: 'pending',
  }));
}
