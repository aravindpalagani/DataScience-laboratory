import Icon from './Icon.jsx'

/**
 * Renders the structured prose blocks used throughout the lab content.
 *
 * Lab write-ups are not paragraphs alone - they contain procedures, callouts
 * and requirement tables - so each block is described once in the data and
 * rendered here. Unknown block types are skipped rather than crashing, which
 * keeps a typo in one experiment from taking down its page.
 */
export default function RichContent({ blocks = [], description }) {
  const items = blocks.length
    ? blocks
    : description
      ? [{ type: 'p', text: description }]
      : []

  if (!items.length) return null

  return (
    <div className="rich">
      {items.map((block, index) => (
        <Block key={`${block.type}-${index}`} block={block} />
      ))}
    </div>
  )
}

function Block({ block }) {
  switch (block.type) {
    case 'h':
      return <h3 className="rich__h">{block.text}</h3>

    case 'list':
      return (
        <>
          {block.title && <p className="rich__title">{block.title}</p>}
          <ul className="rich__list">
            {block.items.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </>
      )

    case 'steps':
      return (
        <ol className="rich__steps">
          {block.items.map((item, i) => (
            <li key={i}>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      )

    case 'note': {
      /*
       * Three states, one component. Notes with no tone keep the original
       * markup, icon and warning appearance used by Experiments 1-6. `info`
       * is the compact neutral panel for routine guidance, and `warning` is
       * opted into only by genuinely cautionary notices.
       */
      const tone =
        block.tone === 'info' ? 'info' : block.tone === 'warning' ? 'warning' : 'legacy'

      return (
        <aside className={`rich__note${tone === 'legacy' ? '' : ` rich__note--${tone}`}`}>
          <span className="rich__note-icon">
            <Icon name={tone === 'warning' ? 'alert' : 'info'} size={19} />
          </span>
          <div>
            {block.title && <p className="rich__note-title">{block.title}</p>}
            <p className="rich__note-text">{block.text}</p>
          </div>
        </aside>
      )
    }

    case 'table':
      return (
        <div className="rich__table-wrap">
          <table className="rich__table">
            {block.caption && <caption>{block.caption}</caption>}
            <thead>
              <tr>
                {block.columns.map((column, i) => (
                  <th key={i} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )

    case 'p':
    default:
      return <p className="rich__p">{block.text}</p>
  }
}
