const mongoose = require('mongoose')

const newsSchema = new mongoose.Schema({
    headline: {
        type: String,
        required: true,
        trim: true,
    },
    summary: {
        type: String,
        required: true,
    },
    source: {
        type: String,
        required: true,
    },
    url: {
        type: String,
        default: '',
    },
    image: {
        type: String,
        default: '',
    },
    category: {
        type: String,
        enum: ['Sport', 'Economy', 'Politics', 'Fashion', 'World', 'Celebrity', 'General'],
        default: 'General',
    },
    status: {
        type: String,
        enum: ['Confirmed', 'Rumored', 'Not Confirmed', 'Unverified'],
        default: 'Unverified',
    },
    featured: {
        type: Boolean,
        default: false,
    },
    // true once the AI has categorized this article; false means it fell back
    // to General / Unverified and should be retried
    labelled: {
        type: Boolean,
        default: false,
    },
    publishedAt: {
        type: Date,
        default: Date.now,
    },
}, { timestamps: true })

newsSchema.index({ headline: 'text', summary: 'text' })
newsSchema.index({ category: 1, publishedAt: -1 }) // main feed query
newsSchema.index({ headline: 1 })                   // skip already-stored articles

module.exports = mongoose.model('News', newsSchema)