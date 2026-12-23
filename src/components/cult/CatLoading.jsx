import { CAT_WIDTH } from '../../lib/catPlace.js'

/* In the cat's place until all of it is loaded; the site's loading ring (main.css), which fades in only if that takes a moment. */
export default function CatLoading({ width = CAT_WIDTH }) {
  return (
    <div className="lobby-cat-wrap" style={{ display: 'grid', placeItems: 'center', width, height: width * 0.47 }}>
      <span className="page-loading__spinner" aria-hidden="true" />
    </div>
  )
}
