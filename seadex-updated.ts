/// <reference path="../anime-torrent-provider.d.ts" />
/// <reference path="../../core.d.ts" />

// ---------------------------------------------------------------------------------------------
// Release filters: words typed in the search box that narrow the results.
//   bd / bluray   Blu-ray releases (remuxes included)    remux   remuxes only
//   web           web releases                            dvd     DVD releases
//   dub / dual    English audio (dubbed or dual audio)    german / ger / deutsch   German audio
//   hevc / x265 / av1
//   2160 / 4k / 1080 / 720 / 480
//   cached        only releases TorBox already has (instant)
//   dead          also show torrents without seeders      all     ignore the default words from the settings
// Put "-" in front of a word to exclude it instead ("-web", "-dub", "-cached").
// Other words still refine the title as before.
// ---------------------------------------------------------------------------------------------

type RFSource = "remux" | "bd" | "dvd" | "web" | ""

interface RFInfo {
    source: RFSource
    dual: boolean
    dub: boolean
    ger: boolean
    hevc: boolean
    av1: boolean
    res: number
}

interface RFWant {
    include: string[]
    exclude: string[]
}

interface RFQuery {
    text: string
    want: RFWant
}

const RF_WORDS: { [word: string]: string } = {
    "bd": "bd", "bluray": "bd", "blu-ray": "bd", "bdrip": "bd",
    "remux": "remux",
    "web": "web", "webdl": "web", "web-dl": "web", "webrip": "web",
    "dvd": "dvd",
    "dub": "dub", "dubbed": "dub", "dual": "dub", "dualaudio": "dub", "dual-audio": "dub",
    "german": "ger", "ger": "ger", "deutsch": "ger", "gerdub": "ger",
    "hevc": "hevc", "x265": "hevc", "h265": "hevc", "h.265": "hevc",
    "av1": "av1",
    "cached": "cached", "dead": "dead", "all": "all",
    "2160": "2160", "2160p": "2160", "4k": "2160",
    "1080": "1080", "1080p": "1080",
    "720": "720", "720p": "720",
    "480": "480", "480p": "480",
}

const RF_WEB_GROUPS = /^\[(?:SubsPlease|Erai-raws|HorribleSubs|ToonsHub|Tsundere-Raws|SubsPlus\+|Yameii|VARYG|ASW|DKB)\]/i

// Splits the search box text into filter words and the rest.
function rfParseQuery(query: string): RFQuery {
    const include: string[] = []
    const exclude: string[] = []
    const rest: string[] = []
    for (const raw of (query || "").trim().split(/\s+/)) {
        if (!raw) continue
        const neg = raw.startsWith("-") && raw.length > 1
        const word = (neg ? raw.slice(1) : raw).toLowerCase()
        const key = RF_WORDS[word]
        if (key) {
            (neg ? exclude : include).push(key)
        } else {
            rest.push(raw)
        }
    }
    return { text: rest.join(" "), want: { include: [...new Set(include)], exclude: [...new Set(exclude)] } }
}

