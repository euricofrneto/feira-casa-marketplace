import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const PORTAL_LOGIN = '/logincliente'
const ADMIN_LOGIN = '/admin/login'

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  const isAdminRoute = pathname.startsWith('/admin')
  const isPortalRoute = pathname.startsWith('/portal') || pathname.startsWith('/logincliente')
  // Painel do comprador e checkout: só com login (ninguém compra sem estar logado).
  const isAccountRoute =
    pathname === '/account' || pathname.startsWith('/account/') ||
    pathname === '/checkout' || pathname.startsWith('/checkout/')

  const needsAdminAuth = isAdminRoute && !pathname.startsWith('/admin/login')
  const needsPortalAuth = pathname.startsWith('/portal')

  // Páginas públicas (home, busca, produto, etc.) não precisam de sessão —
  // não chamar o Supabase Auth aqui evita bater no rate limit do GoTrue à
  // toa, já que esse matcher casa com praticamente toda rota do site.
  if (!isAdminRoute && !isPortalRoute && !isAccountRoute) {
    return NextResponse.next({ request })
  }

  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const role = request.cookies.get('feira_role')?.value

  // Protect /admin routes
  if (needsAdminAuth) {
    if (!user || role !== 'admin') {
      const loginUrl = new URL(ADMIN_LOGIN, request.url)
      loginUrl.searchParams.set('next', pathname)
      const redirectResponse = NextResponse.redirect(loginUrl)
      
      // Repassa os cookies apagados/atualizados pelo Supabase para a resposta de redirect
      supabaseResponse.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie.name, cookie.value, cookie)
      })
      
      return redirectResponse
    }
  }

  // Painel do comprador (/account) e /checkout: exigem sessão; não dependem do cookie feira_role.
  if (isAccountRoute && !user) {
    const loginUrl = new URL(PORTAL_LOGIN, request.url)
    loginUrl.searchParams.set('next', pathname)
    const redirectResponse = NextResponse.redirect(loginUrl)
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie.name, cookie.value, cookie)
    })
    return redirectResponse
  }

  // Protect /portal routes
  if (needsPortalAuth) {
    if (!user || !role) {
      const loginUrl = new URL(PORTAL_LOGIN, request.url)
      loginUrl.searchParams.set('next', pathname)
      const redirectResponse = NextResponse.redirect(loginUrl)
      
      // Repassa os cookies apagados/atualizados pelo Supabase para a resposta de redirect
      supabaseResponse.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie.name, cookie.value, cookie)
      })
      
      return redirectResponse
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
