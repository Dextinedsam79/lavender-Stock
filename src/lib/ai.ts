const apiKey = import.meta.env.VITE_OPENROUTER_API_KEY;

const openRouterCall = async (prompt: string, model: string = 'google/gemini-2.5-flash') => {
  if (!apiKey) {
    throw new Error('OpenRouter API key is missing. Please add VITE_OPENROUTER_API_KEY to your .env file.');
  }

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': window.location.origin, // Optional, for including your app on openrouter.ai rankings.
      'X-Title': 'LavenderStock', // Optional. Shows in rankings on openrouter.ai.
    },
    body: JSON.stringify({
      model: model,
      messages: [
        { role: 'user', content: prompt }
      ],
      max_tokens: 1000
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenRouter API error: ${response.statusText} - ${errText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
};

export const generateProductDetails = async (productName: string) => {
  const prompt = `
    You are an expert inventory manager. I am adding a new product named: "${productName}".
    Generate a JSON response with the following fields:
    - sku: A standardized, uppercase, 8-10 character alphanumeric SKU.
    - description: A professional, concise product description (max 2 sentences).
    - threshold: An integer representing a smart low-stock warning threshold based on typical retail velocity for this type of item.

    Return ONLY raw JSON, no markdown formatting or code blocks.
    Example: {"sku": "LAV-BMB-001", "description": "...", "threshold": 15}
  `;

  try {
    const responseText = await openRouterCall(prompt);
    const cleanedText = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
    return JSON.parse(cleanedText);
  } catch (error: any) {
    console.error('AI Error:', error);
    throw new Error(error?.message || 'Failed to generate product details with AI.');
  }
};

export const generateInventoryInsights = async (products: any[], alerts: any[]) => {
  const prompt = `
    You are an AI Inventory Assistant. Analyze this inventory data and provide exactly 3 actionable, insightful bullet points.
    Keep each point under 2 sentences. Focus on stock levels, anomalies, or supply chain advice.

    Inventory Data (Top 50 items max):
    ${JSON.stringify(products.slice(0, 50).map(p => ({ name: p.name, stock: p.current_stock, threshold: p.low_stock_threshold })))}

    Recent Alerts:
    ${JSON.stringify(alerts.map(a => a.message))}

    Return ONLY the 3 bullet points as plain text (using - as bullets). No introductory text.
  `;

  try {
    return await openRouterCall(prompt);
  } catch (error: any) {
    console.error('AI Error:', error);
    throw new Error(error?.message || 'Failed to generate inventory insights with AI.');
  }
};