function rfInfo(name: string, extra?: { dualAudio?: boolean }): RFInfo {
    const n = name || ""
    let source: RFSource = ""
    if (/\bremux\b|\bBDMV\b/i.test(n)) source = "remux"
    else if (/\b(?:BD(?:Rip)?|BRRip|Blu[\s._-]?Ray|BD\d{3,4}p?|UHD[\s._-]?BD)\b/i.test(n)) source = "bd"
    else if (/\bDVD(?:Rip|5|9)?\b|\bR2J\b/i.test(n)) source = "dvd"
    else if (/\bWEB(?:[\s._-]?(?:DL|Rip))?\b|\bWEB\d{3,4}p?\b/i.test(n) ||
        /\b(?:CR|AMZN|NF|DSNP|HIDIVE|HIDI|ADN|ABEMA|Baha|B-Global|Crunchyroll|Funimation|Netflix)\b/.test(n) ||
        RF_WEB_GROUPS.test(n) || /\(Weekly\)|\[Weekly\]/i.test(n)) source = "web"

    const dualMark = !!extra?.dualAudio ||
        /\bdual[\s._-]?audio\b|\bmulti[\s._-]?audios?\b/i.test(n) ||
        /\bDUAL\b/.test(n) ||
        /\b(?:JA|JP|JPN|JAP|Japanese)\s*[+&\/]\s*(?:EN|ENG|English)\b/i.test(n) ||
        /\b(?:EN|ENG|English)\s*[+&\/]\s*(?:JA|JP|JPN|JAP|Japanese)\b/i.test(n)
    // A dub in another language (Mandarin, Spanish, French...) is not an English dub
    const otherDub = /\b(?:Mandarin|Chinese|Cantonese|Spanish|Latino|Castilian|Portuguese|Brazilian|French|German|Deutsch|Italian|Hindi|Tamil|Telugu|Russian|Arabic|Korean|Thai|Indonesian|Vietnamese|Polish|Turkish)[\s._-]*Dub/i.test(n)
    const french = /\b(?:VF|VFF|VFQ|VOSTFR|TRUEFRENCH)\b/.test(n) && !/\b(?:EN|ENG|English)\b/i.test(n)
    // German audio: "German Dub DL", "GerDub", "(German/Deutsch, Japanese Dubs)", "[DF]", "GER BD Remux", "German ver"
    const ger = /\bGer(?:man)?[\s._-]*(?:Dub(?:bed)?|DL)\b|\bGerDub\b|\bDeutsch\b|\[DF\]|\bGER[\s._-]*(?:BD|DL|Dub|Remux|[+&\/])|\b(?:JAP|JPN|JA)[\s._-]*[+&\/][\s._-]*GER\b|\bGerman[\s._-]*(?:Jap(?:anese)?|ver)\b/.test(n) ||
        /\bgerman[\s._-]*dub|\bdeutsch\b|\bgerdub\b/i.test(n) ||
        /\bAudio\b[^\]\)]*\bGER\b/i.test(n) ||
        (/\bGerman\b/i.test(n) && !/\bGerman[\s._-]*Sub/i.test(n))
    // Multi-audio releases that list other languages but not English don't have English audio
    const english = /\b(?:English|ENG|EN)\b/i.test(n)
    const dual = dualMark && !french && !(ger && !english)
    const dub = !otherDub && /\b(?:english[\s._-]*|en[\s._-]*)?dub(?:bed)?\b/i.test(n) && !(ger && !english)

    const hevc = /\b(?:HEVC|[xh][\s.]?265)\b/i.test(n)
    const av1 = /\bAV1\b/i.test(n)

    let res = 0
    const m = n.match(/\b(2160|1440|1080|720|576|540|480|360)[pi]\b/i) || n.match(/\b\d{3,4}x(2160|1440|1080|720|576|540|480|360)p?\b/i)
    if (m) res = parseInt(m[1])
    else if (/\b4K\b|\bUHD\b/i.test(n)) res = 2160

    return { source, dual, dub, ger, hevc, av1, res }
}

function rfHas(info: RFInfo, key: string): boolean {
    switch (key) {
        case "bd": return info.source === "bd" || info.source === "remux"
        case "remux": return info.source === "remux"
        case "web": return info.source === "web"
        case "dvd": return info.source === "dvd"
        case "dub": return info.dual || info.dub
        case "ger": return info.ger
        case "hevc": return info.hevc
        case "av1": return info.av1
        case "2160": case "1080": case "720": case "480": return info.res === parseInt(key)
    }
    return true
}

function rfActive(want: RFWant): boolean {
    return want.include.length > 0 || want.exclude.length > 0
}

// Words that aren't about the release name; handled by rfFinish
const RF_SPECIAL = ["cached", "dead", "all"]

