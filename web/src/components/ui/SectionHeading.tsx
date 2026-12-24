import type { ReactNode } from 'react'

interface SectionHeadingProps {
  eyebrow?: string
  title: string
  description?: string
  extra?: ReactNode
  as?: 'h2' | 'h3' | 'h4'
}

/** 区块标题：主标题 + 说明 + 右侧操作，建立清晰阅读节奏。 */
export default function SectionHeading({
  eyebrow,
  title,
  description,
  extra,
  as: HeadingTag = 'h2',
}: SectionHeadingProps) {
  return (
    <div className="section-heading">
      <div className="section-heading__text">
        {eyebrow && <span className="section-heading__eyebrow">{eyebrow}</span>}
        <HeadingTag className="section-heading__title">{title}</HeadingTag>
        {description && <div className="section-heading__desc">{description}</div>}
      </div>
      {extra && <div className="section-heading__extra">{extra}</div>}
    </div>
  )
}
