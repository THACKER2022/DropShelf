import { artworkKindFor, extensionOf, type Item } from '../core/shelf.ts'

const levels = [6, 11, 22, 15, 9, 29, 35, 21, 12, 25, 17, 8, 5]

const shortLabels: Record<string, string> = {
  SQLITE: 'DB',
  SQLITE3: 'DB',
  PARQUET: 'PRQ',
  DUCKDB: 'DDB',
  MARKDOWN: 'MD',
  AFDESIGN: 'AF',
  AFPHOTO: 'AF',
  SKETCH: 'SKT'
}

function badgeText(name: string, fallback: string): string {
  const ext = extensionOf(name)
  if (!ext) return fallback
  return shortLabels[ext] ?? (ext.length > 5 ? ext.slice(0, 5) : ext)
}

export function Artwork({ item }: { item: Item }) {
  const art = artworkKindFor(item)
  if (art === 'missing') return <span className="unavailable">?</span>
  if (item.preview) return <img className="print" alt="" src={item.preview} draggable={false} />

  const ext = badgeText(item.name, 'FILE')

  switch (art) {
    case 'folder':
      return <span className="folder"><i /><i /></span>
    case 'audio':
      return <span className="audio">
        <svg width="46" height="40" viewBox="0 0 46 40">
          {levels.map((height, i) =>
            <rect
              key={i}
              width="2.2"
              height={height}
              x={1 + i * 3.45}
              y={(40 - height) / 2}
              rx="1.1"
              style={{ animationDelay: `${(i % 5) * 70}ms` }}
            />)}
        </svg>
      </span>
    case 'photo':
      return <span className="picture">
        <svg width="48" height="34" viewBox="0 0 48 34">
          <circle cx="33" cy="9" r="5" fill="#ffe398" />
          <path d="M0 31 16 13 28 25 36 18 48 30V34H0Z" fill="#37675c" />
        </svg>
      </span>
    case 'video':
      return <span className="film">
        <svg className="film-sprockets" width="57" height="60" viewBox="0 0 57 60" aria-hidden="true">
          <rect x="4" y="7" width="4" height="5" rx="1" />
          <rect x="4" y="18" width="4" height="5" rx="1" />
          <rect x="4" y="29" width="4" height="5" rx="1" />
          <rect x="4" y="40" width="4" height="5" rx="1" />
          <rect x="4" y="51" width="4" height="4" rx="1" />
          <rect x="49" y="7" width="4" height="5" rx="1" />
          <rect x="49" y="18" width="4" height="5" rx="1" />
          <rect x="49" y="29" width="4" height="5" rx="1" />
          <rect x="49" y="40" width="4" height="5" rx="1" />
          <rect x="49" y="51" width="4" height="4" rx="1" />
        </svg>
        <svg className="film-play" width="22" height="26" viewBox="0 0 22 26">
          <path d="M4 3v20l16-10Z" fill="currentColor" />
        </svg>
      </span>
    case 'archive':
      return <span className="crate">
        <span className="crate-seam" />
        <span className="crate-zip"><i className="crate-tab" /></span>
        <strong className="badge-archive">{ext}</strong>
      </span>
    case 'code':
      return <span className="code-card">
        <span className="code-dots"><i /><i /><i /></span>
        <span className="code-lines"><i /><i /><i /><i /></span>
        <strong className="badge-code">{ext}</strong>
      </span>
    case 'sheet':
      return <span className="sheet-card">
        <span className="sheet-grid"><i /><i /><i /><i /><i /><i /><i /><i /><i /></span>
        <strong className="badge-sheet">{ext}</strong>
      </span>
    case 'deck':
      return <span className="deck-card">
        <svg width="42" height="22" viewBox="0 0 42 22" aria-hidden="true">
          <rect x="2" y="13" width="6" height="8" rx="1.2" fill="#e87a4e" />
          <rect x="11" y="7" width="6" height="14" rx="1.2" fill="#f3a45b" />
          <rect x="20" y="3" width="6" height="18" rx="1.2" fill="#d95f43" />
          <rect x="30" y="6" width="10" height="2.4" rx="1" fill="#8f8e88" />
          <rect x="30" y="11" width="8" height="2.4" rx="1" fill="#b4b3ad" />
          <rect x="30" y="16" width="6" height="2.4" rx="1" fill="#c9c8c2" />
        </svg>
        <strong className="badge-deck">{ext}</strong>
      </span>
    case 'design':
      return <span className="design-card">
        <svg width="44" height="36" viewBox="0 0 44 36" aria-hidden="true">
          <path d="M6 27C10 8 34 8 38 27" fill="none" stroke="#f5ecff" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M10 10h24" stroke="#e4c2ff" strokeWidth="1.2" strokeDasharray="2 2" />
          <circle cx="10" cy="10" r="2.2" fill="#ffd98a" />
          <circle cx="34" cy="10" r="2.2" fill="#ffd98a" />
          <rect x="19" y="7" width="6" height="6" rx="1" fill="#ffffff" />
          <circle cx="6" cy="27" r="2.6" fill="#ffffff" />
          <circle cx="38" cy="27" r="2.6" fill="#ffffff" />
        </svg>
        <strong className="badge-design">{ext}</strong>
      </span>
    case 'mesh':
      return <span className="mesh-card">
        <svg width="42" height="38" viewBox="0 0 42 38" aria-hidden="true">
          <polygon points="21,4 37,12 21,20 5,12" fill="#86f0ec" fillOpacity=".78" />
          <polygon points="5,12 21,20 21,35 5,27" fill="#32a4ad" fillOpacity=".86" />
          <polygon points="37,12 21,20 21,35 37,27" fill="#186675" fillOpacity=".92" />
          <path d="M21 4 37 12v15L21 35 5 27V12Z M5 12l16 8 16-8 M21 20v15" fill="none" stroke="#e6ffff" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
        <strong className="badge-mesh">{ext}</strong>
      </span>
    case 'database':
      return <span className="db-card">
        <svg width="40" height="38" viewBox="0 0 40 38" aria-hidden="true">
          <path d="M7 10v18c0 3 5.8 5.5 13 5.5s13-2.5 13-5.5V10" fill="#2c6096" stroke="#d5eaff" strokeWidth="1.4" />
          <ellipse cx="20" cy="10" rx="13" ry="5" fill="#77b7f5" stroke="#eef7ff" strokeWidth="1.4" />
          <path d="M7 16.5c0 2.8 5.8 5 13 5s13-2.2 13-5" fill="none" stroke="#d5eaff" strokeWidth="1.4" />
          <path d="M7 22.5c0 2.8 5.8 5 13 5s13-2.2 13-5" fill="none" stroke="#d5eaff" strokeWidth="1.4" />
        </svg>
        <strong className="badge-db">{ext}</strong>
      </span>
    case 'app':
      return <span className="app-card">
        <span className="app-bar"><i /><i /></span>
        <svg width="34" height="30" viewBox="0 0 34 30" aria-hidden="true">
          <path d="M17 5a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 6.2a3.8 3.8 0 1 1 0 7.6 3.8 3.8 0 0 1 0-7.6Z" fill="#e6ecf5" />
          <path d="M15.2 2h3.6l.6 3.4h-4.8Zm0 26h3.6l.6-3.4h-4.8ZM4.4 13.2v3.6l3.4.6v-4.8Zm25.2 0v3.6l-3.4.6v-4.8Z" fill="#e6ecf5" />
        </svg>
        <strong className="badge-app">{ext}</strong>
      </span>
    case 'font':
      return <span className="font-card">
        <span className="font-glyph">Aa</span>
        <span className="font-rule" />
        <strong className="badge-font">{ext}</strong>
      </span>
    case 'book':
      return <span className="book-card">
        <span className="book-spine" />
        <span className="book-ribbon" />
        <span className="book-lines"><i /><i /><i /></span>
        <strong className="badge-book">{ext}</strong>
      </span>
    case 'pdf':
      return <span className="paper" data-cat="pdf"><i /><strong className="badge-pdf">PDF</strong></span>
    case 'doc':
      return <span className="paper" data-cat="doc"><i /><strong className="badge-doc">{ext}</strong></span>
    default:
      return <span className="paper" data-cat="plain"><i /><strong data-ext={ext}>{ext}</strong></span>
  }
}
