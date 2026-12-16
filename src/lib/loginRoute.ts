// Para onde o usuário volta ao sair. Vem da ÁREA em que ele está (a URL), e não
// do papel guardado no navegador (localStorage), que pode estar vazio ou com
// outro valor conforme o jeito de login ('vendor', 'b2c', impersonação...).
export function loginUrlForPath(pathname: string): string {
  if (pathname.startsWith('/admin')) return '/admin/login';
  // Feirante entra pela página de cadastro/login própria, já na aba "Acessar Painel".
  if (pathname.startsWith('/portal/feirante')) return '/cadastro/feirante?view=login';
  if (pathname.startsWith('/portal/chef')) return '/login/chef';
  if (pathname.startsWith('/portal/logistica') || pathname.startsWith('/portal/delivery')) return '/login/delivery';
  return '/logincliente';
}