function rfMatches(info: RFInfo, want: RFWant): boolean {
    // Words of the same kind are alternatives ("bd web" = either), different kinds must all match.
    const groups: { [g: string]: string[] } = {}
    for (const k of want.include) {
        if (RF_SPECIAL.includes(k)) continue
        const g = /^\d+$/.test(k) ? "res" : (k === "bd" || k === "remux" || k === "web" || k === "dvd") ? "src" : k
        ;(groups[g] = groups[g] || []).push(k)
    }
    for (const g in groups) {
        if (!groups[g].some(k => rfHas(info, k))) return false
    }
    for (const k of want.exclude) {
        if (RF_SPECIAL.includes(k)) continue
        if (rfHas(info, k)) return false
    }
    return true
}

// Adds standard tags Seanime's own filters can read ("Dubbed" filter, "Original + Dub" badge).
function rfTagName(name: string, info: RFInfo): string {
    let out = name
    if (info.dual && !/\bdual[\s._-]?audio\b|\bmulti[\s._-]?audios?\b/i.test(out)) out += " [Dual Audio]"
    else if (!info.dual && info.dub && !/\bdub(?:bed)?\b/i.test(out)) out += " [Dub]"
    return out
}

// Search terms that make the site return more of the wanted releases (OR-group syntax).
function rfSearchTerms(want: RFWant): string {
    const terms: string[] = []
    const src = want.include.filter(k => k === "bd" || k === "remux" || k === "web" || k === "dvd")
    if (src.length === 1) {
        if (src[0] === "bd") terms.push("(BD|Blu-ray|BluRay|BDRip|Remux)")
        if (src[0] === "remux") terms.push("Remux")
        if (src[0] === "web") terms.push("(WEB|WEB-DL|WEBRip|CR|AMZN|NF|SubsPlease|Erai-raws)")
        if (src[0] === "dvd") terms.push("(DVD|DVDRip)")
    }
    if (want.include.includes("dub")) terms.push("(Dual|Dub|Dubbed|Multi-Audio)")
    if (want.include.includes("ger")) terms.push("(German|Deutsch|GerDub|GER)")
    return terms.join(" ")
}
// ---------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------
// SeaDex lookup: which Nyaa releases SeaDex lists for an AniList entry (best and alternatives).
// ---------------------------------------------------------------------------------------------

interface SDRelease {
    infoHash: string
    isBest: boolean
    dualAudio: boolean
    url: string
    releaseGroup: string
    created: string
    size: number
    fileNames: string[]
    tags: string[]
}

interface SDEntry {
    incomplete: boolean
    notes: string
    releases: SDRelease[]
}

const SD_DEFAULT_URL = "https://seadex.moe/api/collections/entries/records"
const SD_CACHE: { [id: number]: { at: number, entry: SDEntry | null } } = {}

async function sdFetchEntry(mediaId: number, baseUrl: string = SD_DEFAULT_URL): Promise<SDEntry | null> {
    if (!mediaId) return null
    const cached = SD_CACHE[mediaId]
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.entry

    const filter = encodeURIComponent(`alID="${mediaId}"`)
    const res = await fetch(`${baseUrl}?page=1&perPage=1&filter=${filter}&skipTotal=1&expand=trs`, { timeout: 10 })
    if (!res.ok) throw new Error(`SeaDex request failed with status ${res.status}`)
    const data = res.json() as any
    const item = data && data.items && data.items[0]
    let entry: SDEntry | null = null
    if (item) {
        const trs: any[] = (item.expand && item.expand.trs) || []
        entry = {
            incomplete: !!item.incomplete,
            notes: item.notes || "",
            releases: trs
                .filter(tr => tr.tracker === "Nyaa" && tr.url && tr.url.includes("nyaa.si") && tr.infoHash && tr.infoHash !== "<redacted>")
                .map(tr => ({
                    infoHash: String(tr.infoHash).toLowerCase(),
                    isBest: !!tr.isBest,
                    dualAudio: !!tr.dualAudio,
                    url: tr.url,
                    releaseGroup: tr.releaseGroup || "",
                    created: tr.created || "",
                    size: (tr.files || []).reduce((sum: number, f: any) => sum + (f.length || 0), 0),
                    fileNames: (tr.files || []).map((f: any) => f.name || f.path || ""),
                    tags: tr.tags || [],
                })),
        }
    }
    SD_CACHE[mediaId] = { at: Date.now(), entry }
    return entry
}

