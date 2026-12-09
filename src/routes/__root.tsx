import type { ReactNode } from 'react'
import { HeadContent, Outlet, Scripts, createRootRouteWithContext } from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import '@/styles.css'
import { StoreProvider } from '@/components/StoreProvider'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { CartDrawer } from '@/components/CartDrawer'
import { CommunityBar } from '@/components/CommunityBar'
import { HelpChooser } from '@/components/HelpChooser'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { title: "Qween's Luxe House | The Luxury Hair Made for Ur Crown" },
      { name: 'description', content: "Shop luxury wigs, hair and satin care from Qween's Luxe House. Find a style that feels like you." },
      { name: 'theme-color', content: '#45224f' },
    ],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      { rel: 'icon', href: '/favicon.png' },
    ],
  }),
  component: RootComponent,
})

function RootComponent() {
  const { queryClient } = Route.useRouteContext()
  return <RootDocument><QueryClientProvider client={queryClient}><StoreProvider><Header /><main><Outlet /></main><Footer /><CartDrawer /><CommunityBar /><HelpChooser /><Toaster position="top-right" richColors /></StoreProvider></QueryClientProvider></RootDocument>
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en"><head><HeadContent /></head><body>{children}<Scripts /></body></html>
}
