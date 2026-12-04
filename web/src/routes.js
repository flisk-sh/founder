export function resolveBusinessRoute(pathname, businesses) {
  const isBusinessRoute = pathname === '/app/b' || pathname.startsWith('/app/b/');
  if (isBusinessRoute) {
    const match = pathname.match(/^\/app\/b\/([^/]*)$/);
    const businessId = match?.[1] || '';
    const shownId = /^[\w-]+$/.test(businessId) ? businessId : '';
    return {isBusinessRoute: true, businessId, shownId};
  }

  const firstId = businesses[0]?.id || '';
  return {
    isBusinessRoute: false,
    businessId: '',
    shownId: pathname !== '/app/new' && pathname !== '/app/safety' ? firstId : '',
  };
}