// Marks results that SeaDex lists as the best release (shows Seanime's "Highest quality" badge).
async function sdMarkBest(torrents: AnimeTorrent[], mediaId: number): Promise<void> {
    if (!torrents.length || !mediaId) return
    try {
        const entry = await sdFetchEntry(mediaId)
        if (!entry) return
        const best = new Set(entry.releases.filter(r => r.isBest).map(r => r.infoHash))
        for (const t of torrents) {
            if (t.infoHash && best.has(t.infoHash.toLowerCase())) t.isBestRelease = true
        }
    } catch (e) {
        console.warn("SeaDex lookup failed: " + (e as Error).message)
    }
}

function sdMagnet(infoHash: string, name: string): string {
    const trackers = [
        "http://nyaa.tracker.wf:7777/announce",
        "udp://open.stealth.si:80/announce",
        "udp://tracker.opentrackr.org:1337/announce",
        "udp://exodus.desync.com:6969/announce",
        "udp://tracker.torrent.eu.org:451/announce",
    ]
    return `magnet:?xt=urn:btih:${infoHash}&dn=${encodeURIComponent(name)}` + trackers.map(t => "&tr=" + encodeURIComponent(t)).join("")
}
// ---------------------------------------------------------------------------------------------

// Builds a result for a SeaDex release, reading the name, seeders and size from its Nyaa page.
async function sdBuildTorrent(r: SDRelease, fallbackTitle: string): Promise<AnimeTorrent> {
    let date = ""
    try {
        const d = new Date(r.created.replace(" ", "T"))
        if (!isNaN(d.getTime())) date = d.toISOString()
    } catch (e) { }
    const t: AnimeTorrent = {
        name: `[${r.releaseGroup}] ${fallbackTitle}`,
        date: date,
        size: r.size,
        formattedSize: "",
        seeders: -1,
        leechers: 0,
        downloadCount: 0,
        link: r.url,
        downloadUrl: r.url.replace("/view/", "/download/") + ".torrent",
        infoHash: r.infoHash,
        magnetLink: "",
        resolution: "",
        isBatch: true,
        episodeNumber: -1,
        releaseGroup: r.releaseGroup,
        isBestRelease: r.isBest,
        confirmed: true,
    }
    try {
        const res = await fetch(r.url, { timeout: 10 })
        if (res.ok) {
            const $ = LoadDoc(res.text())
            const pageTitle = $("h3.panel-title").first().text().trim()
            if (pageTitle) t.name = pageTitle
            $(".panel-body .row div.col-md-1").each((i, el) => {
                const label = el.text().trim()
                const value = el.next().text().trim()
                if (label === "Seeders:") t.seeders = parseInt(value) || 0
                else if (label === "Leechers:") t.leechers = parseInt(value) || 0
                else if (label === "Completed:" || label === "Downloads:") t.downloadCount = parseInt(value) || 0
                else if (label === "File size:") t.formattedSize = value
            })
        }
    } catch (e) {
        console.warn("SeaDex: Could not load " + r.url + ": " + (e as Error).message)
    }
    try {
        const metadata = $habari.parse(t.name)
        t.resolution = metadata.video_resolution || ""
    } catch (e) { }
    return t
}

// ---------------------------------------------------------------------------------------------
// Settings-based extras: default filter words, hiding dead torrents, TorBox cached marks.
//
// TorBox: the API key is NOT stored in this extension. It is read at search time from Seanime's
// own Debrid settings (the local Seanime server), kept in memory only, and sent only to TorBox.
// ---------------------------------------------------------------------------------------------

