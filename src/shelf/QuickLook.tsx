import { readableSize, type Item, type PeekResult } from '../core/shelf.ts'
import { Artwork } from './Artwork.tsx'

export function QuickLook({
  item,
  peek,
  loading,
  index,
  total,
  onPrev,
  onNext
}: {
  item: Item
  peek: PeekResult | null
  loading: boolean
  index?: number
  total?: number
  onPrev?: () => void
  onNext?: () => void
}) {
  const sizeText = peek?.bytes !== null && peek?.bytes !== undefined
    ? readableSize(peek.bytes)
    : item.bytes !== null
      ? readableSize(item.bytes)
      : 'Folder'
  const lineText = peek?.lineCount !== undefined
    ? `${peek.lineCount}${peek.textTruncated ? '+' : ''} ${peek.lineCount === 1 ? 'line' : 'lines'}`
    : ''
  const metaParts = [
    peek?.parentName ? `in ${peek.parentName}` : '',
    sizeText,
    lineText,
    peek?.modifiedAt ?? ''
  ].filter(Boolean)
  const showPager = index !== undefined && total !== undefined && total > 1

  return <section className="peek" aria-label={`Quick Look: ${item.name}`}>
    <div className="peek-head">
      <span className="peek-title" title={item.name} dir="auto">{item.name}</span>
      <div className="peek-head-right">
        <span className="peek-meta">{metaParts.join(' · ')}</span>
        {showPager && (
          <div className="peek-pager" role="group" aria-label="Preview navigation">
            <button aria-label="Previous item" title="Previous (Left Arrow)" onClick={onPrev}>‹</button>
            <span>{index + 1}/{total}</span>
            <button aria-label="Next item" title="Next (Right Arrow)" onClick={onNext}>›</button>
          </div>
        )}
      </div>
    </div>

    <div className="peek-body">
      {loading && <div className="peek-fallback">Loading preview…</div>}

      {!loading && peek?.missing && (
        <div className="peek-fallback">
          <span className="art-scale"><Artwork item={{ ...item, missing: true }} /></span>
          <span>Can’t find this item in its original folder.</span>
        </div>
      )}

      {!loading && !peek?.missing && peek?.previewUrl && item.kind === 'photo' && (
        <img className="peek-image" src={peek.previewUrl} alt={item.name} draggable={false} />
      )}

      {!loading && !peek?.missing && peek?.textExcerpt !== undefined && (
        <pre className="peek-text" dir="auto">
          {peek.textExcerpt.length > 0 ? peek.textExcerpt : '(Empty file)'}
        </pre>
      )}

      {!loading && !peek?.missing && peek?.childNames && (
        <div className="peek-folder">
          <div className="peek-folder-head">
            {peek.childCount === 0
              ? 'Empty folder'
              : `${peek.childCount} top-level ${peek.childCount === 1 ? 'item' : 'items'}`}
          </div>
          <div className="peek-chips">
            {peek.childNames.map(name => (
              <span key={name} className="peek-chip" title={name} dir="auto">{name}</span>
            ))}
          </div>
          {(peek.childCount ?? 0) > peek.childNames.length && (
            <div className="peek-folder-head">…and {(peek.childCount ?? 0) - peek.childNames.length} more</div>
          )}
        </div>
      )}

      {!loading && !peek?.missing &&
        !peek?.previewUrl &&
        peek?.textExcerpt === undefined &&
        !peek?.childNames && (
        <div className="peek-fallback">
          <span className="art-scale"><Artwork item={item} /></span>
          <span>{peek?.binary ? 'No text preview available.' : 'Choose Open to view this file.'}</span>
        </div>
      )}
    </div>

    {!loading && peek?.textTruncated && (
      <div className="peek-badge">Showing first 4 KB</div>
    )}
  </section>
}
