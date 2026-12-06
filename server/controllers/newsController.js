const { fetchAllNews }            = require('../services/newsService')
const { batchCategorizeArticles } = require('../services/aiService')
const News                        = require('../models/News')

// How long cached results count as fresh before a background refresh.
// Each refresh costs one GNews call (free tier is ~100/day).
const REFRESH_MS = 30 * 60 * 1000

const lastFetched  = new Map() // search query -> timestamp of last API fetch
let   currentFetch = null      // in-flight fetch, shared so requests don't stack up

const regionQueryMap = {
    'Global':        'world news',
    'Middle East':   'Middle East news',
    'Europe':        'Europe news',
    'North America': 'North America news',
    'Asia':          'Asia news',
    'Africa':        'Africa news',
}

const areSimilar = (a, b, sourceA, sourceB) => {
    if (sourceA === sourceB) {
        const wordsA = a.toLowerCase().split(' ')
        const wordsB = new Set(b.toLowerCase().split(' '))
        const matches = wordsA.filter((w) => wordsB.has(w)).length
        return matches / Math.max(wordsA.length, wordsB.size) > 0.4
    }
    const wordsA = a.toLowerCase().split(' ')
    const wordsB = new Set(b.toLowerCase().split(' '))
    const matches = wordsA.filter((w) => wordsB.has(w)).length
    return matches / Math.max(wordsA.length, wordsB.size) > 0.6
}

const deduplicateAndMerge = (articles) => {
    const merged = []
    for (const article of articles) {
        const existing = merged.find((m) =>
            areSimilar(m.headline, article.headline, m.source, article.source)
        )
        if (existing) {
            if (!existing.sources) existing.sources = [existing.source]
            if (!existing.sources.includes(article.source)) {
                existing.sources.push(article.source)
            }
        } else {
            merged.push({ ...article, sources: [article.source] })
        }
    }
    return merged
}

const fetchAndEnrich = async (query) => {
    const fresh   = await fetchAllNews(query)
    const deduped = deduplicateAndMerge(
        fresh
            .filter((a) => a.headline && a.summary) // both required by the schema
            .map((a) => ({ ...a, headline: a.headline.trim() }))
    )
    lastFetched.set(query, Date.now())

    // only send articles we haven't stored yet to the AI
    const known   = new Set(await News.find({ headline: { $in: deduped.map((a) => a.headline) } }).distinct('headline'))
    const newOnes = deduped.filter((a) => !known.has(a.headline))
    if (newOnes.length === 0) return []

    console.log(`Enriching ${newOnes.length} new articles with AI...`)
    const enriched = await batchCategorizeArticles(newOnes)
    await News.insertMany(enriched, { ordered: false }).catch(() => {})
    return enriched
}

// Starts a fetch, or joins the one already running.
const runFetch = (query) => {
    if (!currentFetch) {
        currentFetch = fetchAndEnrich(query)
            .catch((err) => console.error('News fetch error:', err.message))
            .finally(() => { currentFetch = null })
    }
    return currentFetch
}

const isStale = (query) => Date.now() - (lastFetched.get(query) || 0) > REFRESH_MS

// Called once at startup so the first visitor gets a warm cache:
// retries AI labels that failed earlier, then fetches latest news if needed.
const warmNewsCache = async () => {
    const unlabelled = await News.find({ labelled: { $ne: true } })
        .sort({ publishedAt: -1 })
        .limit(100)
        .lean()

    if (unlabelled.length > 0) {
        console.log(`Labelling ${unlabelled.length} cached articles with AI...`)
        const labelled = (await batchCategorizeArticles(unlabelled)).filter((a) => a.labelled)
        if (labelled.length > 0) {
            await News.bulkWrite(labelled.map((a) => ({
                updateOne: {
                    filter: { _id: a._id },
                    update: { $set: { category: a.category, status: a.status, labelled: true } },
                },
            })))
        }
        console.log(`Labelled ${labelled.length} of ${unlabelled.length}`)
    }

    const newest = await News.findOne().sort({ createdAt: -1 }).select('createdAt').lean()
    if (newest && Date.now() - newest.createdAt.getTime() < REFRESH_MS) {
        lastFetched.set('latest', newest.createdAt.getTime())
    } else {
        await runFetch('latest')
    }
    console.log('News cache ready')
}

const getNews = async (req, res) => {
    try {
        const { category, status, q, tab, region, country } = req.query

        // build search query based on active tab
        let searchQuery = 'latest'
        if (tab === 'popular')              searchQuery = 'most popular news today'
        if (tab === 'regional' && region)   searchQuery = regionQueryMap[region] || 'world news'
        if (tab === 'local'    && country)  searchQuery = `${country} news`
        if (q)                              searchQuery = q

        // build DB filter
        const filter = { category: { $ne: 'General' } }
        if (category) filter.category = category
        if (status)   filter.status   = status
        if (country)  filter.headline = { $regex: country, $options: 'i' }

        // return cached articles if we have enough
        const local = await News.find(filter)
            .sort({ publishedAt: -1 })
            .limit(200)
            .lean()

        if (local.length >= 10) {
            // serve the cache right away; refresh it in the background if old
            if (isStale(searchQuery)) runFetch(searchQuery)

            let articles = local

            // popular: sort by number of sources covering the story
            if (tab === 'popular') {
                articles = articles.sort((a, b) =>
                    (b.sources?.length || 1) - (a.sources?.length || 1)
                )
            }

            const deduplicated = deduplicateAndMerge(articles)

            // if filter returns too few results fetch more in background
            if (category && deduplicated.length < 5) {
                runFetch(`${category} news`)
            }

            return res.json(deduplicated.slice(0, 50))
        }

        // not enough cached: fetch from APIs (or wait for the fetch already running)
        await runFetch(searchQuery)

        const saved        = await News.find(filter).sort({ publishedAt: -1 }).limit(200).lean()
        const deduplicated = deduplicateAndMerge(saved)

        // popular sort on fresh fetch
        if (tab === 'popular') {
            deduplicated.sort((a, b) =>
                (b.sources?.length || 1) - (a.sources?.length || 1)
            )
        }

        res.json(deduplicated.slice(0, 50))
    } catch (error) {
        res.status(500).json({ message: error.message })
    }
}

const searchNews = async (req, res) => {
    try {
        const { q } = req.query
        if (!q) return res.status(400).json({ message: 'Query required' })

        const local = await News.find({
            $text: { $search: q }
        }).limit(100)

        if (local.length > 0) {
            const deduplicated = deduplicateAndMerge(local.map((a) => a.toObject()))
            return res.json(deduplicated)
        }

        // not in DB so fetch from APIs and enrich
        const fresh    = await fetchAllNews(q)
        const deduped  = deduplicateAndMerge(fresh)
        const enriched = await batchCategorizeArticles(deduped)

        res.json(enriched)
    } catch (error) {
        res.status(500).json({ message: error.message })
    }
}

const getNewsById = async (req, res) => {
    try {
        const article = await News.findById(req.params.id)
        if (!article) return res.status(404).json({ message: 'Article not found' })
        res.json(article)
    } catch (error) {
        res.status(500).json({ message: error.message })
    }
}

module.exports = { getNews, searchNews, getNewsById, warmNewsCache }