const QOL_TB_API = "https://api.torbox.app/v1/api"
const QOL_CACHE: { key?: { at: number, value: string }, hashes: { [h: string]: { at: number, cached: boolean } } } = { hashes: {} }

function qolPref(name: string, fallback: string): string {
    try {
        const v = $getUserPreference(name)
        if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim()
    } catch (e) { }
    return fallback
}

// Typed filter words replace the default words from the settings; "all" turns the defaults off.
function qolParseQuery(query: string): RFQuery {
    const typed = rfParseQuery(query)
    if (typed.want.include.includes("all")) return typed
    if (typed.want.include.length || typed.want.exclude.length) return typed
    const defaults = rfParseQuery(qolPref("defaultWords", ""))
    return { text: typed.text, want: defaults.want }
}

async function qolTorBoxKey(): Promise<string> {
    const k = QOL_CACHE.key
    if (k && Date.now() - k.at < 5 * 60 * 1000) return k.value
    let value = ""
    try {
        const base = qolPref("seanimeUrl", "http://127.0.0.1:43211").replace(/\/+$/, "")
        const res = await fetch(base + "/api/v1/debrid/settings", { timeout: 5 })
        if (res.ok) {
            const body = res.json() as any
            const d = body && body.data
            if (d && d.enabled && String(d.provider).toLowerCase() === "torbox" && d.apiKey) value = String(d.apiKey)
        }
    } catch (e) { }
    QOL_CACHE.key = { at: Date.now(), value }
    return value
}

// Returns the set of info hashes TorBox has cached (empty if TorBox isn't set up in Seanime).
async function qolTorBoxCached(hashes: string[]): Promise<Set<string> | null> {
    const wanted = [...new Set(hashes.map(h => (h || "").toLowerCase()).filter(h => /^[a-f0-9]{40}$/.test(h)))]
    if (!wanted.length) return new Set()
    const key = await qolTorBoxKey()
    if (!key) return null
    const now = Date.now()
    const todo = wanted.filter(h => !(QOL_CACHE.hashes[h] && now - QOL_CACHE.hashes[h].at < 10 * 60 * 1000))
    for (let i = 0; i < todo.length; i += 100) {
        const batch = todo.slice(i, i + 100)
        try {
            const res = await fetch(`${QOL_TB_API}/torrents/checkcached?hash=${batch.join(",")}&format=list`, {
                headers: { "Authorization": "Bearer " + key },
                timeout: 10,
            })
            if (!res.ok) continue
            const body = res.json() as any
            const found = new Set<string>(((body && body.data) || []).map((it: any) => String(it.hash || "").toLowerCase()))
            for (const h of batch) QOL_CACHE.hashes[h] = { at: now, cached: found.has(h) }
        } catch (e) {
            console.warn("TorBox cache check failed: " + (e as Error).message)
        }
    }
    return new Set(wanted.filter(h => QOL_CACHE.hashes[h] && QOL_CACHE.hashes[h].cached))
}

// Applies "cached"/"-cached", and hides dead torrents
// (fewer seeders than the setting), unless TorBox has them cached or "dead" was typed.
async function qolFinish(torrents: AnimeTorrent[], want: RFWant): Promise<AnimeTorrent[]> {
    const onlyCached = want.include.includes("cached") || qolPref("onlyCached", "false") === "true"
    const noCached = want.exclude.includes("cached")
    const showDead = want.include.includes("dead")
    const minSeeders = parseInt(qolPref("minSeeders", "1")) || 0
    const isDead = (t: AnimeTorrent) => !showDead && t.seeders >= 0 && t.seeders < minSeeders

    // Ask TorBox as little as possible (Seanime checks the list itself after every search):
    // everything only for "cached"/"-cached", otherwise just the dead torrents that would be hidden
    const toCheck = (onlyCached || noCached) ? torrents : torrents.filter(isDead)
    const cached = toCheck.length ? await qolTorBoxCached(toCheck.map(t => t.infoHash || "")) : new Set<string>()

    const out: AnimeTorrent[] = []
    for (const t of torrents) {
        const isCached = !!cached && !!t.infoHash && cached.has(t.infoHash.toLowerCase())
        if (cached && onlyCached && !isCached) continue
        if (noCached && isCached) continue
        // seeders -1 means unknown (not scraped), keep those; cached ones play anyway
        if (isDead(t) && !isCached) continue
        out.push(t)
    }
    return out
}

