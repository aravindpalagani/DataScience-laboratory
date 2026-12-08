import { useScrollReveal } from '../hooks/useScrollReveal.js'

/**
 * A grid or list whose direct children reveal one after another.
 *
 * Like Reveal it renders the tag and class it is given, so it replaces the
 * existing container rather than wrapping it. Children are observed as they
 * enter, and children added later - a filtered list, a subject fetched after
 * first paint - join the same observer automatically.
 */
export default function Stagger({
  as: Tag = 'div',
  className = '',
  children,
  itemSelector,
  stagger = 70,
  maxStaggerSteps = 5,
  ...rest
}) {
  const ref = useScrollReveal({
    mode: 'children',
    itemSelector,
    stagger,
    maxStaggerSteps,
  })

  return (
    <Tag ref={ref} className={className} {...rest}>
      {children}
    </Tag>
  )
}
