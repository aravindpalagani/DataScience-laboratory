import { useScrollReveal } from '../hooks/useScrollReveal.js'

/**
 * A block that reveals itself once it scrolls into view.
 *
 * It renders the tag it is given, with the class it is given, so it can replace
 * an existing wrapper without adding a node or changing the layout. Use it for a
 * single unit such as a section heading. For a list of cards use Stagger.
 */
export default function Reveal({ as: Tag = 'div', className = '', children, ...rest }) {
  const ref = useScrollReveal({ mode: 'self' })

  return (
    <Tag ref={ref} className={className} {...rest}>
      {children}
    </Tag>
  )
}