// Puts SeaDex's best release(s) for this anime at the top of every search ("Highest quality"),
// even when it's a season pack and batches are off. When TorBox is set up in Seanime, only
// releases TorBox has cached are added; without TorBox they're added as long as someone seeds them.
async function qolPinBest(results: AnimeTorrent[], media: AnimeSmartSearchOptions["media"], want: RFWant): Promise<AnimeTorrent[]> {
    if (!media || !media.id || qolPref("pinBest", "true") !== "true") return results
    let entry: SDEntry | null = null
    try {
        entry = await sdFetchEntry(media.id)
    } catch (e) {
        return results
    }
    if (!entry) return results
    // SeaDex's best Nyaa release; when the best one is on a private tracker, its listed alternatives
    // (the same ones the "Best releases" toggle and the "Highest quality" badge show)
    const best = entry.releases.filter(r => r.isBest).length ? entry.releases.filter(r => r.isBest) : entry.releases
    if (!best.length) return results

    const cached = await qolTorBoxCached(best.map(r => r.infoHash))
    const title = media.romajiTitle || media.englishTitle || ""
    const pinned: AnimeTorrent[] = []
    let rest = results
    for (const r of best) {
        if (cached && !cached.has(r.infoHash)) continue
        const already = rest.find(t => (t.infoHash || "").toLowerCase() === r.infoHash)
        let t: AnimeTorrent
        if (already) {
            rest = rest.filter(x => x !== already)
            t = already
        } else {
            t = await sdBuildTorrent(r, title)
            if (rfActive(want) && !rfMatches(rfInfo(t.name, { dualAudio: r.dualAudio }), want)) continue
            if (!cached && t.seeders === 0) continue
            t.name = rfTagName(t.name, rfInfo(t.name, { dualAudio: r.dualAudio }))
        }
        t.isBestRelease = true
        pinned.push(t)
    }
    return pinned.concat(rest)
}


class Provider {

    public getSettings(): AnimeProviderSettings {
        return {
            type: "special",
            canSmartSearch: true, // Allowed for previews
            supportsAdult: false,
            // "query" shows the search box, used for the filter words ("bd", "dub", "-web"...)
            smartSearchFilters: ["query"],
        }
    }

    public async getLatest(): Promise<AnimeTorrent[]> {
        return []
    }

    public async search(options: AnimeSearchOptions): Promise<AnimeTorrent[]> {
        return this.findTorrents(options.media, options.query)
    }

    public async smartSearch(options: AnimeSmartSearchOptions): Promise<AnimeTorrent[]> {
        return this.findTorrents(options.media, options.query)
    }

    public async getTorrentInfoHash(torrent: AnimeTorrent): Promise<string> {
        return torrent.infoHash || ""
    }

    public async getTorrentMagnetLink(torrent: AnimeTorrent): Promise<string> {
        // The info hash is known, so the magnet link can be built without loading the Nyaa page
        if (torrent.magnetLink) return torrent.magnetLink
        if (torrent.infoHash) return sdMagnet(torrent.infoHash, torrent.name)
        throw new Error("Could not build magnet link for: " + torrent.name)
    }

