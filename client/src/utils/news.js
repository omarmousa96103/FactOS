// Shared display helpers for news articles and fact-check verdicts.
// Colours for these classes live in index.css.

const STATUS_CLASSES = {
    'Confirmed':     's-confirmed',  // green
    'Rumored':       's-rumor',      // amber
    'Not Confirmed': 's-false',      // red
    'False':         's-false',      // red (fact-check verdict)
    'Unverified':    's-unverified', // grey
}

const CATEGORY_CLASSES = {
    'Sport':     'cat-sport',
    'Economy':   'cat-econ',
    'Politics':  'cat-politics',
    'Fashion':   'cat-fashion',
    'World':     'cat-world',
    'Celebrity': 'cat-celeb',
    'General':   'cat-general',
}

export const statusClass   = (status)   => STATUS_CLASSES[status]     || 's-unverified'
export const categoryClass = (category) => CATEGORY_CLASSES[category] || 'cat-general'

// "Just now", "5 min ago", "3 hours ago" for the last 24 hours,
// otherwise a short date ("Dec 5", or "Dec 5, 2025" for other years).
export function timeAgo(value) {
    const date = new Date(value)
    if (!value || isNaN(date)) return ''

    const minutes = Math.floor((Date.now() - date) / 60000)
    if (minutes < 1)  return 'Just now' // also covers small clock differences
    if (minutes < 60) return `${minutes} min ago`

    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`

    const sameYear = date.getFullYear() === new Date().getFullYear()
    return date.toLocaleDateString(undefined, {
        month: 'short',
        day:   'numeric',
        ...(sameYear ? {} : { year: 'numeric' }),
    })
}

// Full date and time, for hover tooltips
export const fullDate = (value) => {
    const date = new Date(value)
    return !value || isNaN(date) ? '' : date.toLocaleString()
}
