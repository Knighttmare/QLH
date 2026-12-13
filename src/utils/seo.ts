const canonicalOrigin = 'https://qlh.vercel.app'

export function seoHead(title: string, description: string, path: string, noIndex = false) {
  const canonical = new URL(path, canonicalOrigin).toString()
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: canonical },
      { property: 'og:image', content: `${canonicalOrigin}/images/qlh-logo-cropped.jpg` },
      { name: 'twitter:card', content: 'summary' },
      ...(noIndex ? [{ name: 'robots', content: 'noindex, nofollow' }] : []),
    ],
    links: [{ rel: 'canonical', href: canonical }],
  }
}

export function updateDocumentMetadata(title: string, description: string) {
  document.title = title
  let tag = document.querySelector<HTMLMetaElement>('meta[name="description"]')
  if (!tag) {
    tag = document.createElement('meta')
    tag.name = 'description'
    document.head.append(tag)
  }
  tag.content = description
  const openGraphTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]')
  if (openGraphTitle) openGraphTitle.content = title
  const openGraphDescription = document.querySelector<HTMLMetaElement>('meta[property="og:description"]')
  if (openGraphDescription) openGraphDescription.content = description
}
