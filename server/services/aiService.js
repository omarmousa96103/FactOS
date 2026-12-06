const axios = require('axios')

// Groq retired llama-3.3-70b-versatile; override with GROQ_MODEL in .env if needed
const GROQ_MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b'

const FACT_CHECK_PROMPT = `
You are FactOS AI, a strict fact-checking assistant.
When given a claim, respond ONLY with valid JSON:
{
  "verdict": "Confirmed" or "False" or "Rumored" or "Unverified",
  "explanation": "2-3 sentence explanation",
  "sources": ["source1", "source2"],
  "confidence": 0-100
}
`

const BATCH_CATEGORIZE_PROMPT = `
You are a news categorization assistant.
Given a list of articles, respond ONLY with a valid JSON array where each item has:
{
  "category": "Sport" or "Economy" or "Politics" or "Fashion" or "World" or "Celebrity" or "General",
  "status": "Confirmed" or "Rumored" or "Not Confirmed" or "Unverified"
}

Category rules:
- Sport: football, basketball, tennis, cricket, F1, Olympics, athlete, match, tournament, league, score, team
- Economy: stock market, GDP, inflation, interest rates, trade, currency, gold, oil prices, banks, finance
- Politics: elections, government, president, prime minister, parliament, policy, law, military, war, diplomacy
- Celebrity: actors, musicians, singers, influencers, awards, entertainment, red carpet, film stars
- Fashion: clothing, runway, designer, fashion week, style, beauty, trends
- World: international news, disasters, climate, health, science, technology
- General: only if none of the above apply

Status rules:
- Confirmed: major outlet reporting concrete facts
- Rumored: speculative, anonymous sources, words like "reportedly" or "allegedly"
- Not Confirmed: directly contradicted by official sources
- Unverified: unclear or insufficient information

Return ONLY a JSON array with exactly the same number of items as the input. No extra text.
`

const CHUNK_SIZE        = 25
const CHUNK_CONCURRENCY = 2 // parallel AI calls; kept low for Groq free-tier rate limits

// Labels one chunk. On failure the chunk is returned unchanged (General /
// Unverified, labelled: false) so one bad call doesn't drop the whole batch.
const categorizeChunk = async (chunk, retried = false) => {
    try {
        const input = chunk.map((a, i) => (
            `${i}. Headline: ${a.headline}\nSummary: ${a.summary?.slice(0, 100) || ''}\nSource: ${a.source}`
        )).join('\n\n')

        const response = await axios.post(
            'https://api.groq.com/openai/v1/chat/completions',
            {
                model:    GROQ_MODEL,
                reasoning_effort: 'low',
                messages: [
                    { role: 'system', content: BATCH_CATEGORIZE_PROMPT },
                    { role: 'user',   content: input },
                ],
                max_tokens: 2000,
            },
            {
                headers: {
                    'Authorization': `Bearer ${process.env.GROQ_KEY}`,
                    'Content-Type':  'application/json',
                }
            }
        )

        const raw     = response.data.choices[0].message.content
        const cleaned = raw.replace(/```json|```/g, '').trim()
        const results = JSON.parse(cleaned)

        return chunk.map((article, i) => ({
            ...article,
            category: results[i]?.category || 'General',
            status:   results[i]?.status   || 'Unverified',
            labelled: Boolean(results[i]),
        }))
    } catch (error) {
        // rate limited: wait as long as Groq asks (max 20s) and try once more
        if (error.response?.status === 429 && !retried) {
            const waitSec = Math.min(Number(error.response.headers?.['retry-after']) || 5, 20)
            await new Promise((r) => setTimeout(r, waitSec * 1000))
            return categorizeChunk(chunk, true)
        }
        console.error('Batch categorize error:', error.message)
        return chunk
    }
}

const batchCategorizeArticles = async (articles) => {
    const chunks = []
    for (let i = 0; i < articles.length; i += CHUNK_SIZE) {
        chunks.push(articles.slice(i, i + CHUNK_SIZE))
    }

    const results = []
    for (let i = 0; i < chunks.length; i += CHUNK_CONCURRENCY) {
        const group = chunks.slice(i, i + CHUNK_CONCURRENCY)
        results.push(...(await Promise.all(group.map((c) => categorizeChunk(c)))))
    }
    return results.flat()
}

const factCheckWithAI = async (query) => {
    try {
        const response = await axios.post(
            'https://api.groq.com/openai/v1/chat/completions',
            {
                model:    GROQ_MODEL,
                reasoning_effort: 'low',
                messages: [
                    { role: 'system', content: FACT_CHECK_PROMPT },
                    { role: 'user',   content: query },
                ],
                max_tokens: 600,
            },
            {
                headers: {
                    'Authorization': `Bearer ${process.env.GROQ_KEY}`,
                    'Content-Type':  'application/json',
                }
            }
        )

        const raw     = response.data.choices[0].message.content
        const cleaned = raw.replace(/```json|```/g, '').trim()
        return JSON.parse(cleaned)
    } catch (error) {
        console.error('AI error:', error.message)
        return {
            verdict:     'Unverified',
            explanation: 'Unable to process this claim at the moment.',
            sources:     [],
            confidence:  0,
        }
    }
}

module.exports = { factCheckWithAI, batchCategorizeArticles }