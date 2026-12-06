import { useState, useEffect } from 'react'
import { api } from '../../api'
import './TrendingStrip.css'

function TrendingStrip() {
    // start with the last headlines we saw so the strip appears instantly
    const [headlines, setHeadlines] = useState(() => {
        try { return JSON.parse(localStorage.getItem('factos:trending')) || [] } catch { return [] }
    })

    useEffect(() => {
        const fetchTrending = async () => {
            try {
                const data = await api.getNews({ q: 'latest' })
                if (Array.isArray(data)) {
                    const latest = data.slice(0, 8).map((a) => a.headline)
                    setHeadlines(latest)
                    try { localStorage.setItem('factos:trending', JSON.stringify(latest)) } catch { /* optional */ }
                }
            } catch (err) {
                console.error(err)
            }
        }
        fetchTrending()
    }, [])

    if (headlines.length === 0) return null

    const doubled = [...headlines, ...headlines]

    return (
        <div className="ts-wrap">
            <span className="ts-label">Trending</span>
            <div className="ts-track-wrap">
                <div className="ts-track">
                    {doubled.map((h, i) => (
                        <span key={i} className="ts-item">
                            {h}<span className="ts-sep">·</span>
                        </span>
                    ))}
                </div>
            </div>
        </div>
    )
}

export default TrendingStrip