    private getUri(): string {
        try {
            const customUrl = ($getUserPreference("apiUrl") || "").trim()
            if (customUrl) {
                // The old address now redirects here
                return customUrl.replace("://releases.moe/", "://seadex.moe/")
            }
        }
        catch (e) {
        }
        return SD_DEFAULT_URL
    }

    private async findTorrents(media: AnimeSearchOptions["media"], query: string): Promise<AnimeTorrent[]> {
        if (!media || !media.id) {
            console.log("SeaDex: Media ID is missing, cannot search.")
            return []
        }

        let entry: SDEntry | null
        try {
            entry = await sdFetchEntry(media.id, this.getUri())
        }
        catch (error) {
            console.error("SeaDex: Error fetching records: " + (error as Error).message)
            return []
        }
        if (!entry || entry.releases.length === 0) {
            console.log("SeaDex: No Nyaa releases listed for media ID " + media.id)
            return []
        }
        if (entry.incomplete) console.log("SeaDex: This entry is marked incomplete")

        const want = qolParseQuery(query).want
        const title = media.romajiTitle || media.englishTitle || "Unknown Title"
        const torrents = await Promise.all(entry.releases.map(r => this.toAnimeTorrent(r, title)))

        // Best releases first, then alternatives
        const matching = torrents
            .filter(t => !rfActive(want) || rfMatches(rfInfo(t.name), want))
            .sort((a, b) => Number(b.isBestRelease) - Number(a.isBestRelease))
        return qolFinish(matching, want)
    }

    private async toAnimeTorrent(r: SDRelease, title: string): Promise<AnimeTorrent> {
        let date = ""
        try {
            const d = new Date(r.created.replace(" ", "T"))
            if (!isNaN(d.getTime())) date = d.toISOString()
        } catch (e) { }

        const ret: AnimeTorrent = {
            name: `[${r.releaseGroup}] ${title}`,
            date: date,
            size: r.size,
            formattedSize: "",
            seeders: -1,
            leechers: 0,
            downloadCount: 0,
            link: r.url,
            downloadUrl: r.url.replace("/view/", "/download/") + ".torrent",
            infoHash: r.infoHash,
            magnetLink: "",
            resolution: "",
            isBatch: true,
            episodeNumber: -1,
            releaseGroup: r.releaseGroup,
            isBestRelease: r.isBest,
            confirmed: true,
        }

        try {
            const res = await fetch(r.url, { timeout: 10 })
            if (res.ok) {
                const $ = LoadDoc(res.text())
                const pageTitle = $("h3.panel-title").first().text().trim()
                if (pageTitle) ret.name = pageTitle

                $(".panel-body .row div.col-md-1").each((i, el) => {
                    const label = el.text().trim()
                    const value = el.next().text().trim()
                    if (label === "Seeders:") ret.seeders = parseInt(value) || 0
                    else if (label === "Leechers:") ret.leechers = parseInt(value) || 0
                    else if (label === "Completed:" || label === "Downloads:") ret.downloadCount = parseInt(value) || 0
                    else if (label === "File size:") ret.formattedSize = value
                })
            }
        }
        catch (e) {
            console.warn("SeaDex: Failed to load Nyaa page: " + (e as Error).message)
        }

        // The page name doesn't always say what the release is; fall back on the first file name
        let info = rfInfo(ret.name, { dualAudio: r.dualAudio })
        if (!info.source && r.fileNames.length) {
            const fileInfo = rfInfo(r.fileNames[0])
            if (fileInfo.source) ret.name += fileInfo.source === "remux" ? " [BD Remux]" : fileInfo.source === "bd" ? " [BD]" : fileInfo.source === "web" ? " [WEB]" : ""
            info = rfInfo(ret.name, { dualAudio: r.dualAudio })
        }
        ret.name = rfTagName(ret.name, info)

        const metadata = $habari.parse(ret.name)
        ret.resolution = metadata.video_resolution || (info.res ? info.res + "p" : "")
        ret.releaseGroup = r.releaseGroup || metadata.release_group || ""
        return ret
    }
}
